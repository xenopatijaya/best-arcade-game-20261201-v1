// WebAudio synthesis only: no audio files, no network. Every effect is a few
// oscillators or a noise burst shaped by an envelope, and a small step
// sequencer lays a bass pulse under play. The context starts on the first
// user gesture, as browsers require; until then every call is a quiet no-op.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let musicOn = false;
  let nextNoteAt = 0;
  let stepIndex = 0;
  let noiseBuffer = null;

  const BASS_LINE = [55, 55, 65.41, 55, 49, 49, 73.42, 82.41]; // A1 pattern, minor pulse
  const ARP_LINE = [220, 261.63, 329.63, 440, 329.63, 261.63, 196, 261.63];

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return true;
  }

  function tone({ type = 'square', from = 440, to = null, seconds = 0.12, volume = 0.2, delay = 0 }) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + seconds);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  function noise({ seconds = 0.25, volume = 0.3, lowpass = 1200, delay = 0 }) {
    if (!ctx || muted || !noiseBuffer) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(lowpass, t0);
    filter.frequency.exponentialRampToValueAtTime(80, t0 + seconds);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    src.connect(filter).connect(gain).connect(master);
    src.start(t0);
    src.stop(t0 + seconds + 0.02);
  }

  function scheduleMusic() {
    if (!ctx || muted || !musicOn) return;
    const stepSeconds = 0.21;
    while (nextNoteAt < ctx.currentTime + 0.25) {
      const delay = Math.max(0, nextNoteAt - ctx.currentTime);
      const i = stepIndex % BASS_LINE.length;
      tone({ type: 'sawtooth', from: BASS_LINE[i], seconds: 0.18, volume: 0.07, delay });
      if (stepIndex % 2 === 0) {
        tone({ type: 'triangle', from: ARP_LINE[i], seconds: 0.12, volume: 0.045, delay });
      }
      nextNoteAt += stepSeconds;
      stepIndex += 1;
    }
  }

  return {
    unlock() {
      ensure();
    },
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.5;
    },
    isMuted() {
      return muted;
    },
    startMusic() {
      if (!ensure()) return;
      musicOn = true;
      nextNoteAt = ctx.currentTime + 0.05;
      stepIndex = 0;
    },
    stopMusic() {
      musicOn = false;
    },
    tick() {
      scheduleMusic();
    },
    laser(colorIndex) {
      const base = [880, 1046, 784][colorIndex] || 880;
      tone({ type: 'square', from: base, to: base * 0.35, seconds: 0.09, volume: 0.1 });
    },
    shieldHit(comboMult) {
      const pitch = 660 * Math.pow(1.059, Math.min(comboMult, 8));
      tone({ type: 'sine', from: pitch, to: pitch * 1.5, seconds: 0.1, volume: 0.16 });
      tone({ type: 'triangle', from: pitch * 2, seconds: 0.06, volume: 0.06 });
    },
    shieldBounce() {
      tone({ type: 'square', from: 160, to: 90, seconds: 0.09, volume: 0.12 });
    },
    explosion(big = false) {
      noise({ seconds: big ? 0.55 : 0.28, volume: big ? 0.42 : 0.26, lowpass: big ? 900 : 1400 });
      tone({ type: 'sine', from: big ? 140 : 180, to: 40, seconds: big ? 0.5 : 0.25, volume: 0.3 });
    },
    playerHit() {
      tone({ type: 'sawtooth', from: 520, to: 110, seconds: 0.4, volume: 0.28 });
      noise({ seconds: 0.4, volume: 0.3, lowpass: 1000 });
    },
    dash() {
      noise({ seconds: 0.16, volume: 0.12, lowpass: 2400 });
      tone({ type: 'sine', from: 300, to: 900, seconds: 0.14, volume: 0.08 });
    },
    bomb() {
      noise({ seconds: 0.8, volume: 0.5, lowpass: 700 });
      tone({ type: 'sine', from: 200, to: 30, seconds: 0.8, volume: 0.4 });
    },
    powerup() {
      [523, 659, 784, 1046].forEach((f, i) => tone({ type: 'triangle', from: f, seconds: 0.12, volume: 0.14, delay: i * 0.05 }));
    },
    extraLife() {
      [659, 784, 988, 1318].forEach((f, i) => tone({ type: 'square', from: f, seconds: 0.14, volume: 0.1, delay: i * 0.07 }));
    },
    waveSting() {
      tone({ type: 'sawtooth', from: 220, to: 440, seconds: 0.22, volume: 0.14 });
      tone({ type: 'sawtooth', from: 330, to: 660, seconds: 0.22, volume: 0.1, delay: 0.08 });
    },
    bossWarning() {
      for (let i = 0; i < 3; i++) {
        tone({ type: 'square', from: 392, seconds: 0.16, volume: 0.16, delay: i * 0.24 });
        tone({ type: 'square', from: 311, seconds: 0.16, volume: 0.16, delay: i * 0.24 + 0.12 });
      }
    },
    gameOver() {
      [440, 349, 262, 196].forEach((f, i) => tone({ type: 'triangle', from: f, seconds: 0.3, volume: 0.18, delay: i * 0.22 }));
    },
    uiConfirm() {
      tone({ type: 'square', from: 660, to: 990, seconds: 0.08, volume: 0.1 });
    },
  };
}
