// Synthesised sound: no audio files, no network. An engine hum whose pitch
// follows speed, countdown beeps, a lap chime and a boost whoosh. Everything
// is guarded, so a browser with no audio just plays silent.

export function createAudio() {
  let ctx = null;
  let engine = null;
  let engineGain = null;
  let enabled = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 55;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      osc.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      osc.start();
      engine = osc;
      enabled = true;
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, dur, type, gainValue) {
    if (!ensure()) return;
    try {
      const osc = ctx.createOscillator();
      osc.type = type || 'square';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(gainValue ?? 0.08, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch {
      // Sound is garnish: never let it break the game.
    }
  }

  return {
    /** Call on the first user gesture so the engine can start. */
    unlock() { ensure(); },
    engine(speed, top) {
      if (!enabled || !engine) return;
      try {
        const ratio = Math.max(0, Math.min(1, speed / top));
        engine.frequency.value = 55 + ratio * 165;
        engineGain.gain.value = 0.02 + ratio * 0.035;
      } catch {
        // Ignore.
      }
    },
    count(final) { beep(final ? 880 : 440, final ? 0.35 : 0.18, 'square', 0.09); },
    lap() { beep(660, 0.12, 'sine', 0.1); setTimeout(() => beep(990, 0.2, 'sine', 0.1), 110); },
    boost() { beep(220, 0.4, 'sawtooth', 0.05); },
    scrape() { beep(140, 0.08, 'sawtooth', 0.04); },
    finish() { beep(523, 0.15, 'sine', 0.1); setTimeout(() => beep(659, 0.15, 'sine', 0.1), 140); setTimeout(() => beep(784, 0.3, 'sine', 0.1), 280); },
  };
}
