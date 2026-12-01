// The night's threat. Wolves spawn at the shore after dark, hunt the player, and
// keep their distance from a lit campfire. At dawn they flee and are gone.
import {
  WORLD_WIDTH, WORLD_HEIGHT, WOLF_HEALTH, WOLF_SPEED, WOLF_SENSE_RANGE,
  WOLF_FIRE_FEAR, WOLF_DAMAGE, WOLF_ATTACK_COOLDOWN, WOLF_MAX_ACTIVE,
  WOLF_SPAWN_PER_NIGHT, TILE,
} from './config.js';

export function createWolves(rng) {
  const pack = { list: [], spawnTimer: 0, spawnedTonight: 0, quota: 0 };

  function spawnOne(player, world) {
    // Pick a shore point away from the player.
    for (let tries = 0; tries < 12; tries += 1) {
      const side = rng.int(0, 3);
      const x = side === 0 ? 40 : side === 1 ? WORLD_WIDTH - 40 : rng.next() * WORLD_WIDTH;
      const y = side === 2 ? 40 : side === 3 ? WORLD_HEIGHT - 40 : rng.next() * WORLD_HEIGHT;
      if (Math.hypot(x - player.x, y - player.y) < 320) continue;
      if (world.isWaterAt(x, y)) continue;
      pack.list.push({
        x, y, health: WOLF_HEALTH, state: 'hunt', attackCooldown: 0,
        wanderAngle: rng.next() * Math.PI * 2, phase: rng.next() * Math.PI * 2,
      });
      pack.spawnedTonight += 1;
      return true;
    }
    return false;
  }

  function step(dt, world, player, events) {
    const night = world.isNight();
    if (night && pack.quota === 0) {
      pack.quota = Math.min(WOLF_SPAWN_PER_NIGHT + world.day, WOLF_MAX_ACTIVE);
      pack.spawnedTonight = 0;
      pack.spawnTimer = 1.5;
    }
    if (!night) pack.quota = 0;

    // Trickle the night's wolves in, a few seconds apart.
    if (night && pack.spawnedTonight < pack.quota && pack.list.length < WOLF_MAX_ACTIVE) {
      pack.spawnTimer -= dt;
      if (pack.spawnTimer <= 0) {
        if (spawnOne(player, world)) pack.spawnTimer = 4 + rng.next() * 3;
        else pack.spawnTimer = 2;
      }
    }

    for (const wolf of pack.list) {
      wolf.phase += dt * 6;
      wolf.attackCooldown = Math.max(0, wolf.attackCooldown - dt);
      const dx = player.x - wolf.x;
      const dy = player.y - wolf.y;
      const dist = Math.hypot(dx, dy);
      const fire = world.campfireNear(wolf.x, wolf.y, WOLF_FIRE_FEAR);
      const dawn = !night;

      if (dawn) {
        // Flee to the nearest edge at dawn.
        const ex = wolf.x < WORLD_WIDTH / 2 ? 0 : WORLD_WIDTH;
        const ey = wolf.y < WORLD_HEIGHT / 2 ? 0 : WORLD_HEIGHT;
        const fx = ex - wolf.x;
        const fy = ey - wolf.y;
        const fl = Math.hypot(fx, fy) || 1;
        wolf.x += (fx / fl) * WOLF_SPEED * 1.3 * dt;
        wolf.y += (fy / fl) * WOLF_SPEED * 1.3 * dt;
        wolf.state = 'flee';
      } else if (fire && dist < WOLF_FIRE_FEAR + 60) {
        // Circle the firelight, snarling, but never step into it.
        wolf.state = 'stalk';
        const angle = Math.atan2(dy, dx) + Math.PI / 2;
        wolf.x += Math.cos(angle) * WOLF_SPEED * 0.35 * dt;
        wolf.y += Math.sin(angle) * WOLF_SPEED * 0.35 * dt;
      } else if (dist < WOLF_SENSE_RANGE) {
        wolf.state = 'hunt';
        wolf.x += (dx / (dist || 1)) * WOLF_SPEED * dt;
        wolf.y += (dy / (dist || 1)) * WOLF_SPEED * dt;
        // Attack when close, then back off a beat.
        if (dist < 34 && wolf.attackCooldown <= 0) {
          wolf.attackCooldown = WOLF_ATTACK_COOLDOWN;
          events.push({ type: 'wolf-bite', damage: WOLF_DAMAGE });
        }
      } else {
        wolf.state = 'wander';
        wolf.wanderAngle += (rng.next() - 0.5) * dt * 2;
        wolf.x += Math.cos(wolf.wanderAngle) * WOLF_SPEED * 0.4 * dt;
        wolf.y += Math.sin(wolf.wanderAngle) * WOLF_SPEED * 0.4 * dt;
      }
      // Stay on the island and out of the water.
      wolf.x = Math.max(TILE, Math.min(WORLD_WIDTH - TILE, wolf.x));
      wolf.y = Math.max(TILE, Math.min(WORLD_HEIGHT - TILE, wolf.y));
      if (world.isWaterAt(wolf.x, wolf.y)) {
        wolf.x -= Math.cos(wolf.wanderAngle) * WOLF_SPEED * 0.4 * dt;
        wolf.y -= Math.sin(wolf.wanderAngle) * WOLF_SPEED * 0.4 * dt;
      }
    }
    // The dawn-fled and the slain leave the pack.
    pack.list = pack.list.filter((w) => w.health > 0 && !(w.state === 'flee' && (w.x < 24 || w.x > WORLD_WIDTH - 24 || w.y < 24 || w.y > WORLD_HEIGHT - 24)));
  }

  // The methods live on the pack itself, so the list the renderer draws is the
  // very list the step function spawns into and filters.
  pack.step = step;
  pack.nearest = function (x, y, range) {
    let best = null;
    let bestDist = range;
    for (const wolf of pack.list) {
      const d = Math.hypot(wolf.x - x, wolf.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = wolf;
      }
    }
    return best;
  };
  pack.count = function () {
    return pack.list.length;
  };
  return pack;
}
