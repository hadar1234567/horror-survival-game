const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const RoomManager = require('./rooms');
const GameEngine = require('./gameEngine');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
  pingTimeout: 60000,
  pingInterval: 25000
});

app.use(express.static(path.join(__dirname, '..', 'public')));

const roomManager = new RoomManager();
const gameEngine = new GameEngine(io);

io.on('connection', (socket) => {
  console.log(`Player connected: ${socket.id}`);

  // Create room
  socket.on('createRoom', (data, callback) => {
    const { playerName } = data;
    const room = roomManager.createRoom(socket.id, playerName);
    socket.join(room.code);
    console.log(`Room ${room.code} created by ${playerName}`);
    callback({ success: true, room: roomManager.serializeRoom(room) });
  });

  // Join room
  socket.on('joinRoom', (data, callback) => {
    const { code, playerName } = data;
    const result = roomManager.joinRoom(code.toUpperCase(), socket.id, playerName);
    if (result.error) {
      callback({ success: false, error: result.error });
      return;
    }
    socket.join(code.toUpperCase());
    const room = result.room;
    io.to(room.code).emit('playerJoined', roomManager.serializeRoom(room));
    console.log(`${playerName} joined room ${room.code}`);
    callback({ success: true, room: roomManager.serializeRoom(room) });
  });

  // Toggle ready
  socket.on('toggleReady', (callback) => {
    const room = roomManager.getRoomByPlayer(socket.id);
    if (!room) return;
    const player = room.players.get(socket.id);
    if (!player) return;
    player.ready = !player.ready;
    io.to(room.code).emit('playerUpdated', roomManager.serializeRoom(room));
    if (typeof callback === 'function') callback({ ready: player.ready });
  });

  // Start game
  socket.on('startGame', () => {
    const room = roomManager.getRoomByPlayer(socket.id);
    if (!room || room.hostId !== socket.id) return;
    if (!roomManager.allPlayersReady(room.code)) {
      socket.emit('error', { message: 'Not all players are ready' });
      return;
    }
    console.log(`Game starting in room ${room.code}`);
    gameEngine.startGame(room);
  });

  // Player input (position, rotation, voice)
  socket.on('playerInput', (input) => {
    const room = roomManager.getRoomByPlayer(socket.id);
    if (!room || room.state !== 'playing') return;
    gameEngine.handlePlayerInput(socket.id, room, input);
  });

  // Player attack
  socket.on('playerAttack', () => {
    const room = roomManager.getRoomByPlayer(socket.id);
    if (!room || room.state !== 'playing') return;
    gameEngine.handlePlayerAttack(socket.id, room);
  });

  // Item pickup
  socket.on('pickupItem', (data) => {
    const room = roomManager.getRoomByPlayer(socket.id);
    if (!room || room.state !== 'playing') return;
    gameEngine.handleItemPickup(socket.id, room, data.itemId);
  });

  // Chat message
  socket.on('chatMessage', (data) => {
    const room = roomManager.getRoomByPlayer(socket.id);
    if (!room) return;
    const player = room.players.get(socket.id);
    if (!player) return;
    io.to(room.code).emit('chatMessage', {
      senderId: socket.id,
      senderName: player.name,
      message: data.message
    });
    // Record for AI
    if (room.gameState) {
      room.gameState.aiDirector.recordQuote(socket.id, data.message);
    }
  });

  // Voice metrics
  socket.on('voiceMetrics', (metrics) => {
    const room = roomManager.getRoomByPlayer(socket.id);
    if (!room || room.state !== 'playing') return;
    const player = room.players.get(socket.id);
    if (player) {
      player.voiceMetrics = metrics;
    }
  });

  // WebRTC signaling
  socket.on('rtcOffer', (data) => {
    socket.to(data.target).emit('rtcOffer', { offer: data.offer, from: socket.id });
  });
  socket.on('rtcAnswer', (data) => {
    socket.to(data.target).emit('rtcAnswer', { answer: data.answer, from: socket.id });
  });
  socket.on('rtcIceCandidate', (data) => {
    socket.to(data.target).emit('rtcIceCandidate', { candidate: data.candidate, from: socket.id });
  });

  // Use item
  socket.on('useItem', (data) => {
    const room = roomManager.getRoomByPlayer(socket.id);
    if (!room || room.state !== 'playing') return;
    const player = room.players.get(socket.id);
    if (!player || !player.alive) return;

    const itemIndex = player.inventory.indexOf(data.type);
    if (itemIndex === -1) return;
    player.inventory.splice(itemIndex, 1);

    if (data.type === 'flare') {
      io.to(room.code).emit('flareUsed', { playerId: socket.id, position: player.position });
    }
  });

  // Return to lobby
  socket.on('returnToLobby', () => {
    const room = roomManager.getRoomByPlayer(socket.id);
    if (!room) return;
    gameEngine.stopGame(room.code);
    room.state = 'lobby';
    for (const [, player] of room.players) {
      player.ready = false;
    }
    io.to(room.code).emit('returnedToLobby', roomManager.serializeRoom(room));
  });

  // Disconnect
  socket.on('disconnect', () => {
    console.log(`Player disconnected: ${socket.id}`);
    const room = roomManager.leaveRoom(socket.id);
    if (room) {
      io.to(room.code).emit('playerLeft', {
        playerId: socket.id,
        room: roomManager.serializeRoom(room)
      });
      // If game is running and not enough players, end
      if (room.state === 'playing') {
        const alivePlayers = Array.from(room.players.values()).filter(p => p.alive);
        if (alivePlayers.length === 0) {
          gameEngine.stopGame(room.code);
          room.state = 'lobby';
        }
      }
    }
  });
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, '0.0.0.0', () => {
  console.log(`
  =======================================
   HORROR SURVIVAL - Server Running
   Port: ${PORT}
  =======================================
  `);
});
