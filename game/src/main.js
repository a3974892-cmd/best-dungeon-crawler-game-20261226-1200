// Main entry point, deterministic simulation loop, floor transitions, interactions, and query-param shot support

import { createRng } from './prng.js';
import {
  TILE,
  TILE_SIZE,
  generateDungeonFloor,
  resolveCircleWorldCollision,
  updateFogOfWar,
} from './dungeon-gen.js';
import {
  createPlayer,
  populateFloorEntities,
  resetEntityIdCounter,
} from './entities.js';
import {
  resetItemUidCounter,
  createFloorDrop,
  equipInventoryIndex,
} from './items.js';
import {
  performPlayerSlash,
  triggerPlayerDash,
  useConsumableSlot,
  updateMonstersAI,
  updateProjectilesAndEffects,
  spawnParticles,
  spawnFloatingText,
} from './combat.js';
import { renderDungeonWorld } from './render-world.js';
import { renderHudAndOverlays, getBackpackSlotAtPoint } from './render-hud.js';
import { AudioEngine } from './audio-synth.js';
import { InputController } from './input.js';
import { stageShotScene } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shotParam = params.get('shot');
const seedParam = params.get('seed') || '1';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const audio = new AudioEngine();

const state = {
  seed: seedParam,
  rng: createRng(seedParam),
  mode: shotParam ? 'playing' : 'title',
  time: 0,
  floor: 1,
  dungeon: null,
  player: null,
  monsters: [],
  destructibles: [],
  drops: [],
  projectiles: [],
  particles: [],
  floatingTexts: [],
  slashEffects: [],
  shockwaves: [],
  bannerMessage: null,
  camera: { x: 0, y: 0, shake: 0 },
  ui: {
    inventoryOpen: false,
    mapExpanded: false,
    helpOpen: false,
  },
  audio,
  loadFloor(floorNum) {
    this.floor = floorNum;
    const floorRng = this.rng.fork(floorNum * 9973);
    this.dungeon = generateDungeonFloor(floorNum, floorRng);

    if (!this.player) {
      this.player = createPlayer(floorRng, this.dungeon.spawn.x, this.dungeon.spawn.y);
    } else {
      this.player.x = this.dungeon.spawn.x;
      this.player.y = this.dungeon.spawn.y;
      this.player.vx = 0;
      this.player.vy = 0;
    }

    const spawned = populateFloorEntities(this.dungeon, floorNum, floorRng);
    this.monsters = spawned.monsters;
    this.destructibles = spawned.destructibles;
    this.drops = spawned.drops;
    this.projectiles = [];
    this.particles = [];
    this.floatingTexts = [];
    this.slashEffects = [];
    this.shockwaves = [];

    this.camera.x = this.player.x;
    this.camera.y = this.player.y;
    updateFogOfWar(this.dungeon, this.player.x, this.player.y, 8.8);
  },
  restartGame() {
    resetEntityIdCounter(1);
    resetItemUidCounter(100);
    this.rng = createRng(this.seed);
    this.player = null;
    this.ui.inventoryOpen = false;
    this.ui.mapExpanded = false;
    this.ui.helpOpen = false;
    this.loadFloor(1);
    this.mode = 'playing';
  },
  stepSimulation(dt) {
    this.time += dt;
    if (this.bannerMessage && this.bannerMessage.timer > 0) {
      this.bannerMessage.timer = Math.max(0, this.bannerMessage.timer - dt);
    }

    const { player, dungeon, destructibles, drops } = this;

    // Player timers & stamina regeneration
    if (player.attackCooldown > 0) player.attackCooldown = Math.max(0, player.attackCooldown - dt);
    if (player.attackAnimTimer > 0) player.attackAnimTimer = Math.max(0, player.attackAnimTimer - dt);
    if (player.dashCooldown > 0) player.dashCooldown = Math.max(0, player.dashCooldown - dt);
    if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
    if (player.hitFlash > 0) player.hitFlash = Math.max(0, player.hitFlash - dt);
    if (player.furyTimer > 0) player.furyTimer = Math.max(0, player.furyTimer - dt);
    if (player.aegisTimer > 0) player.aegisTimer = Math.max(0, player.aegisTimer - dt);

    player.stamina = Math.min(player.maxStamina, player.stamina + 22 * dt);

    // Update dash afterimages
    for (let i = player.afterimages.length - 1; i >= 0; i--) {
      player.afterimages[i].life -= dt;
      if (player.afterimages[i].life <= 0) player.afterimages.splice(i, 1);
    }

    // Player movement with smooth acceleration
    const axes = input ? input.getMoveAxes() : { x: 0, y: 0 };
    if (player.dashTimer > 0) {
      player.dashTimer -= dt;
      player.vx = player.dashVx;
      player.vy = player.dashVy;
      player.afterimages.push({ x: player.x, y: player.y, life: 0.16, maxLife: 0.16 });
    } else {
      const targetVx = axes.x * player.moveSpeed;
      const targetVy = axes.y * player.moveSpeed;
      const blend = 1 - Math.exp(-14 * dt);
      player.vx += (targetVx - player.vx) * blend;
      player.vy += (targetVy - player.vy) * blend;
    }

    if (Math.hypot(player.vx, player.vy) > 18) {
      player.walkCycle += dt * 11;
    }

    const nextPos = resolveCircleWorldCollision(
      dungeon,
      player.x + player.vx * dt,
      player.y + player.vy * dt,
      player.radius,
      destructibles
    );
    player.x = nextPos.x;
    player.y = nextPos.y;

    // Auto-pickup gold and attract nearby coins
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      const dist = Math.hypot(d.x - player.x, d.y - player.y);
      if (d.kind === 'gold' && dist < 82) {
        const pull = 1 - dist / 82;
        d.x += ((player.x - d.x) / (dist || 1)) * 240 * pull * dt;
        d.y += ((player.y - d.y) / (dist || 1)) * 240 * pull * dt;
      }
      if (d.kind === 'gold' && dist < 26) {
        player.gold += d.amount;
        player.score += d.amount * 2;
        spawnFloatingText(this, d.x, d.y, `+${d.amount}g`, '#ffd659', 1.0);
        audio.playPickup();
        drops.splice(i, 1);
      }
    }

    for (const prop of destructibles) {
      if (prop.hitFlash > 0) prop.hitFlash = Math.max(0, prop.hitFlash - dt);
    }

    updateMonstersAI(this, dt);
    updateProjectilesAndEffects(this, dt);
    updateFogOfWar(dungeon, player.x, player.y, 8.8);

    // Smooth camera follow + trauma decay
    const camLerp = 1 - Math.exp(-9.5 * dt);
    this.camera.x += (player.x - this.camera.x) * camLerp;
    this.camera.y += (player.y - this.camera.y) * camLerp;
    if (this.camera.shake > 0) {
      this.camera.shake = Math.max(0, this.camera.shake - 28 * dt);
    }
  },
};

function handleInteractAction() {
  const { player, dungeon, drops, rng } = state;

  // 1. Check nearby closed doors
  const ptx = Math.floor(player.x / TILE_SIZE);
  const pty = Math.floor(player.y / TILE_SIZE);
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const tx = ptx + dx;
      const ty = pty + dy;
      if (dungeon.tiles[ty]?.[tx] === TILE.DOOR_CLOSED) {
        dungeon.tiles[ty][tx] = TILE.DOOR_OPEN;
        audio.playDoor();
        spawnFloatingText(state, (tx + 0.5) * TILE_SIZE, ty * TILE_SIZE, 'DOOR UNBARRED', '#dce5f2', 1.0);
        updateFogOfWar(dungeon, player.x, player.y, 8.8);
        return;
      }
    }
  }

  // 2. Check nearby unopened chests
  for (const chest of dungeon.chests) {
    if (chest.opened) continue;
    if (Math.hypot(chest.x - player.x, chest.y - player.y) <= 68) {
      chest.opened = true;
      audio.playDoor();
      audio.playPickup();
      spawnParticles(state, chest.x, chest.y, 22, { color: '#ffcf48', speedMax: 185 });
      const bonusRarity = chest.tier === 'gilded' ? (rng.chance(0.45) ? 'legendary' : 'epic') : null;
      drops.push(
        createFloorDrop(rng, chest.x - 24, chest.y + 18, 'gear', state.floor, {
          rarity: bonusRarity,
        }),
        createFloorDrop(rng, chest.x + 24, chest.y + 18, 'potion', state.floor),
        createFloorDrop(rng, chest.x, chest.y + 26, 'gold', state.floor, {
          amount: 45 + state.floor * 20,
        })
      );
      spawnFloatingText(state, chest.x, chest.y - 16, 'CHEST OPENED!', '#ffcf48', 1.2);
      return;
    }
  }

  // 3. Pickup nearest gear or consumable drop on floor
  let nearestIdx = -1;
  let nearestDist = 58;
  for (let i = 0; i < drops.length; i++) {
    const d = drops[i];
    const dist = Math.hypot(d.x - player.x, d.y - player.y);
    if (dist < nearestDist) {
      nearestDist = dist;
      nearestIdx = i;
    }
  }

  if (nearestIdx !== -1) {
    const drop = drops[nearestIdx];
    if (drop.kind === 'consumable') {
      player.consumables[drop.subtype] = (player.consumables[drop.subtype] || 0) + 1;
      spawnFloatingText(state, drop.x, drop.y, `+1 ${drop.name}`, '#72e8ff', 1.1);
      audio.playPickup();
      drops.splice(nearestIdx, 1);
      return;
    }
    if (drop.kind === 'gear') {
      if (player.backpack.length < 8) {
        player.backpack.push(drop.item);
        spawnFloatingText(state, drop.x, drop.y, `CLAIMED ${drop.name.toUpperCase()}`, '#ffcf48', 1.12);
        audio.playPickup();
        drops.splice(nearestIdx, 1);
      } else {
        spawnFloatingText(state, player.x, player.y - 16, 'BACKPACK FULL [I]', '#ff5964', 1.1);
      }
      return;
    }
  }

  // 4. Descend stairs if standing near stairwell
  const stairsX = (dungeon.stairs.tx + 0.5) * TILE_SIZE;
  const stairsY = (dungeon.stairs.ty + 0.5) * TILE_SIZE;
  if (Math.hypot(stairsX - player.x, stairsY - player.y) <= 64) {
    if (dungeon.stairs.locked) {
      spawnFloatingText(state, stairsX, stairsY - 14, 'SEALED BY THE ARCHON!', '#ff4d5e', 1.2);
    } else {
      player.score += 250 * state.floor;
      audio.playLevelUp();
      state.loadFloor(state.floor + 1);
      state.bannerMessage = {
        text: `DESCENDED TO FLOOR ${state.floor}: ${state.dungeon.biome.name.toUpperCase()}`,
        timer: 3.5,
        color: '#72e8ff',
      };
    }
  }
}

const input = new InputController(canvas, {
  onPointerDown(cx, cy) {
    audio.unlock();
    if (state.mode === 'title') {
      state.mode = 'playing';
      return;
    }
    if (state.mode === 'dead') {
      state.restartGame();
      return;
    }
    if (state.mode !== 'playing') return;

    if (state.ui.inventoryOpen) {
      const slotIdx = getBackpackSlotAtPoint(cx, cy);
      if (slotIdx !== -1 && equipInventoryIndex(state.player, slotIdx)) {
        audio.playPickup();
        return;
      }
    }
    performPlayerSlash(state);
  },
  onDash() {
    if (state.mode === 'playing') {
      const axes = input.getMoveAxes();
      triggerPlayerDash(state, axes.x, axes.y);
    }
  },
  onActionKey(code) {
    audio.unlock();
    if (state.mode === 'title' && (code === 'Enter' || code === 'Space')) {
      state.mode = 'playing';
      return;
    }
    if (state.mode === 'dead' && code === 'KeyR') {
      state.restartGame();
      return;
    }
    if (code === 'KeyP' || code === 'Escape') {
      if (state.ui.helpOpen || state.ui.mapExpanded || state.ui.inventoryOpen) {
        state.ui.helpOpen = false;
        state.ui.mapExpanded = false;
        state.ui.inventoryOpen = false;
      } else if (state.mode === 'playing') {
        state.mode = 'paused';
      } else if (state.mode === 'paused') {
        state.mode = 'playing';
      }
      return;
    }
    if (code === 'KeyR' && state.mode === 'paused') {
      state.restartGame();
      return;
    }
    if (code === 'KeyN') {
      audio.toggleMute();
      return;
    }
    if (state.mode !== 'playing') return;

    if (code === 'KeyI' || code === 'Tab') {
      state.ui.inventoryOpen = !state.ui.inventoryOpen;
    } else if (code === 'KeyM') {
      state.ui.mapExpanded = !state.ui.mapExpanded;
    } else if (code === 'KeyH') {
      state.ui.helpOpen = !state.ui.helpOpen;
    } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
      const axes = input.getMoveAxes();
      triggerPlayerDash(state, axes.x, axes.y);
    } else if (code === 'KeyE') {
      handleInteractAction();
    } else if (code === 'KeyQ' || code === 'Digit1') {
      useConsumableSlot(state, 'heal');
    } else if (code === 'Digit2') {
      useConsumableSlot(state, 'fury');
    } else if (code === 'Digit3') {
      useConsumableSlot(state, 'nova');
    } else if (code === 'Space') {
      performPlayerSlash(state);
    }
  },
});

// Initialize floor or staged screenshot scene
resetEntityIdCounter(1);
resetItemUidCounter(100);
state.loadFloor(1);

if (shotParam) {
  stageShotScene(state, shotParam);
  renderDungeonWorld(ctx, state);
  renderHudAndOverlays(ctx, state);
} else {
  let lastTime = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    if (state.mode === 'playing') {
      // Update player aim angle toward mouse cursor in world space
      const worldMouseX = input.mouseX + (state.camera.x - 640);
      const worldMouseY = input.mouseY + (state.camera.y - 360);
      state.player.aimAngle = Math.atan2(
        worldMouseY - state.player.y,
        worldMouseX - state.player.x
      );
      if (input.isAttackHeld()) {
        performPlayerSlash(state);
      }
      state.stepSimulation(dt);
    } else {
      state.time += dt;
    }

    renderDungeonWorld(ctx, state);
    renderHudAndOverlays(ctx, state);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
