// The survivor: position, health, hunger, the pack on their back, and everything
// they can make from it. Crafting is pure inventory math; placement (where a
// campfire or wall lands) is decided by the caller.
import {
  MAX_HEALTH, MAX_HUNGER, RECIPES,
} from './config.js';

export function createPlayer(x, y) {
  const player = {
    x,
    y,
    facing: { x: 0, y: 1 },
    health: MAX_HEALTH,
    hunger: MAX_HUNGER,
    inventory: { wood: 0, stone: 0, berry: 0, fiber: 0, meal: 0, torch: 0 },
    hasSpear: false,
    attackCooldown: 0,
    gatherCooldown: 0,
    chill: 0, // seconds of night cold accumulated away from fire
    gathered: 0,
    wolvesBeaten: 0,
    hurtFlash: 0,
  };

  // The methods live on the same object the game mutates: eating from the pack
  // and counting what was gathered touch the very fields the HUD reads.
  player.canAfford = function (recipe) {
    if (recipe.id === 'spear' && player.hasSpear) return false;
    if (recipe.id === 'torch' && player.inventory.torch >= 3) return false;
    return Object.entries(recipe.cost).every(([item, n]) => (player.inventory[item] ?? 0) >= n);
  };
  // Pay the cost. Callers check canAfford first.
  player.pay = function (recipe) {
    for (const [item, n] of Object.entries(recipe.cost)) player.inventory[item] -= n;
  };
  // Eat the best food in the pack. Returns what was eaten, or null.
  player.eat = function () {
    if (player.inventory.meal > 0) {
      player.inventory.meal -= 1;
      return 'meal';
    }
    if (player.inventory.berry > 0) {
      player.inventory.berry -= 1;
      return 'berry';
    }
    return null;
  };
  player.add = function (item, n) {
    player.inventory[item] = (player.inventory[item] ?? 0) + n;
    player.gathered += n;
  };
  // The recipe for a craft key ('1'..'5'), or null.
  player.recipeForKey = function (key) {
    return RECIPES.find((r) => r.key === key) ?? null;
  };
  player.recipes = function () {
    return RECIPES;
  };
  return player;
}
