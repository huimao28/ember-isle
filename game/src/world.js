// The island: terrain tiles, the things to gather, the things the player builds,
// and the clock that turns day into night. The world steps in fixed slices and
// reports events (dawn, dusk, nightfall) so the game can react to them.
import {
  TILE, WORLD_COLS, WORLD_ROWS, DAY_SECONDS, DAY_END, DUSK_END,
  TREE_HITS, ROCK_HITS, BUSH_REGROW_SECONDS,
} from './config.js';

export const TILE_GRASS = 0;
export const TILE_SAND = 1;
export const TILE_WATER = 2;
export const TILE_DIRT = 3;

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';
export const KIND_GRASS = 'grass';

export const EVENT_NONE = 0;
export const EVENT_DUSK = 1 << 0;
export const EVENT_NIGHT = 1 << 1;
export const EVENT_DAWN = 1 << 2;

export function createWorld(rng) {
  const world = {
    tiles: [],
    resources: [],
    structures: [], // campfires and walls the player builds
    time: 6, // seconds into the current day (starts mid-morning)
    day: 1,
    raining: false,
    rainAmount: 0,
    stepCount: 0,
  };

  function tileAt(col, row) {
    if (col < 0 || row < 0 || col >= WORLD_COLS || row >= WORLD_ROWS) return TILE_WATER;
    return world.tiles[row * WORLD_COLS + col];
  }

  function isWaterAt(x, y) {
    return tileAt(Math.floor(x / TILE), Math.floor(y / TILE)) === TILE_WATER;
  }

  function buildTerrain() {
    // Sand ring at the shore, grass inside, a pond, and dirt patches.
    for (let row = 0; row < WORLD_ROWS; row += 1) {
      for (let col = 0; col < WORLD_COLS; col += 1) {
        const edge = Math.min(col, row, WORLD_COLS - 1 - col, WORLD_ROWS - 1 - row);
        let tile = TILE_GRASS;
        if (edge <= 1) tile = TILE_SAND;
        if (rng.next() < 0.05) tile = TILE_DIRT;
        world.tiles.push(tile);
      }
    }
    // Pond: a blobby patch of water away from the centre clearing.
    const pc = 34 + rng.int(0, 4);
    const pr = 8 + rng.int(0, 4);
    for (let row = 0; row < WORLD_ROWS; row += 1) {
      for (let col = 0; col < WORLD_COLS; col += 1) {
        const d = Math.hypot((col - pc) / 5.5, (row - pr) / 3.5);
        if (d < 1) world.tiles[row * WORLD_COLS + col] = TILE_WATER;
      }
    }
  }

  function scatter(kind, count, minEdge) {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < count * 40) {
      guard += 1;
      const col = rng.int(minEdge, WORLD_COLS - 1 - minEdge);
      const row = rng.int(minEdge, WORLD_ROWS - 1 - minEdge);
      if (tileAt(col, row) !== TILE_GRASS && tileAt(col, row) !== TILE_DIRT) continue;
      const x = col * TILE + TILE / 2 + rng.int(-6, 6);
      const y = row * TILE + TILE / 2 + rng.int(-6, 6);
      // Keep the spawn clearing open.
      if (Math.hypot(x - WORLD_COLS * TILE / 2, y - WORLD_ROWS * TILE / 2) < 90) continue;
      if (world.resources.some((r) => Math.hypot(r.x - x, r.y - y) < 46)) continue;
      const hits = kind === KIND_TREE ? TREE_HITS : kind === KIND_ROCK ? ROCK_HITS : 1;
      world.resources.push({ kind, x, y, hits, maxHits: hits, regrow: 0, sway: rng.next() * Math.PI * 2 });
      placed += 1;
    }
  }

  function buildResources() {
    scatter(KIND_TREE, 46, 2);
    scatter(KIND_ROCK, 22, 2);
    scatter(KIND_BUSH, 20, 2);
    scatter(KIND_GRASS, 34, 2);
  }

  // 0 = full daylight, 1 = deep night. Dusk and dawn blend between them.
  function darkness() {
    const t = world.time;
    if (t < DAY_END) return 0;
    if (t < DUSK_END) return (t - DAY_END) / (DUSK_END - DAY_END) * 0.85;
    if (t < DAY_SECONDS - 8) return 0.92;
    return 0.92 * (1 - (t - (DAY_SECONDS - 8)) / 8);
  }

  function isNight() {
    return world.time >= DUSK_END && world.time < DAY_SECONDS - 8;
  }

  function phaseName() {
    if (world.time < DAY_END) return 'day';
    if (world.time < DUSK_END) return 'dusk';
    if (world.time < DAY_SECONDS - 8) return 'night';
    return 'dawn';
  }

  function step(dt) {
    world.stepCount += 1;
    const before = world.time;
    world.time += dt;
    let events = EVENT_NONE;
    if (before < DUSK_END && world.time >= DUSK_END) events |= EVENT_NIGHT;
    else if (before < DAY_END && world.time >= DAY_END) events |= EVENT_DUSK;
    if (world.time >= DAY_SECONDS) {
      world.time -= DAY_SECONDS;
      world.day += 1;
      events |= EVENT_DAWN;
      // New day, new weather: roughly one day in three rains.
      world.raining = rng.next() < 0.33;
      world.rainAmount = world.raining ? 0.5 + rng.next() * 0.5 : 0;
      // Berry bushes grow back overnight.
      for (const r of world.resources) {
        if (r.kind === KIND_BUSH && r.hits <= 0) {
          r.regrow -= dt;
          if (r.regrow <= 0) r.hits = 1;
        }
      }
    }
    // Bushes picked during the day also regrow on a timer.
    for (const r of world.resources) {
      if (r.kind === KIND_BUSH && r.hits <= 0 && world.time < DAY_SECONDS) {
        r.regrow -= dt;
        if (r.regrow <= 0) r.hits = 1;
      }
    }
    return events;
  }

  buildTerrain();
  buildResources();
  world.raining = rng.next() < 0.25;
  world.rainAmount = world.raining ? 0.6 : 0;

  // The methods live on the same object the game mutates: no copies, so a
  // setTime or setDay the game makes is the time the clock itself reads.
  world.tileAt = tileAt;
  world.isWaterAt = isWaterAt;
  world.darkness = darkness;
  world.isNight = isNight;
  world.phaseName = phaseName;
  world.step = step;
  // A campfire by position, if one is lit there.
  world.campfireNear = (x, y, radius) =>
    world.structures.find((s) => s.kind === 'campfire' && Math.hypot(s.x - x, s.y - y) < radius) ?? null;
  world.wallAt = (x, y) =>
    world.structures.some((s) => s.kind === 'wall' && Math.hypot(s.x - x, s.y - y) < 26);
  return world;
}
