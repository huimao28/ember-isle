// Every pixel: the island, the survivor, the wolves, the firelight, and the HUD.
// Terrain is painted once to an offscreen canvas per world; everything that moves
// is drawn each frame, then night darkness is laid over it with holes of light.
import {
  TILE, WORLD_COLS, WORLD_ROWS, WORLD_WIDTH, WORLD_HEIGHT,
  FIRE_LIGHT_RADIUS, TORCH_LIGHT_RADIUS, PLAYER_LIGHT_RADIUS,
  DAYS_TO_WIN, MAX_HEALTH, MAX_HUNGER,
} from './config.js';
import {
  TILE_GRASS, TILE_SAND, TILE_WATER, TILE_DIRT,
  KIND_TREE, KIND_ROCK, KIND_BUSH, KIND_GRASS,
} from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

// Deterministic per-tile variation without storing a value per tile.
function hash(col, row) {
  let h = (col * 374761393 + row * 668265263) ^ 0x5bf03635;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const lightCanvas = document.createElement('canvas');
  const lightCtx = lightCanvas.getContext('2d');
  let terrainCanvas = null;
  let terrainWorld = null;
  let craftButtons = [];

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      lightCanvas.width = w;
      lightCanvas.height = h;
    }
  }

  function buildTerrain(world) {
    terrainCanvas = document.createElement('canvas');
    terrainCanvas.width = WORLD_WIDTH;
    terrainCanvas.height = WORLD_HEIGHT;
    const t = terrainCanvas.getContext('2d');
    for (let row = 0; row < WORLD_ROWS; row += 1) {
      for (let col = 0; col < WORLD_COLS; col += 1) {
        const tile = world.tileAt(col, row);
        const v = hash(col, row);
        const x = col * TILE;
        const y = row * TILE;
        if (tile === TILE_WATER) {
          t.fillStyle = v < 0.5 ? '#3a7ca8' : '#4389b5';
          t.fillRect(x, y, TILE, TILE);
          t.fillStyle = 'rgba(255,255,255,0.10)';
          t.fillRect(x + 6 + v * 12, y + 8 + v * 10, 12, 2);
        } else if (tile === TILE_SAND) {
          t.fillStyle = v < 0.5 ? '#d9c27a' : '#d2ba6f';
          t.fillRect(x, y, TILE, TILE);
          t.fillStyle = 'rgba(120,90,40,0.25)';
          t.fillRect(x + 8 + v * 10, y + 10 + v * 8, 3, 3);
        } else if (tile === TILE_DIRT) {
          t.fillStyle = v < 0.5 ? '#8a6b48' : '#7d6040';
          t.fillRect(x, y, TILE, TILE);
        } else {
          t.fillStyle = v < 0.33 ? '#5c8f3e' : v < 0.66 ? '#649c44' : '#578a3a';
          t.fillRect(x, y, TILE, TILE);
          t.fillStyle = 'rgba(0,0,0,0.08)';
          t.fillRect(x + (v * 20), y + (v * 14), 4, 2);
          t.fillStyle = 'rgba(255,255,255,0.06)';
          t.fillRect(x + 4 + v * 16, y + 18, 5, 2);
        }
      }
    }
    terrainWorld = world;
  }

  function drawHeart(x, y, size, filled) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 16, size / 16);
    ctx.beginPath();
    ctx.moveTo(8, 14);
    ctx.bezierCurveTo(0, 8, 0, 2, 4, 2);
    ctx.bezierCurveTo(6, 2, 8, 4, 8, 6);
    ctx.bezierCurveTo(8, 4, 10, 2, 12, 2);
    ctx.bezierCurveTo(16, 2, 16, 8, 8, 14);
    ctx.closePath();
    ctx.fillStyle = filled ? '#e5484d' : 'rgba(255,255,255,0.18)';
    ctx.fill();
    ctx.restore();
  }

  function bar(x, y, w, h, frac, fill, label) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 6);
    ctx.fill();
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 2, Math.max(0, (w - 4) * frac), h - 4, 4);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px Trebuchet MS, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 8, y + h / 2 + 0.5);
  }

  function drawResource(r, time) {
    const sway = Math.sin(time * 1.4 + r.sway) * 2;
    if (r.kind === KIND_TREE) {
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(r.x - 3, r.y - 2, 6, 14);
      ctx.fillStyle = '#2f6b2a';
      ctx.beginPath();
      ctx.arc(r.x + sway, r.y - 12, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3a7d33';
      ctx.beginPath();
      ctx.arc(r.x - 8 + sway, r.y - 4, 11, 0, Math.PI * 2);
      ctx.arc(r.x + 9 + sway, r.y - 4, 11, 0, Math.PI * 2);
      ctx.fill();
    } else if (r.kind === KIND_ROCK) {
      ctx.fillStyle = '#8d8d94';
      ctx.beginPath();
      ctx.moveTo(r.x - 13, r.y + 8);
      ctx.lineTo(r.x - 8, r.y - 10);
      ctx.lineTo(r.x + 7, r.y - 12);
      ctx.lineTo(r.x + 13, r.y + 7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#a9a9b0';
      ctx.beginPath();
      ctx.moveTo(r.x - 8, r.y - 10);
      ctx.lineTo(r.x + 7, r.y - 12);
      ctx.lineTo(r.x + 4, r.y - 2);
      ctx.lineTo(r.x - 5, r.y - 2);
      ctx.closePath();
      ctx.fill();
    } else if (r.kind === KIND_BUSH) {
      ctx.fillStyle = '#2e6b28';
      ctx.beginPath();
      ctx.arc(r.x - 7, r.y + 2, 9, 0, Math.PI * 2);
      ctx.arc(r.x + 7, r.y + 2, 9, 0, Math.PI * 2);
      ctx.arc(r.x, r.y - 5, 10, 0, Math.PI * 2);
      ctx.fill();
      if (r.hits > 0) {
        ctx.fillStyle = '#d23c3c';
        for (const [ox, oy] of [[-6, -4], [5, -6], [0, 3], [8, 2]]) {
          ctx.beginPath();
          ctx.arc(r.x + ox, r.y + oy, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
      ctx.strokeStyle = '#3f7a2e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const ox of [-8, -2, 4]) {
        ctx.moveTo(r.x + ox, r.y + 8);
        ctx.quadraticCurveTo(r.x + ox + 2, r.y - 2, r.x + ox + 5, r.y - 8);
      }
      ctx.stroke();
    }
    // Hits left, as small notches under a damaged resource.
    if (r.hits < r.maxHits && r.hits > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < r.hits; i += 1) ctx.fillRect(r.x - 9 + i * 7, r.y + 13, 5, 3);
    }
  }

  function drawStructure(s, time) {
    if (s.kind === 'campfire') {
      ctx.fillStyle = '#7a7a80';
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(s.x + Math.cos(a) * 12, s.y + Math.sin(a) * 10, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      const flick = Math.sin(time * 9 + s.x) * 2 + Math.sin(time * 13) * 1.5;
      ctx.fillStyle = '#ff9a2a';
      ctx.beginPath();
      ctx.moveTo(s.x - 8, s.y + 6);
      ctx.quadraticCurveTo(s.x - 6, s.y - 14 + flick, s.x, s.y - 20 + flick);
      ctx.quadraticCurveTo(s.x + 6, s.y - 14 + flick, s.x + 8, s.y + 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd23c';
      ctx.beginPath();
      ctx.moveTo(s.x - 4, s.y + 6);
      ctx.quadraticCurveTo(s.x - 3, s.y - 8, s.x, s.y - 12);
      ctx.quadraticCurveTo(s.x + 3, s.y - 8, s.x + 4, s.y + 6);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = '#7a5a35';
      ctx.beginPath();
      ctx.roundRect(s.x - 16, s.y - 10, 32, 20, 4);
      ctx.fill();
      ctx.strokeStyle = '#5d4122';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(s.x - 16, s.y - 3);
      ctx.lineTo(s.x + 16, s.y - 3);
      ctx.moveTo(s.x - 16, s.y + 4);
      ctx.lineTo(s.x + 16, s.y + 4);
      ctx.stroke();
    }
  }

  function drawPlayer(p, time) {
    const bob = Math.sin(time * 8) * 1.2;
    ctx.save();
    ctx.translate(p.x, p.y + bob * 0.4);
    if (p.hurtFlash > 0) ctx.globalAlpha = 0.6 + 0.4 * Math.sin(time * 30);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 11, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cloak.
    ctx.fillStyle = '#4a6741';
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.quadraticCurveTo(11, -8, 10, 8);
    ctx.lineTo(-10, 8);
    ctx.quadraticCurveTo(-11, -8, 0, -14);
    ctx.closePath();
    ctx.fill();
    // Hood and face.
    ctx.fillStyle = '#3c5535';
    ctx.beginPath();
    ctx.arc(0, -8, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f0c89a';
    ctx.beginPath();
    ctx.arc(p.facing.x * 2, -7 + p.facing.y * 1.5, 5, 0, Math.PI * 2);
    ctx.fill();
    // Spear in hand.
    if (p.hasSpear) {
      ctx.strokeStyle = '#8a6b48';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(10, 6);
      ctx.lineTo(16, -16);
      ctx.stroke();
      ctx.fillStyle = '#c9c9cf';
      ctx.beginPath();
      ctx.moveTo(16, -16);
      ctx.lineTo(12, -10);
      ctx.lineTo(20, -10);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawWolf(w, time) {
    const run = Math.sin(time * 10 + w.phase) * 3;
    ctx.save();
    ctx.translate(w.x, w.y);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 9, 13, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = w.state === 'flee' ? '#8a8a92' : '#6f6f78';
    ctx.beginPath();
    ctx.ellipse(0, 0, 15, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    // Head toward the player side is approximated by facing left/right.
    const face = w.x < WORLD_WIDTH / 2 ? 1 : -1;
    ctx.beginPath();
    ctx.arc(face * 13, -3, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(face * 9, -9);
    ctx.lineTo(face * 12, -15);
    ctx.lineTo(face * 15, -8);
    ctx.closePath();
    ctx.fill();
    // Tail.
    ctx.strokeStyle = '#6f6f78';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-face * 14, 0);
    ctx.quadraticCurveTo(-face * 22, -4 + run, -face * 20, -8 + run);
    ctx.stroke();
    // Eyes glow in the dark so the threat reads at night.
    const glow = ctx.createRadialGradient(face * 13, -4, 1, face * 13, -4, 12);
    glow.addColorStop(0, 'rgba(255,60,60,0.55)');
    glow.addColorStop(1, 'rgba(255,60,60,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(face * 13, -4, 12, 0, Math.PI * 2);
    ctx.fill();
    // Eyes glow at night.
    ctx.fillStyle = '#ff4d4d';
    ctx.beginPath();
    ctx.arc(face * 15, -5, 1.8, 0, Math.PI * 2);
    ctx.arc(face * 11, -5, 1.8, 0, Math.PI * 2);
    ctx.fill();
    // Health pips when hurt.
    if (w.health < 60) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(-14, -22, 28, 4);
      ctx.fillStyle = '#e5484d';
      ctx.fillRect(-13, -21, 26 * (w.health / 60), 2);
    }
    ctx.restore();
  }

  function drawLighting(game, cam) {
    const { world, player } = game;
    const dark = world.darkness();
    const w = canvas.width;
    const h = canvas.height;
    lightCtx.clearRect(0, 0, w, h);
    if (dark <= 0.01 && !world.raining) return;
    const alpha = world.raining ? Math.max(dark, 0.18) : dark;
    lightCtx.fillStyle = `rgba(5, 8, 26, ${Math.min(0.88, alpha * 0.92)})`;
    lightCtx.fillRect(0, 0, w, h);
    lightCtx.globalCompositeOperation = 'destination-out';
    function hole(wx, wy, radius, strength) {
      const sx = wx - cam.x;
      const sy = wy - cam.y;
      if (sx < -radius || sx > w + radius || sy < -radius || sy > h + radius) return;
      const g = lightCtx.createRadialGradient(sx, sy, radius * 0.15, sx, sy, radius);
      g.addColorStop(0, `rgba(0,0,0,${strength})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lightCtx.fillStyle = g;
      lightCtx.beginPath();
      lightCtx.arc(sx, sy, radius, 0, Math.PI * 2);
      lightCtx.fill();
    }
    hole(player.x, player.y, PLAYER_LIGHT_RADIUS + player.inventory.torch * TORCH_LIGHT_RADIUS * 0.5, 0.95);
    for (const s of world.structures) {
      if (s.kind === 'campfire') hole(s.x, s.y, FIRE_LIGHT_RADIUS, 1);
    }
    lightCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(lightCanvas, 0, 0);
  }

  function drawRain(game) {
    if (!game.world.raining) return;
    const n = Math.floor(90 * game.world.rainAmount);
    ctx.strokeStyle = 'rgba(180,200,230,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < n; i += 1) {
      const x = ((i * 137.5 + game.time * 320) % (canvas.width + 40)) - 20;
      const y = ((i * 89.3 + game.time * 620) % (canvas.height + 30)) - 15;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 3, y + 12);
    }
    ctx.stroke();
  }

  function iconFor(item, x, y) {
    if (item === 'wood') {
      ctx.fillStyle = '#8a6b48';
      ctx.fillRect(x - 2, y - 8, 4, 16);
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(x - 2, y - 8, 4, 4);
    } else if (item === 'stone') {
      ctx.fillStyle = '#9a9aa2';
      ctx.beginPath();
      ctx.moveTo(x - 7, y + 6);
      ctx.lineTo(x - 4, y - 6);
      ctx.lineTo(x + 5, y - 6);
      ctx.lineTo(x + 7, y + 6);
      ctx.closePath();
      ctx.fill();
    } else if (item === 'berry') {
      ctx.fillStyle = '#d23c3c';
      for (const [ox, oy] of [[-5, -3], [4, -4], [0, 4]]) {
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (item === 'fiber') {
      ctx.strokeStyle = '#7fb069';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const ox of [-6, 0, 6]) {
        ctx.moveTo(x + ox, y + 7);
        ctx.quadraticCurveTo(x + ox + 2, y - 2, x + ox + 4, y - 7);
      }
      ctx.stroke();
    } else if (item === 'meal') {
      ctx.fillStyle = '#e8b34b';
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a85f2a';
      ctx.beginPath();
      ctx.arc(x - 2, y - 1, 2, 0, Math.PI * 2);
      ctx.arc(x + 3, y + 2, 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (item === 'torch') {
      ctx.fillStyle = '#ff9a2a';
      ctx.beginPath();
      ctx.arc(x, y - 4, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8a6b48';
      ctx.fillRect(x - 2, y - 2, 4, 10);
    }
  }

  function drawHUD(game) {
    const { world, player } = game;
    const w = canvas.width;
    const h = canvas.height;
    ctx.textBaseline = 'alphabetic';

    // Top-left: health and hunger.
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.roundRect(14, 12, 250, 64, 10);
    ctx.fill();
    for (let i = 0; i < 5; i += 1) drawHeart(30 + i * 20, 32, 15, player.health > i * 20);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px Trebuchet MS, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${Math.ceil(player.health)} HP`, 132, 37);
    bar(24, 48, 230, 16, player.hunger / MAX_HUNGER, '#e8912d', `FOOD ${Math.ceil(player.hunger)}`);

    // Top-centre: the day dial.
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.roundRect(w / 2 - 130, 12, 260, 44, 10);
    ctx.fill();
    const phase = world.phaseName();
    const phaseLabel = phase === 'day' ? 'DAY' : phase === 'dusk' ? 'DUSK' : phase === 'night' ? 'NIGHT' : 'DAWN';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`DAY ${Math.min(world.day, DAYS_TO_WIN)} / ${DAYS_TO_WIN}  —  ${phaseLabel}`, w / 2, 31);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(w / 2, 46, 5, Math.PI, 0);
    ctx.stroke();
    const frac = world.time / 120;
    ctx.fillStyle = phase === 'night' ? '#e8e8f0' : '#ffd23c';
    ctx.beginPath();
    ctx.arc(w / 2 - 120 + frac * 240, 46, 4, 0, Math.PI * 2);
    ctx.fill();

    // Top-right: score and the night's warning.
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.roundRect(w - 214, 12, 200, 44, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px Trebuchet MS, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`SCORE ${game.score}`, w - 26, 31);
    ctx.font = '12px Trebuchet MS, sans-serif';
    ctx.fillStyle = world.isNight() ? '#ff9a9a' : '#cfe8c0';
    ctx.fillText(world.isNight() ? `WOLVES OUT: ${game.wolves.count()}` : world.raining ? 'RAIN — fires hold' : 'The isle is quiet…', w - 26, 48);

    // Cold warning.
    if (player.chill > 0 && world.isNight()) {
      ctx.fillStyle = 'rgba(120,10,20,0.75)';
      ctx.beginPath();
      ctx.roundRect(w / 2 - 150, 66, 300, 26, 8);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px Trebuchet MS, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('FREEZING — get to a campfire!', w / 2, 84);
    }

    // Bottom-left: the pack.
    const items = ['wood', 'stone', 'berry', 'fiber', 'meal', 'torch'];
    const labels = { wood: 'Wood', stone: 'Stone', berry: 'Berry', fiber: 'Fiber', meal: 'Meal', torch: 'Torch' };
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.roundRect(14, h - 64, 46 * items.length + 14, 50, 10);
    ctx.fill();
    items.forEach((item, i) => {
      const x = 14 + 7 + 23 + i * 46;
      const y = h - 39;
      iconFor(item, x, y - 2);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px Trebuchet MS, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(player.inventory[item] ?? 0), x, y + 20);
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.font = '9px Trebuchet MS, sans-serif';
      ctx.fillText(labels[item], x, y - 14);
    });

    // Bottom-right: what can be made.
    craftButtons = [];
    const recipes = player.recipes();
    const panelW = 250;
    const panelH = 34 + recipes.length * 30;
    const px = w - panelW - 14;
    const py = h - panelH - 14;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath();
    ctx.roundRect(px, py, panelW, panelH, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px Trebuchet MS, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('CRAFT  (click or press 1–5)', px + 12, py + 20);
    recipes.forEach((recipe, i) => {
      const y = py + 30 + i * 30;
      const afford = player.canAfford(recipe);
      const costText = Object.entries(recipe.cost).map(([k, n]) => `${n} ${k}`).join(' + ');
      ctx.fillStyle = afford ? 'rgba(140,220,120,0.25)' : 'rgba(255,255,255,0.06)';
      ctx.beginPath();
      ctx.roundRect(px + 8, y - 13, panelW - 16, 24, 6);
      ctx.fill();
      ctx.fillStyle = afford ? '#dff5d0' : 'rgba(255,255,255,0.45)';
      ctx.font = 'bold 12px Trebuchet MS, sans-serif';
      ctx.fillText(`${recipe.key}  ${recipe.name}`, px + 16, y + 4);
      ctx.fillStyle = afford ? '#bfe8a8' : 'rgba(255,255,255,0.35)';
      ctx.font = '11px Trebuchet MS, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(costText, px + panelW - 16, y + 4);
      ctx.textAlign = 'left';
      craftButtons.push({ recipe, x: px + 8, y: y - 13, w: panelW - 16, h: 24 });
    });

    // Target prompt.
    if (game.targetLabel) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      const tw = ctx.measureText(game.targetLabel).width + 24;
      ctx.beginPath();
      ctx.roundRect(w / 2 - tw / 2, h - 108, tw, 26, 8);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px Trebuchet MS, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(game.targetLabel, w / 2, h - 90);
    }

    // Toasts.
    ctx.textAlign = 'center';
    game.toasts.forEach((toast, i) => {
      ctx.globalAlpha = Math.min(1, toast.life * 2);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 14px Trebuchet MS, sans-serif';
      ctx.fillText(toast.text, w / 2, h - 140 - i * 22);
      ctx.globalAlpha = 1;
    });

    // Controls hint, first day only, tucked under the day dial.
    if (world.day === 1 && world.time < 40) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath();
      ctx.roundRect(w / 2 - 260, 66, 520, 26, 8);
      ctx.fill();
      ctx.fillStyle = '#e8f0d8';
      ctx.font = '13px Trebuchet MS, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('WASD move  •  SPACE / click: chop, mine, pick, fight  •  F eat  •  1–5 craft', w / 2, 84);
    }
  }

  function overlay(title, lines, accent, footer) {
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = 'rgba(4, 8, 18, 0.72)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = accent;
    ctx.font = 'bold 52px Trebuchet MS, sans-serif';
    ctx.fillText(title, w / 2, h / 2 - 90);
    ctx.fillStyle = '#fff';
    ctx.font = '17px Trebuchet MS, sans-serif';
    lines.forEach((line, i) => ctx.fillText(line, w / 2, h / 2 - 40 + i * 28));
    if (footer) {
      ctx.fillStyle = '#ffd23c';
      ctx.font = 'bold 16px Trebuchet MS, sans-serif';
      ctx.fillText(footer, w / 2, h / 2 + 30 + lines.length * 6);
    }
  }

  function draw(game, screen, best) {
    resize();
    const { world, player, wolves } = game;
    if (terrainWorld !== world) buildTerrain(world);
    const cam = game.camera;
    const time = game.time;

    ctx.fillStyle = '#0a0f1e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(-Math.round(cam.x), -Math.round(cam.y));
    ctx.drawImage(terrainCanvas, 0, 0);
    for (const r of world.resources) {
      if (r.hits <= 0) continue;
      if (r.x < cam.x - 60 || r.x > cam.x + canvas.width + 60 || r.y < cam.y - 60 || r.y > cam.y + canvas.height + 60) continue;
      drawResource(r, time);
    }
    for (const s of world.structures) drawStructure(s, time);
    for (const wolf of wolves.list) drawWolf(wolf, time);
    drawPlayer(player, time);
    // Floating pickup texts.
    ctx.textAlign = 'center';
    for (const p of game.particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      ctx.fillStyle = p.color;
      ctx.font = 'bold 14px Trebuchet MS, sans-serif';
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
    // Target ring on what is in reach.
    if (game.target && screen === SCREEN_PLAY) {
      ctx.strokeStyle = 'rgba(255,210,60,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(game.target.x, game.target.y, 24 + Math.sin(time * 5) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    drawLighting(game, cam);
    drawRain(game);

    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHUD(game);

    if (screen === SCREEN_TITLE) {
      overlay('EMBER ISLE', [
        'Five days on a wild island. Gather by day,',
        'build a fire before dark — the wolves hunt at night.',
        'Chop wood, mine stone, pick berries, cook meals,',
        'raise log walls, and see the sixth dawn.',
      ], '#ffb347', 'Press SPACE or click to begin');
      if (best > 0) {
        ctx.fillStyle = '#fff';
        ctx.font = '14px Trebuchet MS, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`Best score: ${best}`, canvas.width / 2, canvas.height / 2 + 96);
      }
    } else if (screen === SCREEN_PAUSED) {
      overlay('PAUSED', ['The island waits.', ''], '#fff', 'Press P to keep surviving');
    } else if (screen === SCREEN_OVER) {
      overlay('THE ISLE CLAIMS YOU', [
        `You survived ${game.daysSurvived} day${game.daysSurvived === 1 ? '' : 's'}  •  gathered ${player.gathered} things  •  beat ${player.wolvesBeaten} wolves`,
        `Score ${game.score}   •   Best ${Math.max(best, game.score)}`,
      ], '#e5484d', 'Press R to try again');
    } else if (screen === SCREEN_WIN) {
      overlay('YOU SURVIVED EMBER ISLE', [
        'Five nights, five dawns — and still standing.',
        `Gathered ${player.gathered} things  •  beat ${player.wolvesBeaten} wolves`,
        `Score ${game.score}   •   Best ${Math.max(best, game.score)}`,
      ], '#ffd23c', 'Press R to play again');
    }
  }

  return {
    draw,
    craftButtons() {
      return craftButtons;
    },
  };
}
