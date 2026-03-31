const { v4: uuidv4 } = require('uuid');

class RoomManager {
  constructor() {
    this.rooms = new Map();
    this.playerRooms = new Map();
  }

  generateCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return this.rooms.has(code) ? this.generateCode() : code;
  }

  createRoom(hostId, hostName) {
    const code = this.generateCode();
    const room = {
      code,
      hostId,
      players: new Map(),
      state: 'lobby',
      level: 1,
      maxPlayers: 4,
      gameState: null,
      aiData: new Map(),
      createdAt: Date.now()
    };
    room.players.set(hostId, {
      id: hostId,
      name: hostName,
      ready: false,
      color: this.getPlayerColor(0),
      health: 100,
      stamina: 100,
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0 },
      inventory: [],
      alive: true,
      voiceMetrics: { volume: 0, isScreaming: false, isWhispering: false, stressLevel: 0 },
      behaviorProfile: { style: 'unknown', movementPattern: 'unknown', totalDistance: 0, idleTime: 0, campTime: 0 }
    });
    this.rooms.set(code, room);
    this.playerRooms.set(hostId, code);
    return room;
  }

  joinRoom(code, playerId, playerName) {
    const room = this.rooms.get(code);
    if (!room) return { error: 'Room not found' };
    if (room.state !== 'lobby') return { error: 'Game already in progress' };
    if (room.players.size >= room.maxPlayers) return { error: 'Room is full' };

    const playerIndex = room.players.size;
    room.players.set(playerId, {
      id: playerId,
      name: playerName,
      ready: false,
      color: this.getPlayerColor(playerIndex),
      health: 100,
      stamina: 100,
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0 },
      inventory: [],
      alive: true,
      voiceMetrics: { volume: 0, isScreaming: false, isWhispering: false, stressLevel: 0 },
      behaviorProfile: { style: 'unknown', movementPattern: 'unknown', totalDistance: 0, idleTime: 0, campTime: 0 }
    });
    this.playerRooms.set(playerId, code);
    return { room };
  }

  leaveRoom(playerId) {
    const code = this.playerRooms.get(playerId);
    if (!code) return null;
    const room = this.rooms.get(code);
    if (!room) return null;

    room.players.delete(playerId);
    this.playerRooms.delete(playerId);

    if (room.players.size === 0) {
      this.rooms.delete(code);
      return null;
    }

    if (room.hostId === playerId) {
      room.hostId = room.players.keys().next().value;
    }
    return room;
  }

  getRoom(code) {
    return this.rooms.get(code);
  }

  getRoomByPlayer(playerId) {
    const code = this.playerRooms.get(playerId);
    return code ? this.rooms.get(code) : null;
  }

  getPlayerColor(index) {
    const colors = ['#00ff88', '#ff4488', '#44aaff', '#ffaa00'];
    return colors[index % colors.length];
  }

  setPlayerReady(playerId, ready) {
    const room = this.getRoomByPlayer(playerId);
    if (!room) return null;
    const player = room.players.get(playerId);
    if (player) player.ready = ready;
    return room;
  }

  allPlayersReady(code) {
    const room = this.rooms.get(code);
    if (!room || room.players.size < 1) return false;
    for (const [, player] of room.players) {
      if (!player.ready) return false;
    }
    return true;
  }

  serializeRoom(room) {
    return {
      code: room.code,
      hostId: room.hostId,
      state: room.state,
      level: room.level,
      players: Array.from(room.players.values()).map(p => ({
        id: p.id,
        name: p.name,
        ready: p.ready,
        color: p.color,
        health: p.health,
        alive: p.alive
      }))
    };
  }
}

module.exports = RoomManager;
