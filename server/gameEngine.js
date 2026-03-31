const MapGenerator = require('./mapGenerator');
const EnemySystem = require('./enemySystem');
const AIDirector = require('./aiDirector');
const MimicSystem = require('./mimicSystem');

class GameEngine {
  constructor(io) {
    this.io = io;
    this.mapGenerator = new MapGenerator();
    this.games = new Map();
    this.tickRate = 20; // 20 ticks per second
    this.tickInterval = 1000 / this.tickRate;
  }

  startGame(room) {
    const gameState = {
      roomCode: room.code,
      level: 1,
      map: null,
      enemies: [],
      items: [],
      enemySystem: new EnemySystem(),
      aiDirector: new AIDirector(),
      mimicSystem: new MimicSystem(),
      running: true,
      levelComplete: false,
      gameOver: false,
      timer: 0,
      lastTick: Date.now(),
      tickInterval: null,
      events: [],
      bossActive: false,
      pendingHorrorEvents: []
    };

    // Init AI profiles for all players
    for (const [id, player] of room.players) {
      gameState.aiDirector.initPlayer(id, player.name);
      player.health = 100;
      player.stamina = 100;
      player.alive = true;
      player.inventory = [];
    }

    // Generate first level
    this.loadLevel(room, gameState, 1);

    room.state = 'playing';
    room.gameState = gameState;
    this.games.set(room.code, gameState);

    // Start game loop
    gameState.tickInterval = setInterval(() => this.tick(room), this.tickInterval);

    return gameState;
  }

  loadLevel(room, gameState, level) {
    gameState.level = level;
    room.level = level;
    gameState.levelComplete = false;
    gameState.timer = 0;
    gameState.bossActive = level === 10;

    // Generate map
    const playerCount = room.players.size;
    gameState.map = this.mapGenerator.generate(level, playerCount);

    // Spawn players
    let i = 0;
    for (const [, player] of room.players) {
      const spawn = gameState.map.spawnPoints[i % gameState.map.spawnPoints.length];
      player.position = { ...spawn };
      player.health = Math.min(player.health + 30, 100);
      player.stamina = 100;
      player.alive = true;
      i++;
    }

    // Create enemies
    const profiles = gameState.aiDirector.getProfiles();
    gameState.enemies = gameState.enemySystem.createEnemiesForLevel(
      level,
      gameState.map.enemySpawnPoints,
      gameState.aiDirector,
      profiles
    );

    // Reset items
    gameState.items = gameState.map.itemLocations;

    // Create mimics for levels 5+
    gameState.mimicSystem.reset();
    if (level >= 5) {
      const mimicCount = Math.floor((level - 4) / 2) + 1;
      for (let m = 0; m < mimicCount; m++) {
        gameState.mimicSystem.createMimic(room, gameState.aiDirector, level);
      }
    }

    // Send level data to all players
    this.io.to(room.code).emit('levelLoaded', {
      level,
      map: {
        grid: gameState.map.grid,
        width: gameState.map.width,
        height: gameState.map.height,
        tileSize: gameState.map.tileSize,
        theme: gameState.map.theme,
        ambientLight: gameState.map.ambientLight,
        fogDensity: gameState.map.fogDensity,
        exitPoint: gameState.map.exitPoint
      },
      enemies: gameState.enemies.map(e => this.serializeEnemy(e)),
      items: gameState.items,
      players: Array.from(room.players.values()).map(p => ({
        id: p.id, name: p.name, color: p.color,
        position: p.position, health: p.health, alive: p.alive
      })),
      mimics: gameState.mimicSystem.getActiveMimics().filter(m => !m.revealed).map(m => ({
        id: m.id, name: m.mimickingName, color: m.color,
        position: m.position, isFake: false
      }))
    });
  }

  tick(room) {
    const gs = room.gameState;
    if (!gs || !gs.running) return;

    const now = Date.now();
    const deltaTime = (now - gs.lastTick) / 1000;
    gs.lastTick = now;
    gs.timer += deltaTime;

    const players = Array.from(room.players.values()).filter(p => p.alive);

    // Update AI Director
    for (const player of players) {
      gs.aiDirector.updatePlayerBehavior(player.id, {
        position: player.position,
        prevPosition: player._prevPos || player.position,
        voiceMetrics: player.voiceMetrics,
        deltaTime
      });
      player._prevPos = { ...player.position };
    }

    // Team coordination analysis
    gs.aiDirector.analyzeTeamCoordination(players);

    // Update enemies
    const attacks = [];
    gs.enemySystem.update(gs.enemies.filter(e => e.alive), players, gs.map, deltaTime, gs.aiDirector);
    for (const enemy of gs.enemies) {
      if (!enemy.alive) continue;
      const closest = gs.enemySystem.getClosestPlayer(enemy, players);
      if (closest && closest.dist <= enemy.attackRange && enemy.attackCooldown <= 0) {
        const attack = gs.enemySystem.tryAttack(enemy, closest.player);
        if (attack) attacks.push(attack);
      }
    }

    // Process attacks
    for (const attack of attacks) {
      if (attack.bossAbility) {
        this.handleBossAbility(room, gs, attack);
        continue;
      }
      const player = room.players.get(attack.playerId);
      if (player && player.alive) {
        player.health -= attack.damage;
        this.io.to(room.code).emit('playerDamaged', {
          playerId: player.id, damage: attack.damage, health: player.health,
          attackerType: attack.enemyType, attackerId: attack.enemyId
        });
        if (player.health <= 0) {
          player.alive = false;
          player.health = 0;
          gs.aiDirector.recordDeath(player.id, player.position, attack.enemyType);
          this.io.to(room.code).emit('playerDied', {
            playerId: player.id, killedBy: attack.enemyType
          });
        }
      }
    }

    // Update mimics
    const mimicEvents = gs.mimicSystem.update(room, gs.map, deltaTime);
    for (const event of mimicEvents) {
      if (event.type === 'mimic_chat') {
        this.io.to(room.code).emit('chatMessage', {
          senderId: event.mimicId,
          senderName: event.senderName,
          message: event.message,
          isMimic: false // don't reveal!
        });
      } else if (event.type === 'mimic_reveal') {
        this.io.to(room.code).emit('mimicRevealed', {
          mimicId: event.mimicId,
          position: event.position,
          originalName: event.originalName
        });
      } else if (event.type === 'mimic_attack') {
        const target = room.players.get(event.targetId);
        if (target && target.alive) {
          target.health -= event.damage;
          this.io.to(room.code).emit('playerDamaged', {
            playerId: target.id, damage: event.damage, health: target.health,
            attackerType: 'mimic', attackerId: event.mimicId
          });
          if (target.health <= 0) {
            target.alive = false;
            gs.aiDirector.recordDeath(target.id, target.position, 'mimic');
            this.io.to(room.code).emit('playerDied', { playerId: target.id, killedBy: 'mimic' });
          }
        }
      }
    }

    // Horror events
    const horrorEvents = gs.aiDirector.generateHorrorEvent(players, gs.level, deltaTime);
    if (horrorEvents) {
      for (const event of horrorEvents) {
        if (event.targetPlayer === 'all') {
          this.io.to(room.code).emit('horrorEvent', event);
        } else if (event.targetPlayer === 'random') {
          const randPlayer = players[Math.floor(Math.random() * players.length)];
          if (randPlayer) {
            event.targetPlayer = randPlayer.id;
            this.io.to(room.code).emit('horrorEvent', event);
          }
        } else {
          this.io.to(room.code).emit('horrorEvent', event);
        }
      }
    }

    // Boss dialogue
    if (gs.bossActive && gs.timer % 15 < deltaTime) {
      const boss = gs.enemies.find(e => e.type === 'boss' && e.alive);
      if (boss) {
        const dialogue = gs.aiDirector.getBossDialogue(players, boss.bossPhase);
        this.io.to(room.code).emit('bossDialogue', { message: dialogue, phase: boss.bossPhase });
      }
    }

    // Check level exit
    for (const player of players) {
      const dx = player.position.x - gs.map.exitPoint.x;
      const dz = player.position.z - gs.map.exitPoint.z;
      if (Math.sqrt(dx * dx + dz * dz) < 3) {
        // Check if all enemies are dead or enough are dead
        const aliveEnemies = gs.enemies.filter(e => e.alive).length;
        const totalEnemies = gs.enemies.length;
        if (aliveEnemies <= totalEnemies * 0.3 || gs.level <= 2) {
          this.completeLevel(room, gs);
          break;
        }
      }
    }

    // Check game over
    const alivePlayers = Array.from(room.players.values()).filter(p => p.alive);
    if (alivePlayers.length === 0) {
      this.gameOver(room, gs, false);
      return;
    }

    // Send game state update
    this.io.to(room.code).emit('gameState', {
      players: Array.from(room.players.values()).map(p => ({
        id: p.id, position: p.position, rotation: p.rotation,
        health: p.health, alive: p.alive, stamina: p.stamina
      })),
      enemies: gs.enemies.filter(e => e.alive).map(e => this.serializeEnemy(e)),
      mimics: gs.mimicSystem.getActiveMimics().map(m => ({
        id: m.id, position: m.position, rotation: m.rotation,
        revealed: m.revealed, color: m.revealed ? '#880000' : m.color,
        name: m.mimickingName, alive: m.alive
      })),
      items: gs.items.filter(item => !item.collected),
      timer: gs.timer,
      level: gs.level
    });
  }

  handleBossAbility(room, gs, ability) {
    const players = Array.from(room.players.values()).filter(p => p.alive);
    if (ability.phase === 1) {
      this.io.to(room.code).emit('horrorEvent', { type: 'screen_glitch', duration: 2, targetPlayer: 'all' });
    } else if (ability.phase === 2) {
      // Spawn extra enemies
      const extraEnemy = gs.enemySystem.createEnemy('shadow', ability.position, gs.level);
      gs.enemies.push(extraEnemy);
      this.io.to(room.code).emit('enemySpawned', this.serializeEnemy(extraEnemy));
    } else if (ability.phase === 3) {
      // Reversed controls + lights out
      this.io.to(room.code).emit('horrorEvent', { type: 'reversed_controls', duration: 5, targetPlayer: 'all' });
      this.io.to(room.code).emit('horrorEvent', { type: 'lights_out', duration: 3, targetPlayer: 'all' });
    }
  }

  completeLevel(room, gs) {
    if (gs.levelComplete) return;
    gs.levelComplete = true;

    if (gs.level >= 10) {
      this.gameOver(room, gs, true);
      return;
    }

    this.io.to(room.code).emit('levelComplete', {
      level: gs.level,
      nextLevel: gs.level + 1,
      stats: this.getLevelStats(room, gs)
    });

    // Load next level after delay
    setTimeout(() => {
      if (gs.running) {
        this.loadLevel(room, gs, gs.level + 1);
      }
    }, 5000);
  }

  gameOver(room, gs, victory) {
    gs.running = false;
    if (gs.tickInterval) clearInterval(gs.tickInterval);

    this.io.to(room.code).emit('gameOver', {
      victory,
      level: gs.level,
      stats: this.getLevelStats(room, gs),
      aiAnalysis: this.getAIAnalysis(gs)
    });

    room.state = 'lobby';
    this.games.delete(room.code);
  }

  getLevelStats(room, gs) {
    const stats = [];
    for (const [id, player] of room.players) {
      const profile = gs.aiDirector.playerProfiles.get(id);
      stats.push({
        id, name: player.name,
        health: player.health,
        alive: player.alive,
        style: profile?.primaryStyle || 'unknown',
        deaths: profile?.deaths || 0
      });
    }
    return stats;
  }

  getAIAnalysis(gs) {
    const analyses = [];
    for (const [, profile] of gs.aiDirector.playerProfiles) {
      analyses.push({
        name: profile.name,
        style: profile.primaryStyle,
        fearTrigger: profile.fearTrigger,
        screamCount: profile.screamCount,
        deaths: profile.deaths
      });
    }
    return analyses;
  }

  handlePlayerInput(playerId, room, input) {
    const player = room.players.get(playerId);
    if (!player || !player.alive) return;

    if (input.position) {
      // Validate movement (anti-cheat basic)
      const dx = input.position.x - player.position.x;
      const dz = input.position.z - player.position.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < 2) { // max distance per tick
        player.position = input.position;
      }
    }
    if (input.rotation) {
      player.rotation = input.rotation;
    }
    if (input.voiceMetrics) {
      player.voiceMetrics = input.voiceMetrics;
      const gs = room.gameState;
      if (gs) {
        gs.aiDirector.updateVoiceStress(playerId, input.voiceMetrics.stressLevel || 0);
      }
    }
  }

  handlePlayerAttack(playerId, room) {
    const gs = room.gameState;
    if (!gs) return;
    const player = room.players.get(playerId);
    if (!player || !player.alive) return;

    const attackRange = 3;
    const damage = 20;

    // Check enemies
    for (const enemy of gs.enemies) {
      if (!enemy.alive) continue;
      const dx = enemy.position.x - player.position.x;
      const dz = enemy.position.z - player.position.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist <= attackRange) {
        const result = gs.enemySystem.damageEnemy(enemy.id, damage);
        if (result) {
          this.io.to(room.code).emit('enemyDamaged', {
            enemyId: enemy.id, damage, health: result.killed ? 0 : result.health, killed: result.killed
          });
          const profile = gs.aiDirector.playerProfiles.get(playerId);
          if (profile) {
            profile.damageDealt += damage;
            if (result.killed) profile.enemiesKilled++;
          }
        }
        break;
      }
    }

    // Check mimics
    for (const mimic of gs.mimicSystem.getActiveMimics()) {
      const dx = mimic.position.x - player.position.x;
      const dz = mimic.position.z - player.position.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist <= attackRange) {
        const killed = gs.mimicSystem.damageMimic(mimic.id, damage);
        if (!mimic.revealed) {
          mimic.revealed = true;
          this.io.to(room.code).emit('mimicRevealed', { mimicId: mimic.id, position: mimic.position });
        }
        this.io.to(room.code).emit('enemyDamaged', {
          enemyId: mimic.id, damage, health: mimic.health, killed
        });
        break;
      }
    }
  }

  handleItemPickup(playerId, room, itemId) {
    const gs = room.gameState;
    if (!gs) return;
    const player = room.players.get(playerId);
    if (!player || !player.alive) return;

    const item = gs.items.find(i => i.id === itemId && !i.collected);
    if (!item) return;

    const dx = item.position.x - player.position.x;
    const dz = item.position.z - player.position.z;
    if (Math.sqrt(dx * dx + dz * dz) > 4) return;

    item.collected = true;

    switch (item.type) {
      case 'healthkit':
        player.health = Math.min(100, player.health + 30);
        break;
      case 'battery':
        player.stamina = Math.min(100, player.stamina + 50);
        break;
      case 'flare':
        player.inventory.push('flare');
        break;
      case 'key':
        player.inventory.push('key');
        break;
      case 'ammo':
        player.inventory.push('ammo');
        break;
    }

    this.io.to(room.code).emit('itemCollected', {
      itemId, playerId, type: item.type,
      playerHealth: player.health, playerStamina: player.stamina
    });
  }

  serializeEnemy(enemy) {
    return {
      id: enemy.id,
      type: enemy.type,
      position: enemy.position,
      rotation: enemy.rotation,
      health: enemy.health,
      maxHealth: enemy.maxHealth,
      state: enemy.state,
      color: enemy.color,
      scale: enemy.scale,
      visible: enemy.visible,
      alive: enemy.alive
    };
  }

  stopGame(roomCode) {
    const gs = this.games.get(roomCode);
    if (gs) {
      gs.running = false;
      if (gs.tickInterval) clearInterval(gs.tickInterval);
      this.games.delete(roomCode);
    }
  }
}

module.exports = GameEngine;
