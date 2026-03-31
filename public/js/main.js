class Game {
  constructor() {
    this.state = 'lobby';
    this.room = null;
    this.myId = null;
    this.isHost = false;
    this.currentItems = [];
    this.currentPlayers = [];
    this.currentMimics = [];
    this.mapData = null;
    this.animFrame = null;
    this.lastTime = 0;
    this.voiceMetricsInterval = null;
    this.inputInterval = null;
  }

  init() {
    networkManager.connect();
    this.setupLobbyUI();
    this.setupNetworkHandlers();
  }

  showError(msg, target = 'errorMsg') {
    const el = document.getElementById(target);
    if (el) {
      el.textContent = msg;
      clearTimeout(el._timer);
      el._timer = setTimeout(() => { el.textContent = ''; }, 4000);
    }
  }

  // ===== LOBBY =====
  setupLobbyUI() {
    const btnCreate = document.getElementById('btnCreate');
    const btnJoin = document.getElementById('btnJoin');
    const btnReady = document.getElementById('btnReady');
    const btnStart = document.getElementById('btnStart');
    const btnCopy = document.getElementById('btnCopy');
    const btnReturnLobby = document.getElementById('btnReturnLobby');

    btnCreate.addEventListener('click', () => {
      const name = document.getElementById('playerName').value.trim();
      if (!name) { this.showError('Please enter your name'); return; }
      btnCreate.disabled = true;
      btnCreate.textContent = 'CREATING...';
      networkManager.createRoom(name, (res) => {
        btnCreate.disabled = false;
        btnCreate.textContent = 'CREATE ROOM';
        if (res.success) {
          this.room = res.room;
          this.myId = networkManager.playerId;
          this.isHost = true;
          this.showRoomPanel();
        } else {
          this.showError(res.error || 'Failed to create room');
        }
      });
    });

    btnJoin.addEventListener('click', () => {
      const name = document.getElementById('playerName').value.trim();
      const code = document.getElementById('roomCode').value.trim().toUpperCase();
      if (!name) { this.showError('Please enter your name'); return; }
      if (!code) { this.showError('Please enter a room code'); return; }
      btnJoin.disabled = true;
      btnJoin.textContent = 'JOINING...';
      networkManager.joinRoom(code, name, (res) => {
        btnJoin.disabled = false;
        btnJoin.textContent = 'JOIN ROOM';
        if (res.success) {
          this.room = res.room;
          this.myId = networkManager.playerId;
          this.isHost = false;
          this.showRoomPanel();
        } else {
          this.showError(res.error || 'Failed to join room');
        }
      });
    });

    btnReady.addEventListener('click', () => {
      networkManager.toggleReady((res) => {
        if (res?.ready) {
          btnReady.textContent = 'CANCEL READY';
          btnReady.className = 'btn btn-secondary';
        } else {
          btnReady.textContent = 'READY UP';
          btnReady.className = 'btn btn-primary';
        }
      });
      if (!voiceSystem.enabled) {
        voiceSystem.init(networkManager.socket).then(ok => {
          document.getElementById('voiceStatus').textContent = ok ? 'Voice chat: Active' : 'Voice chat: No mic detected';
        });
        audioSystem.init();
      }
    });

    btnStart.addEventListener('click', () => {
      networkManager.startGame();
    });

    btnCopy.addEventListener('click', () => {
      const code = this.room?.code || '';
      navigator.clipboard?.writeText(code).then(() => {
        btnCopy.textContent = '\u2713';
        setTimeout(() => { btnCopy.textContent = '\u{1F4CB}'; }, 1500);
      });
    });

    btnReturnLobby.addEventListener('click', () => {
      networkManager.returnToLobby();
    });

    // Enter key
    document.getElementById('playerName').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') btnCreate.click();
    });
    document.getElementById('roomCode').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') btnJoin.click();
    });
  }

  showRoomPanel() {
    document.getElementById('mainMenu').style.display = 'none';
    document.getElementById('roomPanel').style.display = 'block';
    document.getElementById('displayCode').textContent = this.room.code;
    this.updatePlayerList();
  }

  updatePlayerList() {
    if (!this.room) return;
    const list = document.getElementById('playerList');
    list.innerHTML = '';
    for (const player of this.room.players) {
      const entry = document.createElement('div');
      entry.className = 'player-entry';
      entry.innerHTML = `
        <span class="p-dot" style="background:${player.color}"></span>
        <span class="p-name">${player.name}</span>
        ${player.id === this.room.hostId ? '<span class="p-badge host">HOST</span>' : ''}
        <span class="p-badge ${player.ready ? 'ready' : 'waiting'}">${player.ready ? 'READY' : 'WAITING'}</span>
      `;
      list.appendChild(entry);
    }

    const btnStart = document.getElementById('btnStart');
    const allReady = this.room.players.every(p => p.ready);
    btnStart.style.display = (this.isHost && allReady && this.room.players.length >= 1) ? 'block' : 'none';
  }

  // ===== NETWORK HANDLERS =====
  setupNetworkHandlers() {
    const nm = networkManager;

    nm.on('playerJoined', (room) => {
      this.room = room;
      this.updatePlayerList();
      const newPlayers = room.players.filter(p => p.id !== this.myId);
      for (const p of newPlayers) {
        if (!voiceSystem.peers.has(p.id)) voiceSystem.connectToPeer(p.id);
      }
    });

    nm.on('playerUpdated', (room) => {
      this.room = room;
      this.updatePlayerList();
    });

    nm.on('playerLeft', (data) => {
      this.room = data.room;
      this.isHost = data.room.hostId === this.myId;
      this.updatePlayerList();
      voiceSystem.disconnectPeer(data.playerId);
    });

    nm.on('levelLoaded', async (data) => {
      await this.startLevel(data);
    });

    nm.on('gameState', (data) => {
      this.handleGameState(data);
    });

    nm.on('playerDamaged', (data) => {
      if (data.playerId === this.myId) {
        playerController.health = data.health;
        hud.updateHealth(data.health);
        hud.showDamageOverlay();
        audioSystem.playDamage();
      }
    });

    nm.on('playerDied', (data) => {
      if (data.playerId === this.myId) {
        playerController.alive = false;
        document.getElementById('deathScreen').style.display = 'flex';
        audioSystem.playDeath();
      }
      hud.addChatMessage('', `${this.getPlayerName(data.playerId)} was killed by ${data.killedBy}`, 'system');
    });

    nm.on('enemyDamaged', (data) => {
      clientEnemyManager.damageEnemy(data.enemyId, data.damage, data.killed);
      if (data.killed) audioSystem.playHit();
    });

    nm.on('enemySpawned', () => { audioSystem.playEnemyAlert(); });

    nm.on('itemCollected', (data) => {
      this.currentItems = this.currentItems.filter(i => i.id !== data.itemId);
      if (data.playerId === this.myId) {
        playerController.health = data.playerHealth;
        playerController.stamina = data.playerStamina;
        hud.updateHealth(data.playerHealth);
        hud.updateStamina(data.playerStamina);
        audioSystem.playPickup();
      }
    });

    nm.on('chatMessage', (data) => {
      hud.addChatMessage(data.senderName, data.message, data.isMimic ? 'mimic' : 'normal');
    });

    nm.on('horrorEvent', (event) => {
      if (event.targetPlayer === 'all' || event.targetPlayer === this.myId) {
        horrorEffects.handleEvent(event);
      }
    });

    nm.on('bossDialogue', (data) => {
      horrorEffects.showBossDialogue(data.message, data.phase);
      audioSystem.playBossMusic();
    });

    nm.on('mimicRevealed', (data) => {
      horrorEffects.showMimicReveal(data.originalName, data.position);
    });

    nm.on('flareUsed', (data) => { this.spawnFlareLight(data.position); });

    nm.on('levelComplete', (data) => {
      levelManager.showLevelComplete(data.level, data.stats);
      audioSystem.stopAmbient();
      horrorEffects.stopAmbientHorror();
    });

    nm.on('gameOver', (data) => {
      this.stopGameLoop();
      this.switchScreen('gameOver');
      levelManager.showGameOver(data.victory, data.level, data.stats, data.aiAnalysis);
      audioSystem.stopAmbient();
      horrorEffects.stopAmbientHorror();
    });

    nm.on('returnedToLobby', (room) => {
      this.stopGameLoop();
      this.room = room;
      this.state = 'lobby';
      this.switchScreen('lobby');
      document.getElementById('mainMenu').style.display = 'none';
      document.getElementById('roomPanel').style.display = 'block';
      document.getElementById('gameOver').style.display = 'none';
      document.getElementById('deathScreen').style.display = 'none';
      this.updatePlayerList();
      audioSystem.stopAmbient();
      horrorEffects.stopAmbientHorror();
      const btnReady = document.getElementById('btnReady');
      btnReady.textContent = 'READY UP';
      btnReady.className = 'btn btn-primary';
    });

    nm.on('error', (data) => {
      this.showError(data.message, 'errorMsg2');
    });
  }

  // ===== GAME =====
  async startLevel(data) {
    this.state = 'loading';
    this.switchScreen('loading');

    await levelManager.showLevelIntro(data.level);

    this.mapData = data.map;
    this.currentItems = data.items;
    this.currentPlayers = data.players;
    this.currentMimics = data.mimics || [];

    const canvas = document.getElementById('gameCanvas');
    if (!gameRenderer.scene) gameRenderer.init(canvas);
    gameRenderer.buildLevel(data.map);

    const myPlayer = data.players.find(p => p.id === this.myId);
    if (myPlayer) {
      playerController.position = { x: myPlayer.position.x, y: 1.7, z: myPlayer.position.z };
      playerController.health = myPlayer.health;
      playerController.alive = true;
      playerController.inventory = [];
    }
    playerController.init(data.map);

    clientEnemyManager.updateFromServer(data.enemies);

    hud.updateLevel(data.level, data.enemies.length);
    hud.updateHealth(playerController.health);
    hud.updateStamina(playerController.stamina);
    hud.updateInventory([]);

    this.state = 'playing';
    this.switchScreen('game');
    document.getElementById('deathScreen').style.display = 'none';

    audioSystem.startAmbient(data.map.theme);
    horrorEffects.startAmbientHorror(data.level);

    this.startGameLoop();

    this.inputInterval = setInterval(() => {
      if (this.state === 'playing' && playerController.alive) {
        networkManager.sendInput(playerController.getInputState());
      }
    }, 50);

    this.voiceMetricsInterval = setInterval(() => {
      if (voiceSystem.enabled) networkManager.sendVoiceMetrics(voiceSystem.getMetrics());
    }, 200);
  }

  handleGameState(data) {
    if (this.state !== 'playing') return;

    this.currentPlayers = data.players;
    gameRenderer.updatePlayers(data.players, this.myId);

    const me = data.players.find(p => p.id === this.myId);
    if (me) {
      playerController.health = me.health;
      playerController.stamina = me.stamina;
      playerController.alive = me.alive;
      if (!me.alive && document.getElementById('deathScreen').style.display === 'none') {
        document.getElementById('deathScreen').style.display = 'flex';
      }
    }

    clientEnemyManager.updateFromServer(data.enemies);
    this.currentMimics = data.mimics || [];
    this.currentItems = data.items;

    const aliveEnemies = data.enemies.filter(e => e.alive).length;
    hud.updateLevel(data.level, aliveEnemies);
  }

  startGameLoop() {
    this.lastTime = performance.now();
    const loop = (time) => {
      if (this.state !== 'playing') return;

      const deltaTime = Math.min((time - this.lastTime) / 1000, 0.1);
      this.lastTime = time;

      playerController.update(deltaTime, gameRenderer.camera);
      clientEnemyManager.update(deltaTime);

      const enemies = clientEnemyManager.getVisibleEnemies();
      gameRenderer.updateEnemies(enemies);
      gameRenderer.updateItems(this.currentItems);

      hud.updateHealth(playerController.health);
      hud.updateStamina(playerController.stamina);
      hud.updateInventory(playerController.inventory);
      hud.updateMinimap(this.mapData, playerController.position, this.currentPlayers, enemies, this.currentMimics);

      if (voiceSystem.enabled) {
        hud.updateVoiceIndicator(voiceSystem.getMetrics());
        const lvl = document.getElementById('voiceLevel');
        if (lvl) lvl.style.width = Math.min(100, voiceSystem.volume * 200) + '%';
      }

      gameRenderer.render();
      this.animFrame = requestAnimationFrame(loop);
    };
    this.animFrame = requestAnimationFrame(loop);
  }

  stopGameLoop() {
    if (this.animFrame) { cancelAnimationFrame(this.animFrame); this.animFrame = null; }
    if (this.inputInterval) { clearInterval(this.inputInterval); this.inputInterval = null; }
    if (this.voiceMetricsInterval) { clearInterval(this.voiceMetricsInterval); this.voiceMetricsInterval = null; }
    playerController.destroy();
  }

  spawnFlareLight(position) {
    if (!gameRenderer.scene) return;
    const light = new THREE.PointLight(0xff6600, 2, 20);
    light.position.set(position.x, 2, position.z);
    gameRenderer.scene.add(light);
    let intensity = 2;
    const fade = setInterval(() => {
      intensity -= 0.05;
      if (intensity <= 0) { gameRenderer.scene.remove(light); clearInterval(fade); }
      else light.intensity = intensity;
    }, 100);
  }

  switchScreen(name) {
    document.querySelectorAll('.screen').forEach(s => {
      s.classList.remove('active');
      if (s.id !== 'fakeCrash') s.style.display = 'none';
    });
    const target = document.getElementById(name);
    if (target) { target.style.display = 'flex'; target.classList.add('active'); }
  }

  getPlayerName(playerId) {
    const player = this.currentPlayers?.find(p => p.id === playerId);
    return player?.name || 'Unknown';
  }
}

window.game = new Game();
window.addEventListener('DOMContentLoaded', () => { window.game.init(); });
