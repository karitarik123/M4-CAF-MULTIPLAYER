const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' }, transports: ['websocket', 'polling'] });
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));
const players = new Map();
let driverId = null;
let train = { x: 0, y: 0, z: 0, heading: 0, speed: 0, doorsOpen: false, doorAnim: 0 };

io.on('connection', socket => {
  const isDriver = driverId === null;
  if (isDriver) driverId = socket.id;
  const passengerNumber = [...players.values()].filter(p => p.role === 'passenger').length + 1;
  const player = {
    id: socket.id,
    name: isDriver ? 'Makinist' : `Yolcu ${passengerNumber}`,
    role: isDriver ? 'driver' : 'passenger',
    x: 0, y: 2.55, z: train.z - 12, heading: 0,
    seated: false, walking: false, step: 0,
    style: Math.floor(Math.random() * 8)
  };
  players.set(socket.id, player);
  socket.emit('world:init', { selfId: socket.id, players: [...players.values()], train, driverId });
  socket.broadcast.emit('player:joined', player);

  socket.on('player:update', data => {
    const p = players.get(socket.id);
    if (!p || p.role !== 'passenger' || !data || typeof data !== 'object') return;
    for (const k of ['x','y','z','heading','step']) {
      if (Number.isFinite(data[k])) p[k] = Math.max(-100000, Math.min(100000, data[k]));
    }
    for (const k of ['seated','walking']) if (typeof data[k] === 'boolean') p[k] = data[k];
    if (Number.isInteger(data.style)) p.style = Math.max(0, Math.min(7, data.style));
    socket.broadcast.volatile.emit('player:updated', p);
  });

  socket.on('train:update', data => {
    if (socket.id !== driverId || !data || typeof data !== 'object') return;
    for (const k of ['x','y','z','heading','speed','doorAnim']) {
      if (Number.isFinite(data[k])) train[k] = data[k];
    }
    if (typeof data.doorsOpen === 'boolean') train.doorsOpen = data.doorsOpen;
    train.doorAnim = Math.max(0, Math.min(1, train.doorAnim));
    socket.broadcast.volatile.emit('train:updated', train);
  });

  socket.on('disconnect', () => {
    players.delete(socket.id);
    if (driverId === socket.id) {
      driverId = [...players.keys()][0] || null;
      if (driverId) {
        const p = players.get(driverId);
        p.role = 'driver'; p.name = 'Makinist';
      }
      io.emit('driver:changed', { driverId });
    }
    io.emit('player:left', socket.id);
  });
});

server.listen(PORT, '0.0.0.0', () => console.log(`M4 multiplayer: http://localhost:${PORT}`));
