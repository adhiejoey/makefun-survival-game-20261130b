// The island: terrain, pond, trees, rocks, bushes, camp, beacon ridge,
// the player and wolf meshes, the GLSL sky dome, and the pooled GPU
// particle systems (embers, fireflies, rain). All placement is seeded,
// so the same seed builds the same island every run.

import * as THREE from 'three';
import { createRng, range } from './rng.js';

export function createWorld(config, scene) {
  const P = config.palette;
  const rng = createRng(config.worldSeed);
  const group = new THREE.Group();
  scene.add(group);

  // ---------- terrain: low-poly heightfield with vertex-colour biomes ----------
  const geo = new THREE.PlaneGeometry(config.terrainSize, config.terrainSize, config.terrainSegments, config.terrainSegments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colours = new Float32Array(pos.count * 3);
  const cGrass = new THREE.Color(P.grass);
  const cDeep = new THREE.Color(P.grassDeep);
  const cSand = new THREE.Color(P.sand);
  const cRock = new THREE.Color(P.rockDark);
  function heightAt(x, z) {
    const d = Math.hypot(x, z);
    let h = Math.sin(x * 0.11 + 1.7) * Math.cos(z * 0.09 - 0.6) * 1.6
      + Math.sin(x * 0.031 - z * 0.043) * 2.4;
    // north ridge rises toward the beacon
    h += Math.max(0, (-z - 22) * 0.22);
    // rim falls away to the sea
    h -= Math.max(0, (d - 42) * 0.35);
    // pond basin
    const pd = Math.hypot(x - config.pond.x, z - config.pond.z);
    if (pd < config.pond.radius + 3) h -= (1 - pd / (config.pond.radius + 3)) * 1.8;
    return h;
  }
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    const d = Math.hypot(x, z);
    const pd = Math.hypot(x - config.pond.x, z - config.pond.z);
    let c;
    if (pd < config.pond.radius) c = new THREE.Color(P.waterDeep);
    else if (d > 40) c = cSand;
    else if (h > 4.2) c = cRock;
    else c = cGrass.clone().lerp(cDeep, (Math.sin(x * 0.7 + z * 1.3) * 0.5 + 0.5) * 0.7);
    colours[i * 3] = c.r; colours[i * 3 + 1] = c.g; colours[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geo.computeVertexNormals();
  const terrain = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  terrain.name = 'terrain';
  group.add(terrain);

  // ---------- sea ring ----------
  const sea = new THREE.Mesh(
    new THREE.RingGeometry(config.islandRadius - 2, 90, 48),
    new THREE.MeshBasicMaterial({ color: P.water, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -1.1;
  group.add(sea);

  // ---------- pond ----------
  const pond = new THREE.Mesh(
    new THREE.CircleGeometry(config.pond.radius, 24),
    new THREE.MeshLambertMaterial({ color: P.water }),
  );
  pond.rotation.x = -Math.PI / 2;
  pond.position.set(config.pond.x, heightAt(config.pond.x, config.pond.z) + 0.35, config.pond.z);
  group.add(pond);

  // ---------- shared materials and prop helpers ----------
  const matTrunk = new THREE.MeshLambertMaterial({ color: P.trunk, flatShading: true });
  const matLeaf = new THREE.MeshLambertMaterial({ color: P.leaf, flatShading: true });
  const matLeafLight = new THREE.MeshLambertMaterial({ color: P.leafLight, flatShading: true });
  const matRock = new THREE.MeshLambertMaterial({ color: P.rock, flatShading: true });
  const matBerry = new THREE.MeshLambertMaterial({ color: P.berry, flatShading: true });
  const matGrassBlade = new THREE.MeshLambertMaterial({ color: P.grassDeep, flatShading: true });

  function scatter(minR, maxR, avoidPond, campClear = 6) {
    for (let tries = 0; tries < 40; tries++) {
      const a = rng() * Math.PI * 2;
      const r = range(rng, minR, maxR);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (avoidPond && Math.hypot(x - config.pond.x, z - config.pond.z) < config.pond.radius + 2) continue;
      if (Math.hypot(x - config.camp.x, z - config.camp.z) < campClear) continue;
      if (Math.hypot(x - config.beaconRidge.x, z - config.beaconRidge.z) < 5) continue;
      return { x, z };
    }
    return { x: 0, z: 0 };
  }

  // ---------- trees (gatherable wood) ----------
  const trees = [];
  for (let i = 0; i < config.treeCount; i++) {
    const { x, z } = scatter(8, 42, true, 12); // keep the camp sightline clear
    const y = heightAt(x, z);
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 2.2, 6), matTrunk);
    trunk.position.y = 1.1;
    const cone1 = new THREE.Mesh(new THREE.ConeGeometry(1.7, 3.4, 7), rng() > 0.5 ? matLeaf : matLeafLight);
    cone1.position.y = 3.4;
    const cone2 = new THREE.Mesh(new THREE.ConeGeometry(1.2, 2.4, 7), matLeaf);
    cone2.position.y = 5.0;
    tree.add(trunk, cone1, cone2);
    tree.position.set(x, y, z);
    const s = range(rng, 0.85, 1.35);
    tree.scale.setScalar(s);
    group.add(tree);
    trees.push({ x, z, y, mesh: tree, wood: 3, alive: true });
  }

  // ---------- rocks (gatherable stone) ----------
  const rocks = [];
  for (let i = 0; i < config.rockCount; i++) {
    const { x, z } = scatter(6, 44, true);
    const y = heightAt(x, z);
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(range(rng, 0.7, 1.4), 0), matRock);
    rock.position.set(x, y + 0.4, z);
    rock.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    group.add(rock);
    rocks.push({ x, z, y, mesh: rock, stone: 2, alive: true });
  }

  // ---------- berry bushes ----------
  const bushes = [];
  for (let i = 0; i < config.bushCount; i++) {
    const { x, z } = scatter(6, 40, true);
    const y = heightAt(x, z);
    const bush = new THREE.Group();
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 0), matLeafLight);
    ball.position.y = 0.7; ball.scale.y = 0.75;
    bush.add(ball);
    for (let b = 0; b < 5; b++) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 5), matBerry);
      dot.position.set(range(rng, -0.7, 0.7), range(rng, 0.4, 1.1), range(rng, -0.7, 0.7));
      bush.add(dot);
    }
    bush.position.set(x, y, z);
    group.add(bush);
    bushes.push({ x, z, y, mesh: bush, berries: 3, alive: true });
  }

  // ---------- fiber grass tufts ----------
  const tufts = [];
  for (let i = 0; i < config.grassCount; i++) {
    const { x, z } = scatter(5, 42, false);
    const y = heightAt(x, z);
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.1, 5), matGrassBlade);
    tuft.position.set(x, y + 0.5, z);
    group.add(tuft);
    tufts.push({ x, z, y, mesh: tuft, fiber: 2, alive: true });
  }

  // ---------- camp: fire ring, tent shelter, beacon tower ----------
  const campfire = new THREE.Group();
  const fireLight = new THREE.PointLight(0xff8a2a, 0, 26, 1.6);
  fireLight.position.y = 1.2;
  campfire.add(fireLight);
  const fireCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.55, 1.3, 7),
    new THREE.MeshBasicMaterial({ color: P.fire, transparent: true, opacity: 0.95 }),
  );
  fireCone.position.y = 0.7;
  campfire.add(fireCone);
  const fireCore = new THREE.Mesh(
    new THREE.ConeGeometry(0.3, 0.9, 6),
    new THREE.MeshBasicMaterial({ color: P.ember }),
  );
  fireCore.position.y = 0.55;
  campfire.add(fireCore);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), matRock);
    stone.position.set(Math.cos(a) * 0.95, 0.15, Math.sin(a) * 0.95);
    campfire.add(stone);
  }
  const campY = heightAt(config.camp.x, config.camp.z);
  campfire.position.set(config.camp.x, campY, config.camp.z);
  campfire.visible = false; // built by the player (mission 3)
  group.add(campfire);

  // shelter tent (built by the player, mission 4)
  const shelter = new THREE.Group();
  const tent = new THREE.Mesh(
    new THREE.ConeGeometry(2.2, 2.4, 4),
    new THREE.MeshLambertMaterial({ color: 0xb5763a, flatShading: true }),
  );
  tent.position.y = 1.2; tent.rotation.y = Math.PI / 4;
  shelter.add(tent);
  const bedroll = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.25, 0.7), new THREE.MeshLambertMaterial({ color: 0x7a4a3a }));
  bedroll.position.set(0.4, 0.15, 0.9);
  shelter.add(bedroll);
  shelter.position.set(config.camp.x + 4.5, heightAt(config.camp.x + 4.5, config.camp.z + 2), config.camp.z + 2);
  shelter.visible = false;
  group.add(shelter);

  // beacon tower on the north ridge (built by the player, mission 7)
  const beacon = new THREE.Group();
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 4.2, 7), matTrunk);
  tower.position.y = 2.1;
  beacon.add(tower);
  const brazier = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 0.6, 0.7, 8), matRock);
  brazier.position.y = 4.5;
  beacon.add(brazier);
  const beaconFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.9, 2.2, 7),
    new THREE.MeshBasicMaterial({ color: P.ember, transparent: true, opacity: 0.95 }),
  );
  beaconFlame.position.y = 5.6;
  beaconFlame.visible = false;
  beacon.add(beaconFlame);
  const beaconLight = new THREE.PointLight(0xffc25e, 0, 40, 1.4);
  beaconLight.position.y = 5.6;
  beacon.add(beaconLight);
  const ridgeY = heightAt(config.beaconRidge.x, config.beaconRidge.z);
  beacon.position.set(config.beaconRidge.x, ridgeY, config.beaconRidge.z);
  beacon.visible = false;
  group.add(beacon);

  // ---------- player: Maya, low-poly, orange coat ----------
  function makePlayerMesh() {
    const g = new THREE.Group();
    const coat = new THREE.MeshLambertMaterial({ color: P.playerCoat, flatShading: true });
    const skin = new THREE.MeshLambertMaterial({ color: P.playerSkin, flatShading: true });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.44, 0.95, 8), coat);
    body.position.y = 0.95;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), skin);
    head.position.y = 1.7;
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.5, 8), coat);
    hood.position.y = 1.95;
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.5, 0.2), new THREE.MeshLambertMaterial({ color: 0x3a3230 }));
    legL.position.set(-0.16, 0.25, 0);
    const legR = legL.clone();
    legR.position.x = 0.16;
    const axeHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 5), matTrunk);
    axeHandle.position.set(0.5, 1.0, 0.15);
    axeHandle.rotation.z = 0.5;
    const axeHead = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.06), matRock);
    axeHead.position.set(0.62, 1.32, 0.15);
    g.add(body, head, hood, legL, legR, axeHandle, axeHead);
    g.userData.legs = { legL, legR };
    return g;
  }
  const playerMesh = makePlayerMesh();
  group.add(playerMesh);

  // ---------- wolves: grey low-poly hunters with red eyes ----------
  function makeWolfMesh() {
    const g = new THREE.Group();
    const fur = new THREE.MeshLambertMaterial({ color: P.wolf, flatShading: true });
    const dark = new THREE.MeshLambertMaterial({ color: P.wolfDark, flatShading: true });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.55, 0.5), fur);
    body.position.y = 0.62;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.42), fur);
    head.position.set(0.95, 0.85, 0);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.22, 0.28), dark);
    snout.position.set(1.3, 0.75, 0);
    const earL = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 4), dark);
    earL.position.set(0.85, 1.15, 0.16);
    const earR = earL.clone();
    earR.position.z = -0.16;
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.7, 5), dark);
    tail.position.set(-0.9, 0.8, 0);
    tail.rotation.z = 1.1;
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff4a3a });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), eyeMat);
    eyeL.position.set(1.12, 0.92, 0.16);
    const eyeR = eyeL.clone();
    eyeR.position.z = -0.16;
    const legs = [];
    for (const [lx, lz] of [[0.55, 0.18], [0.55, -0.18], [-0.55, 0.18], [-0.55, -0.18]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.14), dark);
      leg.position.set(lx, 0.25, lz);
      legs.push(leg);
      g.add(leg);
    }
    g.add(body, head, snout, earL, earR, tail, eyeL, eyeR);
    g.userData.legs = legs;
    return g;
  }
  const wolfMeshes = [];
  for (let i = 0; i < config.wolfCount; i++) {
    const m = makeWolfMesh();
    group.add(m);
    wolfMeshes.push(m);
  }

  // ---------- sky dome: custom GLSL gradient + sun/moon disc ----------
  const skyUniforms = {
    uTop: { value: new THREE.Color(0x2f6fd0) },
    uMid: { value: new THREE.Color(0x7fb2e8) },
    uHorizon: { value: new THREE.Color(0xffd9a0) },
    uSunDir: { value: new THREE.Vector3(0.4, 0.5, -0.7).normalize() },
    uSunColor: { value: new THREE.Color(0xffd9a0) },
    uSunI: { value: 1.0 },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(180, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: skyUniforms,
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHorizon;
        uniform vec3 uSunDir; uniform vec3 uSunColor; uniform float uSunI; varying vec3 vDir;
        void main(){
          float h = clamp(vDir.y, -1.0, 1.0);
          vec3 col = h > 0.22 ? mix(uMid, uTop, smoothstep(0.22, 0.85, h))
                              : mix(uHorizon, uMid, smoothstep(-0.08, 0.22, h));
          float d = max(dot(normalize(vDir), uSunDir), 0.0);
          col += uSunColor * (pow(d, 90.0) * 1.6 * uSunI + pow(d, 6.0) * 0.35 * uSunI);
          gl_FragColor = vec4(col, 1.0); }`,
    }),
  );
  scene.add(sky);

  // ---------- lights ----------
  const hemi = new THREE.HemisphereLight(0xbfd9ee, 0x4d8a3a, 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffc27a, 1.7);
  sun.position.set(30, 42, -20);
  scene.add(sun);
  const moon = new THREE.DirectionalLight(0x8aa8ff, 0.0);
  moon.position.set(-25, 30, 25);
  scene.add(moon);

  // ---------- pooled GPU particles: one THREE.Points per pool ----------
  function makePool(count, color, size) {
    const geoP = new THREE.BufferGeometry();
    geoP.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geoP.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(count), 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color(color) }, uSize: { value: size } },
      vertexShader: `attribute float aAlpha; varying float vA; uniform float uSize;
        void main(){ vA = aAlpha; vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = uSize * (140.0 / -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uColor; varying float vA;
        void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c);
        float a = smoothstep(0.5, 0.05, d) * vA; if (a < 0.02) discard;
        gl_FragColor = vec4(uColor, a); }`,
    });
    const pts = new THREE.Points(geoP, mat);
    pts.frustumCulled = false;
    scene.add(pts);
    return pts;
  }
  const embers = makePool(config.emberParticleCount, 0xffa03a, 2.0);
  const fireflies = makePool(config.fireflyCount, 0xd8ff9a, 2.6);
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(config.rainParticleCount * 3), 3));
  const rain = new THREE.Points(rainGeo, new THREE.PointsMaterial({
    color: 0xaaccee, size: 0.35, transparent: true, opacity: 0.7, depthWrite: false,
  }));
  rain.frustumCulled = false;
  rain.visible = false;
  scene.add(rain);

  // seeded base positions for the pools, so every render repeats
  const emberSeed = [];
  for (let i = 0; i < config.emberParticleCount; i++) emberSeed.push({ a: rng() * Math.PI * 2, r: rng() * 1.6, s: range(rng, 0.4, 1.4), p: rng() });
  const fireflySeed = [];
  for (let i = 0; i < config.fireflyCount; i++) fireflySeed.push({ x: range(rng, -40, 40), z: range(rng, -40, 40), p: rng(), s: range(rng, 0.3, 1) });
  const rainSeed = [];
  for (let i = 0; i < config.rainParticleCount; i++) rainSeed.push({ x: range(rng, -45, 45), z: range(rng, -45, 45), p: rng(), s: range(rng, 6, 12) });

  function skyPaletteFor(frac) {
    // frac 0..1 across the day: 0 dawn, 0.25 noon, 0.5 dusk, 0.75 midnight
    const S = config.sky;
    if (frac < 0.12) return S.dawn;
    if (frac < 0.45) return S.day;
    if (frac < 0.58) return S.dusk;
    if (frac < 0.92) return S.night;
    return S.dawn;
  }

  return {
    group, trees, rocks, bushes, tufts, campfire, shelter, beacon,
    beaconFlame, beaconLight, fireLight, fireCone, playerMesh, wolfMeshes,
    skyUniforms, hemi, sun, moon, embers, fireflies, rain,
    heightAt,
    // per-frame visual update: sky, lights, particles. Pure function of time + state.
    updateVisuals(t, timeOfDay, weather, campfireLit, beaconLitOn, playerPos, isNight) {
      const pal = skyPaletteFor(timeOfDay);
      skyUniforms.uTop.value.setHex(pal.top);
      skyUniforms.uMid.value.setHex(pal.mid);
      skyUniforms.uHorizon.value.setHex(pal.horizon);
      const sunAngle = (timeOfDay - 0.25) * Math.PI * 2;
      skyUniforms.uSunDir.value.set(Math.cos(sunAngle) * 0.6, Math.sin(sunAngle), -0.6).normalize();
      const dayF = isNight ? 0 : 1;
      sun.intensity = dayF ? 1.7 : 0.15;
      moon.intensity = isNight ? 0.55 : 0;
      hemi.intensity = isNight ? 0.35 : 0.9;
      if (weather === 'storm') { hemi.intensity *= 0.6; sun.intensity *= 0.4; }
      // campfire flicker + glow
      const flick = 0.75 + Math.sin(t * 9.1) * 0.15 + Math.sin(t * 23.7) * 0.1;
      fireLight.intensity = campfireLit ? 60 * flick : 0;
      fireCone.scale.set(1 + Math.sin(t * 7) * 0.12, 1 + Math.sin(t * 11) * 0.2, 1);
      fireCone.visible = campfireLit;
      fireCore.visible = campfireLit;
      beaconFlame.visible = beaconLitOn;
      beaconLight.intensity = beaconLitOn ? 120 * flick : 0;
      // embers rise above the campfire
      const ePos = embers.geometry.attributes.position.array;
      const eAl = embers.geometry.attributes.aAlpha.array;
      for (let i = 0; i < config.emberParticleCount; i++) {
        const s = emberSeed[i];
        const life = ((t * s.s + s.p) % 1);
        ePos[i * 3] = config.camp.x + Math.cos(s.a) * s.r * (1 + life * 0.6);
        ePos[i * 3 + 1] = campY + 0.6 + life * 4.5;
        ePos[i * 3 + 2] = config.camp.z + Math.sin(s.a) * s.r * (1 + life * 0.6);
        eAl[i] = campfireLit ? (1 - life) * 0.55 : 0;
      }
      embers.geometry.attributes.position.needsUpdate = true;
      embers.geometry.attributes.aAlpha.needsUpdate = true;
      // fireflies drift at night
      const fPos = fireflies.geometry.attributes.position.array;
      const fAl = fireflies.geometry.attributes.aAlpha.array;
      for (let i = 0; i < config.fireflyCount; i++) {
        const s = fireflySeed[i];
        fPos[i * 3] = s.x + Math.sin(t * 0.5 + s.p * 9) * 2;
        fPos[i * 3 + 1] = heightAt(s.x, s.z) + 1.2 + Math.sin(t * 0.8 + s.p * 12) * 0.8;
        fPos[i * 3 + 2] = s.z + Math.cos(t * 0.4 + s.p * 7) * 2;
        fAl[i] = isNight ? (0.35 + 0.4 * Math.sin(t * 2 + s.p * 20)) : 0;
      }
      fireflies.geometry.attributes.position.needsUpdate = true;
      fireflies.geometry.attributes.aAlpha.needsUpdate = true;
      // rain falls and wraps around the player
      rain.visible = weather === 'rain' || weather === 'storm';
      if (rain.visible) {
        const rPos = rain.geometry.attributes.position.array;
        for (let i = 0; i < config.rainParticleCount; i++) {
          const s = rainSeed[i];
          const fall = ((t * s.s + s.p * 30) % 30);
          rPos[i * 3] = playerPos.x + s.x;
          rPos[i * 3 + 1] = 24 - fall;
          rPos[i * 3 + 2] = playerPos.z + s.z;
        }
        rain.geometry.attributes.position.needsUpdate = true;
      }
    },
  };
}
