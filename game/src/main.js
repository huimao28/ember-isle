// Ember Isle — boot and the one loop. Input is read every frame, the island
// advances in fixed 1/60 s steps, and the renderer paints what is there. The game
// moves between five screens: title, play, paused, game over and victory.
//
// ?seed=N fixes the island. ?shot=day|night|build|dawn (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.
import {
  TILE, WORLD_WIDTH, WORLD_HEIGHT, STEP, DAY_SECONDS, DAYS_TO_WIN,
  PLAYER_SPEED, PLAYER_RADIUS, REACH, ATTACK_RANGE, ATTACK_COOLDOWN, GATHER_COOLDOWN,
  MAX_HEALTH, MAX_HUNGER, HUNGER_DRAIN, HUNGER_DRAIN_RAIN, STARVE_DAMAGE,
  CHILL_DAMAGE, CHILL_GRACE, FIRE_HEAL, BERRY_FOOD, MEAL_FOOD, MEAL_HEAL,
  WOOD_PER_HIT, WOOD_BONUS_ON_FELL, STONE_PER_HIT, BUSH_BERRIES, BUSH_REGROW_SECONDS,
  GRASS_FIBER, BARE_DAMAGE, SPEAR_DAMAGE, SCORE_PER_DAY, SCORE_PER_WOLF,
  SCORE_PER_GATHER, BEST_KEY,
} from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_DUSK, EVENT_NIGHT, EVENT_DAWN, KIND_TREE, KIND_ROCK, KIND_BUSH, KIND_GRASS } from './world.js';
import { createPlayer } from './player.js';
import { createWolves } from './wolves.js';
import { createInput, ACTION_USE, ACTION_EAT, ACTION_PAUSE, ACTION_CONFIRM, ACTION_RESTART } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_OVER, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const input = createInput(canvas);
const audio = createAudio();
const renderer = createRenderer(canvas);

const game = {
  world: null,
  player: null,
  wolves: null,
  screen: SCREEN_TITLE,
  score: 0,
  daysSurvived: 0,
  time: 0,
  particles: [],
  toasts: [],
  target: null,
  targetLabel: '',
  camera: { x: 0, y: 0 },
  best: readBest(),
};

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best score then lasts this visit only.
  }
}

function announce(message) {
  status.textContent = message;
}

function toast(text) {
  game.toasts.push({ text, life: 3.2 });
  if (game.toasts.length > 4) game.toasts.shift();
}

function puff(x, y, text, color) {
  game.particles.push({ x, y, text, color, life: 1.1 });
}

function newRun() {
  const rng = createRandom(seed);
  game.world = createWorld(rng);
  game.player = createPlayer(WORLD_WIDTH / 2, WORLD_HEIGHT / 2);
  game.wolves = createWolves(rng);
  game.score = 0;
  game.daysSurvived = 0;
  game.particles = [];
  game.toasts = [];
  game.target = null;
  game.targetLabel = '';
  updateCamera();
}

function updateCamera() {
  // The canvas backing store matches the window after the renderer's resize, so
  // the window size is the honest viewport here.
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const p = game.player;
  game.camera.x = vw >= WORLD_WIDTH ? (WORLD_WIDTH - vw) / 2 : Math.max(0, Math.min(WORLD_WIDTH - vw, p.x - vw / 2));
  game.camera.y = vh >= WORLD_HEIGHT ? (WORLD_HEIGHT - vh) / 2 : Math.max(0, Math.min(WORLD_HEIGHT - vh, p.y - vh / 2));
}

function blocked(x, y) {
  if (x < TILE || x > WORLD_WIDTH - TILE || y < TILE || y > WORLD_HEIGHT - TILE) return true;
  const w = game.world;
  for (const [ox, oy] of [[-10, -10], [10, -10], [-10, 10], [10, 10]]) {
    if (w.isWaterAt(x + ox, y + oy)) return true;
  }
  if (w.wallAt(x, y)) return true;
  for (const r of w.resources) {
    if (r.hits <= 0) continue;
    if ((r.kind === KIND_TREE || r.kind === KIND_ROCK) && Math.hypot(r.x - x, r.y - y) < 22) return true;
  }
  return false;
}

function movePlayer(dt, dir) {
  const p = game.player;
  if (dir.x !== 0 || dir.y !== 0) {
    p.facing = { x: dir.x, y: dir.y };
    const stepX = dir.x * PLAYER_SPEED * dt;
    const stepY = dir.y * PLAYER_SPEED * dt;
    if (!blocked(p.x + stepX, p.y)) p.x += stepX;
    if (!blocked(p.x, p.y + stepY)) p.y += stepY;
  }
}

function nearestResource() {
  const p = game.player;
  let best = null;
  let bestDist = REACH;
  for (const r of game.world.resources) {
    if (r.hits <= 0) continue;
    const d = Math.hypot(r.x - p.x, r.y - p.y);
    if (d < bestDist) {
      bestDist = d;
      best = r;
    }
  }
  return best;
}

function updateTarget() {
  const p = game.player;
  const wolf = game.wolves.nearest(p.x, p.y, ATTACK_RANGE);
  if (wolf) {
    game.target = wolf;
    game.targetLabel = 'SPACE — Strike the wolf!';
    return;
  }
  const resource = nearestResource();
  game.target = resource;
  if (!resource) {
    game.targetLabel = '';
    return;
  }
  game.targetLabel = resource.kind === KIND_TREE ? 'SPACE — Chop the pine'
    : resource.kind === KIND_ROCK ? 'SPACE — Mine the rock'
    : resource.kind === KIND_BUSH ? 'SPACE — Pick the berries'
    : 'SPACE — Cut the grass';
}

function gather(resource) {
  const p = game.player;
  p.gatherCooldown = GATHER_COOLDOWN;
  resource.hits -= 1;
  if (resource.kind === KIND_TREE) {
    p.add('wood', WOOD_PER_HIT);
    puff(resource.x, resource.y - 20, `+${WOOD_PER_HIT} Wood`, '#e8c98a');
    if (resource.hits <= 0) {
      p.add('wood', WOOD_BONUS_ON_FELL);
      puff(resource.x, resource.y - 34, `+${WOOD_BONUS_ON_FELL} Wood`, '#e8c98a');
      toast('A pine falls. The wood is yours.');
    }
    audio.chop();
  } else if (resource.kind === KIND_ROCK) {
    p.add('stone', STONE_PER_HIT);
    puff(resource.x, resource.y - 20, `+${STONE_PER_HIT} Stone`, '#cfcfd6');
    audio.chop();
  } else if (resource.kind === KIND_BUSH) {
    p.add('berry', BUSH_BERRIES);
    resource.regrow = BUSH_REGROW_SECONDS;
    puff(resource.x, resource.y - 20, `+${BUSH_BERRIES} Berries`, '#ff7a7a');
    audio.pickup();
  } else {
    p.add('fiber', GRASS_FIBER);
    puff(resource.x, resource.y - 20, `+${GRASS_FIBER} Fiber`, '#a8d88a');
    audio.pickup();
  }
  game.score += SCORE_PER_GATHER;
}

function attack(wolf) {
  const p = game.player;
  p.attackCooldown = ATTACK_COOLDOWN;
  const damage = p.hasSpear ? SPEAR_DAMAGE : BARE_DAMAGE;
  wolf.health -= damage;
  const dx = wolf.x - p.x;
  const dy = wolf.y - p.y;
  const d = Math.hypot(dx, dy) || 1;
  wolf.x += (dx / d) * 26;
  wolf.y += (dy / d) * 26;
  puff(wolf.x, wolf.y - 20, `-${damage}`, '#ff6a5e');
  audio.chop();
  if (wolf.health <= 0) {
    p.wolvesBeaten += 1;
    game.score += SCORE_PER_WOLF;
    toast('Wolf beaten! The pack keeps its distance… for now.');
  }
}

function gatherOrAttack() {
  const p = game.player;
  if (p.gatherCooldown > 0 || p.attackCooldown > 0) return;
  updateTarget();
  if (game.target && game.target.health !== undefined) {
    attack(game.target);
    return;
  }
  if (game.target) gather(game.target);
}

function tryCraft(key) {
  const p = game.player;
  const recipe = p.recipeForKey(key);
  if (!recipe) return false;
  if (!p.canAfford(recipe)) {
    audio.denied();
    const missing = Object.entries(recipe.cost)
      .filter(([item, n]) => (p.inventory[item] ?? 0) < n)
      .map(([item, n]) => `${n - (p.inventory[item] ?? 0)} more ${item}`)
      .join(', ');
    toast(`Need ${missing} for a ${recipe.name}.`);
    return false;
  }
  if (recipe.id === 'meal' && !game.world.campfireNear(p.x, p.y, 150)) {
    audio.denied();
    toast('Cook at a campfire — stand close to the flames.');
    return false;
  }
  if (recipe.id === 'campfire' || recipe.id === 'wall') {
    const px = p.x + p.facing.x * 44;
    const py = p.y + p.facing.y * 44;
    if (game.world.isWaterAt(px, py) || game.world.structures.some((s) => Math.hypot(s.x - px, s.y - py) < 36)) {
      audio.denied();
      toast('No room to build here — face open ground.');
      return false;
    }
    p.pay(recipe);
    game.world.structures.push({ kind: recipe.id, x: px, y: py });
    toast(recipe.id === 'campfire' ? 'Campfire lit. Warmth and light.' : 'Log wall raised. The wolves will think twice.');
  } else if (recipe.id === 'spear') {
    p.pay(recipe);
    p.hasSpear = true;
    toast('Stone spear ready. Your strikes hit twice as hard.');
  } else if (recipe.id === 'torch') {
    p.pay(recipe);
    p.add('torch', 1);
    toast('Torch lit. The dark shrinks a little.');
  } else if (recipe.id === 'meal') {
    p.pay(recipe);
    p.add('meal', 1);
    toast('Meal cooked. It will fill you right up.');
  }
  audio.craft();
  return true;
}

function eatFood() {
  const p = game.player;
  const eaten = p.eat();
  if (eaten === 'meal') {
    p.hunger = Math.min(MAX_HUNGER, p.hunger + MEAL_FOOD);
    p.health = Math.min(MAX_HEALTH, p.health + MEAL_HEAL);
    toast('A warm meal. Hunger fades.');
    audio.eat();
  } else if (eaten === 'berry') {
    p.hunger = Math.min(MAX_HUNGER, p.hunger + BERRY_FOOD);
    toast('Berries. Tart, but food is food.');
    audio.eat();
  } else {
    audio.denied();
    toast('Nothing to eat — pick berries from the bushes.');
  }
}

function hurtPlayer(damage) {
  const p = game.player;
  p.health -= damage;
  p.hurtFlash = 0.4;
  audio.hurt();
  if (p.health <= 0) endGame(false);
}

function endGame(won) {
  game.daysSurvived = won ? DAYS_TO_WIN : Math.max(0, game.world.day - 1);
  game.screen = won ? SCREEN_WIN : SCREEN_OVER;
  if (game.score > game.best) {
    game.best = game.score;
    saveBest(game.best);
  }
  announce(won ? `You survived Ember Isle. Score ${game.score}.` : `Game over. Score ${game.score}.`);
}

// One fixed step of a live game. `actions` is consumed by this call only;
// `dirOverride` lets the screenshot autopilot steer without a keyboard.
function advance(dt, actions, dirOverride) {
  const p = game.player;
  const world = game.world;
  const events = world.step(dt);

  if (events & EVENT_DUSK) {
    toast('Dusk — finish gathering, then get to your fire.');
  }
  if (events & EVENT_NIGHT) {
    toast('Night falls. The wolves are out.');
    audio.night();
    audio.wolf();
  }
  if (events & EVENT_DAWN) {
    game.score += SCORE_PER_DAY;
    if (world.day > DAYS_TO_WIN) {
      endGame(true);
      return;
    }
    toast(`Day ${world.day} — you survived the night! (+${SCORE_PER_DAY})`);
    audio.dawn();
  }

  // Hunger, cold and healing.
  p.hunger = Math.max(0, p.hunger - (world.raining ? HUNGER_DRAIN_RAIN : HUNGER_DRAIN) * dt);
  if (p.hunger <= 0) p.health -= STARVE_DAMAGE * dt;
  const nearFire = world.campfireNear(p.x, p.y, 150);
  if (world.isNight()) {
    if (nearFire) p.chill = Math.max(0, p.chill - dt * 2);
    else {
      p.chill += dt;
      if (p.chill > CHILL_GRACE) p.health -= CHILL_DAMAGE * dt;
    }
  } else {
    p.chill = Math.max(0, p.chill - dt * 3);
  }
  if (nearFire && p.hunger > 0) p.health = Math.min(MAX_HEALTH, p.health + FIRE_HEAL * dt);
  if (p.health <= 0) {
    endGame(false);
    return;
  }
  p.hurtFlash = Math.max(0, p.hurtFlash - dt);
  p.gatherCooldown = Math.max(0, p.gatherCooldown - dt);
  p.attackCooldown = Math.max(0, p.attackCooldown - dt);

  // The wolves, and what their bites do.
  const wolfEvents = [];
  game.wolves.step(dt, world, p, wolfEvents);
  for (const event of wolfEvents) {
    if (event.type === 'wolf-bite') hurtPlayer(event.damage);
    if (game.screen !== SCREEN_PLAY) return;
  }

  const dir = dirOverride ?? input.direction();
  movePlayer(dt, dir);

  if (actions) {
    if (actions.actions & ACTION_USE) gatherOrAttack();
    if (actions.actions & ACTION_EAT) eatFood();
    if (actions.craftKey) tryCraft(actions.craftKey);
    if (actions.mouse && actions.mouse.clicked) {
      const rects = renderer.craftButtons();
      const mx = actions.mouse.x;
      const my = actions.mouse.y;
      const hit = rects.find((r) => mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h);
      if (hit) tryCraft(hit.recipe.key);
      else {
        const wx = mx + game.camera.x;
        const wy = my + game.camera.y;
        const wolf = game.wolves.nearest(p.x, p.y, ATTACK_RANGE);
        if (wolf && Math.hypot(wolf.x - wx, wolf.y - wy) < 48) attack(wolf);
        else {
          const resource = nearestResource();
          if (resource && Math.hypot(resource.x - wx, resource.y - wy) < 48) gather(resource);
        }
      }
    }
  }

  updateTarget();
  updateCamera();
  for (const particle of game.particles) {
    particle.y -= 26 * dt;
    particle.life -= dt * 0.8;
  }
  game.particles = game.particles.filter((particle) => particle.life > 0);
  for (const toastItem of game.toasts) toastItem.life -= dt;
  game.toasts = game.toasts.filter((toastItem) => toastItem.life > 0);
}

function startGame() {
  newRun();
  game.screen = SCREEN_PLAY;
  audio.unlock();
  announce('Playing. Gather by day, survive the night.');
}

function runShot(name) {
  const api = {
    reset() {
      newRun();
      game.screen = SCREEN_PLAY;
    },
    step(dir, use) {
      advance(STEP, use ? { actions: ACTION_USE, craftKey: null, mouse: null } : null, dir);
    },
    craft(key) {
      return tryCraft(key);
    },
    give(items) {
      for (const [item, n] of Object.entries(items)) game.player.add(item, n);
    },
    place(kind, x, y) {
      game.world.structures.push({ kind, x, y });
    },
    setTime(t) {
      game.world.time = t;
    },
    setDay(d) {
      game.world.day = d;
    },
    setScore(n) {
      game.score = n;
    },
    setDays(n) {
      game.daysSurvived = n;
    },
    setFacing(x, y) {
      game.player.facing = { x, y };
    },
    teleport(x, y) {
      game.player.x = x;
      game.player.y = y;
      updateCamera();
    },
    playerPos() {
      return { x: game.player.x, y: game.player.y };
    },
    nearestResource(kind) {
      let best = null;
      let bestDist = Infinity;
      for (const r of game.world.resources) {
        if (r.hits <= 0) continue;
        if (kind && r.kind !== kind) continue;
        const d = Math.hypot(r.x - game.player.x, r.y - game.player.y);
        if (d < bestDist) {
          bestDist = d;
          best = r;
        }
      }
      return best;
    },
    setTarget(target) {
      game.target = target;
      updateTarget();
    },
    nearestWolf() {
      const wolf = game.wolves.nearest(game.player.x, game.player.y, 9999);
      return wolf ? { x: wolf.x, y: wolf.y, ref: wolf } : null;
    },
    setWolfTarget(wolf) {
      game.target = wolf.ref;
      game.targetLabel = 'SPACE — Strike the wolf!';
    },
    updateCamera() {
      updateCamera();
    },
    setScreen(screen) {
      game.screen = screen;
    },
    best() {
      return game.best;
    },
  };
  const scene = stageShot(name, api);
  game.time = 3.7;
  updateCamera();
  let painted = 0;
  function paint() {
    renderer.draw(game, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  newRun();
  game.screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();
  announce('Ember Isle. Press Space or click to start.');

  function frame(now) {
    requestAnimationFrame(frame);
    const frameDt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    game.time += frameDt;
    const taken = input.take();

    if (game.screen === SCREEN_TITLE || game.screen === SCREEN_OVER || game.screen === SCREEN_WIN) {
      if (taken.actions & (ACTION_CONFIRM | ACTION_RESTART) || (taken.mouse && taken.mouse.clicked)) startGame();
    } else if (game.screen === SCREEN_PAUSED) {
      if (taken.actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        game.screen = SCREEN_PLAY;
        announce('Playing.');
      }
    } else if (game.screen === SCREEN_PLAY) {
      if (taken.actions & ACTION_PAUSE) {
        game.screen = SCREEN_PAUSED;
        announce('Paused.');
      } else {
        accumulator += frameDt;
        let first = true;
        while (accumulator >= STEP && game.screen === SCREEN_PLAY) {
          advance(STEP, first ? taken : null);
          accumulator -= STEP;
          first = false;
        }
      }
    }
    updateCamera();
    renderer.draw(game, game.screen, game.best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.screen === SCREEN_PLAY) {
      game.screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
