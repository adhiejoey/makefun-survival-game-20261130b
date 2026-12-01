// Survival systems: vitals (health / hunger / thirst / stamina),
// inventory, gathering and the crafting chain. Pure state + step
// functions — no DOM, no rendering, no input reading here.

export function createSurvival(config) {
  const state = {
    vitals: { health: 100, hunger: 100, thirst: 100, stamina: 100 },
    inventory: { wood: 0, stone: 0, berries: 0, fiber: 0, axe: 0, torch: 0 },
    built: { campfire: 0, shelter: 0, beacon: 0, beaconLit: false },
    stats: { woodGathered: 0, stoneGathered: 0, berriesGathered: 0, fiberGathered: 0, crafts: 0, wolfKills: 0, wolvesScared: 0 },
    xp: 0,
    day: 1,
    timeOfDay: 0.28, // fraction of the day; 0 = dawn
    weather: 'clear',
    weatherTimer: 0,
    gatheredFlash: '',
    craftFlash: '',
    flashTimer: 0,
    message: '',
    messageTimer: 0,
  };

  function level() { return Math.floor(state.xp / config.xpPerLevel) + 1; }
  function gainXp(n) { state.xp += n; }

  function addMessage(text, seconds = 4) {
    state.message = text;
    state.messageTimer = seconds;
  }

  // --- vitals: drain, regen, starve, freeze ---
  function stepVitals(dt, isNight, nearFire, inShelter) {
    const v = state.vitals;
    v.hunger = Math.max(0, v.hunger - config.hungerDrain * dt);
    v.thirst = Math.max(0, v.thirst - config.thirstDrain * dt);
    const fed = v.hunger > 25 && v.thirst > 25;
    if (fed && v.health < 100) v.health = Math.min(100, v.health + config.healthRegenFed * dt);
    if (v.hunger <= 0 || v.thirst <= 0) v.health -= config.healthStarveDrain * dt;
    if (isNight && !nearFire && !inShelter) v.health -= config.healthFreezeDrain * dt;
    v.health = Math.max(0, v.health);
    if (v.stamina < 100) v.stamina = Math.min(100, v.stamina + config.staminaRegen * dt);
    if (state.messageTimer > 0) state.messageTimer -= dt;
    if (state.flashTimer > 0) {
      state.flashTimer -= dt;
      if (state.flashTimer <= 0) { state.gatheredFlash = ''; state.craftFlash = ''; }
    }
  }

  // --- day clock + weather ---
  function stepClock(dt) {
    state.timeOfDay += dt / config.dayLengthSeconds;
    if (state.timeOfDay >= 1) {
      state.timeOfDay -= 1;
      state.day += 1;
    }
    state.weatherTimer -= dt;
    if (state.weatherTimer <= 0) {
      const idx = (state.day - 1 + Math.floor(state.timeOfDay * 3)) % config.weatherCycle.length;
      state.weather = config.weatherCycle[idx];
      state.weatherTimer = 25;
    }
  }

  function isNight() {
    const f = state.timeOfDay;
    return f >= 0.58 || f < 0.12;
  }

  // --- gathering: nearest resource node within range ---
  function nearestNode(nodes, px, pz) {
    let best = null, bestD = Infinity;
    for (const n of nodes) {
      if (!n.alive) continue;
      const d = Math.hypot(n.x - px, n.z - pz);
      if (d < bestD) { bestD = d; best = n; }
    }
    return bestD <= config.gatherRange ? best : null;
  }

  function gather(nodes, kind, px, pz, hasAxe) {
    const node = nearestNode(nodes, px, pz);
    if (!node) return null;
    if (state.vitals.stamina < config.gatherStaminaCost) { addMessage('Too tired — stamina is empty. Rest a moment.'); return null; }
    state.vitals.stamina -= config.gatherStaminaCost;
    let got = 0;
    if (kind === 'wood') { got = hasAxe ? 2 : 1; node.wood -= got; state.inventory.wood += got; state.stats.woodGathered += got; }
    if (kind === 'stone') { got = 1; node.stone -= got; state.inventory.stone += got; state.stats.stoneGathered += got; }
    if (kind === 'berries') { got = 2; node.berries -= got; state.inventory.berries += got; state.stats.berriesGathered += got; }
    if (kind === 'fiber') { got = 1; node.fiber -= got; state.inventory.fiber += got; state.stats.fiberGathered += got; }
    if (node.wood <= 0 || node.stone <= 0 || node.berries <= 0 || node.fiber <= 0) {
      node.alive = false;
      node.mesh.visible = false;
    }
    gainXp(config.xpGather);
    state.gatheredFlash = `+${got} ${kind}`;
    state.flashTimer = 2.5;
    return { kind, got };
  }

  // --- crafting: recipes from config, one per key press ---
  function craft(key, nearRidge) {
    const recipe = config.recipes[key];
    if (!recipe) return null;
    if (recipe.needs === 'ridge' && !nearRidge) {
      addMessage('The beacon must be built on the north ridge — follow the smoke.');
      return null;
    }
    for (const [res, n] of Object.entries(recipe.cost)) {
      if ((state.inventory[res] || 0) < n) {
        addMessage(`Need ${n} ${res} for ${recipe.name} — you have ${state.inventory[res] || 0}.`);
        return null;
      }
    }
    for (const [res, n] of Object.entries(recipe.cost)) state.inventory[res] -= n;
    if (key === '1') state.inventory.axe += 1;
    else if (key === '2') state.built.campfire += 1;
    else if (key === '3') state.built.shelter += 1;
    else if (key === '4') state.inventory.torch += 1;
    else if (key === '5') state.built.beacon += 1;
    state.stats.crafts += 1;
    gainXp(config.xpCraft);
    state.craftFlash = `${recipe.name} built!`;
    state.flashTimer = 3;
    addMessage(`${recipe.name} ready — ${recipe.name === 'Stone Axe' ? 'wood now falls twice as fast.' : recipe.name === 'Campfire' ? 'warmth and safety at camp.' : recipe.name === 'Shelter' ? 'the cold cannot take you tonight.' : recipe.name === 'Torch' ? 'carry it like a small sun.' : 'now light it with [F] at the ridge.'}`);
    return recipe.name;
  }

  function eatBerry() {
    if (state.inventory.berries <= 0) { addMessage('No berries — pick some from the red bushes.'); return false; }
    state.inventory.berries -= 1;
    state.vitals.hunger = Math.min(100, state.vitals.hunger + config.berryHunger);
    state.vitals.health = Math.min(100, state.vitals.health + config.berryHealth);
    return true;
  }

  function drinkAtPond(px, pz) {
    const d = Math.hypot(px - config.pond.x, pz - config.pond.z);
    if (d > config.pond.radius + config.drinkRange) return false;
    state.vitals.thirst = Math.min(100, state.vitals.thirst + config.drinkThirst);
    return true;
  }

  function lightBeacon(nearRidge) {
    if (!nearRidge || state.built.beacon < 1) return false;
    if (state.inventory.torch < 1) { addMessage('You need a torch [4] to light the beacon.'); return false; }
    if (state.built.beaconLit) return false;
    state.built.beaconLit = true;
    return true;
  }

  return {
    state, level, gainXp, addMessage,
    stepVitals, stepClock, isNight,
    gather, craft, eatBerry, drinkAtPond, lightBeacon,
  };
}
