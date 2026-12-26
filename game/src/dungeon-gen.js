// Procedural multi-room dungeon generator with corridors, doors, torches, rugs, pillars, chests, and stairs

import { getBiomeForFloor } from './palettes.js';

export const TILE_SIZE = 48;

export const TILE = {
  VOID: 0,
  WALL: 1,
  FLOOR: 2,
  DOOR_CLOSED: 3,
  DOOR_OPEN: 4,
  STAIRS: 5,
};

function createGrid(width, height, fillValue) {
  const grid = new Array(height);
  for (let y = 0; y < height; y++) {
    grid[y] = new Array(width).fill(fillValue);
  }
  return grid;
}

function rectsOverlap(a, b, padding = 2) {
  return !(
    a.x + a.w + padding <= b.x ||
    b.x + b.w + padding <= a.x ||
    a.y + a.h + padding <= b.y ||
    b.y + b.h + padding <= a.y
  );
}

function carveRect(tiles, x, y, w, h, tileType = TILE.FLOOR) {
  for (let ty = y; ty < y + h; ty++) {
    for (let tx = x; tx < x + w; tx++) {
      if (ty > 1 && ty < tiles.length - 2 && tx > 1 && tx < tiles[0].length - 2) {
        tiles[ty][tx] = tileType;
      }
    }
  }
}

function carveCorridor(tiles, x1, y1, x2, y2, rng) {
  const horizontalFirst = rng.chance(0.5);
  const carveStep = (cx, cy) => {
    for (let dy = -1; dy <= 0; dy++) {
      for (let dx = -1; dx <= 0; dx++) {
        const tx = cx + dx;
        const ty = cy + dy;
        if (ty > 2 && ty < tiles.length - 3 && tx > 2 && tx < tiles[0].length - 3) {
          tiles[ty][tx] = TILE.FLOOR;
        }
      }
    }
  };

  let cx = x1;
  let cy = y1;
  if (horizontalFirst) {
    while (cx !== x2) {
      carveStep(cx, cy);
      cx += cx < x2 ? 1 : -1;
    }
    while (cy !== y2) {
      carveStep(cx, cy);
      cy += cy < y2 ? 1 : -1;
    }
  } else {
    while (cy !== y2) {
      carveStep(cx, cy);
      cy += cy < y2 ? 1 : -1;
    }
    while (cx !== x2) {
      carveStep(cx, cy);
      cx += cx < x2 ? 1 : -1;
    }
  }
  carveStep(x2, y2);
}

function buildSurroundingWalls(tiles, width, height) {
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      if (tiles[y][x] !== TILE.VOID) continue;
      let touchesFloor = false;
      for (let dy = -1; dy <= 1 && !touchesFloor; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (tiles[y + dy][x + dx] >= TILE.FLOOR) {
            touchesFloor = true;
            break;
          }
        }
      }
      if (touchesFloor) {
        tiles[y][x] = TILE.WALL;
      }
    }
  }
}

function placeRoomDoors(tiles, rooms, rng) {
  const doors = [];
  const used = new Set();

  for (const room of rooms) {
    if (room.role === 'start') continue;
    const candidates = [];
    // Check perimeter of room for narrow 1-2 tile throat openings
    for (let x = room.x; x < room.x + room.w; x++) {
      candidates.push({ x, y: room.y - 1, orient: 'h' });
      candidates.push({ x, y: room.y + room.h, orient: 'h' });
    }
    for (let y = room.y; y < room.y + room.h; y++) {
      candidates.push({ x: room.x - 1, y, orient: 'v' });
      candidates.push({ x: room.x + room.w, y, orient: 'v' });
    }

    for (const c of candidates) {
      const key = `${c.x},${c.y}`;
      if (used.has(key)) continue;
      if (tiles[c.y]?.[c.x] !== TILE.FLOOR) continue;

      if (c.orient === 'h') {
        const leftWall = tiles[c.y][c.x - 1] === TILE.WALL;
        const rightWall = tiles[c.y][c.x + 1] === TILE.WALL || tiles[c.y][c.x + 2] === TILE.WALL;
        if (leftWall && tiles[c.y][c.x + 1] === TILE.WALL) {
          if (rng.chance(0.65)) {
            tiles[c.y][c.x] = TILE.DOOR_CLOSED;
            used.add(key);
            doors.push({ tx: c.x, ty: c.y, width: 1, open: false });
          }
        } else if (leftWall && tiles[c.y][c.x + 1] === TILE.FLOOR && rightWall) {
          // 2-tile wide corridor throat: leave open archway or twin door posts; narrow to 1 door + 1 wall for crisp doors
          if (rng.chance(0.55)) {
            tiles[c.y][c.x + 1] = TILE.WALL;
            tiles[c.y][c.x] = TILE.DOOR_CLOSED;
            used.add(key);
            used.add(`${c.x + 1},${c.y}`);
            doors.push({ tx: c.x, ty: c.y, width: 1, open: false });
          }
        }
      } else {
        const topWall = tiles[c.y - 1]?.[c.x] === TILE.WALL;
        const botWall = tiles[c.y + 1]?.[c.x] === TILE.WALL || tiles[c.y + 2]?.[c.x] === TILE.WALL;
        if (topWall && tiles[c.y + 1]?.[c.x] === TILE.WALL) {
          if (rng.chance(0.65)) {
            tiles[c.y][c.x] = TILE.DOOR_CLOSED;
            used.add(key);
            doors.push({ tx: c.x, ty: c.y, width: 1, open: false });
          }
        } else if (topWall && tiles[c.y + 1]?.[c.x] === TILE.FLOOR && botWall) {
          if (rng.chance(0.55)) {
            tiles[c.y + 1][c.x] = TILE.WALL;
            tiles[c.y][c.x] = TILE.DOOR_CLOSED;
            used.add(key);
            used.add(`${c.x},${c.y + 1}`);
            doors.push({ tx: c.x, ty: c.y, width: 1, open: false });
          }
        }
      }
    }
  }
  return doors;
}

export function generateDungeonFloor(floorNumber, rng) {
  const isBossFloor = floorNumber % 3 === 0;
  const width = isBossFloor ? 52 : 58;
  const height = isBossFloor ? 40 : 44;
  const biome = getBiomeForFloor(floorNumber);
  const tiles = createGrid(width, height, TILE.VOID);
  const explored = createGrid(width, height, false);
  const visible = createGrid(width, height, false);

  const rooms = [];
  const torches = [];
  const rugs = [];
  const pillars = [];
  const chests = [];
  const decals = [];

  if (isBossFloor) {
    // Structured grand Sanctum layout: Entrance hall -> Antechamber -> Grand Boss Arena -> Reliquary Vault
    const startRoom = { id: 0, x: 6, y: 16, w: 9, h: 8, cx: 10, cy: 20, role: 'start' };
    const northWing = { id: 1, x: 17, y: 6, w: 10, h: 8, cx: 22, cy: 10, role: 'treasure' };
    const southWing = { id: 2, x: 17, y: 26, w: 10, h: 8, cx: 22, cy: 30, role: 'combat' };
    const bossRoom = { id: 3, x: 29, y: 10, w: 17, h: 20, cx: 37, cy: 20, role: 'boss' };
    rooms.push(startRoom, northWing, southWing, bossRoom);

    for (const r of rooms) {
      carveRect(tiles, r.x, r.y, r.w, r.h, TILE.FLOOR);
    }
    carveCorridor(tiles, startRoom.cx, startRoom.cy, bossRoom.x, bossRoom.cy, rng);
    carveCorridor(tiles, 21, 20, northWing.cx, northWing.cy, rng);
    carveCorridor(tiles, 21, 20, southWing.cx, southWing.cy, rng);
  } else {
    const targetRooms = 9 + Math.min(4, floorNumber);
    for (let attempt = 0; attempt < 160 && rooms.length < targetRooms; attempt++) {
      const w = rng.int(7, 12);
      const h = rng.int(6, 10);
      const x = rng.int(4, width - w - 5);
      const y = rng.int(4, height - h - 5);
      const candidate = {
        id: rooms.length,
        x,
        y,
        w,
        h,
        cx: Math.floor(x + w / 2),
        cy: Math.floor(y + h / 2),
        role: 'combat',
      };
      if (rooms.some((r) => rectsOverlap(r, candidate, 3))) continue;
      rooms.push(candidate);
      carveRect(tiles, x, y, w, h, TILE.FLOOR);
    }

    // Sort left-to-right for natural dungeon progression and extra loop corridors
    rooms.sort((a, b) => a.cx - b.cx);
    rooms.forEach((r, idx) => {
      r.id = idx;
    });
    rooms[0].role = 'start';
    rooms[rooms.length - 1].role = 'exit';
    if (rooms.length >= 4) {
      rooms[Math.floor(rooms.length / 2)].role = 'treasure';
    }

    for (let i = 1; i < rooms.length; i++) {
      // Connect to nearest earlier room
      let best = rooms[i - 1];
      let bestDist = Infinity;
      for (let j = 0; j < i; j++) {
        const d = Math.hypot(rooms[i].cx - rooms[j].cx, rooms[i].cy - rooms[j].cy);
        if (d < bestDist) {
          bestDist = d;
          best = rooms[j];
        }
      }
      carveCorridor(tiles, best.cx, best.cy, rooms[i].cx, rooms[i].cy, rng);
    }
    // Add 2 extra loops so exploration feels interconnected
    for (let extra = 0; extra < 2 && rooms.length >= 5; extra++) {
      const a = rooms[rng.int(0, rooms.length - 2)];
      const b = rooms[rng.int(1, rooms.length - 1)];
      if (a !== b) carveCorridor(tiles, a.cx, a.cy, b.cx, b.cy, rng);
    }
  }

  buildSurroundingWalls(tiles, width, height);
  const doors = placeRoomDoors(tiles, rooms, rng);

  // Place stairs in exit room or boss room alcove
  const exitRoom = isBossFloor
    ? rooms.find((r) => r.role === 'boss')
    : rooms[rooms.length - 1];
  const stairsTile = {
    tx: isBossFloor ? exitRoom.x + exitRoom.w - 3 : exitRoom.cx,
    ty: exitRoom.cy,
    locked: isBossFloor,
  };
  tiles[stairsTile.ty][stairsTile.tx] = TILE.STAIRS;

  // Decorate each room with rugs, braziers/torches, pillars, chests, and bone/stone decals
  const solidSet = new Set();
  const markSolid = (tx, ty) => solidSet.add(`${tx},${ty}`);
  markSolid(stairsTile.tx, stairsTile.ty);

  for (const room of rooms) {
    // Ornate center rug in most rooms
    if (room.w >= 7 && room.h >= 6 && (room.role !== 'combat' || rng.chance(0.68))) {
      const rw = Math.max(3, room.w - 4);
      const rh = Math.max(3, room.h - 4);
      rugs.push({
        x: (room.x + 2) * TILE_SIZE,
        y: (room.y + 2) * TILE_SIZE,
        w: rw * TILE_SIZE,
        h: rh * TILE_SIZE,
        style: room.role === 'boss' ? 'ritual' : 'royal',
      });
    }

    // Corner standing braziers / wall torches
    const torchCoords = [
      { tx: room.x + 1, ty: room.y + 1 },
      { tx: room.x + room.w - 2, ty: room.y + 1 },
      { tx: room.x + 1, ty: room.y + room.h - 2 },
      { tx: room.x + room.w - 2, ty: room.y + room.h - 2 },
    ];
    for (const tc of torchCoords) {
      if (room.role === 'boss' || room.role === 'start' || room.role === 'treasure' || rng.chance(0.75)) {
        if (!solidSet.has(`${tc.tx},${tc.ty}`)) {
          torches.push({
            x: (tc.tx + 0.5) * TILE_SIZE,
            y: (tc.ty + 0.5) * TILE_SIZE,
            tx: tc.tx,
            ty: tc.ty,
            radius: room.role === 'boss' ? 255 : 220,
            phase: rng.range(0, Math.PI * 2),
            kind: 'brazier',
          });
          markSolid(tc.tx, tc.ty);
        }
      }
    }

    // Extra grand braziers in boss arena
    if (room.role === 'boss') {
      const midBraziers = [
        { tx: room.x + 4, ty: room.cy - 4 },
        { tx: room.x + 4, ty: room.cy + 4 },
        { tx: room.x + room.w - 5, ty: room.cy - 4 },
        { tx: room.x + room.w - 5, ty: room.cy + 4 },
      ];
      for (const mb of midBraziers) {
        torches.push({
          x: (mb.tx + 0.5) * TILE_SIZE,
          y: (mb.ty + 0.5) * TILE_SIZE,
          tx: mb.tx,
          ty: mb.ty,
          radius: 265,
          phase: rng.range(0, Math.PI * 2),
          kind: 'brazier',
        });
        markSolid(mb.tx, mb.ty);
      }
    }

    // Architectural stone pillars in large rooms
    if (room.w >= 10 && room.h >= 8 && room.role !== 'boss') {
      const pCoords = [
        { tx: room.x + 2, ty: room.y + 2 },
        { tx: room.x + room.w - 3, ty: room.y + 2 },
        { tx: room.x + 2, ty: room.y + room.h - 3 },
        { tx: room.x + room.w - 3, ty: room.y + room.h - 3 },
      ];
      for (const pc of pCoords) {
        if (!solidSet.has(`${pc.tx},${pc.ty}`) && tiles[pc.ty][pc.tx] === TILE.FLOOR) {
          pillars.push({
            tx: pc.tx,
            ty: pc.ty,
            x: (pc.tx + 0.5) * TILE_SIZE,
            y: (pc.ty + 0.5) * TILE_SIZE,
          });
          markSolid(pc.tx, pc.ty);
        }
      }
    }

    // Treasure chests
    if (room.role === 'treasure' || (room.role === 'combat' && rng.chance(0.36))) {
      const ctx = room.role === 'treasure' ? room.cx : room.x + rng.int(2, room.w - 3);
      const cty = room.role === 'treasure' ? room.cy : room.y + rng.int(2, room.h - 3);
      if (!solidSet.has(`${ctx},${cty}`) && tiles[cty][ctx] === TILE.FLOOR) {
        chests.push({
          id: chests.length + 1,
          tx: ctx,
          ty: cty,
          x: (ctx + 0.5) * TILE_SIZE,
          y: (cty + 0.5) * TILE_SIZE,
          opened: false,
          tier: room.role === 'treasure' ? 'gilded' : 'iron',
        });
        markSolid(ctx, cty);
      }
    }

    // Floor bone piles & iron grates (non-blocking visual props)
    const decalCount = rng.int(2, 5);
    for (let d = 0; d < decalCount; d++) {
      const dtx = room.x + rng.int(1, room.w - 2);
      const dty = room.y + rng.int(1, room.h - 2);
      if (tiles[dty][dtx] === TILE.FLOOR) {
        decals.push({
          x: (dtx + rng.range(0.25, 0.75)) * TILE_SIZE,
          y: (dty + rng.range(0.25, 0.75)) * TILE_SIZE,
          kind: rng.pick(['bones', 'skull', 'grate', 'cracks']),
          rot: rng.range(0, Math.PI * 2),
        });
      }
    }
  }

  return {
    floorNumber,
    isBossFloor,
    biome,
    width,
    height,
    tiles,
    explored,
    visible,
    rooms,
    doors,
    torches,
    rugs,
    pillars,
    chests,
    decals,
    stairs: stairsTile,
    solidProps: solidSet,
    spawn: {
      x: (rooms[0].cx + 0.5) * TILE_SIZE,
      y: (rooms[0].cy + 0.5) * TILE_SIZE,
    },
  };
}

export function isTileWalkable(dungeon, tx, ty) {
  if (ty < 0 || ty >= dungeon.height || tx < 0 || tx >= dungeon.width) return false;
  const t = dungeon.tiles[ty][tx];
  if (t === TILE.VOID || t === TILE.WALL || t === TILE.DOOR_CLOSED) return false;
  for (const p of dungeon.pillars) {
    if (p.tx === tx && p.ty === ty) return false;
  }
  return true;
}

export function resolveCircleWorldCollision(dungeon, x, y, radius, destructibles = []) {
  let nx = x;
  let ny = y;
  const minTx = Math.floor((nx - radius) / TILE_SIZE) - 1;
  const maxTx = Math.floor((nx + radius) / TILE_SIZE) + 1;
  const minTy = Math.floor((ny - radius) / TILE_SIZE) - 1;
  const maxTy = Math.floor((ny + radius) / TILE_SIZE) + 1;

  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (isTileWalkable(dungeon, tx, ty)) continue;
      const rx = tx * TILE_SIZE;
      const ry = ty * TILE_SIZE;
      const closestX = Math.max(rx, Math.min(nx, rx + TILE_SIZE));
      const closestY = Math.max(ry, Math.min(ny, ry + TILE_SIZE));
      const dx = nx - closestX;
      const dy = ny - closestY;
      const distSq = dx * dx + dy * dy;
      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq) || 0.001;
        const overlap = radius - dist;
        nx += (dx / dist) * overlap;
        ny += (dy / dist) * overlap;
      }
    }
  }

  // Collide softly against intact barrels/crates and braziers
  for (const prop of destructibles) {
    if (prop.broken) continue;
    const dx = nx - prop.x;
    const dy = ny - prop.y;
    const minDist = radius + prop.radius;
    const dSq = dx * dx + dy * dy;
    if (dSq < minDist * minDist) {
      const d = Math.sqrt(dSq) || 0.001;
      const push = minDist - d;
      nx += (dx / d) * push;
      ny += (dy / d) * push;
    }
  }

  return { x: nx, y: ny };
}

export function hasLineOfSight(dungeon, x1, y1, x2, y2) {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const steps = Math.max(2, Math.ceil(dist / 20));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = x1 + (x2 - x1) * t;
    const py = y1 + (y2 - y1) * t;
    const tx = Math.floor(px / TILE_SIZE);
    const ty = Math.floor(py / TILE_SIZE);
    if (ty < 0 || ty >= dungeon.height || tx < 0 || tx >= dungeon.width) return false;
    const tile = dungeon.tiles[ty][tx];
    if (tile === TILE.WALL || tile === TILE.VOID || tile === TILE.DOOR_CLOSED) {
      return false;
    }
  }
  return true;
}

export function updateFogOfWar(dungeon, px, py, radiusTiles = 8.5) {
  for (let y = 0; y < dungeon.height; y++) {
    dungeon.visible[y].fill(false);
  }
  const ptx = Math.floor(px / TILE_SIZE);
  const pty = Math.floor(py / TILE_SIZE);
  const rCeil = Math.ceil(radiusTiles);

  for (let dy = -rCeil; dy <= rCeil; dy++) {
    for (let dx = -rCeil; dx <= rCeil; dx++) {
      const tx = ptx + dx;
      const ty = pty + dy;
      if (ty < 0 || ty >= dungeon.height || tx < 0 || tx >= dungeon.width) continue;
      if (dx * dx + dy * dy > radiusTiles * radiusTiles) continue;
      const wx = (tx + 0.5) * TILE_SIZE;
      const wy = (ty + 0.5) * TILE_SIZE;
      // Allow seeing boundary walls of visible floor tiles
      if (hasLineOfSight(dungeon, px, py, wx, wy) || Math.hypot(dx, dy) <= 2.2) {
        dungeon.visible[ty][tx] = true;
        dungeon.explored[ty][tx] = true;
        // Reveal adjacent wall faces too
        for (let wyOff = -1; wyOff <= 1; wyOff++) {
          for (let wxOff = -1; wxOff <= 1; wxOff++) {
            const ntx = tx + wxOff;
            const nty = ty + wyOff;
            if (nty >= 0 && nty < dungeon.height && ntx >= 0 && ntx < dungeon.width) {
              if (dungeon.tiles[nty][ntx] === TILE.WALL || dungeon.tiles[nty][ntx] === TILE.DOOR_CLOSED) {
                dungeon.visible[nty][ntx] = true;
                dungeon.explored[nty][ntx] = true;
              }
            }
          }
        }
      }
    }
  }
}
