// Ember Isle — tuning constants. One place for every number the game balances on,
// so the day length, costs and danger can be retuned without touching the systems.
export const TILE = 32;
export const WORLD_COLS = 48;
export const WORLD_ROWS = 36;
export const WORLD_WIDTH = WORLD_COLS * TILE;
export const WORLD_HEIGHT = WORLD_ROWS * TILE;

// A full day is 120 seconds: long bright day to gather, short dusk, dangerous night.
export const DAY_SECONDS = 120;
export const DAY_END = 75; // seconds of daylight
export const DUSK_END = 85; // dusk ends, night begins
export const DAYS_TO_WIN = 5;

export const PLAYER_SPEED = 175;
export const PLAYER_RADIUS = 13;
export const REACH = 66; // how close the player must be to chop, mine or pick
export const ATTACK_RANGE = 72;
export const ATTACK_COOLDOWN = 0.38;
export const GATHER_COOLDOWN = 0.34;

export const MAX_HEALTH = 100;
export const MAX_HUNGER = 100;
export const HUNGER_DRAIN = 0.34; // per second; a full belly lasts about five minutes
export const HUNGER_DRAIN_RAIN = 0.42;
export const STARVE_DAMAGE = 2; // health per second at zero hunger
export const CHILL_DAMAGE = 1.1; // health per second on a cold night away from fire
export const CHILL_GRACE = 6; // seconds of night cold before the chill bites
export const FIRE_HEAL = 1.6; // health per second beside a campfire while fed
export const BERRY_FOOD = 16;
export const MEAL_FOOD = 42;
export const MEAL_HEAL = 6;

// What each hit yields, and how many hits a resource takes.
export const TREE_HITS = 3;
export const WOOD_PER_HIT = 1;
export const WOOD_BONUS_ON_FELL = 1;
export const ROCK_HITS = 3;
export const STONE_PER_HIT = 1;
export const BUSH_BERRIES = 2;
export const BUSH_REGROW_SECONDS = 55;
export const GRASS_FIBER = 1;

// Crafting recipes: key, name, cost, and what it makes.
export const RECIPES = [
  { key: '1', id: 'torch', name: 'Torch', cost: { wood: 2, fiber: 1 }, blurb: 'Light that follows you' },
  { key: '2', id: 'campfire', name: 'Campfire', cost: { wood: 5, stone: 3 }, blurb: 'Warmth, light, cooking' },
  { key: '3', id: 'wall', name: 'Log wall', cost: { wood: 4 }, blurb: 'Blocks the wolves' },
  { key: '4', id: 'spear', name: 'Stone spear', cost: { wood: 3, stone: 2 }, blurb: 'Attack 20 -> 45' },
  { key: '5', id: 'meal', name: 'Cook meal', cost: { berry: 2 }, blurb: 'Needs a campfire near' },
];

export const BARE_DAMAGE = 20;
export const SPEAR_DAMAGE = 45;
export const WOLF_HEALTH = 60;
export const WOLF_DAMAGE = 8;
export const WOLF_SPEED = 118;
export const WOLF_SPEED_DAY = 0; // wolves only hunt at night
export const WOLF_SPAWN_PER_NIGHT = 2; // plus one per day survived
export const WOLF_MAX_ACTIVE = 6;
export const WOLF_SENSE_RANGE = 430;
export const WOLF_FIRE_FEAR = 135; // wolves will not close within this of a lit campfire
export const WOLF_ATTACK_COOLDOWN = 1.0;

export const FIRE_LIGHT_RADIUS = 165;
export const TORCH_LIGHT_RADIUS = 95;
export const PLAYER_LIGHT_RADIUS = 70;

export const SCORE_PER_DAY = 100;
export const SCORE_PER_WOLF = 25;
export const SCORE_PER_GATHER = 2;

export const BEST_KEY = 'ember-isle-best';
export const STEP = 1 / 60;
