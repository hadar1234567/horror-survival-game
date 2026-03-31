class NetworkManager {
  constructor() {
    this.socket = null;
    this.connected = false;
    this.playerId = null;
    this.roomCode = null;
    this.callbacks = {};
  }

  connect() {
    this.socket = io({ transports: ['websocket', 'polling'] });

    this.socket.on('connect', () => {
      this.connected = true;
      this.playerId = this.socket.id;
      console.log('Connected:', this.playerId);
    });

    this.socket.on('disconnect', () => {
      this.connected = false;
      console.log('Disconnected');
    });

    return this.socket;
  }

  createRoom(playerName, callback) {
    this.socket.emit('createRoom', { playerName }, (response) => {
      if (response.success) {
        this.roomCode = response.room.code;
      }
      callback(response);
    });
  }

  joinRoom(code, playerName, callback) {
    this.socket.emit('joinRoom', { code: code.toUpperCase(), playerName }, (response) => {
      if (response.success) {
        this.roomCode = response.room.code;
      }
      callback(response);
    });
  }

  toggleReady(callback) {
    this.socket.emit('toggleReady', callback);
  }

  startGame() {
    this.socket.emit('startGame');
  }

  sendInput(input) {
    this.socket.emit('playerInput', input);
  }

  sendAttack() {
    this.socket.emit('playerAttack');
  }

  pickupItem(itemId) {
    this.socket.emit('pickupItem', { itemId });
  }

  sendChat(message) {
    this.socket.emit('chatMessage', { message });
  }

  sendVoiceMetrics(metrics) {
    this.socket.emit('voiceMetrics', metrics);
  }

  useItem(type) {
    this.socket.emit('useItem', { type });
  }

  returnToLobby() {
    this.socket.emit('returnToLobby');
  }

  on(event, callback) {
    this.socket.on(event, callback);
  }
}

window.networkManager = new NetworkManager();
