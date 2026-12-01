# Emberfall Isle — Survive 7 Days

[![Make.fun bounty](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![Rank](https://make.fun/badge/best-survival-game-20261130-2200/adhiejoey/makefun-survival-game-20261130b/rank.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![Reward](https://make.fun/badge/best-survival-game-20261130-2200/adhiejoey/makefun-survival-game-20261130b/reward.svg)](https://make.fun/c/best-survival-game-20261130-2200)

**7 missions · 3 days · 4 vitals · 5 crafts · 3 wolves · 1 beacon · 2 endings**

Maya's boat is gone. The island gives wood, stone, berries — and wolves after
dark. Gather, craft a stone axe, raise a campfire and a shelter, and light the
signal beacon on the north ridge before day three ends. Or stay forever.

## Play

Open `game/index.html` from any static server (ES modules need HTTP, not
`file://`), e.g. `python3 -m http.server` inside `game/`, then open
`http://localhost:8000`. Keyboard + mouse: **WASD** move, **SHIFT** sprint,
**E** gather / drink, **SPACE or CLICK** axe swing, **Q** eat berries,
**1–5** craft & build, **F** light the beacon, **C** crafting panel,
**I** pack, **P** pause, **M** mute.

## Systems (13)

1. **Day/night cycle** — a 150 s clock; days are for gathering, nights belong to the wolves.
2. **Weather** — clear / rain / storm by day, with rain particles, lightning flash and wind audio.
3. **Health / hunger / thirst / stamina** — drain, starve, freeze, regenerate; eat berries, drink at the pond.
4. **Inventory** — 6 slots: wood, stone, berries, fiber, axe, torch.
5. **Gathering** — chop trees, mine stone, pick berries, cut fiber (axe doubles wood).
6. **Crafting & building** — stone axe → campfire → shelter → torch → signal beacon.
7. **Wolves** — 3 hunters: prowl by day, hunt by night, fear campfire light; fight back with the axe.
8. **Missions** — 7-step checklist from first wood to rescue, with a graded debrief.
9. **XP / levels** — gathering, crafting, wolf scares and kills, and surviving level Maya up.
10. **Radio story** — Wren at Emberfall Tower, one line per stretch of play, plus night, storm and wolf warnings.
11. **Minimap** — live isle map: pond, camp, beacon, wolves, and you.
12. **Screens** — title → how-to → briefing → play ⇄ pause → debrief → ending / lost.
13. **Choices that cost** — stamina buys speed, berries buy health, fire buys safety, wood buys the beacon.

## Tech

- Three.js r160 (vendored `game/vendor/three.module.min.js`, MIT) — low-poly toon island,
  custom GLSL gradient sky with sun/moon, pooled GPU particles (embers, fireflies, rain),
  my own ink-keyline + stepped-fog poster pass (`src/postfx.js`), one locked poster palette.
- Fixed-step 60 Hz simulation, deterministic seeded world (`seed 20261130`).
- Procedural WebAudio synth SFX — no audio files, no network requests.
- Staged screenshots: `?shot=cover|day|night|build` renders one deterministic
  frame and sets `window.__shotReady`.

## Entry

- `main.ts` (Node 22, stdlib only) copies `game/` + `screenshots/` to
  `MAKEFUN_OUTPUT_DIR` (default `/output`) and writes `dossier.json` via
  `vendor/makefun-game.ts`. It refuses with exit 1 if the dossier cannot be built.
- Screenshots are real renders of this game in headless Chromium (see `screenshots/`).
- License: MIT. Original game — no commercial names, art, or music.
