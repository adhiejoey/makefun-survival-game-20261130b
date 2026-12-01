// Wolves: three hunters with two moods. By day they prowl the treeline
// at a distance; at night they hunt the player. Firelight scares them —
// a wolf will not enter the campfire's fear radius, and an axe swing
// drives one back. Pure step function of (state, player, dt).

export function createWolves(config, rng) {
  const wolves = [];
  for (let i = 0; i < config.wolfCount; i++) {
    wolves.push({
      x: 20 + i * 8, z: -18 + i * 6,
      hp: config.wolfHealth, alive: true,
      state: 'prowl', // prowl | hunt | flee
      biteTimer: 0, fleeTimer: 0, howlTimer: 4 + i * 3,
      phase: rng() * Math.PI * 2,
      scared: false,
    });
  }

  function step(dt, t, player, isNight, firePos, campfireLit) {
    for (const w of wolves) {
      if (!w.alive) continue;
      w.biteTimer -= dt;
      w.howlTimer -= dt;
      const dx = player.x - w.x, dz = player.z - w.z;
      const dist = Math.hypot(dx, dz);
      const fireDist = firePos ? Math.hypot(w.x - firePos.x, w.z - firePos.z) : Infinity;
      const nearFire = campfireLit && fireDist < config.wolfFireFearRadius;

      if (w.state === 'flee') {
        w.fleeTimer -= dt;
        w.x -= (dx / (dist || 1)) * config.wolfHuntSpeed * dt;
        w.z -= (dz / (dist || 1)) * config.wolfHuntSpeed * dt;
        if (w.fleeTimer <= 0) w.state = isNight ? 'hunt' : 'prowl';
        continue;
      }

      if (isNight && !nearFire) {
        w.state = 'hunt';
        if (dist > config.wolfAttackRange) {
          w.x += (dx / dist) * config.wolfHuntSpeed * dt;
          w.z += (dz / dist) * config.wolfHuntSpeed * dt;
        } else if (w.biteTimer <= 0) {
          w.biteTimer = config.wolfBiteCooldown;
          player.hp -= config.wolfBiteDamage;
          player.justBitten = true;
        }
      } else {
        w.state = 'prowl';
        // circle the island at a wary distance
        const targetR = config.wolfDayProwlRadius;
        const ang = Math.atan2(w.z, w.x) + dt * 0.05 * (w.phase > 3 ? 1 : -1);
        const tx = Math.cos(ang) * targetR, tz = Math.sin(ang) * targetR;
        const tdx = tx - w.x, tdz = tz - w.z;
        const td = Math.hypot(tdx, tdz) || 1;
        w.x += (tdx / td) * config.wolfProwlSpeed * dt;
        w.z += (tdz / td) * config.wolfProwlSpeed * dt;
        if (nearFire && dist < config.wolfFireFearRadius + 4) {
          w.x -= (dx / (dist || 1)) * config.wolfProwlSpeed * dt * 2;
          w.z -= (dz / (dist || 1)) * config.wolfProwlSpeed * dt * 2;
        }
      }

      // keep wolves on the island
      const r = Math.hypot(w.x, w.z);
      if (r > config.islandRadius - 2) {
        w.x *= (config.islandRadius - 2) / r;
        w.z *= (config.islandRadius - 2) / r;
      }
      w.heading = Math.atan2(dx, dz);
    }
  }

  function axeHit(px, pz, facing, range, damage) {
    let hit = null;
    for (const w of wolves) {
      if (!w.alive) continue;
      const d = Math.hypot(w.x - px, w.z - pz);
      if (d > range) continue;
      const ang = Math.atan2(w.x - px, w.z - pz);
      let diff = Math.abs(ang - facing);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff > 1.2) continue;
      w.hp -= damage;
      w.state = 'flee';
      w.fleeTimer = 2.5;
      hit = w;
      if (w.hp <= 0) { w.alive = false; w.hp = 0; }
      break;
    }
    return hit;
  }

  function nearestDist(px, pz) {
    let best = Infinity;
    for (const w of wolves) if (w.alive) best = Math.min(best, Math.hypot(w.x - px, w.z - pz));
    return best;
  }

  function aliveCount() { return wolves.filter((w) => w.alive).length; }

  return { wolves, step, axeHit, nearestDist, aliveCount };
}
