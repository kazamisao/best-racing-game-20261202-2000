// Synthesised sound: engine hum, skid noise, countdown beeps and a finish
// jingle. Everything is built at run time with WebAudio; no sound files, no
// network. Silent until the first user gesture starts the context.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx || muted) return;
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 700;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
      // Skid: looped noise through a band-pass, gain driven by drifting.
      const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 900;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      src.connect(band).connect(skidGain).connect(ctx.destination);
      src.start();
    } catch {
      ctx = null;
    }
  }

  function beep(freq, duration, when = 0) {
    if (!ctx || muted) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.22, ctx.currentTime + when);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + duration);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + when);
      osc.stop(ctx.currentTime + when + duration + 0.02);
    } catch {
      // Sound is garnish: never let it break the game.
    }
  }

  return {
    ensure,
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (skidGain) skidGain.gain.value = 0;
      return muted;
    },
    /** Engine pitch follows speed; skid noise follows drifting. */
    update(speed01, drifting, racing) {
      if (!ctx || muted) return;
      try {
        if (ctx.state === 'suspended') void ctx.resume();
        engineOsc.frequency.value = 55 + speed01 * 220;
        engineGain.gain.value = racing ? 0.045 + speed01 * 0.05 : 0;
        skidGain.gain.value = drifting ? 0.06 : 0;
      } catch {
        // Ignore audio errors mid-race.
      }
    },
    countdownTick(final) {
      beep(final ? 880 : 440, 0.16);
    },
    finishJingle() {
      [523, 659, 784, 1047].forEach((freq, i) => beep(freq, 0.22, i * 0.14));
    },
  };
}
