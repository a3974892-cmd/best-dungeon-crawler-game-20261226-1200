// Player, monster archetypes, bosses, destructible props, and floor entity spawning

import { TILE_SIZE, TILE } from './dungeon-gen.js';
import { createStarterEquipment, computePlayerStats, createFloorDrop } from './items.js';

export const MONSTER_ARCHETYPES = {
  stalker: {
    type: 'stalker',
    name: 'Crypt Stalker',
    role: 'chaser',
    radius: 19,
    baseHp: 42,
    baseAtk: 11,
    speed: 148,
    xp: 22,
    colorPrimary: '#3b7385',
    colorAccent: '#72ffee',
    knockbackMult: 1.0,
    detectRange: 340,
    attackRange: 38,
    attackCooldown: 0.95,
  },
  skitterer: {
    type: 'skitterer',
    name: 'Cinder Skitterer',
    role: 'swarmer',
    radius: 17,
    baseHp: 24,
    baseAtk: 8,
    speed: 205,
    xp: 15,
    colorPrimary: '#9e3824',
    colorAccent: '#ffaa3b',
    knockbackMult: 1.35,
    detectRange: 360,
    attackRange: 32,
    attackCooldown: 0.72,
  },
  weaver: {
    type: 'weaver',
    name: 'Bile Weaver',
    role: 'spitter',
    radius: 19,
    baseHp: 34,
    baseAtk: 13,
    speed: 116,
    xp: 28,
    colorPrimary: '#2f6944',
    colorAccent: '#73ff82',
    knockbackMult: 1.05,
    detectRange: 390,
    preferredRange: 205,
    attackCooldown: 1.65,
  },
  brute: {
    type: 'brute',
    name: 'Ironclad Brute',
    role: 'tank',
    radius: 25,
    baseHp: 92,
    baseAtk: 19,
    speed: 92,
    xp: 45,
    colorPrimary: '#5a6378',
    colorAccent: '#ff5263',
    knockbackMult: 0.35,
    detectRange: 330,
    attackRange: 50,
    attackCooldown: 1.75,
  },
  wraith: {
    type: 'wraith',
    name: 'Hollow Wraith',
    role: 'flanker',
    radius: 20,
    baseHp: 38,
    baseAtk: 14,
    speed: 166,
    xp: 32,
    colorPrimary: '#5f388c',
    colorAccent: '#e294ff',
    knockbackMult: 1.1,
    detectRange: 370,
    attackRange: 38,
    attackCooldown: 1.05,
  },
};

export const BOSS_ARCHETYPES = [
  {
    type: 'boss_vulkhar',
    name: 'Vulkhar, the Ashen Warden',
    subtitle: 'Scourge of the Cinder Sanctum',
    radius: 44,
    baseHp: 560,
    baseAtk: 24,
    speed: 112,
    xp: 260,
    colorPrimary: '#8a1e29',
    colorAccent: '#ff942b',
    knockbackMult: 0.08,
  },
  {
    type: 'boss_morgath',
    name: 'Morgath, Sovereign of Chains',
    subtitle: 'Archon of the Drowned Vault',
    radius: 44,
    baseHp: 760,
    baseAtk: 29,
    speed: 118,
    xp: 360,
    colorPrimary: '#4c2678',
    colorAccent: '#d678ff',
    knockbackMult: 0.08,
  },
];

let nextEntityId = 1;

export function resetEntityIdCounter(start = 1) {
  nextEntityId = start;
}

export function createPlayer(rng, x, y) {
  const equipment = createStarterEquipment(rng);
  const player = {
    id: nextEntityId++,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: 19,
    aimAngle: 0,
    facing: 1,
    walkCycle: 0,
    level: 1,
    xp: 0,
    xpToNext: 100,
    gold: 65,
    score: 0,
    kills: 0,
    hp: 142,
    maxHp: 142,
    stamina: 100,
    maxStamina: 100,
    atk: 20,
    def: 6,
    critChance: 0.1,
    vamp: 0.03,
    moveSpeed: 228,
    slashArc: 1.58,
    attackCooldown: 0,
    attackAnimTimer: 0,
    attackSwingDir: 1,
    dashCooldown: 0,
    dashTimer: 0,
    dashVx: 0,
    dashVy: 0,
    afterimages: [],
    invulnTimer: 0,
    hitFlash: 0,
    furyTimer: 0,
    aegisTimer: 0,
    consumables: {
      heal: 3,
      fury: 2,
      nova: 1,
    },
    equipment,
    backpack: [],
  };
  computePlayerStats(player);
  player.hp = player.maxHp;
  return player;
}

export function createMonster(typeKey, x, y, floor, rng) {
  const arch = MONSTER_ARCHETYPES[typeKey] || MONSTER_ARCHETYPES.stalker;
  const hpScale = 1 + (floor - 1) * 0.28;
  const atkScale = 1 + (floor - 1) * 0.2;
  const maxHp = Math.round(arch.baseHp * hpScale);

  return {
    id: nextEntityId++,
    isBoss: false,
    type: arch.type,
    name: arch.name,
    role: arch.role,
    x,
    y,
    vx: 0,
    vy: 0,
    kbX: 0,
    kbY: 0,
    radius: arch.radius,
    hp: maxHp,
    maxHp,
    atk: Math.round(arch.baseAtk * atkScale),
    speed: arch.speed * rng.range(0.94, 1.06),
    xp: Math.round(arch.xp * (1 + (floor - 1) * 0.2)),
    colorPrimary: arch.colorPrimary,
    colorAccent: arch.colorAccent,
    knockbackMult: arch.knockbackMult,
    detectRange: arch.detectRange,
    preferredRange: arch.preferredRange || 0,
    attackRange: arch.attackRange || 34,
    attackCooldownMax: arch.attackCooldown,
    attackTimer: rng.range(0.2, arch.attackCooldown),
    windupTimer: 0,
    windupTargetX: x,
    windupTargetY: y,
    hitFlash: 0,
    animPhase: rng.range(0, Math.PI * 2),
    strafeSign: rng.chance(0.5) ? 1 : -1,
    alerted: false,
  };
}

export function createBossMonster(x, y, floor, rng) {
  const bossIdx = Math.floor((floor - 1) / 3) % BOSS_ARCHETYPES.length;
  const arch = BOSS_ARCHETYPES[bossIdx];
  const tierMult = 1 + Math.max(0, Math.floor((floor - 3) / 3)) * 0.55;
  const maxHp = Math.round(arch.baseHp * tierMult);

  return {
    id: nextEntityId++,
    isBoss: true,
    type: arch.type,
    name: arch.name,
    subtitle: arch.subtitle,
    role: 'boss',
    x,
    y,
    vx: 0,
    vy: 0,
    kbX: 0,
    kbY: 0,
    radius: arch.radius,
    hp: maxHp,
    maxHp,
    atk: Math.round(arch.baseAtk * tierMult),
    speed: arch.speed,
    xp: Math.round(arch.xp * tierMult),
    colorPrimary: arch.colorPrimary,
    colorAccent: arch.colorAccent,
    knockbackMult: arch.knockbackMult,
    detectRange: 620,
    attackRange: 84,
    attackCooldownMax: 1.9,
    attackTimer: 1.1,
    patternIndex: 0,
    phase: 1,
    summonedPhase2: false,
    summonedPhase3: false,
    windupTimer: 0,
    windupDuration: 0.75,
    windupKind: 'cleave',
    windupAngle: 0,
    hitFlash: 0,
    animPhase: rng.range(0, Math.PI * 2),
    alerted: true,
  };
}

export function populateFloorEntities(dungeon, floor, rng) {
  const monsters = [];
  const destructibles = [];
  const drops = [];

  for (const room of dungeon.rooms) {
    // Spawn wooden barrels and iron-bound crates along walls/corners
    const propCount = room.role === 'start' ? 3 : rng.int(2, 5);
    for (let i = 0; i < propCount; i++) {
      const tx = room.x + rng.int(1, room.w - 2);
      const ty = room.y + rng.int(1, room.h - 2);
      const key = `${tx},${ty}`;
      if (dungeon.solidProps.has(key) || dungeon.tiles[ty][tx] !== TILE.FLOOR) continue;
      dungeon.solidProps.add(key);
      destructibles.push({
        id: nextEntityId++,
        kind: rng.chance(0.55) ? 'barrel' : 'crate',
        tx,
        ty,
        x: (tx + 0.5) * TILE_SIZE,
        y: (ty + 0.5) * TILE_SIZE,
        radius: 15,
        hp: 18,
        broken: false,
        hitFlash: 0,
      });
    }

    if (room.role === 'start') {
      // Leave a starter coin pouch or potion occasionally on deeper floors
      if (floor > 1 && rng.chance(0.5)) {
        drops.push(
          createFloorDrop(
            rng,
            (room.cx + 1.5) * TILE_SIZE,
            (room.cy + 0.5) * TILE_SIZE,
            'potion',
            floor,
            { subtype: 'heal' }
          )
        );
      }
      continue;
    }

    if (room.role === 'boss') {
      const boss = createBossMonster(
        (room.cx + 1.5) * TILE_SIZE,
        (room.cy + 0.5) * TILE_SIZE,
        floor,
        rng
      );
      monsters.push(boss);
      // Two flanking acolytes/skitterers in the sanctum
      monsters.push(
        createMonster('skitterer', (room.cx - 2) * TILE_SIZE, (room.cy - 3) * TILE_SIZE, floor, rng),
        createMonster('skitterer', (room.cx - 2) * TILE_SIZE, (room.cy + 3) * TILE_SIZE, floor, rng)
      );
      continue;
    }

    // Standard combat/treasure/exit room monster packs
    const baseCount = room.role === 'exit' ? 4 : rng.int(2, 4);
    const extraByFloor = Math.min(3, Math.floor(floor / 2));
    const count = baseCount + (rng.chance(0.5) ? extraByFloor : 0);

    const pool = ['stalker', 'skitterer', 'weaver', 'brute'];
    if (floor >= 2) pool.push('wraith');

    for (let m = 0; m < count; m++) {
      let placed = false;
      for (let tries = 0; tries < 12 && !placed; tries++) {
        const tx = room.x + rng.int(1, room.w - 2);
        const ty = room.y + rng.int(1, room.h - 2);
        if (dungeon.solidProps.has(`${tx},${ty}`) || dungeon.tiles[ty][tx] !== TILE.FLOOR) continue;
        const typeKey = rng.pick(pool);
        monsters.push(
          createMonster(
            typeKey,
            (tx + rng.range(0.3, 0.7)) * TILE_SIZE,
            (ty + rng.range(0.3, 0.7)) * TILE_SIZE,
            floor,
            rng
          )
        );
        placed = true;
      }
    }

    // Occasional floor loot in treasure/exit rooms
    if (room.role === 'treasure') {
      drops.push(
        createFloorDrop(rng, (room.cx - 1.4) * TILE_SIZE, (room.cy + 0.8) * TILE_SIZE, 'gold', floor),
        createFloorDrop(rng, (room.cx + 1.4) * TILE_SIZE, (room.cy + 0.8) * TILE_SIZE, 'gear', floor, {
          rarity: floor >= 2 ? 'epic' : 'rare',
        })
      );
    }
  }

  return { monsters, destructibles, drops };
}
