// HUD: every DOM readout — vitals, missions, inventory, radio story,
// minimap, day/time/weather, XP — plus the full-screen overlays for the
// title, how-to, briefing, pause, debrief, ending and lost screens.
// The HUD only reads state; it never advances the simulation.

export function createHud(config) {
  const el = (id) => document.getElementById(id);
  const hud = el('hud');
  const overlay = el('overlay');
  const minimap = el('minimap');
  const mctx = minimap ? minimap.getContext('2d') : null;

  function bar(id, value) {
    const fill = el(id);
    if (!fill) return;
    fill.style.width = `${Math.max(0, Math.min(100, value))}%`;
    fill.classList.toggle('low', value < 30);
  }

  function clockLabel(timeOfDay, day) {
    const hour = Math.floor(((timeOfDay * 24 + 6) % 24));
    const min = Math.floor((((timeOfDay * 24 + 6) % 1) * 60));
    const hh = String(hour).padStart(2, '0');
    const mm = String(min).padStart(2, '0');
    const phase = timeOfDay < 0.12 ? 'DAWN' : timeOfDay < 0.45 ? 'DAY' : timeOfDay < 0.58 ? 'DUSK' : 'NIGHT';
    return `DAY ${day} · ${hh}:${mm} · ${phase}`;
  }

  function drawMinimap(world, player, wolves, campfireLit) {
    if (!mctx) return;
    const W = minimap.width, H = minimap.height;
    const R = config.islandRadius;
    const toMap = (x, z) => [W / 2 + (x / R) * (W / 2 - 6), H / 2 + (z / R) * (H / 2 - 6)];
    mctx.clearRect(0, 0, W, H);
    // island
    mctx.fillStyle = '#3d7a34';
    mctx.beginPath(); mctx.arc(W / 2, H / 2, W / 2 - 4, 0, Math.PI * 2); mctx.fill();
    // pond
    const [px, py] = toMap(config.pond.x, config.pond.z);
    mctx.fillStyle = '#3f8fbf';
    mctx.beginPath(); mctx.arc(px, py, 9, 0, Math.PI * 2); mctx.fill();
    // beacon ridge
    const [bx, by] = toMap(config.beaconRidge.x, config.beaconRidge.z);
    mctx.fillStyle = '#ffc25e';
    mctx.fillRect(bx - 3, by - 3, 6, 6);
    // camp
    const [cx, cy] = toMap(config.camp.x, config.camp.z);
    mctx.fillStyle = campfireLit ? '#ff8a2a' : '#8a6a42';
    mctx.beginPath(); mctx.arc(cx, cy, 5, 0, Math.PI * 2); mctx.fill();
    // wolves
    mctx.fillStyle = '#ff4a3a';
    for (const w of wolves.wolves) {
      if (!w.alive) continue;
      const [wx, wy] = toMap(w.x, w.z);
      mctx.beginPath(); mctx.arc(wx, wy, 3, 0, Math.PI * 2); mctx.fill();
    }
    // player
    const [ux, uy] = toMap(player.x, player.z);
    mctx.fillStyle = '#ffffff';
    mctx.beginPath(); mctx.arc(ux, uy, 4, 0, Math.PI * 2); mctx.fill();
    mctx.strokeStyle = '#171221';
    mctx.lineWidth = 2;
    mctx.beginPath(); mctx.arc(ux, uy, 4, 0, Math.PI * 2); mctx.stroke();
  }

  function update(state, world, wolves, missions, player) {
    const s = state;
    const v = s.vitals;
    bar('bar-health', v.health);
    bar('bar-hunger', v.hunger);
    bar('bar-thirst', v.thirst);
    bar('bar-stamina', v.stamina);
    const setText = (id, t) => { const n = el(id); if (n) n.textContent = t; };
    setText('num-health', Math.round(v.health));
    setText('num-hunger', Math.round(v.hunger));
    setText('num-thirst', Math.round(v.thirst));
    setText('num-stamina', Math.round(v.stamina));
    setText('clock', clockLabel(s.timeOfDay, s.day));
    setText('weather', `WEATHER: ${s.weather.toUpperCase()}${s.weather === 'storm' ? ' ⚡' : ''}`);
    setText('xp-line', `LV ${Math.floor(s.xp / config.xpPerLevel) + 1} · ${s.xp} XP · WOLVES ${wolves.aliveCount()}/${config.wolfCount}`);
    setText('inv-wood', s.inventory.wood);
    setText('inv-stone', s.inventory.stone);
    setText('inv-berries', s.inventory.berries);
    setText('inv-fiber', s.inventory.fiber);
    setText('inv-axe', s.inventory.axe);
    setText('inv-torch', s.inventory.torch);
    // missions checklist
    const list = el('mission-list');
    if (list) {
      list.innerHTML = missions.progress().map((m) =>
        `<div class="mission${m.done ? ' done' : ''}">${m.done ? '✓' : '○'} ${m.title} — ${m.goal}</div>`).join('');
    }
    // radio line
    const radio = el('radio-line');
    if (radio) radio.textContent = state.radioLine || '';
    // flashes
    const flash = el('flash');
    if (flash) {
      const text = s.craftFlash || s.gatheredFlash || s.message;
      flash.textContent = text || '';
      flash.classList.toggle('warn', !!s.message && !s.craftFlash && !s.gatheredFlash);
    }
    // context prompt: what E does right here
    const prompt = el('prompt');
    if (prompt) prompt.textContent = state.prompt || '';
    drawMinimap(world, player, wolves, s.built.campfire > 0);
    hud.classList.toggle('crafting', !!state.craftingOpen);
    hud.classList.toggle('inventory', !!state.inventoryOpen);
  }

  function showScreen(name, data) {
    const screens = {
      title: () => `
        <h1>EMBERFALL ISLE</h1>
        <div class="tagline">7 missions · 3 days · 1 beacon · wolves after dark</div>
        <p class="story">Maya's boat is gone. The island gives wood, stone and berries —
        and wolves after dark. Gather, craft a stone axe, raise a campfire and a
        shelter, and light the signal beacon on the north ridge before day three ends.
        Or stay forever.</p>
        <p class="keys">WASD move · SHIFT sprint · E gather / drink · SPACE axe swing · Q eat berries<br>
        1–5 craft &amp; build · F light the beacon · P pause · M mute</p>
        <p class="enter">Press ENTER to continue</p>`,
      howto: () => `
        <h2>HOW TO SURVIVE</h2>
        <p><b>Gather:</b> walk to a tree, rock, berry bush or grass tuft and press <b>E</b>.
        An axe doubles the wood. <b>Drink:</b> stand by the pond and press <b>E</b>.</p>
        <p><b>Craft:</b> 1 stone axe · 2 campfire · 3 shelter · 4 torch · 5 signal beacon
        (on the north ridge only). <b>Eat:</b> Q eats a berry.</p>
        <p><b>Wolves:</b> they prowl by day and hunt by night. Firelight keeps them back;
        your axe drives them off. <b>Cold:</b> nights drain health unless you are near
        fire or inside your shelter.</p>
        <p><b>Win:</b> light the beacon before the end of day 3. <b>Lose:</b> health reaches zero.</p>
        <p class="enter">Press ENTER for the briefing</p>`,
      briefing: () => `
        <h2>DAY 1 — BRIEFING</h2>
        <p class="story">Wren at Emberfall Tower is listening on the radio. Your missions:</p>
        ${config.missions.map((m, i) => `<div class="mission">○ ${i + 1}. ${m.title} — ${m.goal}</div>`).join('')}
        <p class="keys">Weather: ${data?.weather || 'clear'} · Wolves: ${config.wolfCount} · Days to win: ${config.daysToWin}</p>
        <p class="enter">Press ENTER to land on the isle</p>`,
      pause: () => `
        <h2>PAUSED</h2>
        ${data?.missions ? data.missions.map((m) => `<div class="mission${m.done ? ' done' : ''}">${m.done ? '✓' : '○'} ${m.title}</div>`).join('') : ''}
        <p class="keys">P resume · Q quit to title · M mute</p>`,
      debrief: () => `
        <h2>${data?.won ? 'RESCUED!' : 'THE ISLE KEEPS YOU'}</h2>
        <p class="story">${data?.won
          ? 'The beacon burned through the dark and the cutter found your light. Maya goes home.'
          : 'Maya did not make it. The isle keeps its own.'}</p>
        ${data?.missions ? data.missions.map((m) => `<div class="mission${m.done ? ' done' : ''}">${m.done ? '✓' : '○'} ${m.title}</div>`).join('') : ''}
        <p class="keys">Score: ${data?.score ?? 0} XP · Level ${data?.level ?? 1} · Days survived: ${data?.day ?? 1} ·
        Wood ${data?.wood ?? 0} · Stone ${data?.stone ?? 0} · Wolves driven off ${data?.wolves ?? 0}</p>
        <p class="enter">Press ENTER for the title screen</p>`,
      ending: () => `
        <h2>EMBERFALL ISLE — COMPLETE</h2>
        <p class="story">Three days, seven missions, one burning beacon. The cutter's horn
        sounds across the water. Maya is going home.</p>
        <p class="enter">Press ENTER for the title screen</p>`,
      lost: () => `
        <h2>LOST ON THE ISLE</h2>
        <p class="story">Health reached zero. The radio crackles one last time: "Maya? Maya, answer me."</p>
        <p class="enter">Press ENTER to try again</p>`,
    };
    if (name === 'play') {
      overlay.classList.add('hidden');
      hud.classList.remove('hidden');
      return;
    }
    hud.classList.add('hidden');
    overlay.classList.remove('hidden');
    overlay.innerHTML = `<div class="panel">${(screens[name] || screens.title)()}</div>`;
  }

  return { update, showScreen, clockLabel };
}
