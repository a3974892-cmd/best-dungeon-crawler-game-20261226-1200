// Complete Dungeon Crawler HUD, Minimap, Hotbar, Boss Health Bar, Inventory & Character Sheet, and Overlays

import { TILE } from './dungeon-gen.js';
import { RARITIES } from './palettes.js';
import { formatItemStatLine } from './items.js';
import { drawVectorItemIcon } from './render-world.js';

function drawPanelBox(ctx, x, y, w, h, borderColor = '#5b6882', bgAlpha = 0.9) {
  ctx.save();
  ctx.fillStyle = `rgba(13, 17, 26, ${bgAlpha})`;
  ctx.fillRect(x, y, w, h);

  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);

  // Inner metallic corner rivets
  ctx.fillStyle = '#c8a762';
  for (const [rx, ry] of [
    [x + 5, y + 5],
    [x + w - 7, y + 5],
    [x + 5, y + h - 7],
    [x + w - 7, y + h - 7],
  ]) {
    ctx.fillRect(rx, ry, 3, 3);
  }
  ctx.restore();
}

export function renderHudAndOverlays(ctx, state) {
  drawTopLeftStatusPanel(ctx, state);
  drawTopCenterQuestAndBossHeader(ctx, state);
  drawMinimapPanel(ctx, state);
  drawBottomHotbar(ctx, state);
  drawControlsFooter(ctx, state);

  if (state.ui.inventoryOpen) {
    drawInventoryPanel(ctx, state);
  }
  if (state.ui.mapExpanded) {
    drawExpandedMapModal(ctx, state);
  }
  if (state.ui.helpOpen) {
    drawHelpModal(ctx);
  }
  if (state.mode === 'title') {
    drawTitleOverlay(ctx, state);
  } else if (state.mode === 'paused') {
    drawPauseOverlay(ctx);
  } else if (state.mode === 'dead') {
    drawDeathOverlay(ctx, state);
  }
}

function drawTopLeftStatusPanel(ctx, state) {
  const { player, floor } = state;
  drawPanelBox(ctx, 18, 16, 326, 122, '#697896', 0.92);

  // Level badge shield
  ctx.save();
  ctx.fillStyle = '#252f45';
  ctx.strokeStyle = '#ffcf48';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(48, 46, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffcf48';
  ctx.font = 'bold 10px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LVL', 48, 40);
  ctx.font = '900 16px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(player.level), 48, 56);

  // Health Bar
  const barX = 78;
  const barW = 248;
  const hpRatio = Math.max(0, Math.min(1, player.hp / player.maxHp));
  ctx.fillStyle = '#181e2c';
  ctx.fillRect(barX, 26, barW, 20);
  const hpGrad = ctx.createLinearGradient(barX, 26, barX + barW, 26);
  hpGrad.addColorStop(0, '#c91e38');
  hpGrad.addColorStop(1, '#ff4d5e');
  ctx.fillStyle = hpGrad;
  ctx.fillRect(barX, 26, Math.round(barW * hpRatio), 20);
  ctx.strokeStyle = '#47536b';
  ctx.strokeRect(barX, 26, barW, 20);

  ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.fillText(`HP  ${Math.ceil(player.hp)} / ${player.maxHp}`, barX + 8, 41);

  // Stamina / Dash Energy Bar
  const stRatio = Math.max(0, Math.min(1, player.stamina / player.maxStamina));
  ctx.fillStyle = '#181e2c';
  ctx.fillRect(barX, 52, barW, 14);
  ctx.fillStyle = '#38b6ff';
  ctx.fillRect(barX, 52, Math.round(barW * stRatio), 14);
  ctx.strokeStyle = '#47536b';
  ctx.strokeRect(barX, 52, barW, 14);

  ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#d9f2ff';
  ctx.fillText(`STAMINA / DASH  ${Math.round(player.stamina)}%`, barX + 8, 63);

  // XP Progress Bar
  const xpRatio = Math.max(0, Math.min(1, player.xp / player.xpToNext));
  ctx.fillStyle = '#181e2c';
  ctx.fillRect(barX, 72, barW, 10);
  ctx.fillStyle = '#b96bff';
  ctx.fillRect(barX, 72, Math.round(barW * xpRatio), 10);
  ctx.strokeStyle = '#47536b';
  ctx.strokeRect(barX, 72, barW, 10);

  // Bottom stat row: Gold, ATK, DEF, Floor
  ctx.font = 'bold 14px "Trebuchet MS", sans-serif';
  drawVectorItemIcon(ctx, 'gold', 38, 112, 16, '#ffcf48');
  ctx.fillStyle = '#ffd659';
  ctx.fillText(`${player.gold}g`, 52, 117);

  ctx.fillStyle = '#ff9d5c';
  ctx.fillText(`ATK ${player.atk}`, 114, 117);

  ctx.fillStyle = '#7ad4ff';
  ctx.fillText(`DEF ${player.def}`, 182, 117);

  ctx.fillStyle = '#dce5f2';
  ctx.fillText(`FLOOR ${floor}`, 248, 117);
  ctx.restore();
}

function drawTopCenterQuestAndBossHeader(ctx, state) {
  const { dungeon, monsters, floor } = state;
  const boss = monsters.find((m) => m.isBoss);

  // Quest / Objective Banner
  const w = 440;
  const x = 640 - w * 0.5;
  drawPanelBox(ctx, x, 16, w, 52, '#697896', 0.9);

  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#9fb0cc';
  ctx.fillText(`DEPTH ${floor}  ·  ${dungeon.biome.name.toUpperCase()}`, 640, 35);

  let objectiveText = 'Objective: Explore the vault & descend the stairs [E]';
  let objColor = '#72e8ff';
  if (boss) {
    objectiveText = `Objective: Slay ${boss.name} to unseal the stairs`;
    objColor = '#ff9238';
  } else if (monsters.length > 0) {
    objectiveText = `Objective: Vanquish Vault Denizens (${monsters.length} remaining) or Descend`;
    objColor = '#ffd86b';
  }

  ctx.font = 'bold 14px "Trebuchet MS", sans-serif';
  ctx.fillStyle = objColor;
  ctx.fillText(objectiveText, 640, 56);

  // If a Boss is present, render the dramatic Boss Health Bar below the header
  if (boss) {
    const bw = 510;
    const bx = 640 - bw * 0.5;
    const by = 76;
    drawPanelBox(ctx, bx, by, bw, 48, '#b84438', 0.94);

    ctx.font = '900 14px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#ffbe3b';
    ctx.fillText(`${boss.name.toUpperCase()}  —  PHASE ${boss.phase}`, 640, by + 18);

    const barX = bx + 16;
    const barW = bw - 32;
    const ratio = Math.max(0, Math.min(1, boss.hp / boss.maxHp));
    ctx.fillStyle = '#1c0e12';
    ctx.fillRect(barX, by + 25, barW, 14);
    const bGrad = ctx.createLinearGradient(barX, by + 25, barX + barW, by + 25);
    bGrad.addColorStop(0, '#9e1928');
    bGrad.addColorStop(0.5, '#e84828');
    bGrad.addColorStop(1, '#ff9d3b');
    ctx.fillStyle = bGrad;
    ctx.fillRect(barX, by + 25, Math.round(barW * ratio), 14);
    ctx.strokeStyle = '#ffbe3b';
    ctx.strokeRect(barX, by + 25, barW, 14);

    ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${Math.ceil(boss.hp)} / ${boss.maxHp} HP`, 640, by + 36);
  } else if (state.bannerMessage && state.bannerMessage.timer > 0) {
    const bw = 480;
    const bx = 640 - bw * 0.5;
    drawPanelBox(ctx, bx, 76, bw, 34, '#ffbe3b', 0.92);
    ctx.font = 'bold 14px "Trebuchet MS", sans-serif';
    ctx.fillStyle = state.bannerMessage.color || '#ffbe3b';
    ctx.fillText(state.bannerMessage.text, 640, 98);
  }

  ctx.restore();
}

function drawMinimapPanel(ctx, state) {
  const { dungeon, player, monsters } = state;
  const panelW = 204;
  const panelH = 166;
  const px = 1280 - panelW - 18;
  const py = 16;

  drawPanelBox(ctx, px, py, panelW, panelH, '#697896', 0.92);

  ctx.save();
  ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#dce5f2';
  ctx.textAlign = 'left';
  ctx.fillText('AUTOMAP [M]', px + 12, py + 19);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#9fb0cc';
  ctx.fillText(`SCORE ${player.score}`, px + panelW - 12, py + 19);

  const mapX = px + 10;
  const mapY = py + 26;
  const mapW = panelW - 20;
  const mapH = panelH - 36;

  ctx.fillStyle = '#080b12';
  ctx.fillRect(mapX, mapY, mapW, mapH);

  const scale = Math.min(mapW / dungeon.width, mapH / dungeon.height);
  const offX = mapX + (mapW - dungeon.width * scale) * 0.5;
  const offY = mapY + (mapH - dungeon.height * scale) * 0.5;

  for (let ty = 0; ty < dungeon.height; ty++) {
    for (let tx = 0; tx < dungeon.width; tx++) {
      if (!dungeon.explored[ty][tx]) continue;
      const t = dungeon.tiles[ty][tx];
      if (t === TILE.VOID) continue;
      if (t === TILE.WALL) {
        ctx.fillStyle = '#47556e';
      } else if (t === TILE.STAIRS) {
        ctx.fillStyle = '#5ce6ff';
      } else {
        ctx.fillStyle = dungeon.visible[ty][tx] ? '#2b364a' : '#1b2230';
      }
      ctx.fillRect(
        offX + tx * scale,
        offY + ty * scale,
        Math.ceil(scale),
        Math.ceil(scale)
      );
    }
  }

  // Chest markers (gold dots)
  for (const chest of dungeon.chests) {
    if (!dungeon.explored[chest.ty]?.[chest.tx] || chest.opened) continue;
    ctx.fillStyle = '#ffcf48';
    ctx.fillRect(offX + chest.tx * scale - 1, offY + chest.ty * scale - 1, 4, 4);
  }

  // Stairs marker
  if (dungeon.explored[dungeon.stairs.ty]?.[dungeon.stairs.tx]) {
    ctx.fillStyle = dungeon.stairs.locked ? '#ff4d5e' : '#5ce6ff';
    ctx.fillRect(offX + dungeon.stairs.tx * scale - 2, offY + dungeon.stairs.ty * scale - 2, 5, 5);
  }

  // Visible enemy dots
  for (const m of monsters) {
    const mtx = Math.floor(m.x / 48);
    const mty = Math.floor(m.y / 48);
    if (!dungeon.visible[mty]?.[mtx] && !m.isBoss) continue;
    ctx.fillStyle = m.isBoss ? '#ff8c2b' : '#ff4d5e';
    const sz = m.isBoss ? 5 : 3;
    ctx.fillRect(offX + mtx * scale - 1, offY + mty * scale - 1, sz, sz);
  }

  // Player dot
  const ptx = player.x / 48;
  const pty = player.y / 48;
  ctx.fillStyle = '#5cff8d';
  ctx.beginPath();
  ctx.arc(offX + ptx * scale, offY + pty * scale, 3.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawBottomHotbar(ctx, state) {
  const { player } = state;
  const barW = 548;
  const barH = 74;
  const bx = 640 - barW * 0.5;
  const by = 720 - barH - 28;

  drawPanelBox(ctx, bx, by, barW, barH, '#697896', 0.94);

  const slots = [
    {
      key: '1 / Q',
      label: 'Crimson Draught',
      sub: `x${player.consumables.heal}`,
      icon: 'potion_heal',
      color: '#ff4d6d',
    },
    {
      key: '2',
      label: 'Ember Elixir',
      sub: player.furyTimer > 0 ? `${player.furyTimer.toFixed(1)}s` : `x${player.consumables.fury}`,
      icon: 'potion_fury',
      color: '#ff9642',
    },
    {
      key: '3',
      label: 'Aegis Scroll',
      sub: player.aegisTimer > 0 ? `${player.aegisTimer.toFixed(1)}s` : `x${player.consumables.nova}`,
      icon: 'scroll_nova',
      color: '#5ce6ff',
    },
    {
      key: 'WPN',
      label: player.equipment.weapon?.name || 'Weapon',
      sub: `+${player.equipment.weapon?.stats.atk || 0} ATK`,
      icon: player.equipment.weapon?.icon || 'sword',
      color: RARITIES[player.equipment.weapon?.rarity || 'common'].color,
    },
    {
      key: 'ARM',
      label: player.equipment.armor?.name || 'Armor',
      sub: `+${player.equipment.armor?.stats.def || 0} DEF`,
      icon: player.equipment.armor?.icon || 'armor',
      color: RARITIES[player.equipment.armor?.rarity || 'common'].color,
    },
    {
      key: 'RNG',
      label: player.equipment.ring?.name || 'Relic',
      sub: `+${Math.round((player.equipment.ring?.stats.crit || 0) * 100)}% CRT`,
      icon: player.equipment.ring?.icon || 'ring',
      color: RARITIES[player.equipment.ring?.rarity || 'common'].color,
    },
    {
      key: 'I / TAB',
      label: 'Reliquary Bag',
      sub: `${player.backpack.length}/8 Gear`,
      icon: 'gold',
      color: state.ui.inventoryOpen ? '#ffcf48' : '#dce5f2',
    },
  ];

  const slotW = 72;
  const slotH = 58;
  const startX = bx + 14;

  ctx.save();
  slots.forEach((s, idx) => {
    const sx = startX + idx * 75;
    const sy = by + 8;

    ctx.fillStyle = '#161c29';
    ctx.fillRect(sx, sy, slotW, slotH);
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(sx, sy, slotW, slotH);

    // Keybind tag top-left
    ctx.font = 'bold 10px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#9fb0cc';
    ctx.textAlign = 'left';
    ctx.fillText(s.key, sx + 5, sy + 12);

    // Icon center
    drawVectorItemIcon(ctx, s.icon, sx + slotW * 0.5, sy + 28, 18, s.color);

    // Count / stat footer
    ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(s.sub, sx + slotW * 0.5, sy + 52);
  });
  ctx.restore();
}

function drawControlsFooter(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 13, 20, 0.88)';
  ctx.fillRect(0, 698, 1280, 22);
  ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#b8c7e0';
  ctx.textAlign = 'center';
  const muteText = state.audio?.muted ? 'MUTED [N]' : 'AUDIO ON [N]';
  ctx.fillText(
    `[WASD] Move   [Click / Space] Sword Arc   [Shift] Dash   [E] Interact / Chest / Stairs   [1-3 / Q] Use Item   [I / Tab] Inventory   [M] Map   [H] Help   ${muteText}`,
    640,
    713
  );
  ctx.restore();
}

function drawInventoryPanel(ctx, state) {
  const { player } = state;
  const pw = 456;
  const ph = 472;
  const px = 1280 - pw - 22;
  const py = 192;

  drawPanelBox(ctx, px, py, pw, ph, '#d9a443', 0.96);

  ctx.save();
  ctx.font = '900 18px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#ffcf48';
  ctx.textAlign = 'left';
  ctx.fillText('RELIQUARY GEAR & ATTRIBUTES', px + 18, py + 30);

  ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#9fb0cc';
  ctx.textAlign = 'right';
  ctx.fillText('[I / TAB] Close', px + pw - 18, py + 29);

  // Equipped Gear Section (Left column)
  ctx.textAlign = 'left';
  ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#dce5f2';
  ctx.fillText('EQUIPPED RELICS', px + 18, py + 56);

  const eqSlots = [
    { key: 'weapon', title: 'WEAPON' },
    { key: 'armor', title: 'ARMOR' },
    { key: 'ring', title: 'RING' },
  ];

  eqSlots.forEach((slotDef, idx) => {
    const item = player.equipment[slotDef.key];
    const rarity = RARITIES[item?.rarity || 'common'];
    const sy = py + 66 + idx * 58;

    ctx.fillStyle = '#171e2e';
    ctx.fillRect(px + 18, sy, 256, 50);
    ctx.strokeStyle = rarity.color;
    ctx.lineWidth = 1.8;
    ctx.strokeRect(px + 18, sy, 256, 50);

    drawVectorItemIcon(ctx, item?.icon || 'sword', px + 40, sy + 25, 20, rarity.color);

    ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
    ctx.fillStyle = rarity.color;
    ctx.fillText(item ? item.name : 'Empty', px + 64, sy + 20);

    ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#b8c7e0';
    ctx.fillText(`${rarity.label} ${slotDef.title}  ·  ${formatItemStatLine(item)}`, px + 64, sy + 38);
  });

  // Character Stats Box (Right column)
  const statX = px + 286;
  const statY = py + 66;
  ctx.fillStyle = '#151b29';
  ctx.fillRect(statX, statY, 152, 166);
  ctx.strokeStyle = '#47556e';
  ctx.strokeRect(statX, statY, 152, 166);

  const statRows = [
    ['Level', `${player.level}`],
    ['Max HP', `${player.maxHp}`],
    ['Attack', `${player.atk}`],
    ['Defense', `${player.def}`],
    ['Crit Chance', `${Math.round(player.critChance * 100)}%`],
    ['Life Leech', `${Math.round(player.vamp * 100)}%`],
    ['Move Speed', `${Math.round(player.moveSpeed)}`],
    ['Slain', `${player.kills}`],
  ];

  ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
  statRows.forEach(([k, v], i) => {
    const ry = statY + 22 + i * 19;
    ctx.fillStyle = '#9fb0cc';
    ctx.textAlign = 'left';
    ctx.fillText(k, statX + 10, ry);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.fillText(v, statX + 142, ry);
  });

  // Backpack Grid (8 slots, 2x4)
  ctx.textAlign = 'left';
  ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#dce5f2';
  ctx.fillText('BACKPACK LOOT (CLICK SLOT TO EQUIP)', px + 18, py + 256);

  const cellW = 204;
  const cellH = 44;
  for (let i = 0; i < 8; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const cx = px + 18 + col * (cellW + 12);
    const cy = py + 266 + row * (cellH + 6);
    const item = player.backpack[i];

    ctx.fillStyle = '#141a26';
    ctx.fillRect(cx, cy, cellW, cellH);

    if (item) {
      const rarity = RARITIES[item.rarity] || RARITIES.common;
      ctx.strokeStyle = rarity.color;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(cx, cy, cellW, cellH);
      drawVectorItemIcon(ctx, item.icon, cx + 20, cy + 22, 16, rarity.color);

      ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
      ctx.fillStyle = rarity.color;
      ctx.fillText(item.name.slice(0, 22), cx + 38, cy + 17);

      ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
      ctx.fillStyle = '#b8c7e0';
      ctx.fillText(formatItemStatLine(item), cx + 38, cy + 34);
    } else {
      ctx.strokeStyle = '#2d374d';
      ctx.lineWidth = 1;
      ctx.strokeRect(cx, cy, cellW, cellH);
      ctx.font = '11px "Trebuchet MS", sans-serif';
      ctx.fillStyle = '#51607a';
      ctx.fillText('Empty Slot', cx + 14, cy + 26);
    }
  }

  ctx.restore();
}

export function getBackpackSlotAtPoint(px, py) {
  const panelX = 1280 - 456 - 22;
  const panelY = 192;
  const cellW = 204;
  const cellH = 44;
  for (let i = 0; i < 8; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const cx = panelX + 18 + col * (cellW + 12);
    const cy = panelY + 266 + row * (cellH + 6);
    if (px >= cx && px <= cx + cellW && py >= cy && py <= cy + cellH) {
      return i;
    }
  }
  return -1;
}

function drawExpandedMapModal(ctx, state) {
  const { dungeon, player, monsters } = state;
  const mw = 680;
  const mh = 480;
  const mx = 640 - mw * 0.5;
  const my = 350 - mh * 0.5;

  drawPanelBox(ctx, mx, my, mw, mh, '#72e8ff', 0.95);

  ctx.save();
  ctx.font = '900 18px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#72e8ff';
  ctx.textAlign = 'center';
  ctx.fillText(`TACTICAL CARTOMANCY — FLOOR ${state.floor}: ${dungeon.biome.name.toUpperCase()}`, 640, my + 32);

  const scale = Math.min((mw - 60) / dungeon.width, (mh - 80) / dungeon.height);
  const offX = mx + (mw - dungeon.width * scale) * 0.5;
  const offY = my + 48 + (mh - 68 - dungeon.height * scale) * 0.5;

  for (let ty = 0; ty < dungeon.height; ty++) {
    for (let tx = 0; tx < dungeon.width; tx++) {
      if (!dungeon.explored[ty][tx]) continue;
      const t = dungeon.tiles[ty][tx];
      if (t === TILE.VOID) continue;
      ctx.fillStyle = t === TILE.WALL ? '#56688a' : t === TILE.STAIRS ? '#5ce6ff' : '#263147';
      ctx.fillRect(offX + tx * scale, offY + ty * scale, Math.ceil(scale), Math.ceil(scale));
    }
  }

  for (const m of monsters) {
    const mtx = Math.floor(m.x / 48);
    const mty = Math.floor(m.y / 48);
    if (!dungeon.explored[mty]?.[mtx]) continue;
    ctx.fillStyle = m.isBoss ? '#ff8c2b' : '#ff4d5e';
    ctx.fillRect(offX + mtx * scale - 2, offY + mty * scale - 2, 5, 5);
  }

  ctx.fillStyle = '#5cff8d';
  ctx.beginPath();
  ctx.arc(offX + (player.x / 48) * scale, offY + (player.y / 48) * scale, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawHelpModal(ctx) {
  const hw = 560;
  const hh = 360;
  const hx = 640 - hw * 0.5;
  const hy = 350 - hh * 0.5;

  drawPanelBox(ctx, hx, hy, hw, hh, '#ffcf48', 0.96);

  ctx.save();
  ctx.font = '900 20px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#ffcf48';
  ctx.textAlign = 'center';
  ctx.fillText('ASHEN RELIQUARY — FIELD MANUAL [H]', 640, hy + 36);

  const lines = [
    ['WASD / Arrow Keys', 'Move with smooth momentum through rooms & corridors'],
    ['Left Click / Space', 'Swing melee weapon arc toward mouse cursor (deflects orbs)'],
    ['Shift / Right Click', 'Shadow Dash with brief invulnerability (costs Stamina)'],
    ['E Key', 'Open chests, unbar doors, pickup gear, descend stairs'],
    ['Q or 1 / 2 / 3', 'Use Crimson Draught (Heal), Ember Elixir, or Aegis Scroll'],
    ['I or Tab', 'Toggle Reliquary Inventory & click backpack items to equip'],
    ['M / N / P', 'Toggle Tactical Map [M], Audio Mute [N], or Pause [P/Esc]'],
  ];

  ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
  lines.forEach(([k, desc], idx) => {
    const ly = hy + 82 + idx * 36;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#72e8ff';
    ctx.fillText(k, hx + 28, ly);
    ctx.fillStyle = '#dce5f2';
    ctx.fillText(desc, hx + 188, ly);
  });
  ctx.restore();
}

function drawTitleOverlay(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(6, 8, 14, 0.72)';
  ctx.fillRect(0, 0, 1280, 720);

  const bw = 640;
  const bh = 360;
  const bx = 640 - bw * 0.5;
  const by = 360 - bh * 0.5;
  drawPanelBox(ctx, bx, by, bw, bh, '#ffbe3b', 0.96);

  ctx.textAlign = 'center';
  ctx.font = '900 42px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#ffcf48';
  ctx.fillText('ASHEN RELIQUARY', 640, by + 76);

  ctx.font = 'bold 16px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#72e8ff';
  ctx.fillText('DESCENT INTO THE SUNKEN EMBER VAULTS', 640, by + 108);

  ctx.font = '15px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#dce5f2';
  ctx.fillText(
    'Bear the Oathsworn Lantern through procedural catacombs, cisterns, and sanctums.',
    640,
    by + 158
  );
  ctx.fillText(
    'Cleave varied horrors, claim Legendary relics, and slay the Archon Wardens every 3rd floor.',
    640,
    by + 184
  );

  const pulse = 0.75 + 0.25 * Math.sin(state.time * 5);
  ctx.fillStyle = `rgba(255, 207, 72, ${pulse})`;
  ctx.font = '900 20px "Trebuchet MS", sans-serif';
  ctx.fillText('CLICK OR PRESS [ENTER / SPACE] TO ENTER THE VAULT', 640, by + 258);

  ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#9fb0cc';
  ctx.fillText('WASD Move · Mouse/Space Slash · Shift Dash · E Interact · I Inventory · H Help', 640, by + 318);
  ctx.restore();
}

function drawPauseOverlay(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(6, 8, 14, 0.65)';
  ctx.fillRect(0, 0, 1280, 720);
  drawPanelBox(ctx, 440, 260, 400, 180, '#72e8ff', 0.95);
  ctx.textAlign = 'center';
  ctx.font = '900 28px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('EXPEDITION PAUSED', 640, 325);
  ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#9fb0cc';
  ctx.fillText('Press [P] or [ESC] to Resume  ·  Press [R] to Restart', 640, 378);
  ctx.restore();
}

function drawDeathOverlay(ctx, state) {
  const { player, floor } = state;
  ctx.save();
  ctx.fillStyle = 'rgba(18, 4, 8, 0.78)';
  ctx.fillRect(0, 0, 1280, 720);
  drawPanelBox(ctx, 400, 220, 480, 260, '#ff4d5e', 0.96);
  ctx.textAlign = 'center';
  ctx.font = '900 34px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#ff4d5e';
  ctx.fillText('THE LANTERN HAS FALLEN', 640, 285);
  ctx.font = 'bold 16px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#dce5f2';
  ctx.fillText(
    `Floor Reached: ${floor}   ·   Level: ${player.level}   ·   Score: ${player.score}`,
    640,
    338
  );
  ctx.fillStyle = '#ffcf48';
  ctx.fillText(`Denizens Vanquished: ${player.kills}   ·   Gold Claimed: ${player.gold}`, 640, 372);
  ctx.font = '900 18px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('PRESS [R] OR CLICK TO BEGIN A NEW DESCENT', 640, 432);
  ctx.restore();
}
