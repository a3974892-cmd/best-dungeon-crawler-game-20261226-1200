// Real-time dungeon combat, melee arcs, dash, monster AI, boss phases, projectiles, particles, and drops

import {
  TILE,
  TILE_SIZE,
  resolveCircleWorldCollision,
  hasLineOfSight,
} from './dungeon-gen.js';
import { createFloorDrop, computePlayerStats } from './items.js';
import { createMonster } from './entities.js';

export function spawnParticles(state, x, y, count, options = {}) {
  const { rng } = state;
  const color = options.color || '#ffb84d';
  const speedMin = options.speedMin ?? 45;
  const speedMax = options.speedMax ?? 165;
  const sizeMin = options.sizeMin ?? 2.2;
  const sizeMax = options.sizeMax ?? 5.2;
  const lifeMin = options.lifeMin ?? 0.25;
  const lifeMax = options.lifeMax ?? 0.58;
  const baseAngle = options.angle ?? null;
  const spread = options.spread ?? Math.PI * 2;

  for (let i = 0; i < count; i++) {
    const a =
      baseAngle === null
        ? rng.range(0, Math.PI * 2)
        : baseAngle + rng.range(-spread * 0.5, spread * 0.5);
    const spd = rng.range(speedMin, speedMax);
    const life = rng.range(lifeMin, lifeMax);
    state.particles.push({
      x,
      y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      size: rng.range(sizeMin, sizeMax),
      life,
      maxLife: life,
      color,
      glow: options.glow ?? true,
      drag: options.drag ?? 3.6,
    });
  }
}

export function spawnFloatingText(state, x, y, text, color = '#ffffff', scale = 1.0) {
  state.floatingTexts.push({
    x: x + state.rng.range(-10, 10),
    y: y - 14,
    vx: state.rng.range(-18, 18),
    vy: -58 * scale,
    text,
    color,
    scale,
    life: 0.85,
    maxLife: 0.85,
  });
}

export function addScreenShake(state, trauma) {
  state.camera.shake = Math.min(18, state.camera.shake + trauma);
}

function normalizeAngleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function performPlayerSlash(state) {
  const { player, dungeon, monsters, destructibles, audio } = state;
  if (player.attackCooldown > 0) return false;

  const swingSpeedMult = player.furyTimer > 0 ? 0.78 : 1.0;
  player.attackCooldown = 0.32 * swingSpeedMult;
  player.attackAnimTimer = 0.22;
  player.attackSwingDir *= -1;

  const reach = 74;
  const halfArc = player.slashArc * 0.5;
  const aim = player.aimAngle;

  // Record visual crescent slash effect
  state.slashEffects.push({
    x: player.x,
    y: player.y,
    angle: aim,
    arc: player.slashArc,
    radius: reach,
    swingDir: player.attackSwingDir,
    rarity: player.equipment.weapon?.rarity || 'common',
    life: 0.2,
    maxLife: 0.2,
  });

  // Forward lunge impulse
  player.vx += Math.cos(aim) * 95;
  player.vy += Math.sin(aim) * 95;

  audio?.playSwing();

  spawnParticles(
    state,
    player.x + Math.cos(aim) * 42,
    player.y + Math.sin(aim) * 42,
    7,
    {
      color: player.furyTimer > 0 ? '#ff7b3b' : '#ffe4a8',
      angle: aim,
      spread: player.slashArc,
      speedMin: 60,
      speedMax: 180,
      lifeMin: 0.16,
      lifeMax: 0.34,
    }
  );

  let hitAny = false;

  // Check monsters in arc
  for (let i = monsters.length - 1; i >= 0; i--) {
    const m = monsters[i];
    const dx = m.x - player.x;
    const dy = m.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > reach + m.radius) continue;
    const angleTo = Math.atan2(dy, dx);
    if (Math.abs(normalizeAngleDiff(angleTo, aim)) <= halfArc + 0.22) {
      if (!hasLineOfSight(dungeon, player.x, player.y, m.x, m.y)) continue;
      const isCrit = state.rng.chance(player.critChance);
      const variance = state.rng.range(0.9, 1.12);
      const dmg = Math.max(1, Math.round(player.atk * variance * (isCrit ? 1.75 : 1.0)));
      applyDamageToMonster(state, m, dmg, angleTo, isCrit);
      hitAny = true;
    }
  }

  // Check destructible barrels/crates
  for (const prop of destructibles) {
    if (prop.broken) continue;
    const dx = prop.x - player.x;
    const dy = prop.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > reach + prop.radius) continue;
    const angleTo = Math.atan2(dy, dx);
    if (Math.abs(normalizeAngleDiff(angleTo, aim)) <= halfArc + 0.25) {
      damageDestructibleProp(state, prop, player.atk);
      hitAny = true;
    }
  }

  // Deflect enemy projectiles mid-air with sword swing!
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const proj = state.projectiles[i];
    if (proj.fromPlayer) continue;
    const dx = proj.x - player.x;
    const dy = proj.y - player.y;
    if (Math.hypot(dx, dy) <= reach + 10) {
      const angleTo = Math.atan2(dy, dx);
      if (Math.abs(normalizeAngleDiff(angleTo, aim)) <= halfArc + 0.25) {
        spawnParticles(state, proj.x, proj.y, 8, { color: proj.color, speedMax: 140 });
        state.projectiles.splice(i, 1);
      }
    }
  }

  if (hitAny) {
    audio?.playHit();
  }
  return true;
}

export function triggerPlayerDash(state, moveX, moveY) {
  const { player, audio } = state;
  if (player.dashCooldown > 0 || player.stamina < 28) return false;

  let dx = moveX;
  let dy = moveY;
  const len = Math.hypot(dx, dy);
  if (len < 0.1) {
    dx = Math.cos(player.aimAngle);
    dy = Math.sin(player.aimAngle);
  } else {
    dx /= len;
    dy /= len;
  }

  player.stamina = Math.max(0, player.stamina - 28);
  player.dashCooldown = 0.75;
  player.dashTimer = 0.18;
  player.invulnTimer = Math.max(player.invulnTimer, 0.24);
  player.dashVx = dx * 610;
  player.dashVy = dy * 610;

  audio?.playDash();
  spawnParticles(state, player.x, player.y, 12, {
    color: '#72d6ff',
    angle: Math.atan2(-dy, -dx),
    spread: 1.1,
    speedMin: 50,
    speedMax: 160,
  });
  return true;
}

export function useConsumableSlot(state, subtype) {
  const { player, monsters, audio } = state;
  if ((player.consumables[subtype] || 0) <= 0) return false;

  if (subtype === 'heal') {
    if (player.hp >= player.maxHp) return false;
    player.consumables.heal--;
    const healAmt = Math.round(player.maxHp * 0.45 + 22);
    player.hp = Math.min(player.maxHp, player.hp + healAmt);
    spawnFloatingText(state, player.x, player.y - 8, `+${healAmt} HP`, '#5cff8d', 1.18);
    spawnParticles(state, player.x, player.y, 16, { color: '#5cff8d', speedMax: 140 });
    audio?.playPickup();
    return true;
  }

  if (subtype === 'fury') {
    player.consumables.fury--;
    player.furyTimer = 10.0;
    computePlayerStats(player);
    spawnFloatingText(state, player.x, player.y - 8, 'EMBER FURY!', '#ff9642', 1.2);
    spawnParticles(state, player.x, player.y, 18, { color: '#ff9642', speedMax: 175 });
    audio?.playPickup();
    return true;
  }

  if (subtype === 'nova') {
    player.consumables.nova--;
    player.aegisTimer = 6.0;
    player.invulnTimer = Math.max(player.invulnTimer, 1.0);
    const novaRadius = 175;
    state.shockwaves.push({
      x: player.x,
      y: player.y,
      radius: 16,
      maxRadius: novaRadius,
      color: '#72e8ff',
      life: 0.38,
      maxLife: 0.38,
    });
    for (let i = monsters.length - 1; i >= 0; i--) {
      const m = monsters[i];
      const d = Math.hypot(m.x - player.x, m.y - player.y);
      if (d <= novaRadius + m.radius) {
        const ang = Math.atan2(m.y - player.y, m.x - player.x);
        applyDamageToMonster(state, m, Math.round(player.atk * 1.85 + 16), ang, true);
      }
    }
    addScreenShake(state, 9);
    spawnFloatingText(state, player.x, player.y - 12, 'AEGIS NOVA!', '#72e8ff', 1.25);
    audio?.playLevelUp();
    return true;
  }

  return false;
}

export function damageDestructibleProp(state, prop, dmg) {
  if (prop.broken) return;
  prop.hp -= dmg;
  prop.hitFlash = 0.14;
  spawnParticles(state, prop.x, prop.y, 8, {
    color: prop.kind === 'barrel' ? '#b87b44' : '#c9975b',
    speedMax: 135,
  });

  if (prop.hp <= 0) {
    prop.broken = true;
    state.dungeon.solidProps.delete(`${prop.tx},${prop.ty}`);
    spawnParticles(state, prop.x, prop.y, 16, {
      color: '#cfa063',
      speedMax: 185,
    });
    if (state.rng.chance(0.52)) {
      const dropKind = state.rng.chance(0.68) ? 'gold' : 'potion';
      state.drops.push(createFloorDrop(state.rng, prop.x, prop.y, dropKind, state.floor));
    }
  }
}

export function applyDamageToMonster(state, monster, amount, knockAngle, isCrit = false) {
  const { player, rng } = state;
  monster.hp -= amount;
  monster.hitFlash = 0.16;
  monster.alerted = true;

  const kbForce = (isCrit ? 260 : 190) * monster.knockbackMult;
  monster.kbX += Math.cos(knockAngle) * kbForce;
  monster.kbY += Math.sin(knockAngle) * kbForce;

  // Life-leech from equipped relics/weapons
  if (player.vamp > 0 && player.hp < player.maxHp) {
    const leech = Math.max(1, Math.round(amount * player.vamp));
    player.hp = Math.min(player.maxHp, player.hp + leech);
  }

  spawnFloatingText(
    state,
    monster.x,
    monster.y - monster.radius,
    isCrit ? `${amount}!` : `${amount}`,
    isCrit ? '#ffd24d' : '#fff3e0',
    isCrit ? 1.28 : 1.0
  );

  spawnParticles(state, monster.x, monster.y, isCrit ? 14 : 8, {
    color: isCrit ? '#ffbe3b' : monster.colorAccent,
    angle: knockAngle,
    spread: 1.5,
    speedMin: 60,
    speedMax: isCrit ? 220 : 155,
  });

  if (isCrit || monster.isBoss) {
    addScreenShake(state, isCrit ? 5.5 : 2.5);
  }

  if (monster.hp <= 0) {
    const idx = state.monsters.indexOf(monster);
    if (idx !== -1) state.monsters.splice(idx, 1);

    player.kills++;
    player.score += monster.xp * 4;
    grantPlayerXp(state, monster.xp);

    spawnParticles(state, monster.x, monster.y, monster.isBoss ? 42 : 20, {
      color: monster.colorAccent,
      speedMin: 50,
      speedMax: monster.isBoss ? 280 : 195,
      sizeMax: monster.isBoss ? 7 : 5,
    });

    if (monster.isBoss) {
      addScreenShake(state, 15);
      state.dungeon.stairs.locked = false;
      state.bannerMessage = {
        text: `${monster.name.toUpperCase()} VANQUISHED! STAIRS UNLOCKED`,
        timer: 4.2,
        color: '#ffbe3b',
      };
      // Boss loot shower
      state.drops.push(
        createFloorDrop(rng, monster.x - 28, monster.y + 10, 'gear', state.floor, {
          rarity: 'legendary',
        }),
        createFloorDrop(rng, monster.x + 28, monster.y + 12, 'gear', state.floor, {
          rarity: 'epic',
        }),
        createFloorDrop(rng, monster.x, monster.y - 22, 'potion', state.floor, {
          subtype: 'heal',
        }),
        createFloorDrop(rng, monster.x + 6, monster.y + 26, 'gold', state.floor, {
          amount: 120 + state.floor * 35,
        })
      );
      state.audio?.playLevelUp();
    } else {
      // Regular monster loot rolls
      if (rng.chance(0.58)) {
        state.drops.push(createFloorDrop(rng, monster.x, monster.y, 'gold', state.floor));
      }
      if (rng.chance(0.22)) {
        state.drops.push(
          createFloorDrop(rng, monster.x + rng.range(-12, 12), monster.y + rng.range(-12, 12), 'potion', state.floor)
        );
      }
      if (rng.chance(0.24)) {
        state.drops.push(
          createFloorDrop(rng, monster.x + rng.range(-14, 14), monster.y + rng.range(-14, 14), 'gear', state.floor)
        );
      }
    }
  }
}

export function grantPlayerXp(state, amount) {
  const { player } = state;
  player.xp += amount;
  while (player.xp >= player.xpToNext) {
    player.xp -= player.xpToNext;
    player.level++;
    player.xpToNext = Math.round(player.xpToNext * 1.38);
    computePlayerStats(player);
    player.hp = player.maxHp;
    player.stamina = player.maxStamina;
    spawnFloatingText(state, player.x, player.y - 22, `LEVEL ${player.level}!`, '#ffcf4d', 1.38);
    spawnParticles(state, player.x, player.y, 26, {
      color: '#ffcf4d',
      speedMin: 70,
      speedMax: 220,
    });
    state.audio?.playLevelUp();
  }
}

export function applyDamageToPlayer(state, rawDamage, sourceX, sourceY) {
  const { player, audio } = state;
  if (player.invulnTimer > 0 || state.mode === 'dead') return;

  const aegisMult = player.aegisTimer > 0 ? 0.5 : 1.0;
  const mitigated = Math.max(2, Math.round((rawDamage - player.def * 0.65) * aegisMult));
  player.hp = Math.max(0, player.hp - mitigated);
  player.invulnTimer = 0.48;
  player.hitFlash = 0.22;

  const ang = Math.atan2(player.y - sourceY, player.x - sourceX);
  player.vx += Math.cos(ang) * 210;
  player.vy += Math.sin(ang) * 210;

  addScreenShake(state, 7.5);
  spawnFloatingText(state, player.x, player.y - 16, `-${mitigated}`, '#ff4d5e', 1.16);
  spawnParticles(state, player.x, player.y, 12, {
    color: '#ff4d5e',
    speedMax: 170,
  });
  audio?.playPlayerHurt();

  if (player.hp <= 0) {
    state.mode = 'dead';
  }
}

export function updateMonstersAI(state, dt) {
  const { monsters, player, dungeon, destructibles, rng } = state;

  for (let i = 0; i < monsters.length; i++) {
    const m = monsters[i];
    m.animPhase += dt * (m.role === 'swarmer' ? 11 : 6.2);
    if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt);

    // Decay knockback
    m.kbX *= Math.exp(-10 * dt);
    m.kbY *= Math.exp(-10 * dt);

    const dx = player.x - m.x;
    const dy = player.y - m.y;
    const dist = Math.hypot(dx, dy) || 0.001;
    const dirX = dx / dist;
    const dirY = dy / dist;

    if (!m.alerted && dist <= m.detectRange && hasLineOfSight(dungeon, m.x, m.y, player.x, player.y)) {
      m.alerted = true;
    }

    if (!m.alerted) {
      // Subtle idle patrol sway
      const idleX = Math.cos(m.animPhase * 0.35) * 18;
      const idleY = Math.sin(m.animPhase * 0.35) * 18;
      const nextPos = resolveCircleWorldCollision(
        dungeon,
        m.x + (idleX + m.kbX) * dt,
        m.y + (idleY + m.kbY) * dt,
        m.radius,
        destructibles
      );
      m.x = nextPos.x;
      m.y = nextPos.y;
      continue;
    }

    if (m.isBoss) {
      updateBossBehavior(state, m, dt, dist, dirX, dirY);
      continue;
    }

    let moveVx = 0;
    let moveVy = 0;
    m.attackTimer -= dt;

    if (m.role === 'spitter') {
      // Keep preferred distance and fire toxic/arcane bolts
      if (dist < m.preferredRange * 0.72) {
        moveVx = -dirX * m.speed;
        moveVy = -dirY * m.speed;
      } else if (dist > m.preferredRange * 1.15) {
        moveVx = dirX * m.speed;
        moveVy = dirY * m.speed;
      } else {
        moveVx = -dirY * m.strafeSign * m.speed * 0.65;
        moveVy = dirX * m.strafeSign * m.speed * 0.65;
      }

      if (m.attackTimer <= 0 && dist < 420 && hasLineOfSight(dungeon, m.x, m.y, player.x, player.y)) {
        m.attackTimer = m.attackCooldownMax;
        const aim = Math.atan2(dy, dx);
        state.projectiles.push({
          x: m.x + Math.cos(aim) * 18,
          y: m.y + Math.sin(aim) * 18,
          vx: Math.cos(aim) * 265,
          vy: Math.sin(aim) * 265,
          radius: 7,
          damage: m.atk,
          color: '#6bff7a',
          coreColor: '#ebffed',
          fromPlayer: false,
          life: 2.3,
        });
        spawnParticles(state, m.x + dirX * 14, m.y + dirY * 14, 6, {
          color: '#6bff7a',
          speedMax: 90,
        });
      }
    } else if (m.role === 'tank') {
      if (m.windupTimer > 0) {
        m.windupTimer -= dt;
        if (m.windupTimer <= 0) {
          // Ground shockwave slam!
          state.shockwaves.push({
            x: m.x,
            y: m.y,
            radius: 12,
            maxRadius: 78,
            color: '#ff5964',
            life: 0.3,
            maxLife: 0.3,
          });
          addScreenShake(state, 5);
          if (Math.hypot(player.x - m.x, player.y - m.y) <= 78 + player.radius) {
            applyDamageToPlayer(state, Math.round(m.atk * 1.25), m.x, m.y);
          }
        }
      } else {
        moveVx = dirX * m.speed;
        moveVy = dirY * m.speed;
        if (dist <= m.attackRange + player.radius + 14 && m.attackTimer <= 0) {
          m.windupTimer = 0.48;
          m.attackTimer = m.attackCooldownMax;
        }
      }
    } else if (m.role === 'swarmer' || m.role === 'flanker') {
      const weave = Math.sin(m.animPhase * 0.8) * 0.48 * m.strafeSign;
      const moveAngle = Math.atan2(dy, dx) + weave;
      moveVx = Math.cos(moveAngle) * m.speed;
      moveVy = Math.sin(moveAngle) * m.speed;
      if (dist <= m.attackRange + player.radius && m.attackTimer <= 0) {
        m.attackTimer = m.attackCooldownMax;
        applyDamageToPlayer(state, m.atk, m.x, m.y);
      }
    } else {
      // Standard aggressive chaser
      moveVx = dirX * m.speed;
      moveVy = dirY * m.speed;
      if (dist <= m.attackRange + player.radius && m.attackTimer <= 0) {
        m.attackTimer = m.attackCooldownMax;
        applyDamageToPlayer(state, m.atk, m.x, m.y);
      }
    }

    // Soft separation between monsters so packs fan out visually instead of stacking on 1 pixel
    for (let j = 0; j < monsters.length; j++) {
      if (i === j) continue;
      const other = monsters[j];
      const sdx = m.x - other.x;
      const sdy = m.y - other.y;
      const minSep = m.radius + other.radius + 6;
      const sdSq = sdx * sdx + sdy * sdy;
      if (sdSq > 0 && sdSq < minSep * minSep) {
        const sd = Math.sqrt(sdSq);
        const push = ((minSep - sd) / minSep) * 125;
        moveVx += (sdx / sd) * push;
        moveVy += (sdy / sd) * push;
      }
    }

    const resolved = resolveCircleWorldCollision(
      dungeon,
      m.x + (moveVx + m.kbX) * dt,
      m.y + (moveVy + m.kbY) * dt,
      m.radius,
      destructibles
    );
    m.x = resolved.x;
    m.y = resolved.y;
  }
}

function updateBossBehavior(state, boss, dt, dist, dirX, dirY) {
  const { player, dungeon, destructibles, rng } = state;
  const hpRatio = boss.hp / boss.maxHp;

  if (hpRatio <= 0.66 && !boss.summonedPhase2) {
    boss.summonedPhase2 = true;
    boss.phase = 2;
    spawnFloatingText(state, boss.x, boss.y - 44, 'PHASE II: EMBER AWAKENING!', '#ff9233', 1.3);
    for (let s = 0; s < 2; s++) {
      const ang = (s === 0 ? -1 : 1) * 1.2;
      const sx = boss.x + Math.cos(ang) * 76;
      const sy = boss.y + Math.sin(ang) * 76;
      const add = createMonster('skitterer', sx, sy, state.floor, rng);
      add.alerted = true;
      state.monsters.push(add);
      spawnParticles(state, sx, sy, 14, { color: '#ff8c2b', speedMax: 160 });
    }
  }
  if (hpRatio <= 0.33 && !boss.summonedPhase3) {
    boss.summonedPhase3 = true;
    boss.phase = 3;
    spawnFloatingText(state, boss.x, boss.y - 44, 'WRATH OF THE ARCHON!', '#ff4d5e', 1.35);
  }

  if (boss.windupTimer > 0) {
    boss.windupTimer -= dt;
    if (boss.windupTimer <= 0) {
      if (boss.windupKind === 'cleave') {
        // Massive molten cleave + shockwave
        state.slashEffects.push({
          x: boss.x,
          y: boss.y,
          angle: boss.windupAngle,
          arc: 2.0,
          radius: 112,
          swingDir: 1,
          rarity: 'legendary',
          isBossCleave: true,
          life: 0.28,
          maxLife: 0.28,
        });
        addScreenShake(state, 8);
        const pdx = player.x - boss.x;
        const pdy = player.y - boss.y;
        const pDist = Math.hypot(pdx, pdy);
        if (
          pDist <= 112 + player.radius &&
          Math.abs(normalizeAngleDiff(Math.atan2(pdy, pdx), boss.windupAngle)) <= 1.1
        ) {
          applyDamageToPlayer(state, Math.round(boss.atk * 1.3), boss.x, boss.y);
        }
      } else {
        // Radial ring of blazing orbs
        const count = boss.phase >= 2 ? 10 : 8;
        const baseA = boss.windupAngle;
        for (let k = 0; k < count; k++) {
          const a = baseA + (k / count) * Math.PI * 2;
          state.projectiles.push({
            x: boss.x + Math.cos(a) * 28,
            y: boss.y + Math.sin(a) * 28,
            vx: Math.cos(a) * 235,
            vy: Math.sin(a) * 235,
            radius: 8,
            damage: boss.atk,
            color: boss.colorAccent,
            coreColor: '#fff3c4',
            fromPlayer: false,
            life: 2.8,
          });
        }
        addScreenShake(state, 6);
      }
    }
    const stillPos = resolveCircleWorldCollision(
      dungeon,
      boss.x + boss.kbX * dt,
      boss.y + boss.kbY * dt,
      boss.radius,
      destructibles
    );
    boss.x = stillPos.x;
    boss.y = stillPos.y;
    return;
  }

  boss.attackTimer -= dt * (boss.phase >= 3 ? 1.28 : 1.0);
  const moveVx = dirX * boss.speed;
  const moveVy = dirY * boss.speed;

  if (boss.attackTimer <= 0) {
    boss.patternIndex = (boss.patternIndex + 1) % 2;
    boss.windupAngle = Math.atan2(player.y - boss.y, player.x - boss.x);
    if (dist <= 122 || boss.patternIndex === 0) {
      boss.windupKind = 'cleave';
      boss.windupDuration = 0.62;
      boss.windupTimer = 0.62;
    } else {
      boss.windupKind = 'volley';
      boss.windupDuration = 0.55;
      boss.windupTimer = 0.55;
    }
    boss.attackTimer = boss.attackCooldownMax;
  }

  const nextPos = resolveCircleWorldCollision(
    dungeon,
    boss.x + (moveVx + boss.kbX) * dt,
    boss.y + (moveVy + boss.kbY) * dt,
    boss.radius,
    destructibles
  );
  boss.x = nextPos.x;
  boss.y = nextPos.y;
}

export function updateProjectilesAndEffects(state, dt) {
  const { dungeon, player, projectiles, particles, floatingTexts, slashEffects, shockwaves } = state;

  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;

    if (state.rng.chance(0.45)) {
      particles.push({
        x: p.x,
        y: p.y,
        vx: state.rng.range(-18, 18),
        vy: state.rng.range(-18, 18),
        size: p.radius * 0.55,
        life: 0.18,
        maxLife: 0.18,
        color: p.color,
        glow: true,
        drag: 4,
      });
    }

    const tx = Math.floor(p.x / TILE_SIZE);
    const ty = Math.floor(p.y / TILE_SIZE);
    const tile = dungeon.tiles[ty]?.[tx] ?? TILE.VOID;
    if (tile === TILE.WALL || tile === TILE.VOID || tile === TILE.DOOR_CLOSED || p.life <= 0) {
      spawnParticles(state, p.x, p.y, 7, { color: p.color, speedMax: 115 });
      projectiles.splice(i, 1);
      continue;
    }

    if (!p.fromPlayer) {
      const dist = Math.hypot(p.x - player.x, p.y - player.y);
      if (dist <= p.radius + player.radius) {
        applyDamageToPlayer(state, p.damage, p.x, p.y);
        projectiles.splice(i, 1);
      }
    }
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    const damp = Math.exp(-(pt.drag || 3.5) * dt);
    pt.vx *= damp;
    pt.vy *= damp;
    pt.life -= dt;
    if (pt.life <= 0) particles.splice(i, 1);
  }

  for (let i = floatingTexts.length - 1; i >= 0; i--) {
    const ft = floatingTexts[i];
    ft.x += ft.vx * dt;
    ft.y += ft.vy * dt;
    ft.vy *= Math.exp(-3.2 * dt);
    ft.life -= dt;
    if (ft.life <= 0) floatingTexts.splice(i, 1);
  }

  for (let i = slashEffects.length - 1; i >= 0; i--) {
    slashEffects[i].life -= dt;
    if (slashEffects[i].life <= 0) slashEffects.splice(i, 1);
  }

  for (let i = shockwaves.length - 1; i >= 0; i--) {
    const sw = shockwaves[i];
    sw.life -= dt;
    const progress = 1 - Math.max(0, sw.life / sw.maxLife);
    sw.radius = 14 + (sw.maxRadius - 14) * progress;
    if (sw.life <= 0) shockwaves.splice(i, 1);
  }
}
