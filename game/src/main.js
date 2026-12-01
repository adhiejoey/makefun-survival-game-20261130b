// Emberfall Isle — composition and fixed-step loop. Creates every system,
// owns the screen state machine, and calls each system in the same order
// every tick: input -> player -> survival -> wolves -> missions -> hud.
// Holds no tuning numbers and no gameplay rules of its own.

import * as THREE from 'three';
import { createConfig } from './config.js';
import { createRng } from './rng.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createWorld } from './world.js';
import { createSurvival } from './survival.js';
import { createWolves } from './wolves.js';
import { createMissions } from './missions.js';
import { createScreens } from './screens.js';
import { createCamera } from './camera.js';
import { createHud } from './hud.js';
import { createPosterPass } from './postfx.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const shotMode = !!shotName;

function fail(message) {
  const err = document.getElementById('err');
  if (err) { err.textContent = message; err.classList.remove('hidden'); }
  document.title = 'emberfall-error';
  window.__shotError = message;
  throw new Error(message);
}

let game = null;
try {
  game = boot();
} catch (e) {
  fail(e && e.message ? e.message : String(e));
}

function boot() {
  const config = createConfig();
  const rng = createRng(config.worldSeed + 7);
  const input = createInput();
  const audio = createAudio();
  const screens = createScreens();
  const hud = createHud(config);

  const canvas = document.getElementById('game-canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
  renderer.setPixelRatio(1);
  renderer.setSize(1280, 720);
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1280 / 720, 0.1, 300);

  const world = createWorld(config, scene);
  const survival = createSurvival(config);
  const wolves = createWolves(config, rng);
  const cameraDirector = createCamera();

  const s = survival.state;
  s.radioLine = config.radio.intro;
  s.prompt = '';
  s.craftingOpen = false;
  s.inventoryOpen = false;
  s.simTime = 0;

  // poster pass with a plain-render fallback
  let poster = null;
  try {
    poster = createPosterPass(renderer, scene, camera, { width: 1280, height: 720 });
    scene.fog = null;
  } catch {
    poster = null;
    scene.fog = new THREE.Fog(0xcfd8e6, 18, 60);
  }

  const missions = createMissions(config, (m, count) => {
    s.radioLine = config.radio.missionLines[count - 1] || config.radio.missionLines[0];
    radioTimer = 14;
    audio.missionDone();
  });

  // ---------- player ----------
  const player = {
    x: config.camp.x + 3, z: config.camp.z + 8,
    y: 0, heading: Math.PI * 0.75,
    hp: 100, justBitten: false,
    axeTimer: 0, swingAnim: 0,
  };
  let radioTimer = 20;
  let ambientIdx = 0;
  let nightAnnounced = false;
  let stormAnnounced = false;
  let wolfWarned = false;
  let endTimer = -1;

  function fogColorFor(timeOfDay, weather) {
    if (weather === 'storm') return 0x5a6672;
    if (timeOfDay < 0.12 || (timeOfDay >= 0.58 && timeOfDay < 0.92)) return 0x1c2440;
    if (timeOfDay < 0.45) return 0xcfd8e6;
    return 0xd8a080;
  }

  function render() {
    const isNight = survival.isNight();
    world.updateVisuals(s.simTime, s.timeOfDay, s.weather, s.built.campfire > 0, s.built.beaconLit, player, isNight);
    cameraDirector.update(config.simDt, player, input.sprinting(), camera);
    if (poster) {
      poster.setFogColor(fogColorFor(s.timeOfDay, s.weather));
      poster.render();
    } else {
      renderer.render(scene, camera);
    }
  }

  function syncMeshes() {
    const y = world.heightAt(player.x, player.z);
    player.y = y;
    world.playerMesh.position.set(player.x, y, player.z);
    world.playerMesh.rotation.y = player.heading;
    // walk-cycle leg swing
    const moving = input.moveVector().x !== 0 || input.moveVector().z !== 0;
    const swing = moving ? Math.sin(s.simTime * 10) * 0.5 : 0;
    world.playerMesh.userData.legs.legL.rotation.x = swing;
    world.playerMesh.userData.legs.legR.rotation.x = -swing;
    // axe swing animation
    if (player.swingAnim > 0) {
      player.swingAnim -= config.simDt;
      world.playerMesh.rotation.y = player.heading + Math.sin(player.swingAnim * 20) * 0.4;
    }
    world.campfire.visible = s.built.campfire > 0;
    world.shelter.visible = s.built.shelter > 0;
    world.beacon.visible = s.built.beacon > 0;
    for (let i = 0; i < wolves.wolves.length; i++) {
      const w = wolves.wolves[i];
      const mesh = world.wolfMeshes[i];
      mesh.visible = w.alive;
      if (!w.alive) continue;
      mesh.position.set(w.x, world.heightAt(w.x, w.z), w.z);
      mesh.rotation.y = w.heading || 0;
      const wob = Math.sin(s.simTime * 8 + w.phase) * 0.3;
      mesh.userData.legs.forEach((leg, li) => { leg.rotation.x = (li % 2 === 0 ? wob : -wob); });
    }
  }

  function nearestResource() {
    const kinds = [
      { nodes: world.trees, kind: 'wood' },
      { nodes: world.rocks, kind: 'stone' },
      { nodes: world.bushes, kind: 'berries' },
      { nodes: world.tufts, kind: 'fiber' },
    ];
    let best = null, bestD = Infinity, bestKind = '';
    for (const { nodes, kind } of kinds) {
      for (const n of nodes) {
        if (!n.alive) continue;
        const d = Math.hypot(n.x - player.x, n.z - player.z);
        if (d < bestD) { bestD = d; best = n; bestKind = kind; }
      }
    }
    return bestD <= config.gatherRange ? { node: best, kind: bestKind, dist: bestD } : null;
  }

  function step(dt) {
    s.simTime += dt;
    screens.advance(input);
    if (screens.current !== 'play') {
      input.endStep();
      return;
    }

    // --- movement ---
    const mv = input.moveVector();
    const sprinting = input.sprinting() && s.vitals.stamina > 1 && (mv.x !== 0 || mv.z !== 0);
    const speed = sprinting ? config.sprintSpeed : config.walkSpeed;
    if (mv.x !== 0 || mv.z !== 0) {
      const fx = Math.sin(player.heading), fz = Math.cos(player.heading);
      const rx = Math.cos(player.heading), rz = -Math.sin(player.heading);
      const wx = fx * -mv.z + rx * mv.x;
      const wz = fz * -mv.z + rz * mv.x;
      player.x += wx * speed * dt;
      player.z += wz * speed * dt;
      const targetHeading = Math.atan2(wx, wz);
      let diff = targetHeading - player.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.heading += diff * Math.min(1, dt * 10);
      if (sprinting) s.vitals.stamina = Math.max(0, s.vitals.stamina - config.sprintStaminaDrain * dt);
    }
    // stay on the island
    const pr = Math.hypot(player.x, player.z);
    if (pr > config.islandRadius - 1) {
      player.x *= (config.islandRadius - 1) / pr;
      player.z *= (config.islandRadius - 1) / pr;
    }

    // --- vitals, clock, wolves, missions ---
    const nearFire = s.built.campfire > 0 && Math.hypot(player.x - config.camp.x, player.z - config.camp.z) < config.nightColdRadius;
    const inShelter = s.built.shelter > 0 && Math.hypot(player.x - (config.camp.x + 4.5), player.z - (config.camp.z + 2)) < 4;
    survival.stepVitals(dt, survival.isNight(), nearFire, inShelter);
    survival.stepClock(dt);
    player.hp = s.vitals.health;
    wolves.step(dt, s.simTime, player, survival.isNight(), config.camp, s.built.campfire > 0);
    s.vitals.health = player.hp;
    if (player.justBitten) {
      player.justBitten = false;
      audio.hurt();
      cameraDirector.addTrauma(0.5);
    }
    missions.update(s);

    // --- interactions ---
    if (input.pressed('e')) {
      const res = nearestResource();
      if (res) {
        const got = survival.gather(res.nodesForKind ? res.nodesForKind : pickNodes(res.kind), res.kind, player.x, player.z, s.inventory.axe > 0);
        if (got) { audio.chop(); }
      } else if (survival.drinkAtPond(player.x, player.z)) {
        audio.drink();
        survival.addMessage('Cool water from the pond. Thirst +42.');
      } else {
        survival.addMessage('Nothing to gather here — trees, rocks, bushes and grass tufts glow in the light.');
      }
    }
    if (input.pressed(' ') || input.mousePressed()) {
      if (s.inventory.axe < 1) {
        survival.addMessage('You need a stone axe [1] to swing — craft one first.');
      } else if (player.axeTimer <= 0) {
        player.axeTimer = config.axeCooldown;
        player.swingAnim = 0.35;
        audio.swing();
        const hit = wolves.axeHit(player.x, player.z, player.heading, config.axeRange, config.axeDamage);
        if (hit) {
          audio.wolfHit();
          if (!hit.alive) { s.stats.wolfKills += 1; survival.gainXp(config.xpWolfKill); survival.addMessage('Wolf driven off — for good. +60 XP'); }
          else { s.stats.wolvesScared += 1; survival.gainXp(config.xpWolfScare); survival.addMessage('The wolf yelps and backs away! +40 XP'); }
        }
      }
    }
    player.axeTimer = Math.max(0, player.axeTimer - dt);
    if (input.pressed('q')) {
      if (survival.eatBerry()) { audio.eat(); survival.addMessage('Berries. Tart, but they keep you going. Hunger +18.'); }
    }
    for (const key of ['1', '2', '3', '4', '5']) {
      if (input.pressed(key)) {
        const nearRidge = Math.hypot(player.x - config.beaconRidge.x, player.z - config.beaconRidge.z) < 8;
        const made = survival.craft(key, nearRidge);
        if (made) {
          audio.craft();
          if (key === '2') audio.startFire();
        }
      }
    }
    if (input.pressed('f')) {
      const nearRidge = Math.hypot(player.x - config.beaconRidge.x, player.z - config.beaconRidge.z) < 8;
      if (survival.lightBeacon(nearRidge)) {
        audio.beaconLit();
        s.radioLine = config.radio.missionLines[6];
        endTimer = 3;
      } else if (nearRidge && s.built.beacon < 1) {
        survival.addMessage('No beacon here yet — build it first [5].');
      }
    }
    if (input.pressed('m')) {
      const muted = audio.setMuted(!audio.isMuted());
      survival.addMessage(muted ? 'Sound muted.' : 'Sound on.');
    }
    if (input.pressed('i')) s.inventoryOpen = !s.inventoryOpen;
    if (input.pressed('c')) s.craftingOpen = !s.craftingOpen;

    // --- radio story rotation ---
    radioTimer -= dt;
    if (survival.isNight() && !nightAnnounced) {
      nightAnnounced = true;
      s.radioLine = config.radio.night;
      radioTimer = 14;
      audio.wolfHowl();
    }
    if (!survival.isNight()) nightAnnounced = false;
    if (s.weather === 'storm' && !stormAnnounced) {
      stormAnnounced = true;
      s.radioLine = config.radio.storm;
      radioTimer = 14;
      audio.thunder();
    }
    if (s.weather !== 'storm') stormAnnounced = false;
    const wolfD = wolves.nearestDist(player.x, player.z);
    if (wolfD < 9 && !wolfWarned) {
      wolfWarned = true;
      s.radioLine = config.radio.wolfNear;
      radioTimer = 10;
    }
    if (wolfD > 16) wolfWarned = false;
    if (radioTimer <= 0) {
      s.radioLine = config.radio.ambient[ambientIdx % config.radio.ambient.length];
      ambientIdx += 1;
      radioTimer = 38;
    }

    // --- context prompt ---
    const res = nearestResource();
    if (res) s.prompt = `[E] Gather ${res.kind} — ${res.kind === 'wood' && s.inventory.axe > 0 ? 'axe: +2' : '+1'}`;
    else if (Math.hypot(player.x - config.pond.x, player.z - config.pond.z) < config.pond.radius + config.drinkRange) s.prompt = '[E] Drink from the pond';
    else if (Math.hypot(player.x - config.beaconRidge.x, player.z - config.beaconRidge.z) < 8 && s.built.beacon > 0 && !s.built.beaconLit) s.prompt = '[F] Light the beacon';
    else s.prompt = '';

    // --- weather audio ---
    if (s.weather === 'rain' || s.weather === 'storm') audio.startWind();
    else audio.stopWind();
    if (s.built.campfire > 0) audio.startFire();

    // --- endings ---
    if (s.built.beaconLit && endTimer > 0) {
      endTimer -= dt;
      if (endTimer <= 0) {
        audio.winSting();
        screens.set('debrief');
        debriefData.won = true;
      }
    }
    if (s.vitals.health <= 0) {
      audio.loseSting();
      screens.set('lost');
    }
    if (s.day > config.daysToWin) {
      audio.loseSting();
      screens.set('lost');
    }

    syncMeshes();
    hud.update(s, world, wolves, missions, player);
    input.endStep();
  }

  function pickNodes(kind) {
    if (kind === 'wood') return world.trees;
    if (kind === 'stone') return world.rocks;
    if (kind === 'berries') return world.bushes;
    return world.tufts;
  }

  // ---------- debrief data, filled when the run ends ----------
  const debriefData = { won: false, score: 0, level: 1, day: 1, wood: 0, stone: 0, wolves: 0, missions: [] };
  screens.onChange((name) => {
    if (name === 'debrief' || name === 'ending' || name === 'lost') {
      debriefData.score = s.xp;
      debriefData.level = survival.level();
      debriefData.day = s.day;
      debriefData.wood = s.stats.woodGathered;
      debriefData.stone = s.stats.stoneGathered;
      debriefData.wolves = s.stats.wolfKills + s.stats.wolvesScared;
      debriefData.missions = missions.progress();
      if (name === 'debrief' && debriefData.won) debriefData.missions = missions.progress();
    }
    hud.showScreen(name, name === 'debrief' ? debriefData : name === 'briefing' ? { weather: s.weather } : name === 'pause' ? { missions: missions.progress() } : null);
  });

  // ---------- shot staging: deterministic, one frame, no loop ----------
  function applyShot(preset) {
    if (preset.label === 'title') {
      // one deterministic frame of the island behind the title overlay
      player.x = config.camp.x + 7; player.z = config.camp.z + 11;
      player.heading = Math.atan2(config.camp.x - player.x, config.camp.z - player.z);
      syncMeshes();
      for (let i = 0; i < 90; i++) s.simTime += config.simDt;
      world.updateVisuals(s.simTime, preset.timeOfDay, preset.weather, false, false, player, false);
      cameraDirector.reset();
      cameraDirector.update(config.simDt, player, false, camera);
      if (poster) {
        poster.setFogColor(fogColorFor(preset.timeOfDay, preset.weather));
        poster.render();
      } else renderer.render(scene, camera);
      hud.showScreen('title');
      document.title = 'emberfall-ok shot title';
      window.__shotReady = true;
      return;
    }
    screens.set('play');
    s.day = preset.day;
    s.timeOfDay = preset.timeOfDay;
    s.weather = preset.weather;
    s.vitals.health = preset.vitals.health;
    s.vitals.hunger = preset.vitals.hunger;
    s.vitals.thirst = preset.vitals.thirst;
    s.vitals.stamina = preset.vitals.stamina;
    s.inventory.wood = preset.inventory.wood;
    s.inventory.stone = preset.inventory.stone;
    s.inventory.berries = preset.inventory.berries;
    s.inventory.fiber = preset.inventory.fiber;
    s.inventory.axe = preset.inventory.axe;
    s.inventory.torch = preset.inventory.torch;
    s.built.campfire = preset.built.campfire;
    s.built.shelter = preset.built.shelter;
    s.xp = preset.xp;
    missions.setDone(preset.missionsDone);
    s.radioLine = typeof preset.radio === 'number'
      ? config.radio.missionLines[preset.radio]
      : preset.radio === 'night' ? config.radio.night : config.radio.intro;
    s.inventoryOpen = !!preset.inventoryOpen;
    s.craftingOpen = !!preset.craftingOpen;
    // stage the player and the wolves for the frame
    if (preset.label === 'cover') {
      player.x = 13; player.z = 13;
      player.heading = Math.atan2(config.camp.x - 13, config.camp.z - 13);
      wolves.wolves[0].x = 3.5; wolves.wolves[0].z = 10;
      wolves.wolves[0].heading = Math.atan2(player.x - 3.5, player.z - 10);
      wolves.wolves[1].x = -14; wolves.wolves[1].z = -6;
      wolves.wolves[2].x = 20; wolves.wolves[2].z = -14;
    } else if (preset.label === 'day') {
      // stand beside the nearest living tree, facing just past it so the
      // tree sits off-centre and the clearing stays in frame
      let best = null, bestD = Infinity;
      for (const t of world.trees) {
        const d = Math.hypot(t.x - 14, t.z + 6);
        if (d < bestD) { bestD = d; best = t; }
      }
      player.x = best.x + 4.5; player.z = best.z + 2.0;
      player.heading = Math.atan2(best.x - player.x, best.z - player.z) - 0.4;
      s.prompt = '[E] Gather wood — axe: +2';
      wolves.wolves[0].x = -16; wolves.wolves[0].z = -12;
      wolves.wolves[1].x = 24; wolves.wolves[1].z = 8;
      wolves.wolves[2].x = -8; wolves.wolves[2].z = 26;
    } else if (preset.label === 'night') {
      player.x = 9.5; player.z = 10.5;
      player.heading = Math.atan2(config.camp.x - 9.5, config.camp.z - 10.5);
      const close = preset.wolvesClose;
      wolves.wolves[0].x = 1.5; wolves.wolves[0].z = 12;
      wolves.wolves[0].heading = Math.atan2(player.x - 1.5, player.z - 12);
      wolves.wolves[1].x = close ? 13 : -18; wolves.wolves[1].z = close ? 1 : -10;
      wolves.wolves[2].x = close ? -2 : 22; wolves.wolves[2].z = close ? 16 : -18;
    } else if (preset.label === 'build') {
      player.x = 10; player.z = 3;
      player.heading = Math.atan2(config.camp.x - 10, config.camp.z - 3);
      s.prompt = '[3] Shelter — 8 wood, 4 fiber';
      wolves.wolves[0].x = -20; wolves.wolves[0].z = -14;
      wolves.wolves[1].x = 18; wolves.wolves[1].z = -20;
      wolves.wolves[2].x = -6; wolves.wolves[2].z = 24;
    }
    world.campfire.visible = s.built.campfire > 0;
    world.shelter.visible = s.built.shelter > 0;
    world.beacon.visible = s.built.beacon > 0;
    syncMeshes();
    // settle particles and fire flicker, then render exactly one frame
    for (let i = 0; i < 90; i++) s.simTime += config.simDt;
    world.updateVisuals(s.simTime, s.timeOfDay, s.weather, s.built.campfire > 0, s.built.beaconLit, player, survival.isNight());
    cameraDirector.reset();
    cameraDirector.update(config.simDt, player, false, camera);
    if (poster) {
      poster.setFogColor(fogColorFor(s.timeOfDay, s.weather));
      poster.render();
    } else renderer.render(scene, camera);
    hud.update(s, world, wolves, missions, player);
    hud.showScreen('play');
    document.title = `emberfall-ok shot ${preset.label}`;
    window.__shotReady = true;
  }

  // ---------- boot ----------
  window.addEventListener('keydown', () => audio.unlock(), { once: true });
  window.addEventListener('mousedown', () => audio.unlock(), { once: true });
  hud.showScreen('title');
  syncMeshes();

  if (shotMode) {
    const preset = config.shots[shotName];
    if (!preset) fail(`unknown shot: ${shotName}`);
    applyShot(preset);
    return { config, survival, wolves, missions, screens };
  }

  // live loop: fixed-step simulation under a variable frame rate
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    acc += Math.min((now - last) / 1000, 0.25);
    last = now;
    let steps = 0;
    while (acc >= config.simDt && steps < config.maxStepsPerFrame) {
      step(config.simDt);
      acc -= config.simDt;
      steps += 1;
    }
    if (steps === config.maxStepsPerFrame) acc = 0;
    // render every frame, even on the title screen, so the island
    // shows behind the overlay instead of a black canvas
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return { config, survival, wolves, missions, screens };
}
