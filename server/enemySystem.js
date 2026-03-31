class EnemySystem {
  constructor() {
    this.enemies = new Map();
    this.nextId = 0;
  }

  createEnemiesForLevel(level, spawnPoints, aiDirector, playerProfiles) {
    this.enemies.clear();
    const types = this.getEnemyTypesForLevel(level, aiDirector, playerProfiles);

    for (let i = 0; i < spawnPoints.length; i++) {
      const sp = spawnPoints[i];
      const type = types[i % types.length];
      const enemy = this.createEnemy(type, sp, level);
      this.enemies.set(enemy.id, enemy);
    }
    return Array.from(this.enemies.values());
  }

  getEnemyTypesForLevel(level, aiDirector, playerProfiles) {
    const baseTypes = {
      1: ['stalker', 'stalker', 'wanderer'],
      2: ['stalker', 'stalker', 'wanderer', 'wanderer', 'lurker'],
      3: ['stalker', 'lurker', 'lurker', 'screamer', 'wanderer', 'wanderer'],
      4: ['stalker', 'lurker', 'screamer', 'screamer', 'shadow', 'wanderer', 'lurker', 'lurker'],
      5: ['lurker', 'screamer', 'shadow', 'mimic', 'stalker', 'stalker', 'screamer', 'wanderer'],
      6: ['screamer', 'shadow', 'mimic', 'mimic', 'lurker', 'stalker', 'shadow', 'screamer', 'lurker', 'wanderer'],
      7: ['shadow', 'mimic', 'screamer', 'stalker', 'lurker', 'shadow', 'screamer', 'mimic', 'stalker', 'lurker', 'screamer', 'shadow'],
      8: ['shadow', 'mimic', 'screamer', 'stalker', 'lurker', 'shadow', 'mimic', 'screamer', 'stalker', 'lurker', 'shadow', 'mimic', 'screamer', 'stalker', 'lurker'],
      9: ['mirror', 'mirror', 'mirror', 'mirror', 'shadow', 'mimic', 'screamer', 'stalker', 'lurker', 'shadow'],
      10: ['boss', 'shadow', 'shadow', 'mimic', 'mimic', 'screamer', 'screamer', 'stalker', 'stalker', 'lurker', 'lurker', 'shadow', 'mimic', 'screamer', 'stalker', 'lurker', 'shadow', 'mimic', 'screamer', 'stalker']
    };

    let types = baseTypes[level] || baseTypes[10];

    // AI Director adaptation: modify enemy types based on player profiles
    if (aiDirector && playerProfiles) {
      types = this.adaptEnemyTypes(types, playerProfiles);
    }
    return types;
  }

  adaptEnemyTypes(types, playerProfiles) {
    const adapted = [...types];
    for (const [, profile] of Object.entries(playerProfiles)) {
      if (profile.style === 'camper') {
        adapted.push('stalker', 'stalker'); // force movement
      } else if (profile.style === 'runner') {
        adapted.push('lurker', 'lurker'); // ambush
      } else if (profile.style === 'loud') {
        adapted.push('screamer', 'screamer'); // punish noise
      }
    }
    return adapted;
  }

  createEnemy(type, spawnPoint, level) {
    const id = `enemy_${this.nextId++}`;
    const configs = {
      wanderer: { health: 30, speed: 1.5, damage: 8, detectRange: 8, attackRange: 1.8, color: '#555555', scale: 0.9 },
      stalker: { health: 50, speed: 2.5, damage: 15, detectRange: 15, attackRange: 2, color: '#440000', scale: 1.0 },
      lurker: { health: 40, speed: 3.5, damage: 20, detectRange: 10, attackRange: 2.5, color: '#002244', scale: 0.8 },
      screamer: { health: 35, speed: 2.0, damage: 10, detectRange: 30, attackRange: 1.5, color: '#442200', scale: 1.1 },
      shadow: { health: 60, speed: 3.0, damage: 25, detectRange: 20, attackRange: 2, color: '#110011', scale: 1.2 },
      mimic: { health: 70, speed: 2.0, damage: 20, detectRange: 25, attackRange: 2, color: '#00ff88', scale: 1.0 },
      mirror: { health: 80, speed: 2.5, damage: 25, detectRange: 30, attackRange: 2, color: '#ffffff', scale: 1.0 },
      boss: { health: 500, speed: 2.0, damage: 35, detectRange: 50, attackRange: 3, color: '#ff0000', scale: 2.0 }
    };

    const cfg = configs[type] || configs.stalker;
    const levelMult = 1 + (level - 1) * 0.1;

    return {
      id,
      type,
      position: { x: spawnPoint.x, y: 0, z: spawnPoint.z },
      rotation: Math.random() * Math.PI * 2,
      velocity: { x: 0, z: 0 },
      health: Math.floor(cfg.health * levelMult),
      maxHealth: Math.floor(cfg.health * levelMult),
      speed: cfg.speed * levelMult,
      damage: Math.floor(cfg.damage * levelMult),
      detectRange: cfg.detectRange,
      attackRange: cfg.attackRange,
      color: cfg.color,
      scale: cfg.scale,
      state: 'idle',
      target: null,
      path: [],
      pathIndex: 0,
      attackCooldown: 0,
      stateTimer: 0,
      alertLevel: 0,
      lastKnownPlayerPos: null,
      patrolTarget: null,
      alive: true,
      visible: type !== 'shadow',
      soundAlertPos: null,
      // Mimic-specific
      mimicTarget: null,
      mimicRevealed: false,
      // Boss-specific
      bossPhase: 1,
      bossAbilityCooldown: 0
    };
  }

  update(enemies, players, map, deltaTime, aiDirector) {
    for (const enemy of enemies) {
      if (!enemy.alive) continue;

      enemy.attackCooldown = Math.max(0, enemy.attackCooldown - deltaTime);
      enemy.stateTimer += deltaTime;

      switch (enemy.type) {
        case 'wanderer': this.updateWanderer(enemy, players, map, deltaTime); break;
        case 'stalker': this.updateStalker(enemy, players, map, deltaTime); break;
        case 'lurker': this.updateLurker(enemy, players, map, deltaTime); break;
        case 'screamer': this.updateScreamer(enemy, players, map, deltaTime); break;
        case 'shadow': this.updateShadow(enemy, players, map, deltaTime); break;
        case 'mimic': this.updateMimic(enemy, players, map, deltaTime); break;
        case 'mirror': this.updateMirror(enemy, players, map, deltaTime); break;
        case 'boss': this.updateBoss(enemy, players, map, deltaTime, aiDirector); break;
      }
    }
  }

  getClosestPlayer(enemy, players) {
    let closest = null;
    let minDist = Infinity;
    for (const player of players) {
      if (!player.alive) continue;
      const dx = player.position.x - enemy.position.x;
      const dz = player.position.z - enemy.position.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < minDist) {
        minDist = dist;
        closest = { player, dist };
      }
    }
    return closest;
  }

  getLoudestPlayer(enemy, players) {
    let loudest = null;
    let maxVol = 0;
    for (const player of players) {
      if (!player.alive) continue;
      const vol = player.voiceMetrics?.volume || 0;
      if (vol > maxVol) {
        const dx = player.position.x - enemy.position.x;
        const dz = player.position.z - enemy.position.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (dist < enemy.detectRange * 2) {
          maxVol = vol;
          loudest = { player, dist, volume: vol };
        }
      }
    }
    return loudest;
  }

  moveToward(enemy, targetX, targetZ, deltaTime, map) {
    const dx = targetX - enemy.position.x;
    const dz = targetZ - enemy.position.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist < 0.1) return;

    const speed = enemy.speed * deltaTime;
    const nx = (dx / dist) * speed;
    const nz = (dz / dist) * speed;

    const newX = enemy.position.x + nx;
    const newZ = enemy.position.z + nz;

    // Simple collision check
    const gridX = Math.floor(newX / map.tileSize);
    const gridZ = Math.floor(newZ / map.tileSize);
    if (gridX >= 0 && gridX < map.width && gridZ >= 0 && gridZ < map.height && map.navGrid[gridZ][gridX] === 0) {
      enemy.position.x = newX;
      enemy.position.z = newZ;
    }

    enemy.rotation = Math.atan2(dx, dz);
  }

  tryAttack(enemy, player) {
    if (enemy.attackCooldown > 0) return null;
    const dx = player.position.x - enemy.position.x;
    const dz = player.position.z - enemy.position.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist <= enemy.attackRange) {
      enemy.attackCooldown = 1.0;
      return { playerId: player.id, damage: enemy.damage, enemyId: enemy.id, enemyType: enemy.type };
    }
    return null;
  }

  updateWanderer(enemy, players, map, dt) {
    const closest = this.getClosestPlayer(enemy, players);
    if (closest && closest.dist < enemy.detectRange) {
      enemy.state = 'chase';
      this.moveToward(enemy, closest.player.position.x, closest.player.position.z, dt, map);
      return this.tryAttack(enemy, closest.player);
    } else {
      enemy.state = 'wander';
      if (!enemy.patrolTarget || enemy.stateTimer > 5) {
        enemy.patrolTarget = {
          x: enemy.position.x + (Math.random() - 0.5) * 20,
          z: enemy.position.z + (Math.random() - 0.5) * 20
        };
        enemy.stateTimer = 0;
      }
      this.moveToward(enemy, enemy.patrolTarget.x, enemy.patrolTarget.z, dt, map);
    }
    return null;
  }

  updateStalker(enemy, players, map, dt) {
    const closest = this.getClosestPlayer(enemy, players);
    if (!closest) return null;

    if (closest.dist < enemy.detectRange) {
      enemy.state = 'chase';
      enemy.alertLevel = Math.min(1, enemy.alertLevel + dt * 0.5);
      const speed = enemy.speed * (0.5 + enemy.alertLevel * 0.5);
      const origSpeed = enemy.speed;
      enemy.speed = speed;
      this.moveToward(enemy, closest.player.position.x, closest.player.position.z, dt, map);
      enemy.speed = origSpeed;
      return this.tryAttack(enemy, closest.player);
    } else {
      enemy.state = 'patrol';
      enemy.alertLevel = Math.max(0, enemy.alertLevel - dt * 0.2);
      if (enemy.lastKnownPlayerPos) {
        this.moveToward(enemy, enemy.lastKnownPlayerPos.x, enemy.lastKnownPlayerPos.z, dt, map);
        const dx = enemy.lastKnownPlayerPos.x - enemy.position.x;
        const dz = enemy.lastKnownPlayerPos.z - enemy.position.z;
        if (Math.sqrt(dx * dx + dz * dz) < 2) enemy.lastKnownPlayerPos = null;
      }
    }
    if (closest.dist < enemy.detectRange) enemy.lastKnownPlayerPos = { ...closest.player.position };
    return null;
  }

  updateLurker(enemy, players, map, dt) {
    const closest = this.getClosestPlayer(enemy, players);
    if (!closest) return null;

    if (closest.dist < enemy.attackRange * 1.5) {
      enemy.state = 'ambush';
      enemy.visible = true;
      const origSpeed = enemy.speed;
      enemy.speed *= 1.5;
      this.moveToward(enemy, closest.player.position.x, closest.player.position.z, dt, map);
      enemy.speed = origSpeed;
      return this.tryAttack(enemy, closest.player);
    } else if (closest.dist < enemy.detectRange) {
      enemy.state = 'stalk';
      enemy.visible = closest.dist < 6;
      // Move to ambush position ahead of player
      const px = closest.player.position.x + Math.sin(closest.player.rotation?.y || 0) * 8;
      const pz = closest.player.position.z + Math.cos(closest.player.rotation?.y || 0) * 8;
      this.moveToward(enemy, px, pz, dt, map);
    } else {
      enemy.state = 'hide';
      enemy.visible = false;
    }
    return null;
  }

  updateScreamer(enemy, players, map, dt) {
    // Attracted by sound
    const loudest = this.getLoudestPlayer(enemy, players);
    const closest = this.getClosestPlayer(enemy, players);

    const target = loudest || closest;
    if (!target) return null;

    if (target.dist < enemy.attackRange) {
      enemy.state = 'attack';
      return this.tryAttack(enemy, target.player);
    } else if (target.dist < enemy.detectRange) {
      enemy.state = 'hunt';
      const speedMult = loudest ? 1.5 : 1.0;
      const origSpeed = enemy.speed;
      enemy.speed *= speedMult;
      this.moveToward(enemy, target.player.position.x, target.player.position.z, dt, map);
      enemy.speed = origSpeed;
    } else {
      enemy.state = 'listen';
    }
    return null;
  }

  updateShadow(enemy, players, map, dt) {
    const closest = this.getClosestPlayer(enemy, players);
    if (!closest) return null;

    // Invisible until very close
    enemy.visible = closest.dist < 4;

    if (closest.dist < enemy.attackRange) {
      enemy.state = 'strike';
      enemy.visible = true;
      return this.tryAttack(enemy, closest.player);
    } else if (closest.dist < enemy.detectRange) {
      enemy.state = 'phase';
      this.moveToward(enemy, closest.player.position.x, closest.player.position.z, dt, map);
    }
    return null;
  }

  updateMimic(enemy, players, map, dt) {
    if (!enemy.mimicTarget) {
      const closest = this.getClosestPlayer(enemy, players);
      if (closest) enemy.mimicTarget = closest.player.id;
    }

    const closest = this.getClosestPlayer(enemy, players);
    if (!closest) return null;

    if (!enemy.mimicRevealed) {
      enemy.state = 'disguise';
      enemy.visible = true;
      // Follow at a distance, pretending to be a player
      if (closest.dist > 5) {
        this.moveToward(enemy, closest.player.position.x, closest.player.position.z, dt, map);
      }
      // Reveal when close enough
      if (closest.dist < 3 && enemy.stateTimer > 10) {
        enemy.mimicRevealed = true;
        enemy.stateTimer = 0;
      }
    } else {
      enemy.state = 'attack';
      enemy.color = '#880000';
      const origSpeed = enemy.speed;
      enemy.speed *= 1.3;
      this.moveToward(enemy, closest.player.position.x, closest.player.position.z, dt, map);
      enemy.speed = origSpeed;
      return this.tryAttack(enemy, closest.player);
    }
    return null;
  }

  updateMirror(enemy, players, map, dt) {
    // Copies the closest player's movement pattern
    const closest = this.getClosestPlayer(enemy, players);
    if (!closest) return null;

    enemy.color = closest.player.color;
    enemy.state = 'mirror';

    if (closest.dist < enemy.attackRange) {
      return this.tryAttack(enemy, closest.player);
    } else {
      this.moveToward(enemy, closest.player.position.x, closest.player.position.z, dt, map);
    }
    return null;
  }

  updateBoss(enemy, players, map, dt, aiDirector) {
    const closest = this.getClosestPlayer(enemy, players);
    if (!closest) return null;

    const healthPercent = enemy.health / enemy.maxHealth;
    if (healthPercent < 0.3) enemy.bossPhase = 3;
    else if (healthPercent < 0.6) enemy.bossPhase = 2;

    enemy.speed = 2.0 + enemy.bossPhase * 0.5;
    enemy.damage = 35 + enemy.bossPhase * 10;

    if (closest.dist < enemy.attackRange) {
      enemy.state = 'boss_attack';
      return this.tryAttack(enemy, closest.player);
    } else {
      enemy.state = 'boss_chase';
      this.moveToward(enemy, closest.player.position.x, closest.player.position.z, dt, map);
    }

    // Boss ability
    enemy.bossAbilityCooldown -= dt;
    if (enemy.bossAbilityCooldown <= 0) {
      enemy.bossAbilityCooldown = 5 - enemy.bossPhase;
      return { bossAbility: true, phase: enemy.bossPhase, position: { ...enemy.position } };
    }
    return null;
  }

  damageEnemy(enemyId, damage) {
    const enemy = this.enemies.get(enemyId);
    if (!enemy || !enemy.alive) return null;
    enemy.health -= damage;
    if (enemy.health <= 0) {
      enemy.alive = false;
      enemy.state = 'dead';
      return { killed: true, enemyId, type: enemy.type };
    }
    return { killed: false, enemyId, health: enemy.health };
  }
}

module.exports = EnemySystem;
