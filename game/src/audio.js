// Procedural WebAudio sound effects — no audio files, no network.
// One master gain covers the whole game; every effect is an oscillator
// or filtered-noise burst scheduled on a lazily created AudioContext.
// The context is unlocked from a real user gesture (see unlock()).

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let windNodes = null;
  let fireNodes = null;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.7;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  function noiseBurst(dur, filterFreq, vol, type = 'lowpass') {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = type; filt.frequency.value = filterFreq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt); filt.connect(g); g.connect(master);
    src.start(t0);
  }

  function startLoop(kind) {
    if (!ensure() || muted) return null;
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const filt = ctx.createBiquadFilter();
    const g = ctx.createGain();
    if (kind === 'wind') { filt.type = 'bandpass'; filt.frequency.value = 420; filt.Q.value = 0.6; g.gain.value = 0.0; }
    else { filt.type = 'lowpass'; filt.frequency.value = 700; g.gain.value = 0.0; }
    src.connect(filt); filt.connect(g); g.connect(master);
    src.start();
    return { src, filt, g };
  }

  return {
    unlock() { if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {}); },
    setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.7; return muted; },
    isMuted() { return muted; },
    uiClick() { tone(1150, 0.06, 'square', 0.12); },
    chop() { noiseBurst(0.09, 900, 0.35); tone(180, 0.08, 'triangle', 0.2, 90); },
    pickup() { tone(660, 0.09, 'sine', 0.22); setTimeout(() => tone(990, 0.12, 'sine', 0.2), 70); },
    craft() { tone(520, 0.1, 'triangle', 0.22); setTimeout(() => tone(780, 0.12, 'triangle', 0.2), 90); setTimeout(() => tone(1040, 0.16, 'triangle', 0.18), 180); },
    eat() { tone(440, 0.07, 'sine', 0.18); setTimeout(() => tone(520, 0.07, 'sine', 0.16), 80); },
    drink() { tone(300, 0.12, 'sine', 0.18, 520); },
    swing() { noiseBurst(0.12, 1600, 0.16, 'bandpass'); },
    wolfHit() { tone(140, 0.18, 'sawtooth', 0.3, 70); noiseBurst(0.15, 500, 0.3); },
    hurt() { tone(220, 0.25, 'sawtooth', 0.3, 110); },
    wolfHowl() { tone(620, 0.9, 'sine', 0.1, 880); setTimeout(() => tone(880, 0.7, 'sine', 0.08, 620), 500); },
    missionDone() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.18, 'triangle', 0.22), i * 110)); },
    beaconLit() { noiseBurst(0.7, 600, 0.4); [392, 523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.2), i * 130)); },
    winSting() { [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.22), i * 140)); },
    loseSting() { tone(330, 0.5, 'sawtooth', 0.22, 165); setTimeout(() => tone(220, 0.8, 'sawtooth', 0.2, 110), 300); },
    thunder() { noiseBurst(1.4, 140, 0.5); },
    startWind() { if (!windNodes) windNodes = startLoop('wind'); if (windNodes) windNodes.g.gain.linearRampToValueAtTime(0.10, ctx.currentTime + 1.5); },
    setWind(level) { if (windNodes) { windNodes.filt.frequency.value = 300 + level * 700; windNodes.g.gain.value = 0.04 + level * 0.1; } },
    stopWind() { if (windNodes) { try { windNodes.src.stop(); } catch {} windNodes = null; } },
    startFire() { if (!fireNodes) fireNodes = startLoop('fire'); if (fireNodes) fireNodes.g.gain.linearRampToValueAtTime(0.05, ctx.currentTime + 1); },
    stopFire() { if (fireNodes) { try { fireNodes.src.stop(); } catch {} fireNodes = null; } },
  };
}
