// Synthesised sound: every noise the game makes is built live with
// WebAudio, so the game ships no audio files and makes no network request.
// The engine is two detuned oscillators through a low-pass filter whose
// pitch follows speed; the rest are short one-shots.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let engineFilter = null;
  let noiseBuffer = null;
  let muted = false;
  let skidSrc = null;
  let skidGain = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 420;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      engineOsc2.start();
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = noiseBuffer;
      skidSrc.loop = true;
      const skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 900;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(ctx.destination);
      skidSrc.start();
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, seconds, type, volume, when = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + seconds + 0.05);
  }

  return {
    /** Call on the first key press or click: browsers need a gesture. */
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (skidGain) skidGain.gain.value = 0;
      return muted;
    },
    get muted() {
      return muted;
    },
    /** Engine note follows speed (0..1) and throttle. Call every frame. */
    engine(speed01, throttle, running) {
      if (!ctx || muted || !running) {
        if (engineGain) engineGain.gain.value = 0;
        if (skidGain) skidGain.gain.value = 0;
        return;
      }
      const t = ctx.currentTime;
      const freq = 52 + speed01 * 165 + throttle * 22;
      engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
      engineOsc2.frequency.setTargetAtTime(freq * 0.5 + 3, t, 0.06);
      engineFilter.frequency.setTargetAtTime(380 + speed01 * 1500, t, 0.08);
      engineGain.gain.setTargetAtTime(0.05 + throttle * 0.045, t, 0.09);
    },
    /** Tyre squeal while drifting or scraping: 0 is silent. */
    skid(amount) {
      if (!ctx || muted) return;
      skidGain.gain.setTargetAtTime(Math.min(0.09, amount * 0.09), ctx.currentTime, 0.05);
    },
    countBeep(final) {
      beep(final ? 880 : 440, final ? 0.5 : 0.16, 'square', 0.12);
    },
    lapChime() {
      beep(660, 0.14, 'sine', 0.14);
      beep(990, 0.22, 'sine', 0.14, 0.12);
    },
    boostWhoosh() {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(300, t);
      filter.frequency.exponentialRampToValueAtTime(2400, t + 0.35);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(t);
      src.stop(t + 0.45);
    },
    scrape() {
      beep(190, 0.09, 'sawtooth', 0.05);
    },
    fanfare() {
      [523, 659, 784, 1047, 784, 1047].forEach((f, i) => beep(f, 0.28, 'triangle', 0.14, i * 0.14));
    },
  };
}
