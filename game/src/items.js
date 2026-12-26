// Procedural loot, equipment stats, consumables, and inventory management

import { RARITIES } from './palettes.js';

const WEAPON_BASES = [
  { name: 'Broadsword', icon: 'sword', atk: 8, crit: 0.04, speed: 1.0, arc: 1.55 },
  { name: 'Reaver Axe', icon: 'axe', atk: 11, crit: 0.06, speed: 0.92, arc: 1.72 },
  { name: 'Sunblade', icon: ' twinblade', iconKey: 'sunblade', atk: 9, crit: 0.1, speed: 1.12, arc: 1.48 },
  { name: 'Halberd', iconKey: 'halberd', atk: 12, crit: 0.05, speed: 0.9, arc: 1.82 },
];

const ARMOR_BASES = [
  { name: 'Warden Cuirass', iconKey: 'armor', def: 4, maxHp: 24, speed: 0 },
  { name: 'Templar Plate', iconKey: 'plate', def: 6, maxHp: 34, speed: -4 },
  { name: 'Shadow Mantle', iconKey: 'cloak', def: 3, maxHp: 18, speed: 14 },
];

const RING_BASES = [
  { name: 'Signet Ring', iconKey: 'ring', atk: 4, crit: 0.06, vamp: 0.03, maxHp: 10 },
  { name: 'Bloodstone Band', iconKey: 'ring_ruby', atk: 3, crit: 0.04, vamp: 0.06, maxHp: 18 },
  { name: 'Astral Loop', iconKey: 'ring_star', atk: 6, crit: 0.09, vamp: 0.02, maxHp: 8 },
];

const PREFIXES_BY_RARITY = {
  common: ['Iron', 'Tempered', 'Watchman', 'Ashen', 'Worn'],
  rare: ['Sapphire', 'Gilded', 'Runed', 'Frostbound', 'Vanguard'],
  epic: ['Duskforged', 'Abyssal', 'Phantom', 'Sovereign', 'Bloodmoon'],
  legendary: ['Sunforged', 'Archon', 'Eternal', 'Celestial', 'Oathbreaker'],
};

let nextItemUid = 100;

export function resetItemUidCounter(start = 100) {
  nextItemUid = start;
}

export function rollRarity(rng, floor = 1, bonusTier = 0) {
  const roll = rng.next() + (floor - 1) * 0.045 + bonusTier * 0.14;
  if (roll > 0.93) return 'legendary';
  if (roll > 0.74) return 'epic';
  if (roll > 0.42) return 'rare';
  return 'common';
}

export function createGearItem(rng, floor = 1, forcedSlot = null, forcedRarity = null) {
  const rarityId = forcedRarity || rollRarity(rng, floor, 0);
  const rarity = RARITIES[rarityId] || RARITIES.common;
  const slots = ['weapon', 'armor', 'ring'];
  const slot = forcedSlot || rng.pick(slots);
  const prefix = rng.pick(PREFIXES_BY_RARITY[rarityId]);
  const scale = (1 + (floor - 1) * 0.22) * rarity.mult;

  if (slot === 'weapon') {
    const base = rng.pick(WEAPON_BASES);
    const atk = Math.max(4, Math.round(base.atk * scale));
    const crit = Number((base.crit + rarity.rank * 0.025).toFixed(2));
    return {
      uid: nextItemUid++,
      kind: 'gear',
      slot: 'weapon',
      rarity: rarityId,
      name: `${prefix} ${base.name}`,
      icon: base.iconKey || base.icon,
      floor,
      value: Math.round(28 * scale),
      stats: {
        atk,
        def: 0,
        maxHp: rarity.rank >= 2 ? Math.round(8 * rarity.rank) : 0,
        crit,
        vamp: rarity.rank === 3 ? 0.04 : 0,
        moveSpeed: 0,
      },
      arc: base.arc,
    };
  }

  if (slot === 'armor') {
    const base = rng.pick(ARMOR_BASES);
    const def = Math.max(2, Math.round(base.def * scale));
    const maxHp = Math.max(10, Math.round(base.maxHp * scale));
    return {
      uid: nextItemUid++,
      kind: 'gear',
      slot: 'armor',
      rarity: rarityId,
      name: `${prefix} ${base.name}`,
      icon: base.iconKey,
      floor,
      value: Math.round(26 * scale),
      stats: {
        atk: rarity.rank >= 2 ? rarity.rank * 2 : 0,
        def,
        maxHp,
        crit: 0,
        vamp: 0,
        moveSpeed: base.speed,
      },
    };
  }

  const base = rng.pick(RING_BASES);
  const atk = Math.max(2, Math.round(base.atk * scale * 0.85));
  const maxHp = Math.round(base.maxHp * scale * 0.85);
  return {
    uid: nextItemUid++,
    kind: 'gear',
    slot: 'ring',
    rarity: rarityId,
    name: `${prefix} ${base.name}`,
    icon: base.iconKey,
    floor,
    value: Math.round(30 * scale),
    stats: {
      atk,
      def: rarity.rank >= 1 ? rarity.rank : 0,
      maxHp,
      crit: Number((base.crit + rarity.rank * 0.02).toFixed(2)),
      vamp: Number((base.vamp + rarity.rank * 0.015).toFixed(3)),
      moveSpeed: rarity.rank >= 2 ? 8 : 0,
    },
  };
}

export function createStarterEquipment(rng) {
  const weapon = {
    uid: nextItemUid++,
    kind: 'gear',
    slot: 'weapon',
    rarity: 'common',
    name: 'Oathsworn Longsword',
    icon: 'sword',
    floor: 1,
    value: 18,
    stats: { atk: 9, def: 0, maxHp: 0, crit: 0.05, vamp: 0, moveSpeed: 0 },
    arc: 1.58,
  };
  const armor = {
    uid: nextItemUid++,
    kind: 'gear',
    slot: 'armor',
    rarity: 'common',
    name: 'Reliquary Brigandine',
    icon: 'armor',
    floor: 1,
    value: 16,
    stats: { atk: 0, def: 3, maxHp: 20, crit: 0, vamp: 0, moveSpeed: 0 },
  };
  const ring = {
    uid: nextItemUid++,
    kind: 'gear',
    slot: 'ring',
    rarity: 'rare',
    name: 'Lantern Bearer Ring',
    icon: 'ring',
    floor: 1,
    value: 28,
    stats: { atk: 3, def: 1, maxHp: 12, crit: 0.05, vamp: 0.03, moveSpeed: 4 },
  };
  void rng;
  return { weapon, armor, ring };
}

export function createFloorDrop(rng, x, y, type, floor = 1, extra = {}) {
  if (type === 'gold') {
    const amount = extra.amount ?? rng.int(12, 28 + floor * 10);
    return {
      uid: nextItemUid++,
      kind: 'gold',
      name: `${amount} Gold`,
      rarity: 'common',
      icon: 'gold',
      amount,
      x,
      y,
      vx: extra.vx ?? 0,
      vy: extra.vy ?? 0,
      bobPhase: rng.range(0, Math.PI * 2),
    };
  }
  if (type === 'potion') {
    const subtype = extra.subtype || (rng.chance(0.72) ? 'heal' : rng.chance(0.55) ? 'fury' : 'nova');
    const defs = {
      heal: { name: 'Crimson Draught', rarity: 'rare', icon: 'potion_heal' },
      fury: { name: 'Ember Elixir', rarity: 'epic', icon: 'potion_fury' },
      nova: { name: 'Aegis Scroll', rarity: 'epic', icon: 'scroll_nova' },
    };
    const def = defs[subtype];
    return {
      uid: nextItemUid++,
      kind: 'consumable',
      subtype,
      name: def.name,
      rarity: def.rarity,
      icon: def.icon,
      x,
      y,
      vx: extra.vx ?? 0,
      vy: extra.vy ?? 0,
      bobPhase: rng.range(0, Math.PI * 2),
    };
  }
  const item = extra.item || createGearItem(rng, floor, extra.slot || null, extra.rarity || null);
  return {
    uid: item.uid,
    kind: 'gear',
    name: item.name,
    rarity: item.rarity,
    icon: item.icon,
    slot: item.slot,
    item,
    x,
    y,
    vx: extra.vx ?? 0,
    vy: extra.vy ?? 0,
    bobPhase: rng.range(0, Math.PI * 2),
  };
}

export function computePlayerStats(player) {
  const baseMaxHp = 110 + (player.level - 1) * 18;
  const baseAtk = 11 + (player.level - 1) * 3;
  const baseDef = 2 + Math.floor((player.level - 1) * 1.2);
  const baseSpeed = 224;

  let bonusHp = 0;
  let bonusAtk = 0;
  let bonusDef = 0;
  let bonusCrit = 0.05;
  let bonusVamp = 0;
  let bonusSpeed = 0;

  for (const slot of ['weapon', 'armor', 'ring']) {
    const gear = player.equipment[slot];
    if (!gear || !gear.stats) continue;
    bonusHp += gear.stats.maxHp || 0;
    bonusAtk += gear.stats.atk || 0;
    bonusDef += gear.stats.def || 0;
    bonusCrit += gear.stats.crit || 0;
    bonusVamp += gear.stats.vamp || 0;
    bonusSpeed += gear.stats.moveSpeed || 0;
  }

  const furyMult = player.furyTimer > 0 ? 1.35 : 1.0;
  const hasteBonus = player.furyTimer > 0 ? 34 : 0;

  const prevMax = player.maxHp || (baseMaxHp + bonusHp);
  const nextMax = baseMaxHp + bonusHp;
  player.maxHp = nextMax;
  if (nextMax > prevMax) {
    player.hp = Math.min(nextMax, player.hp + (nextMax - prevMax));
  } else {
    player.hp = Math.min(nextMax, player.hp);
  }

  player.atk = Math.round((baseAtk + bonusAtk) * furyMult);
  player.def = baseDef + bonusDef;
  player.critChance = Math.min(0.65, bonusCrit);
  player.vamp = Math.min(0.25, bonusVamp);
  player.moveSpeed = baseSpeed + bonusSpeed + hasteBonus;
  player.slashArc = player.equipment.weapon?.arc || 1.58;
}

export function formatItemStatLine(item) {
  if (!item || !item.stats) return '';
  const parts = [];
  if (item.stats.atk) parts.push(`+${item.stats.atk} ATK`);
  if (item.stats.def) parts.push(`+${item.stats.def} DEF`);
  if (item.stats.maxHp) parts.push(`+${item.stats.maxHp} HP`);
  if (item.stats.crit) parts.push(`+${Math.round(item.stats.crit * 100)}% CRIT`);
  if (item.stats.vamp) parts.push(`+${Math.round(item.stats.vamp * 100)}% LEECH`);
  return parts.join(' · ');
}

export function itemScore(item) {
  if (!item || !item.stats) return 0;
  return (
    (item.stats.atk || 0) * 3.2 +
    (item.stats.def || 0) * 2.6 +
    (item.stats.maxHp || 0) * 0.45 +
    (item.stats.crit || 0) * 120 +
    (item.stats.vamp || 0) * 140
  );
}

export function equipInventoryIndex(player, index) {
  const item = player.backpack[index];
  if (!item || item.kind !== 'gear') return false;
  const prev = player.equipment[item.slot] || null;
  player.equipment[item.slot] = item;
  if (prev) {
    player.backpack[index] = prev;
  } else {
    player.backpack.splice(index, 1);
  }
  computePlayerStats(player);
  return true;
}
