class MapGenerator {
  constructor() {
    this.tileSize = 4;
  }

  generate(level, playerCount) {
    const config = this.getLevelConfig(level);
    const width = config.width;
    const height = config.height;
    const grid = Array.from({ length: height }, () => Array(width).fill(1));

    // BSP dungeon generation
    const rooms = this.bspGenerate(grid, width, height, config);

    // Connect rooms with corridors
    this.connectRooms(grid, rooms);

    // Place special tiles
    const spawnPoints = this.placeSpawnPoints(grid, rooms, playerCount);
    const exitPoint = this.placeExit(grid, rooms, spawnPoints);
    const itemLocations = this.placeItems(grid, rooms, config);
    const enemySpawnPoints = this.placeEnemySpawns(grid, rooms, config);

    // Add environmental details
    this.addDetails(grid, config);

    return {
      grid,
      width,
      height,
      tileSize: this.tileSize,
      spawnPoints,
      exitPoint,
      itemLocations,
      enemySpawnPoints,
      theme: config.theme,
      ambientLight: config.ambientLight,
      fogDensity: config.fogDensity,
      navGrid: this.buildNavGrid(grid)
    };
  }

  getLevelConfig(level) {
    const configs = {
      1: { width: 30, height: 30, minRooms: 5, maxRooms: 8, theme: 'facility', ambientLight: 0.15, fogDensity: 0.03, enemyCount: 3, itemCount: 6 },
      2: { width: 35, height: 35, minRooms: 6, maxRooms: 10, theme: 'facility', ambientLight: 0.12, fogDensity: 0.04, enemyCount: 5, itemCount: 5 },
      3: { width: 40, height: 40, minRooms: 7, maxRooms: 12, theme: 'mines', ambientLight: 0.08, fogDensity: 0.06, enemyCount: 6, itemCount: 5 },
      4: { width: 40, height: 40, minRooms: 8, maxRooms: 12, theme: 'mines', ambientLight: 0.05, fogDensity: 0.08, enemyCount: 8, itemCount: 4 },
      5: { width: 45, height: 45, minRooms: 8, maxRooms: 14, theme: 'hospital', ambientLight: 0.1, fogDensity: 0.05, enemyCount: 8, itemCount: 5 },
      6: { width: 45, height: 45, minRooms: 9, maxRooms: 14, theme: 'hospital', ambientLight: 0.07, fogDensity: 0.07, enemyCount: 10, itemCount: 4 },
      7: { width: 50, height: 50, minRooms: 10, maxRooms: 16, theme: 'hive', ambientLight: 0.04, fogDensity: 0.09, enemyCount: 12, itemCount: 4 },
      8: { width: 50, height: 50, minRooms: 10, maxRooms: 16, theme: 'hive', ambientLight: 0.03, fogDensity: 0.1, enemyCount: 15, itemCount: 3 },
      9: { width: 45, height: 45, minRooms: 8, maxRooms: 12, theme: 'mirror', ambientLight: 0.06, fogDensity: 0.08, enemyCount: 10, itemCount: 4 },
      10: { width: 40, height: 40, minRooms: 6, maxRooms: 8, theme: 'void', ambientLight: 0.02, fogDensity: 0.12, enemyCount: 20, itemCount: 3 }
    };
    return configs[level] || configs[10];
  }

  bspGenerate(grid, width, height, config) {
    const rooms = [];
    const leaves = [{ x: 1, y: 1, w: width - 2, h: height - 2 }];
    const minSize = 5;

    // Split leaves
    for (let i = 0; i < 6; i++) {
      const newLeaves = [];
      for (const leaf of leaves) {
        if (leaf.w > minSize * 2 + 1 || leaf.h > minSize * 2 + 1) {
          const splitH = leaf.w > leaf.h ? false : (leaf.h > leaf.w ? true : Math.random() > 0.5);
          if (splitH && leaf.h > minSize * 2 + 1) {
            const split = minSize + Math.floor(Math.random() * (leaf.h - minSize * 2));
            newLeaves.push({ x: leaf.x, y: leaf.y, w: leaf.w, h: split });
            newLeaves.push({ x: leaf.x, y: leaf.y + split + 1, w: leaf.w, h: leaf.h - split - 1 });
          } else if (!splitH && leaf.w > minSize * 2 + 1) {
            const split = minSize + Math.floor(Math.random() * (leaf.w - minSize * 2));
            newLeaves.push({ x: leaf.x, y: leaf.y, w: split, h: leaf.h });
            newLeaves.push({ x: leaf.x + split + 1, y: leaf.y, w: leaf.w - split - 1, h: leaf.h });
          } else {
            newLeaves.push(leaf);
          }
        } else {
          newLeaves.push(leaf);
        }
      }
      leaves.length = 0;
      leaves.push(...newLeaves);
    }

    // Create rooms in leaves
    for (const leaf of leaves) {
      if (rooms.length >= config.maxRooms) break;
      const rw = Math.max(3, Math.floor(leaf.w * (0.5 + Math.random() * 0.4)));
      const rh = Math.max(3, Math.floor(leaf.h * (0.5 + Math.random() * 0.4)));
      const rx = leaf.x + Math.floor(Math.random() * (leaf.w - rw));
      const ry = leaf.y + Math.floor(Math.random() * (leaf.h - rh));

      if (rx + rw < width - 1 && ry + rh < height - 1) {
        const room = { x: rx, y: ry, w: rw, h: rh, cx: Math.floor(rx + rw / 2), cy: Math.floor(ry + rh / 2) };
        rooms.push(room);
        for (let y = ry; y < ry + rh; y++) {
          for (let x = rx; x < rx + rw; x++) {
            if (y >= 0 && y < height && x >= 0 && x < width) {
              grid[y][x] = 0;
            }
          }
        }
      }
    }

    if (rooms.length < config.minRooms) {
      for (let i = rooms.length; i < config.minRooms; i++) {
        const rw = 3 + Math.floor(Math.random() * 4);
        const rh = 3 + Math.floor(Math.random() * 4);
        const rx = 2 + Math.floor(Math.random() * (width - rw - 4));
        const ry = 2 + Math.floor(Math.random() * (height - rh - 4));
        const room = { x: rx, y: ry, w: rw, h: rh, cx: Math.floor(rx + rw / 2), cy: Math.floor(ry + rh / 2) };
        rooms.push(room);
        for (let y = ry; y < ry + rh; y++) {
          for (let x = rx; x < rx + rw; x++) {
            if (y >= 0 && y < height && x >= 0 && x < width) {
              grid[y][x] = 0;
            }
          }
        }
      }
    }
    return rooms;
  }

  connectRooms(grid, rooms) {
    for (let i = 0; i < rooms.length - 1; i++) {
      const a = rooms[i];
      const b = rooms[i + 1];
      let x = a.cx, y = a.cy;

      while (x !== b.cx) {
        if (y >= 0 && y < grid.length && x >= 0 && x < grid[0].length) grid[y][x] = 0;
        x += x < b.cx ? 1 : -1;
      }
      while (y !== b.cy) {
        if (y >= 0 && y < grid.length && x >= 0 && x < grid[0].length) grid[y][x] = 0;
        y += y < b.cy ? 1 : -1;
      }
    }
    // Connect last to first for loop
    if (rooms.length > 2) {
      const a = rooms[rooms.length - 1];
      const b = rooms[0];
      let x = a.cx, y = a.cy;
      while (x !== b.cx) {
        if (y >= 0 && y < grid.length && x >= 0 && x < grid[0].length) grid[y][x] = 0;
        x += x < b.cx ? 1 : -1;
      }
      while (y !== b.cy) {
        if (y >= 0 && y < grid.length && x >= 0 && x < grid[0].length) grid[y][x] = 0;
        y += y < b.cy ? 1 : -1;
      }
    }
  }

  placeSpawnPoints(grid, rooms, playerCount) {
    const spawns = [];
    const room = rooms[0];
    for (let i = 0; i < Math.min(playerCount, 4); i++) {
      spawns.push({
        x: (room.cx + (i % 2 === 0 ? -1 : 1)) * this.tileSize,
        y: 1,
        z: (room.cy + (i < 2 ? -1 : 1)) * this.tileSize
      });
    }
    return spawns;
  }

  placeExit(grid, rooms, spawnPoints) {
    const lastRoom = rooms[rooms.length - 1];
    grid[lastRoom.cy][lastRoom.cx] = 3; // exit tile
    return { x: lastRoom.cx * this.tileSize, y: 0, z: lastRoom.cy * this.tileSize };
  }

  placeItems(grid, rooms, config) {
    const items = [];
    const itemTypes = ['healthkit', 'battery', 'key', 'ammo', 'flare'];
    for (let i = 0; i < config.itemCount; i++) {
      const room = rooms[Math.floor(Math.random() * rooms.length)];
      const ix = room.x + Math.floor(Math.random() * room.w);
      const iy = room.y + Math.floor(Math.random() * room.h);
      items.push({
        id: `item_${i}`,
        type: itemTypes[Math.floor(Math.random() * itemTypes.length)],
        position: { x: ix * this.tileSize, y: 0.5, z: iy * this.tileSize },
        collected: false
      });
    }
    return items;
  }

  placeEnemySpawns(grid, rooms, config) {
    const spawns = [];
    for (let i = 0; i < config.enemyCount; i++) {
      const roomIdx = 1 + Math.floor(Math.random() * (rooms.length - 1)); // not in spawn room
      const room = rooms[Math.min(roomIdx, rooms.length - 1)];
      spawns.push({
        x: (room.x + Math.floor(Math.random() * room.w)) * this.tileSize,
        y: 0,
        z: (room.y + Math.floor(Math.random() * room.h)) * this.tileSize,
        roomIndex: roomIdx
      });
    }
    return spawns;
  }

  addDetails(grid, config) {
    // Add random pillars and decorations
    for (let y = 0; y < grid.length; y++) {
      for (let x = 0; x < grid[0].length; x++) {
        if (grid[y][x] === 0 && Math.random() < 0.02) {
          grid[y][x] = 2; // decoration/pillar
        }
      }
    }
  }

  buildNavGrid(grid) {
    return grid.map(row => row.map(cell => cell === 0 || cell === 3 ? 0 : 1));
  }
}

module.exports = MapGenerator;
