// Emberfall Isle — every tuning number lives here and nowhere else.
// Maya is shipwrecked on a small volcanic isle. Gather, craft, build a
// campfire and a shelter, and light the signal beacon on the north ridge
// before the end of day three — while the wolves own the night.
// Original code, written fresh for the make.fun survival bounty.

export function createConfig() {
  return {
    // --- simulation ---
    simDt: 1 / 60,
    maxStepsPerFrame: 5,
    worldSeed: 20261130,
    dayLengthSeconds: 150, // one full day/night cycle
    daysToWin: 3,          // light the beacon before the end of day 3

    // --- island ---
    islandRadius: 46,
    terrainSize: 110,
    terrainSegments: 56,
    pond: { x: -18, z: 14, radius: 7 },
    camp: { x: 6, z: 6 },
    beaconRidge: { x: -2, z: -34 },
    treeCount: 64,
    rockCount: 26,
    bushCount: 14,
    grassCount: 22,

    // --- player ---
    walkSpeed: 7.2,
    sprintSpeed: 11.5,
    sprintStaminaDrain: 9,
    staminaRegen: 7,
    gatherRange: 3.0,
    gatherStaminaCost: 6,
    axeRange: 2.6,
    axeDamage: 34,
    axeCooldown: 0.45,

    // --- vitals (per second) ---
    hungerDrain: 0.32,
    thirstDrain: 0.28,
    healthRegenFed: 1.6,
    healthStarveDrain: 2.2,
    healthFreezeDrain: 1.4,
    nightColdRadius: 9, // warm inside this radius of a lit campfire

    // --- food and drink ---
    berryHunger: 18,
    berryHealth: 4,
    drinkThirst: 42,
    drinkRange: 9.5,

    // --- wolves ---
    wolfCount: 3,
    wolfDayProwlRadius: 26,
    wolfHuntSpeed: 6.4,
    wolfProwlSpeed: 2.2,
    wolfBiteDamage: 11,
    wolfBiteCooldown: 1.1,
    wolfHealth: 100,
    wolfFireFearRadius: 11,
    wolfAttackRange: 1.9,

    // --- weather ---
    weatherCycle: ['clear', 'clear', 'rain', 'clear', 'storm', 'rain'],
    rainParticleCount: 320,
    emberParticleCount: 220,
    fireflyCount: 140,

    // --- experience ---
    xpGather: 5,
    xpCraft: 25,
    xpWolfScare: 40,
    xpWolfKill: 60,
    xpMission: 100,
    xpPerLevel: 150,

    // --- locked poster palette ---
    palette: {
      grass: 0x6fae4e,
      grassDeep: 0x4d8a3a,
      sand: 0xe8d29a,
      rock: 0x8a7f72,
      rockDark: 0x5f564e,
      water: 0x3f8fbf,
      waterDeep: 0x2a6a94,
      trunk: 0x6b4a2f,
      leaf: 0x3f7d33,
      leafLight: 0x69a84f,
      berry: 0xd94f6a,
      playerCoat: 0xd95f33,
      playerSkin: 0xe8b88a,
      wolf: 0x5a5f6e,
      wolfDark: 0x333743,
      fire: 0xff8a2a,
      ember: 0xffc25e,
      ink: 0x171221,
      hudPanel: 'rgba(12, 10, 24, 0.72)',
      hudText: '#ffeecf',
      hudAccent: '#ffc25e',
      hudDanger: '#ff5a4e',
      hudGood: '#8fe388',
    },

    // --- sky palettes by time of day (top / mid / horizon) ---
    sky: {
      dawn: { top: 0x2c3a6e, mid: 0x7a6aa8, horizon: 0xffb347 },
      day: { top: 0x2f6fd0, mid: 0x7fb2e8, horizon: 0xffd9a0 },
      dusk: { top: 0x3a2a6e, mid: 0xe8703f, horizon: 0xffb347 },
      night: { top: 0x0a1030, mid: 0x1c2a55, horizon: 0x3a3f6e },
    },

    // --- crafting recipes: key -> { name, cost, needs } ---
    recipes: {
      '1': { name: 'Stone Axe', cost: { wood: 3, stone: 2 }, needs: null },
      '2': { name: 'Campfire', cost: { wood: 5, stone: 3 }, needs: null },
      '3': { name: 'Shelter', cost: { wood: 8, fiber: 4 }, needs: null },
      '4': { name: 'Torch', cost: { wood: 2, fiber: 1 }, needs: null },
      '5': { name: 'Signal Beacon', cost: { wood: 6, stone: 4 }, needs: 'ridge' },
    },

    // --- the 7 missions, in order ---
    missions: [
      { id: 'timber', title: 'First Timber', goal: 'Gather 5 wood', check: (s) => s.stats.woodGathered >= 5 },
      { id: 'axe', title: 'Stone Axe', goal: 'Craft a stone axe [1]', check: (s) => s.inventory.axe > 0 },
      { id: 'fire', title: 'Campfire', goal: 'Build a campfire [2]', check: (s) => s.built.campfire > 0 },
      { id: 'shelter', title: 'Shelter', goal: 'Build a shelter [3]', check: (s) => s.built.shelter > 0 },
      { id: 'torch', title: 'Torch', goal: 'Craft a torch [4]', check: (s) => s.inventory.torch > 0 },
      { id: 'fuel', title: 'Beacon Fuel', goal: 'Hold 6 wood + 4 stone', check: (s) => s.inventory.wood >= 6 && s.inventory.stone >= 4 },
      { id: 'beacon', title: 'Light the Beacon', goal: 'Light it at the north ridge [F]', check: (s) => s.built.beaconLit },
    ],

    // --- radio story: Wren at Emberfall Tower ---
    radio: {
      intro: 'WREN — EMBERFALL TOWER: "Maya, do you read? The storm took your boat, not your voice. Gather wood. Build fire. I am listening."',
      missionLines: [
        'WREN: "Five logs already. You were always the stubborn one, Maya."',
        'WREN: "An axe from stone and spit. The old islanders would approve."',
        'WREN: "Fire! I can see the smoke from the tower. The wolves will see it too — and keep their distance."',
        'WREN: "A roof of your own. Sleep under it tonight and the cold cannot take you."',
        'WREN: "Torch lit. Carry it like a small sun, and the dark will step aside."',
        'WREN: "That is beacon fuel in your pack. The ridge is north — follow the smoke of my tower."',
        'WREN: "THE BEACON BURNS! Hold on, Maya — the rescue cutter is already turning toward your light."',
      ],
      ambient: [
        'WREN: "Day two on the tower log: the gulls came back. That means the storm is leaving."',
        'WREN: "My grandmother kept a lighthouse. She said light is just a promise you can see."',
        'WREN: "If the wolves circle, stand by the fire. Fire is the one language they respect."',
        'WREN: "Berries on the east bushes, fresh water at the pond. The island provides — grudgingly."',
      ],
      night: 'WREN: "Night falls. Eyes in the treeline, Maya — stay near the fire, axe ready."',
      storm: 'WREN: "Storm front over the ridge! Shelter or fire, pick one and stay put."',
      wolfNear: 'WREN: "Movement in the brush — a wolf. Do not run. Face it."',
    },

    // --- staged shot presets (deterministic, for screenshots) ---
    shots: {
      title: {
        label: 'title', timeOfDay: 0.3, weather: 'clear',
        missionsDone: 0, inventory: { wood: 0, stone: 0, berries: 0, fiber: 0, axe: 0, torch: 0 },
        built: { campfire: 0, shelter: 0 }, vitals: { health: 100, hunger: 100, thirst: 100, stamina: 100 },
        xp: 0, day: 1, wolfNear: false, campfireLit: false, radio: 0,
      },
      cover: {
        label: 'cover', timeOfDay: 0.32, weather: 'clear',
        missionsDone: 4, inventory: { wood: 9, stone: 7, berries: 6, fiber: 5, axe: 1, torch: 1 },
        built: { campfire: 1, shelter: 1 }, vitals: { health: 86, hunger: 71, thirst: 64, stamina: 82 },
        xp: 640, day: 2, wolfNear: true, campfireLit: true, radio: 3,
      },
      day: {
        label: 'day', timeOfDay: 0.22, weather: 'clear',
        missionsDone: 2, inventory: { wood: 6, stone: 4, berries: 8, fiber: 3, axe: 1, torch: 0 },
        built: { campfire: 1, shelter: 0 }, vitals: { health: 94, hunger: 58, thirst: 77, stamina: 90 },
        xp: 285, day: 1, wolfNear: false, campfireLit: true, radio: 1, inventoryOpen: true,
      },
      night: {
        label: 'night', timeOfDay: 0.78, weather: 'storm',
        missionsDone: 5, inventory: { wood: 11, stone: 6, berries: 4, fiber: 6, axe: 1, torch: 1 },
        built: { campfire: 1, shelter: 1 }, vitals: { health: 72, hunger: 63, thirst: 49, stamina: 66 },
        xp: 760, day: 2, wolfNear: true, wolvesClose: true, campfireLit: true, radio: 'night',
      },
      build: {
        label: 'build', timeOfDay: 0.45, weather: 'clear',
        missionsDone: 3, inventory: { wood: 12, stone: 8, berries: 5, fiber: 7, axe: 1, torch: 0 },
        built: { campfire: 1, shelter: 0 }, vitals: { health: 90, hunger: 66, thirst: 71, stamina: 88 },
        xp: 430, day: 2, wolfNear: false, campfireLit: true, radio: 2, craftingOpen: true,
      },
    },
  };
}
