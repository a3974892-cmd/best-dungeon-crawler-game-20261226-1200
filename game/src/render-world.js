// 2.5D top-down dungeon world renderer: stone tiles, extruded walls, dynamic torchlight, props, loot, monsters, bosses, and effects

import { TILE, TILE_SIZE } from './dungeon-gen.js';
import { tileHash } from './prng.js';
import { RARITIES } from './palettes.js';

let lightCanvas = null;
let lightCtx = null;

function ensureLightLayer(width, height) {
  if (!lightCanvas) {
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = width;
    lightCanvas.height = height;
    lightCtx = lightCanvas.getContext('2d');
  } else if (lightCanvas.width !== width || lightCanvas.height !== height) {
    lightCanvas.width = width;
    lightCanvas.height = height;
  }
  return { lightCanvas, lightCtx };
}

export function drawVectorItemIcon(ctx, iconKey, cx, cy, size = 18, color = '#ffffff') {
  ctx.save();
  ctx.translate(cx, cy);
  const s = size / 20;
  ctx.scale(s, s);
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (iconKey === 'gold') {
    ctx.fillStyle = '#ffcf40';
    ctx.strokeStyle = '#73480a';
    for (const [ox, oy] of [[-4, 3], [4, 3], [0, -3]]) {
      ctx.beginPath();
      ctx.arc(ox, oy, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (iconKey === 'potion_heal' || iconKey === 'potion_fury') {
    const liquid = iconKey === 'potion_heal' ? '#ff3b5c' : '#ff922b';
    ctx.fillStyle = '#c8d6e8';
    ctx.fillRect(-3, -10, 6, 4);
    ctx.beginPath();
    ctx.arc(0, 2, 8, 0, Math.PI * 2);
    ctx.fillStyle = liquid;
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.arc(-3, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (iconKey === 'scroll_nova') {
    ctx.fillStyle = '#f2e2ba';
    ctx.strokeStyle = '#755429';
    ctx.fillRect(-7, -8, 14, 16);
    ctx.strokeRect(-7, -8, 14, 16);
    ctx.strokeStyle = '#38c8ff';
    ctx.beginPath();
    ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
    ctx.stroke();
  } else if (iconKey === 'axe' || iconKey === 'halberd') {
    ctx.strokeStyle = '#a87948';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-8, 8);
    ctx.lineTo(7, -7);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.strokeStyle = '#141824';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(2, -9);
    ctx.quadraticCurveTo(12, -4, 8, 5);
    ctx.quadraticCurveTo(3, 1, 0, -3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (iconKey === 'armor' || iconKey === 'plate' || iconKey === 'cloak') {
    ctx.fillStyle = color;
    ctx.strokeStyle = '#141824';
    ctx.beginPath();
    ctx.moveTo(-7, -8);
    ctx.lineTo(-3, -10);
    ctx.lineTo(3, -10);
    ctx.lineTo(7, -8);
    ctx.lineTo(9, -2);
    ctx.lineTo(6, 9);
    ctx.lineTo(-6, 9);
    ctx.lineTo(-9, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(0, 6);
    ctx.stroke();
  } else if (iconKey && iconKey.startsWith('ring')) {
    ctx.strokeStyle = '#ffcf48';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 2, 6.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(5, -4);
    ctx.lineTo(0, 0);
    ctx.lineTo(-5, -4);
    ctx.closePath();
    ctx.fill();
  } else {
    // Default sword / sunblade
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-7, 7);
    ctx.lineTo(8, -8);
    ctx.stroke();
    ctx.strokeStyle = '#ffd257';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.lineTo(0, 6);
    ctx.stroke();
  }

  ctx.restore();
}

export function renderDungeonWorld(ctx, state) {
  const { dungeon, player, monsters, destructibles, drops, projectiles, particles, floatingTexts, slashEffects, shockwaves, camera, time } = state;
  const { biome } = dungeon;

  ctx.save();
  ctx.fillStyle = biome.voidBg;
  ctx.fillRect(0, 0, 1280, 720);

  const shakeX = camera.shake > 0 ? Math.sin(time * 47) * camera.shake * 0.7 : 0;
  const shakeY = camera.shake > 0 ? Math.cos(time * 53) * camera.shake * 0.7 : 0;
  const camX = Math.round(camera.x - 640 + shakeX);
  const camY = Math.round(camera.y - 360 + shakeY);

  ctx.translate(-camX, -camY);

  const minTx = Math.max(0, Math.floor(camX / TILE_SIZE) - 2);
  const maxTx = Math.min(dungeon.width - 1, Math.ceil((camX + 1280) / TILE_SIZE) + 2);
  const minTy = Math.max(0, Math.floor(camY / TILE_SIZE) - 2);
  const maxTy = Math.min(dungeon.height - 1, Math.ceil((camY + 720) / TILE_SIZE) + 2);

  // 1. Floor tiles & stairwells
  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (!dungeon.explored[ty][tx]) continue;
      const t = dungeon.tiles[ty][tx];
      if (t === TILE.VOID || t === TILE.WALL) continue;

      const x = tx * TILE_SIZE;
      const y = ty * TILE_SIZE;
      const h = tileHash(tx, ty, dungeon.floorNumber);

      ctx.fillStyle = h < 0.34 ? biome.floorDark : h < 0.72 ? biome.floorBase : biome.floorAlt;
      ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

      // Stone flagstone bevels & seams
      ctx.strokeStyle = biome.floorSeam;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);

      // Sub-slab stone lines
      if (h > 0.25 && h < 0.85) {
        ctx.beginPath();
        ctx.moveTo(x + 12, y + 24);
        ctx.lineTo(x + 38, y + 24);
        ctx.stroke();
      }

      // Biome accent details (moss tufts, glowing ember cracks, water puddles, astral runes)
      if (h > 0.81) {
        ctx.fillStyle = biome.floorAccent;
        if (biome.accentType === 'ember') {
          ctx.globalAlpha = 0.65 + 0.25 * Math.sin(time * 4 + h * 12);
          ctx.beginPath();
          ctx.moveTo(x + 10, y + 14);
          ctx.lineTo(x + 24, y + 26);
          ctx.lineTo(x + 36, y + 19);
          ctx.strokeStyle = biome.floorAccent;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.globalAlpha = 1;
        } else {
          ctx.globalAlpha = 0.42;
          ctx.beginPath();
          ctx.arc(x + 16 + (h * 17) % 16, y + 16 + (h * 23) % 16, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }

      // Wall drop shadow from northern wall
      if (ty > 0 && dungeon.tiles[ty - 1][tx] === TILE.WALL) {
        const grad = ctx.createLinearGradient(x, y, x, y + 18);
        grad.addColorStop(0, 'rgba(0, 0, 0, 0.58)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, TILE_SIZE, 18);
      }

      if (t === TILE.STAIRS) {
        drawStairsTile(ctx, x, y, dungeon.stairs.locked, time);
      } else if (t === TILE.DOOR_OPEN) {
        ctx.fillStyle = '#5c3d28';
        ctx.fillRect(x + 2, y + 4, 6, TILE_SIZE - 8);
        ctx.fillRect(x + TILE_SIZE - 8, y + 4, 6, TILE_SIZE - 8);
      }
    }
  }

  // 2. Ornate floor rugs & ritual carpets
  for (const rug of dungeon.rugs) {
    const rtx = Math.floor((rug.x + rug.w * 0.5) / TILE_SIZE);
    const rty = Math.floor((rug.y + rug.h * 0.5) / TILE_SIZE);
    if (!dungeon.explored[rty]?.[rtx]) continue;

    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fillRect(rug.x + 3, rug.y + 4, rug.w, rug.h);
    ctx.fillStyle = biome.rugPrimary;
    ctx.fillRect(rug.x, rug.y, rug.w, rug.h);
    ctx.strokeStyle = biome.rugBorder;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(rug.x + 5, rug.y + 5, rug.w - 10, rug.h - 10);

    // Center geometric diamond/sigil on rug
    const cx = rug.x + rug.w * 0.5;
    const cy = rug.y + rug.h * 0.5;
    ctx.strokeStyle = 'rgba(255, 224, 150, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.min(rug.w, rug.h) * 0.24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 3. Floor bone/grate decals
  for (const dec of dungeon.decals) {
    const tx = Math.floor(dec.x / TILE_SIZE);
    const ty = Math.floor(dec.y / TILE_SIZE);
    if (!dungeon.explored[ty]?.[tx]) continue;
    drawFloorDecal(ctx, dec);
  }

  // 4. Walls and closed doors (extruded 2.5D top + front brick face)
  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (!dungeon.explored[ty][tx]) continue;
      const t = dungeon.tiles[ty][tx];
      const x = tx * TILE_SIZE;
      const y = ty * TILE_SIZE;

      if (t === TILE.WALL) {
        const southIsOpen = ty + 1 < dungeon.height && dungeon.tiles[ty + 1][tx] >= TILE.FLOOR;
        if (southIsOpen) {
          // Top roof cap + south-facing stone masonry wall
          const capH = 26;
          ctx.fillStyle = biome.wallTop;
          ctx.fillRect(x, y, TILE_SIZE, capH);
          ctx.fillStyle = biome.wallTopBevel;
          ctx.fillRect(x, y + capH - 3, TILE_SIZE, 3);

          ctx.fillStyle = biome.wallFront;
          ctx.fillRect(x, y + capH, TILE_SIZE, TILE_SIZE - capH);

          // Brick courses on front face
          ctx.strokeStyle = biome.wallBrickLine;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(x, y + capH + 11);
          ctx.lineTo(x + TILE_SIZE, y + capH + 11);
          ctx.moveTo(x + 24, y + capH);
          ctx.lineTo(x + 24, y + capH + 11);
          ctx.moveTo(x + 12, y + capH + 11);
          ctx.lineTo(x + 12, y + TILE_SIZE);
          ctx.moveTo(x + 36, y + capH + 11);
          ctx.lineTo(x + 36, y + TILE_SIZE);
          ctx.stroke();
        } else {
          ctx.fillStyle = biome.wallTop;
          ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
          ctx.strokeStyle = biome.wallBrickLine;
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
        }
      } else if (t === TILE.DOOR_CLOSED) {
        drawClosedDoor(ctx, x, y);
      }
    }
  }

  // 5. Shockwaves on the ground
  for (const sw of shockwaves) {
    const alpha = Math.max(0, sw.life / sw.maxLife);
    ctx.save();
    ctx.strokeStyle = sw.color;
    ctx.globalAlpha = alpha * 0.85;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 6. Y-sorted pillars, braziers, chests, destructibles, loot drops, monsters, and player
  const renderables = [];

  for (const p of dungeon.pillars) {
    if (!dungeon.explored[p.ty]?.[p.tx]) continue;
    renderables.push({ y: p.y + 16, draw: () => drawPillar(ctx, p, biome) });
  }

  for (const torch of dungeon.torches) {
    if (!dungeon.explored[torch.ty]?.[torch.tx]) continue;
    renderables.push({ y: torch.y + 10, draw: () => drawBrazier(ctx, torch, biome, time) });
  }

  for (const chest of dungeon.chests) {
    if (!dungeon.explored[chest.ty]?.[chest.tx]) continue;
    renderables.push({ y: chest.y + 12, draw: () => drawChest(ctx, chest, time) });
  }

  for (const prop of destructibles) {
    if (!dungeon.explored[prop.ty]?.[prop.tx]) continue;
    renderables.push({ y: prop.y + 10, draw: () => drawDestructible(ctx, prop) });
  }

  for (const drop of drops) {
    const tx = Math.floor(drop.x / TILE_SIZE);
    const ty = Math.floor(drop.y / TILE_SIZE);
    if (!dungeon.explored[ty]?.[tx]) continue;
    renderables.push({ y: drop.y + 6, draw: () => drawLootDrop(ctx, drop, time) });
  }

  for (const m of monsters) {
    const tx = Math.floor(m.x / TILE_SIZE);
    const ty = Math.floor(m.y / TILE_SIZE);
    if (!dungeon.visible[ty]?.[tx] && !m.isBoss) continue;
    renderables.push({ y: m.y + m.radius * 0.5, draw: () => drawMonster(ctx, m, time) });
  }

  renderables.push({ y: player.y + 12, draw: () => drawPlayer(ctx, player, time) });

  renderables.sort((a, b) => a.y - b.y);
  for (const item of renderables) {
    item.draw();
  }

  // 7. Sword slash arcs, projectiles, and particles (above entities)
  for (const slash of slashEffects) {
    drawSlashArc(ctx, slash);
  }

  for (const proj of projectiles) {
    ctx.save();
    ctx.fillStyle = proj.color;
    ctx.shadowColor = proj.color;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = proj.coreColor || '#ffffff';
    ctx.beginPath();
    ctx.arc(proj.x, proj.y, proj.radius * 0.48, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (const pt of particles) {
    const alpha = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    if (pt.glow) {
      ctx.shadowColor = pt.color;
      ctx.shadowBlur = 8;
    }
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 8. Dim unexplored / out-of-sight tiles subtly before dynamic lighting pass
  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (!dungeon.explored[ty][tx]) continue;
      if (!dungeon.visible[ty][tx]) {
        ctx.fillStyle = 'rgba(6, 8, 14, 0.46)';
        ctx.fillRect(tx * TILE_SIZE, ty * TILE_SIZE, TILE_SIZE, TILE_SIZE);
      }
    }
  }

  ctx.restore();

  // 9. Atmospheric Torchlight & Lantern Darkness Vignette
  renderTorchlightOverlay(ctx, state, camX, camY);

  // 10. Crisp world-space floating labels, loot tags, monster health bars, and damage numbers (above darkness so 100% readable)
  ctx.save();
  ctx.translate(-camX, -camY);

  for (const drop of drops) {
    const tx = Math.floor(drop.x / TILE_SIZE);
    const ty = Math.floor(drop.y / TILE_SIZE);
    if (!dungeon.visible[ty]?.[tx]) continue;
    drawLootLabel(ctx, drop, player, time);
  }

  for (const m of monsters) {
    const tx = Math.floor(m.x / TILE_SIZE);
    const ty = Math.floor(m.y / TILE_SIZE);
    if (!dungeon.visible[ty]?.[tx] && !m.isBoss) continue;
    drawMonsterHealthBar(ctx, m);
  }

  for (const ft of floatingTexts) {
    const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
    ctx.save();
    ctx.globalAlpha = alpha;
    const fontPx = Math.round(18 * (ft.scale || 1));
    ctx.font = `900 ${fontPx}px "Trebuchet MS", "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(8, 10, 16, 0.92)';
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }

  ctx.restore();
}

function renderTorchlightOverlay(ctx, state, camX, camY) {
  const { dungeon, player, drops, projectiles, time } = state;
  const { biome } = dungeon;
  const { lightCanvas: lc, lightCtx: lctx } = ensureLightLayer(1280, 720);

  // Fill with atmospheric darkness (keep ambient high enough that stone brickwork and silhouettes look rich in screenshots)
  lctx.globalCompositeOperation = 'source-over';
  lctx.fillStyle = 'rgba(7, 9, 16, 0.56)';
  lctx.fillRect(0, 0, 1280, 720);

  // Punch out soft radial light pools
  lctx.globalCompositeOperation = 'destination-out';

  const punchLight = (wx, wy, radius, intensity = 0.95) => {
    const sx = wx - camX;
    const sy = wy - camY;
    if (sx < -radius || sx > 1280 + radius || sy < -radius || sy > 720 + radius) return;
    const g = lctx.createRadialGradient(sx, sy, radius * 0.1, sx, sy, radius);
    g.addColorStop(0, `rgba(0, 0, 0, ${intensity})`);
    g.addColorStop(0.55, `rgba(0, 0, 0, ${intensity * 0.65})`);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    lctx.fillStyle = g;
    lctx.beginPath();
    lctx.arc(sx, sy, radius, 0, Math.PI * 2);
    lctx.fill();
  };

  const playerFlicker = 1 + Math.sin(time * 7.5) * 0.025;
  punchLight(player.x, player.y, 330 * playerFlicker, 0.96);

  for (const torch of dungeon.torches) {
    if (!dungeon.explored[torch.ty]?.[torch.tx]) continue;
    const fl = 1 + Math.sin(time * 9 + torch.phase) * 0.05;
    punchLight(torch.x, torch.y, torch.radius * fl, 0.9);
  }

  for (const drop of drops) {
    punchLight(drop.x, drop.y, 85, 0.55);
  }

  for (const proj of projectiles) {
    punchLight(proj.x, proj.y, 68, 0.55);
  }

  ctx.drawImage(lc, 0, 0);

  // Warm additive torch bloom on top of world
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const [tr, tg, tb] = biome.torchGlowRgb;

  const addWarmGlow = (wx, wy, radius, alpha) => {
    const sx = wx - camX;
    const sy = wy - camY;
    if (sx < -radius || sx > 1280 + radius || sy < -radius || sy > 720 + radius) return;
    const g = ctx.createRadialGradient(sx, sy, 4, sx, sy, radius);
    g.addColorStop(0, `rgba(${tr}, ${tg}, ${tb}, ${alpha})`);
    g.addColorStop(0.5, `rgba(${tr}, ${tg}, ${tb}, ${alpha * 0.35})`);
    g.addColorStop(1, `rgba(${tr}, ${tg}, ${tb}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, radius, 0, Math.PI * 2);
    ctx.fill();
  };

  addWarmGlow(player.x, player.y, 220, 0.16);
  for (const torch of dungeon.torches) {
    if (!dungeon.explored[torch.ty]?.[torch.tx]) continue;
    const fl = 1 + Math.sin(time * 10 + torch.phase) * 0.06;
    addWarmGlow(torch.x, torch.y - 6, 175 * fl, 0.24);
  }
  ctx.restore();
}

function drawStairsTile(ctx, x, y, locked, time) {
  ctx.save();
  ctx.fillStyle = '#11151f';
  ctx.fillRect(x + 4, y + 4, TILE_SIZE - 8, TILE_SIZE - 8);

  // Descending stone steps
  for (let s = 0; s < 4; s++) {
    const inset = 6 + s * 4;
    ctx.fillStyle = `rgb(${56 - s * 10}, ${66 - s * 11}, ${84 - s * 12})`;
    ctx.fillRect(x + inset, y + inset, TILE_SIZE - inset * 2, 8);
  }

  ctx.strokeStyle = locked ? '#ff4d5e' : '#5ce6ff';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 4, y + 4, TILE_SIZE - 8, TILE_SIZE - 8);

  if (locked) {
    // Iron lock seal bars when boss is alive
    ctx.strokeStyle = '#ff5964';
    ctx.beginPath();
    ctx.moveTo(x + 8, y + 8);
    ctx.lineTo(x + TILE_SIZE - 8, y + TILE_SIZE - 8);
    ctx.moveTo(x + TILE_SIZE - 8, y + 8);
    ctx.lineTo(x + 8, y + TILE_SIZE - 8);
    ctx.stroke();
  } else {
    const pulse = 0.4 + 0.25 * Math.sin(time * 4);
    ctx.fillStyle = `rgba(92, 230, 255, ${pulse})`;
    ctx.fillRect(x + 8, y + 8, TILE_SIZE - 16, TILE_SIZE - 16);
  }
  ctx.restore();
}

function drawClosedDoor(ctx, x, y) {
  ctx.save();
  ctx.fillStyle = '#4f3321';
  ctx.fillRect(x + 2, y + 6, TILE_SIZE - 4, TILE_SIZE - 10);
  ctx.strokeStyle = '#24150c';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 2, y + 6, TILE_SIZE - 4, TILE_SIZE - 10);
  // Iron bands & rivets
  ctx.fillStyle = '#7c879c';
  ctx.fillRect(x + 4, y + 14, TILE_SIZE - 8, 5);
  ctx.fillRect(x + 4, y + 30, TILE_SIZE - 8, 5);
  ctx.fillStyle = '#ffd257';
  ctx.beginPath();
  ctx.arc(x + TILE_SIZE * 0.5, y + 24, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFloorDecal(ctx, dec) {
  ctx.save();
  ctx.translate(dec.x, dec.y);
  ctx.rotate(dec.rot);
  if (dec.kind === 'grate') {
    ctx.fillStyle = '#141923';
    ctx.fillRect(-10, -10, 20, 20);
    ctx.strokeStyle = '#404b5e';
    ctx.lineWidth = 2;
    ctx.strokeRect(-10, -10, 20, 20);
    for (let o = -6; o <= 6; o += 6) {
      ctx.beginPath();
      ctx.moveTo(o, -10);
      ctx.lineTo(o, 10);
      ctx.stroke();
    }
  } else if (dec.kind === 'bones' || dec.kind === 'skull') {
    ctx.strokeStyle = '#d2cbb8';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-7, -4);
    ctx.lineTo(7, 4);
    ctx.moveTo(-6, 5);
    ctx.lineTo(6, -5);
    ctx.stroke();
    ctx.fillStyle = '#e3decb';
    ctx.beginPath();
    ctx.arc(0, -1, 4.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = 'rgba(15, 19, 28, 0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-9, -3);
    ctx.lineTo(0, 2);
    ctx.lineTo(8, -5);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPillar(ctx, p, biome) {
  const x = p.tx * TILE_SIZE;
  const y = p.ty * TILE_SIZE;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 18, 20, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = biome.wallFront;
  ctx.fillRect(x + 7, y - 6, TILE_SIZE - 14, TILE_SIZE + 2);
  ctx.fillStyle = biome.wallTop;
  ctx.fillRect(x + 5, y - 10, TILE_SIZE - 10, 18);
  ctx.strokeStyle = biome.wallTopBevel;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 5, y - 10, TILE_SIZE - 10, 18);
  ctx.restore();
}

function drawBrazier(ctx, torch, biome, time) {
  ctx.save();
  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(torch.x, torch.y + 10, 13, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Iron tripod bowl
  ctx.fillStyle = '#333b4d';
  ctx.strokeStyle = '#181c26';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(torch.x, torch.y, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Glowing coal bed + dancing flame tongues
  const flicker = Math.sin(time * 13 + torch.phase) * 2.4;
  ctx.fillStyle = biome.torchPrimary;
  ctx.beginPath();
  ctx.arc(torch.x, torch.y - 2, 8.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(torch.x - 7, torch.y - 2);
  ctx.quadraticCurveTo(torch.x + flicker, torch.y - 23, torch.x + 7, torch.y - 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = biome.torchCore;
  ctx.beginPath();
  ctx.arc(torch.x + flicker * 0.3, torch.y - 6, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawChest(ctx, chest, time) {
  ctx.save();
  ctx.translate(chest.x, chest.y);

  // Drop shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.beginPath();
  ctx.ellipse(0, 11, 18, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  const isGilded = chest.tier === 'gilded';
  const woodColor = isGilded ? '#6e283b' : '#6e4526';
  const trimColor = isGilded ? '#ffcf48' : '#9aa7bd';

  // Chest body
  ctx.fillStyle = woodColor;
  ctx.strokeStyle = '#1c120b';
  ctx.lineWidth = 2;
  ctx.fillRect(-15, -9, 30, 20);
  ctx.strokeRect(-15, -9, 30, 20);

  if (chest.opened) {
    // Open lid showing dark interior + golden glint
    ctx.fillStyle = '#18121e';
    ctx.fillRect(-13, -7, 26, 9);
    ctx.fillStyle = '#ffd859';
    ctx.beginPath();
    ctx.arc(0, -2, 4 + Math.sin(time * 6) * 0.8, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Arched lid + trim straps
    ctx.fillStyle = trimColor;
    ctx.fillRect(-15, -2, 30, 4);
    ctx.fillRect(-10, -9, 4, 20);
    ctx.fillRect(6, -9, 4, 20);
    ctx.fillStyle = '#ffe066';
    ctx.fillRect(-3, -4, 6, 7);
  }

  ctx.restore();
}

function drawDestructible(ctx, prop) {
  ctx.save();
  ctx.translate(prop.x, prop.y);
  if (prop.broken) {
    // Broken wood splinters on floor
    ctx.strokeStyle = '#6e4929';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-10, -4);
    ctx.lineTo(8, 5);
    ctx.moveTo(-7, 6);
    ctx.lineTo(9, -5);
    ctx.stroke();
    ctx.restore();
    return;
  }

  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 10, 14, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  if (prop.kind === 'barrel') {
    ctx.fillStyle = prop.hitFlash > 0 ? '#ffffff' : '#85532d';
    ctx.strokeStyle = '#29170b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#586275';
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.fillStyle = prop.hitFlash > 0 ? '#ffffff' : '#966538';
    ctx.strokeStyle = '#2b190b';
    ctx.lineWidth = 2;
    ctx.fillRect(-12, -12, 24, 24);
    ctx.strokeRect(-12, -12, 24, 24);
    ctx.beginPath();
    ctx.moveTo(-12, -12);
    ctx.lineTo(12, 12);
    ctx.stroke();
  }
  ctx.restore();
}

function drawLootDrop(ctx, drop, time) {
  const rarity = RARITIES[drop.rarity] || RARITIES.common;
  const bob = Math.sin(time * 4.5 + drop.bobPhase) * 3.5;

  ctx.save();
  ctx.translate(drop.x, drop.y);

  // Vertical rarity light pillar for rare+ items
  if (rarity.rank >= 1 || drop.kind === 'gear') {
    const beamGrad = ctx.createLinearGradient(0, 4, 0, -48);
    beamGrad.addColorStop(0, rarity.beam);
    beamGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = beamGrad;
    ctx.fillRect(-10, -48, 20, 52);
  }

  // Pulsing ground rune ring
  ctx.strokeStyle = rarity.color;
  ctx.globalAlpha = 0.65 + 0.25 * Math.sin(time * 5 + drop.bobPhase);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 6, 13, 6.5, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Floating orb backing + vector item icon
  ctx.fillStyle = rarity.bg;
  ctx.strokeStyle = rarity.color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, -4 + bob, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  drawVectorItemIcon(ctx, drop.icon, 0, -4 + bob, 16, rarity.color);
  ctx.restore();
}

function drawLootLabel(ctx, drop, player, time) {
  const dist = Math.hypot(drop.x - player.x, drop.y - player.y);
  const rarity = RARITIES[drop.rarity] || RARITIES.common;
  // Show labels for all gear & potions within camera or nearby gold
  if (drop.kind === 'gold' && dist > 180) return;

  const bob = Math.sin(time * 4.5 + drop.bobPhase) * 2;
  const labelY = drop.y - 26 + bob;

  ctx.save();
  ctx.font = 'bold 12px "Trebuchet MS", "Segoe UI", sans-serif';
  const text = drop.name;
  const w = ctx.measureText(text).width + 14;
  const x = Math.round(drop.x - w * 0.5);
  const y = Math.round(labelY - 16);

  ctx.fillStyle = 'rgba(10, 13, 22, 0.88)';
  ctx.strokeStyle = rarity.color;
  ctx.lineWidth = 1.5;
  ctx.fillRect(x, y, w, 19);
  ctx.strokeRect(x, y, w, 19);

  ctx.fillStyle = rarity.color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, drop.x, y + 9.5);
  ctx.restore();
}

function drawPlayer(ctx, player, time) {
  // Dash afterimages
  for (const img of player.afterimages) {
    ctx.save();
    ctx.globalAlpha = (img.life / img.maxLife) * 0.45;
    ctx.fillStyle = '#5ce6ff';
    ctx.beginPath();
    ctx.arc(img.x, img.y, player.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(player.x, player.y);

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 16, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Aegis shield aura or Ember Fury aura
  if (player.aegisTimer > 0) {
    ctx.strokeStyle = '#5ce6ff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 23 + Math.sin(time * 8) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (player.furyTimer > 0) {
    ctx.strokeStyle = '#ff8c2b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 20 + Math.cos(time * 10) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }

  const bob = Math.sin(player.walkCycle) * 2.2;
  const aim = player.aimAngle;

  // Crimson & gold Lantern-Bearer cloak
  ctx.fillStyle = player.hitFlash > 0 ? '#ffffff' : '#9e2438';
  ctx.strokeStyle = '#161a24';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 1 + bob * 0.5, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Steel shoulder pauldrons oriented perpendicular to aim
  ctx.save();
  ctx.rotate(aim);

  // Off-hand glowing lantern held forward-left
  ctx.fillStyle = '#ffcf48';
  ctx.beginPath();
  ctx.arc(11, -13, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Main-hand weapon held at side or mid-swing
  const swingOffset = player.attackAnimTimer > 0 ? player.attackSwingDir * 1.15 : 0.45;
  ctx.save();
  ctx.rotate(swingOffset);
  const weaponRarity = RARITIES[player.equipment.weapon?.rarity || 'common'];
  ctx.strokeStyle = weaponRarity.color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(10, 8);
  ctx.lineTo(32, 14);
  ctx.stroke();
  ctx.restore();

  // Armored helm + glowing visor slit
  ctx.fillStyle = player.hitFlash > 0 ? '#ffffff' : '#d8e3f2';
  ctx.strokeStyle = '#1a202c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, bob * 0.4, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#5ce6ff';
  ctx.fillRect(4, -4 + bob * 0.4, 5, 3);
  ctx.fillRect(4, 1 + bob * 0.4, 5, 3);

  ctx.restore();
  ctx.restore();
}

function drawMonster(ctx, m, time) {
  ctx.save();
  ctx.translate(m.x, m.y);

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
  ctx.beginPath();
  ctx.ellipse(0, m.radius * 0.72, m.radius * 1.05, m.radius * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Telegraph ring when winding up a slam or boss cleave
  if (m.windupTimer > 0) {
    ctx.strokeStyle = '#ff4d5e';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, m.isBoss ? 96 : 64, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const fill = m.hitFlash > 0 ? '#ffffff' : m.colorPrimary;
  const accent = m.hitFlash > 0 ? '#ffffff' : m.colorAccent;
  const wobble = Math.sin(m.animPhase) * 2.2;

  if (m.isBoss) {
    // Grand Armored Archon Boss silhouette with crown horns, molten core, and greatblade
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, m.radius + 6 + Math.sin(time * 5) * 2, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = fill;
    ctx.strokeStyle = '#140c12';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, wobble * 0.5, m.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Swept horns
    ctx.fillStyle = '#d9cbb8';
    ctx.beginPath();
    ctx.moveTo(-18, -16);
    ctx.lineTo(-34, -36);
    ctx.lineTo(-8, -24);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(18, -16);
    ctx.lineTo(34, -36);
    ctx.lineTo(8, -24);
    ctx.closePath();
    ctx.fill();

    // Molten chest core & eyes
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(0, 4, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff5cc';
    ctx.fillRect(-11, -10, 7, 4);
    ctx.fillRect(4, -10, 7, 4);
  } else if (m.role === 'swarmer') {
    // Spiky 6-legged Cinder Skitterer
    ctx.strokeStyle = fill;
    ctx.lineWidth = 2.5;
    for (let leg = -1; leg <= 1; leg++) {
      const ly = leg * 6;
      ctx.beginPath();
      ctx.moveTo(-16, ly + wobble * leg);
      ctx.lineTo(16, ly - wobble * leg);
      ctx.stroke();
    }
    ctx.fillStyle = fill;
    ctx.strokeStyle = '#171214';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, m.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(-4, -3, 3, 0, Math.PI * 2);
    ctx.arc(4, -3, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (m.role === 'spitter') {
    // Hooded Bile Weaver with glowing orb sac
    ctx.fillStyle = fill;
    ctx.strokeStyle = '#101c14';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -m.radius - 4);
    ctx.lineTo(m.radius + 2, m.radius - 2);
    ctx.lineTo(-m.radius - 2, m.radius - 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(0, 2 + wobble * 0.4, 6.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (m.role === 'tank') {
    // Heavy octagonal Ironclad Brute with pauldrons
    ctx.fillStyle = fill;
    ctx.strokeStyle = '#161822';
    ctx.lineWidth = 2.5;
    ctx.fillRect(-m.radius, -m.radius * 0.85 + wobble * 0.3, m.radius * 2, m.radius * 1.7);
    ctx.strokeRect(-m.radius, -m.radius * 0.85 + wobble * 0.3, m.radius * 2, m.radius * 1.7);

    ctx.fillStyle = accent;
    ctx.fillRect(-9, -6 + wobble * 0.3, 18, 4);
  } else {
    // Crypt Stalker / Hollow Wraith
    ctx.fillStyle = fill;
    ctx.strokeStyle = '#121822';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, wobble * 0.5, m.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(-5, -2 + wobble * 0.5, 3.2, 0, Math.PI * 2);
    ctx.arc(5, -2 + wobble * 0.5, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawMonsterHealthBar(ctx, m) {
  if (m.isBoss) {
    // Also draw world crown tag over boss
    ctx.save();
    ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffbe3b';
    ctx.fillText(m.name, m.x, m.y - m.radius - 18);
    ctx.restore();
  }
  const w = m.isBoss ? 72 : 36;
  const h = m.isBoss ? 7 : 5;
  const x = Math.round(m.x - w * 0.5);
  const y = Math.round(m.y - m.radius - 12);
  const ratio = Math.max(0, Math.min(1, m.hp / m.maxHp));

  ctx.fillStyle = 'rgba(8, 10, 16, 0.88)';
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = m.isBoss ? '#ff8c2b' : '#ff4757';
  ctx.fillRect(x, y, Math.round(w * ratio), h);
}

function drawSlashArc(ctx, slash) {
  const t = 1 - slash.life / slash.maxLife;
  const alpha = Math.max(0, 1 - t * 0.85);
  const rarity = RARITIES[slash.rarity] || RARITIES.common;
  const startAngle = slash.angle - slash.arc * 0.5;
  const endAngle = slash.angle + slash.arc * 0.5;

  ctx.save();
  ctx.translate(slash.x, slash.y);
  ctx.globalAlpha = alpha;

  // Outer glowing crescent ribbon
  ctx.strokeStyle = slash.isBossCleave ? '#ff6e2b' : rarity.color;
  ctx.lineWidth = slash.isBossCleave ? 16 : 12;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, slash.radius * (0.88 + 0.12 * t), startAngle, endAngle);
  ctx.stroke();

  // White-hot inner blade edge
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, slash.radius * (0.92 + 0.1 * t), startAngle + 0.08, endAngle - 0.08);
  ctx.stroke();

  ctx.restore();
}
