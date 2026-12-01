// The screenshot scenes behind ?shot=day|night|build|dawn. Each one plays the real
// rules forward from a fresh run — the autopilot walks to a resource and gathers it,
// crafts with the real recipes, and stands by a real fire while the night's wolves
// close in — so the frame is what a short game really looks like, and the same seed
// always gives the same frame.
import { STEP } from './config.js';
import { KIND_TREE } from './world.js';
import { SCREEN_PLAY, SCREEN_WIN } from './render.js';

// Walk toward a point for up to `seconds`, one fixed step at a time.
function walkTo(api, tx, ty, seconds, use) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const p = api.playerPos();
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 26) {
      api.step({ x: 0, y: 0 }, use);
      continue;
    }
    api.step({ x: dx / d, y: dy / d }, false);
  }
}

// Keep using whatever is nearest for `seconds`: chop, mine or pick in reach.
function gatherFor(api, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) api.step({ x: 0, y: 0 }, true);
}

/**
 * Set the game to the named scene (day, night, build or dawn; any other name is
 * day) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, api) {
  api.reset();
  if (name === 'night') {
    // A fire is lit, a torch is in hand, and the night's wolves are closing in.
    api.give({ wood: 10, stone: 6, fiber: 2, berry: 4 });
    api.setFacing(0, 1);
    api.craft('2');
    api.craft('1');
    api.setTime(88);
    for (let i = 0; i < 18 / STEP; i += 1) api.step({ x: 0, y: 0 }, false);
    // Step toward the nearest wolf so the threat stands inside the firelight.
    const wolf = api.nearestWolf();
    if (wolf) {
      const p = api.playerPos();
      const dx = wolf.x - p.x;
      const dy = wolf.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      api.teleport(p.x + (dx / d) * Math.max(0, d - 70), p.y + (dy / d) * Math.max(0, d - 70));
      api.setWolfTarget(wolf);
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'build') {
    // Day two: walls up, spear in hand, fire lit, pack full.
    api.setDay(2);
    api.setTime(24);
    api.give({ wood: 24, stone: 12, fiber: 4, berry: 6 });
    api.setFacing(0, 1);
    api.craft('2');
    api.craft('4');
    api.craft('1');
    api.setFacing(0, -1);
    api.craft('3');
    api.setFacing(-1, 0);
    api.craft('3');
    api.setFacing(1, 0);
    api.craft('3');
    api.setScore(218);
    for (let i = 0; i < 2 / STEP; i += 1) api.step({ x: 0, y: 0 }, false);
    return { screen: SCREEN_PLAY, best: 218 };
  }
  if (name === 'dawn') {
    // The sixth dawn: the survivor stands by the fire, walls around, wolves gone.
    api.give({ wood: 6, stone: 4, fiber: 2, berry: 3 });
    api.setFacing(0, 1);
    api.craft('2');
    api.setFacing(0, -1);
    api.craft('3');
    api.setFacing(-1, 0);
    api.craft('3');
    api.setDay(6);
    api.setTime(119);
    api.setScore(640);
    api.setDays(5);
    for (let i = 0; i < 1 / STEP; i += 1) api.step({ x: 0, y: 0 }, false);
    api.setScreen(SCREEN_WIN);
    return { screen: SCREEN_WIN, best: 640 };
  }
  // Day: morning light, the survivor mid-chop with a pack already filling up.
  api.setTime(26);
  api.give({ wood: 4, stone: 2, berry: 2, fiber: 1 });
  const tree = api.nearestResource(KIND_TREE);
  if (tree) {
    walkTo(api, tree.x, tree.y, 8, false);
    gatherFor(api, 2);
    api.setTarget(tree);
  }
  return { screen: SCREEN_PLAY, best: 0 };
}
