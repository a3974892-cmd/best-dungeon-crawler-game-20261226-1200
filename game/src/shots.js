// Deterministic staged gameplay scenes for ?shot=cover|combat|loot|boss&seed=1

import { TILE_SIZE, TILE, updateFogOfWar } from './dungeon-gen.js';
import { createMonster, createBossMonster } from './entities.js';
import { createFloorDrop, createGearItem, computePlayerStats } from './items.js';
import { performPlayerSlash, spawnParticles, spawnFloatingText } from './combat.js';

function revealDungeonForMinimap(dungeon, playerX, playerY) {
  // Pre-explore multiple rooms so the minimap looks genuinely played and informative
  for (let y = 0; y < dungeon.height; y++) {
    for (let x = 0; x < dungeon.width; x++) {
      if (dungeon.tiles[y][x] !== TILE.VOID) {
        dungeon.explored[y][x] = true;
      }
    }
  }
  updateFogOfWar(dungeon, playerX, playerY, 11.5);
}

function carveStageRoom(dungeon, cx, cy, halfW = 6, halfH = 4) {
  for (let ty = cy - halfH - 1; ty <= cy + halfH + 1; ty++) {
    for (let tx = cx - halfW - 1; tx <= cx + halfW + 1; tx++) {
      if (ty <= 1 || ty >= dungeon.height - 2 || tx <= 1 || tx >= dungeon.width - 2) continue;
      const isBorder =
        ty === cy - halfH - 1 ||
        ty === cy + halfH + 1 ||
        tx === cx - halfW - 1 ||
        tx === cx + halfW + 1;
      if (isBorder) {
        if (dungeon.tiles[ty][tx] === TILE.VOID) {
          dungeon.tiles[ty][tx] = TILE.WALL;
        }
      } else {
        dungeon.tiles[ty][tx] = TILE.FLOOR;
      }
    }
  }
  dungeon.pillars = dungeon.pillars.filter(
    (p) => Math.abs(p.tx - cx) > halfW || Math.abs(p.ty - cy) > halfH
  );
  dungeon.solidProps.clear();
}

export function stageShotScene(state, shotName) {
  const { rng } = state;
  state.mode = 'playing';
  state.time = 2.4;

  if (shotName === 'cover') {
    // Shot 1 (COVER): Rich torchlit sanctuary hall, player center among 6 varied monsters, glowing epic/legendary loot, gilded chest, torches, explored minimap
    state.loadFloor(1);
    const { dungeon, player } = state;
    const room = dungeon.rooms[Math.min(1, dungeon.rooms.length - 1)];
    const cx = room.cx;
    const cy = room.cy;
    carveStageRoom(dungeon, cx, cy, 6, 4);

    player.level = 3;
    player.xp = 145;
    player.xpToNext = 190;
    player.gold = 285;
    player.score = 1840;
    player.kills = 19;
    player.equipment.weapon = createGearItem(rng, 2, 'weapon', 'epic');
    player.equipment.weapon.name = 'Duskforged Sunblade';
    player.equipment.armor = createGearItem(rng, 2, 'armor', 'rare');
    computePlayerStats(player);
    player.hp = Math.round(player.maxHp * 0.86);
    player.stamina = 88;

    player.x = (cx + 0.5) * TILE_SIZE;
    player.y = (cy + 0.5) * TILE_SIZE;
    player.aimAngle = -0.32;

    // Place 4 corner braziers around the hall
    dungeon.torches = [
      { x: (cx - 4.2) * TILE_SIZE, y: (cy - 2.6) * TILE_SIZE, tx: cx - 4, ty: cy - 3, radius: 265, phase: 0.4, kind: 'brazier' },
      { x: (cx + 5.2) * TILE_SIZE, y: (cy - 2.6) * TILE_SIZE, tx: cx + 5, ty: cy - 3, radius: 265, phase: 1.7, kind: 'brazier' },
      { x: (cx - 4.2) * TILE_SIZE, y: (cy + 3.4) * TILE_SIZE, tx: cx - 4, ty: cy + 3, radius: 265, phase: 2.8, kind: 'brazier' },
      { x: (cx + 5.2) * TILE_SIZE, y: (cy + 3.4) * TILE_SIZE, tx: cx + 5, ty: cy + 3, radius: 265, phase: 4.1, kind: 'brazier' },
    ];

    // Ornate crimson rug in center
    dungeon.rugs = [
      {
        x: (cx - 3) * TILE_SIZE,
        y: (cy - 1.8) * TILE_SIZE,
        w: 7 * TILE_SIZE,
        h: 4.6 * TILE_SIZE,
        style: 'royal',
      },
    ];

    // Gilded chest & stairs visible nearby
    dungeon.chests = [
      {
        id: 1,
        tx: cx - 2,
        ty: cy - 2,
        x: (cx - 1.5) * TILE_SIZE,
        y: (cy - 1.6) * TILE_SIZE,
        opened: false,
        tier: 'gilded',
      },
    ];
    dungeon.stairs.tx = cx + 4;
    dungeon.stairs.ty = cy - 2;
    dungeon.stairs.locked = false;
    dungeon.tiles[dungeon.stairs.ty][dungeon.stairs.tx] = TILE.STAIRS;

    // 6 varied monsters surrounding the lantern-bearer
    state.monsters = [
      createMonster('brute', (cx + 2.8) * TILE_SIZE, (cy - 0.6) * TILE_SIZE, 2, rng),
      createMonster('stalker', (cx + 2.1) * TILE_SIZE, (cy + 1.9) * TILE_SIZE, 2, rng),
      createMonster('skitterer', (cx - 2.4) * TILE_SIZE, (cy + 1.5) * TILE_SIZE, 2, rng),
      createMonster('weaver', (cx - 3.2) * TILE_SIZE, (cy - 0.8) * TILE_SIZE, 2, rng),
      createMonster('wraith', (cx + 0.6) * TILE_SIZE, (cy - 2.3) * TILE_SIZE, 2, rng),
      createMonster('skitterer', (cx + 3.6) * TILE_SIZE, (cy + 1.2) * TILE_SIZE, 2, rng),
    ];
    state.monsters[0].hp = Math.round(state.monsters[0].maxHp * 0.74);
    state.monsters[1].hp = Math.round(state.monsters[1].maxHp * 0.62);

    // Glowing floor drops with labels
    const legWeapon = createGearItem(rng, 2, 'weapon', 'legendary');
    legWeapon.name = 'Sunforged Halberd';
    const epicRing = createGearItem(rng, 2, 'ring', 'epic');
    epicRing.name = 'Bloodmoon Signet';

    state.drops = [
      createFloorDrop(rng, (cx - 1.2) * TILE_SIZE, (cy + 1.9) * TILE_SIZE, 'gear', 2, {
        item: legWeapon,
      }),
      createFloorDrop(rng, (cx + 1.5) * TILE_SIZE, (cy - 1.3) * TILE_SIZE, 'gear', 2, {
        item: epicRing,
      }),
      createFloorDrop(rng, (cx - 2.6) * TILE_SIZE, (cy + 0.2) * TILE_SIZE, 'potion', 2, {
        subtype: 'heal',
      }),
      createFloorDrop(rng, (cx + 0.3) * TILE_SIZE, (cy + 2.3) * TILE_SIZE, 'gold', 2, {
        amount: 85,
      }),
    ];

    // Step simulation briefly and trigger a crisp sword arc + particles so the cover feels alive
    for (let i = 0; i < 6; i++) state.stepSimulation(1 / 60);
    performPlayerSlash(state);
    state.stepSimulation(0.04);

    state.camera.x = player.x;
    state.camera.y = player.y;
    state.camera.shake = 0;
    revealDungeonForMinimap(dungeon, player.x, player.y);
    return;
  }

  if (shotName === 'combat') {
    // Shot 2 (COMBAT): Mid-sword-swing arc with particles + critical damage numbers, monsters closing in, health partly depleted, Drowned Cisterns palette
    state.loadFloor(2);
    const { dungeon, player } = state;
    const room = dungeon.rooms[Math.min(2, dungeon.rooms.length - 1)];
    const cx = room.cx;
    const cy = room.cy;
    carveStageRoom(dungeon, cx, cy, 6, 4);

    player.level = 4;
    player.xp = 210;
    player.xpToNext = 260;
    player.gold = 410;
    player.score = 3120;
    player.kills = 34;
    player.furyTimer = 7.4;
    player.equipment.weapon = createGearItem(rng, 2, 'weapon', 'legendary');
    player.equipment.weapon.name = 'Archon Reaver Axe';
    computePlayerStats(player);
    player.hp = Math.round(player.maxHp * 0.58);
    player.stamina = 64;

    player.x = (cx + 0.2) * TILE_SIZE;
    player.y = (cy + 0.5) * TILE_SIZE;
    player.aimAngle = 0.22;

    dungeon.torches = [
      { x: (cx - 3.8) * TILE_SIZE, y: (cy - 2.4) * TILE_SIZE, tx: cx - 4, ty: cy - 3, radius: 260, phase: 0.2, kind: 'brazier' },
      { x: (cx + 4.4) * TILE_SIZE, y: (cy - 2.4) * TILE_SIZE, tx: cx + 4, ty: cy - 3, radius: 260, phase: 1.4, kind: 'brazier' },
      { x: (cx - 3.8) * TILE_SIZE, y: (cy + 3.2) * TILE_SIZE, tx: cx - 4, ty: cy + 3, radius: 260, phase: 2.5, kind: 'brazier' },
      { x: (cx + 4.4) * TILE_SIZE, y: (cy + 3.2) * TILE_SIZE, tx: cx + 4, ty: cy + 3, radius: 260, phase: 3.9, kind: 'brazier' },
    ];

    state.monsters = [
      createMonster('stalker', player.x + 54, player.y + 8, 2, rng),
      createMonster('brute', player.x + 62, player.y - 32, 2, rng),
      createMonster('skitterer', player.x + 38, player.y + 42, 2, rng),
      createMonster('wraith', player.x - 84, player.y - 28, 2, rng),
      createMonster('weaver', player.x - 132, player.y + 48, 2, rng),
      createMonster('skitterer', player.x - 68, player.y + 66, 2, rng),
    ];

    //Incoming bile weaver projectiles
    state.projectiles.push(
      {
        x: player.x - 76,
        y: player.y + 24,
        vx: 190,
        vy: -55,
        radius: 7,
        damage: 14,
        color: '#6bff7a',
        coreColor: '#ffffff',
        fromPlayer: false,
        life: 1.6,
      },
      {
        x: player.x + 110,
        y: player.y + 52,
        vx: -175,
        vy: -80,
        radius: 7,
        damage: 14,
        color: '#6bff7a',
        coreColor: '#ffffff',
        fromPlayer: false,
        life: 1.6,
      }
    );

    state.drops = [
      createFloorDrop(rng, player.x - 52, player.y - 68, 'potion', 2, { subtype: 'fury' }),
      createFloorDrop(rng, player.x + 92, player.y + 74, 'gold', 2, { amount: 64 }),
    ];

    // Execute real player sword swing so arc, knockback, hit flash, particles, and damage numbers appear naturally
    performPlayerSlash(state);
    spawnFloatingText(state, player.x + 64, player.y - 46, '58!', '#ffd24d', 1.35);
    spawnFloatingText(state, player.x + 52, player.y - 6, '36', '#fff3e0', 1.12);
    spawnFloatingText(state, player.x - 12, player.y - 26, '-14', '#ff4d5e', 1.15);
    spawnParticles(state, player.x + 56, player.y - 8, 18, {
      color: '#ffbe3b',
      speedMin: 40,
      speedMax: 165,
    });
    state.stepSimulation(0.03);

    state.camera.x = player.x;
    state.camera.y = player.y;
    state.camera.shake = 0;
    revealDungeonForMinimap(dungeon, player.x, player.y);
    return;
  }

  if (shotName === 'loot') {
    // Shot 3 (LOOT): Inventory panel open on right side showing equipped relics/stats + 6 backpack items, beside open gilded chest & glowing floor loot on left
    state.loadFloor(2);
    const { dungeon, player } = state;
    const room = dungeon.rooms[0];
    const cx = room.cx;
    const cy = room.cy;
    carveStageRoom(dungeon, cx, cy, 6, 4);

    player.level = 5;
    player.xp = 280;
    player.xpToNext = 340;
    player.gold = 640;
    player.score = 4890;
    player.kills = 47;

    const eqWpn = createGearItem(rng, 3, 'weapon', 'legendary');
    eqWpn.name = 'Sunforged Broadsword';
    const eqArm = createGearItem(rng, 3, 'armor', 'epic');
    eqArm.name = 'Sovereign Templar Plate';
    const eqRng = createGearItem(rng, 3, 'ring', 'epic');
    eqRng.name = 'Phantom Astral Loop';
    player.equipment = { weapon: eqWpn, armor: eqArm, ring: eqRng };

    player.backpack = [
      createGearItem(rng, 3, 'weapon', 'epic'),
      createGearItem(rng, 3, 'armor', 'rare'),
      createGearItem(rng, 2, 'ring', 'legendary'),
      createGearItem(rng, 2, 'weapon', 'rare'),
      createGearItem(rng, 2, 'armor', 'common'),
      createGearItem(rng, 3, 'ring', 'rare'),
    ];
    computePlayerStats(player);
    player.hp = player.maxHp;

    player.x = (cx - 0.5) * TILE_SIZE;
    player.y = (cy + 0.4) * TILE_SIZE;
    player.aimAngle = -0.6;

    dungeon.torches = [
      { x: (cx - 4.2) * TILE_SIZE, y: (cy - 2.4) * TILE_SIZE, tx: cx - 4, ty: cy - 3, radius: 270, phase: 0.5, kind: 'brazier' },
      { x: (cx + 3.2) * TILE_SIZE, y: (cy - 2.4) * TILE_SIZE, tx: cx + 3, ty: cy - 3, radius: 270, phase: 1.9, kind: 'brazier' },
      { x: (cx - 4.2) * TILE_SIZE, y: (cy + 3.2) * TILE_SIZE, tx: cx - 4, ty: cy + 3, radius: 270, phase: 3.1, kind: 'brazier' },
    ];

    dungeon.rugs = [
      {
        x: (cx - 3.5) * TILE_SIZE,
        y: (cy - 1.8) * TILE_SIZE,
        w: 6.5 * TILE_SIZE,
        h: 4.5 * TILE_SIZE,
        style: 'royal',
      },
    ];

    // Open gilded chest right above the player with rarity loot fanned out around it
    dungeon.chests = [
      {
        id: 1,
        tx: cx - 1,
        ty: cy - 1,
        x: player.x + 12,
        y: player.y - 54,
        opened: true,
        tier: 'gilded',
      },
      {
        id: 2,
        tx: cx - 3,
        ty: cy - 1,
        x: player.x - 110,
        y: player.y - 48,
        opened: false,
        tier: 'iron',
      },
    ];

    const floorLegend = createGearItem(rng, 3, 'weapon', 'legendary');
    floorLegend.name = 'Celestial Sunblade';
    const floorEpic = createGearItem(rng, 3, 'armor', 'epic');
    floorEpic.name = 'Abyssal Shadow Mantle';
    const floorRare = createGearItem(rng, 3, 'ring', 'rare');
    floorRare.name = 'Frostbound Signet';

    state.drops = [
      createFloorDrop(rng, player.x - 82, player.y - 4, 'gear', 3, { item: floorLegend }),
      createFloorDrop(rng, player.x + 68, player.y - 12, 'gear', 3, { item: floorEpic }),
      createFloorDrop(rng, player.x - 36, player.y + 58, 'gear', 3, { item: floorRare }),
      createFloorDrop(rng, player.x + 48, player.y + 56, 'potion', 3, { subtype: 'heal' }),
      createFloorDrop(rng, player.x - 98, player.y + 52, 'gold', 3, { amount: 140 }),
    ];

    // Keep two guards in the outer hall
    state.monsters = [
      createMonster('stalker', player.x - 175, player.y - 70, 2, rng),
      createMonster('brute', player.x - 165, player.y + 82, 2, rng),
    ];

    state.ui.inventoryOpen = true;
    // Shift camera slightly right so the open chest + player sit cleanly on the left half while the inventory panel occupies the right
    state.camera.x = player.x + 145;
    state.camera.y = player.y;
    state.camera.shake = 0;
    revealDungeonForMinimap(dungeon, player.x, player.y);
    return;
  }

  if (shotName === 'boss') {
    // Shot 4 (BOSS): Floor 3 Cinder Sanctum boss arena, huge Vulkhar boss with Phase II health bar, radial ember projectiles, player dodging/attacking
    state.loadFloor(3);
    const { dungeon, player } = state;
    const bossRoom = dungeon.rooms.find((r) => r.role === 'boss') || dungeon.rooms[0];
    const cx = bossRoom.cx;
    const cy = bossRoom.cy;

    player.level = 6;
    player.xp = 310;
    player.xpToNext = 420;
    player.gold = 820;
    player.score = 7450;
    player.kills = 64;
    player.aegisTimer = 4.5;
    player.equipment.weapon = createGearItem(rng, 3, 'weapon', 'legendary');
    player.equipment.weapon.name = 'Oathbreaker Halberd';
    computePlayerStats(player);
    player.hp = Math.round(player.maxHp * 0.72);
    player.stamina = 72;

    player.x = (cx - 2.2) * TILE_SIZE;
    player.y = (cy + 0.6) * TILE_SIZE;
    player.aimAngle = -0.18;

    // Trail of dash afterimages showing player dodging boss volley
    player.afterimages = [
      { x: player.x - 46, y: player.y + 24, life: 0.14, maxLife: 0.2 },
      { x: player.x - 24, y: player.y + 12, life: 0.18, maxLife: 0.2 },
    ];

    const boss = createBossMonster((cx + 1.4) * TILE_SIZE, (cy - 0.2) * TILE_SIZE, 3, rng);
    boss.hp = Math.round(boss.maxHp * 0.61);
    boss.phase = 2;
    boss.summonedPhase2 = true;
    boss.windupTimer = 0.35;
    boss.windupKind = 'cleave';
    boss.windupAngle = Math.atan2(player.y - boss.y, player.x - boss.x);

    state.monsters = [
      boss,
      createMonster('skitterer', boss.x - 68, boss.y - 86, 3, rng),
      createMonster('skitterer', boss.x - 52, boss.y + 92, 3, rng),
      createMonster('wraith', boss.x + 88, boss.y + 64, 3, rng),
    ];

    // Radial ring of blazing boss projectiles in flight
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + 0.25;
      state.projectiles.push({
        x: boss.x + Math.cos(a) * 86,
        y: boss.y + Math.sin(a) * 86,
        vx: Math.cos(a) * 220,
        vy: Math.sin(a) * 220,
        radius: 8,
        damage: 24,
        color: '#ff8c2b',
        coreColor: '#fff5cc',
        fromPlayer: false,
        life: 2.2,
      });
    }

    state.drops = [
      createFloorDrop(rng, player.x - 64, player.y - 62, 'potion', 3, { subtype: 'heal' }),
      createFloorDrop(rng, boss.x + 54, boss.y - 78, 'gear', 3, { rarity: 'epic' }),
    ];

    performPlayerSlash(state);
    spawnFloatingText(state, boss.x - 16, boss.y - 48, '74!', '#ffd24d', 1.38);
    spawnParticles(state, boss.x - 24, boss.y, 20, { color: '#ff8c2b', speedMax: 190 });
    state.stepSimulation(0.03);

    state.camera.x = (player.x + boss.x) * 0.5;
    state.camera.y = (player.y + boss.y) * 0.5;
    state.camera.shake = 0;
    revealDungeonForMinimap(dungeon, player.x, player.y);
  }
}
