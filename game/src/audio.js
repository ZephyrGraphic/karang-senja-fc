// Procedural WebAudio engine for Karang Senja FC: referee whistles,
// ball kicks, booming shots, goalpost clangs, tackles, and crowd roars.
// Zero external audio assets; safe no-op in headless environments.

export function createAudio() {
  let ctx = null;
  let noiseBuffer = null;
  let muted = false;

  function ensureContext() {
    if (muted) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      ctx = new AudioCtx();
      noiseBuffer = buildNoiseBuffer(ctx, 2.0);
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function buildNoiseBuffer(audioCtx, duration) {
    const length = Math.floor(audioCtx.sampleRate * duration);
    const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 0x13579bdf;
    for (let i = 0; i < length; i += 1) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = (seed / 4294967296) * 2 - 1;
    }
    return buffer;
  }

  function playKick(power = 0.5) {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    const startFreq = 135 + power * 95;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.11);

    gain.gain.setValueAtTime(0.24 + power * 0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.14);

    if (noiseBuffer) {
      const src = audioCtx.createBufferSource();
      src.buffer = noiseBuffer;
      const filter = audioCtx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(900 + power * 900, now);
      filter.Q.setValueAtTime(1.4, now);
      const nGain = audioCtx.createGain();
      nGain.gain.setValueAtTime(0.08 + power * 0.12, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(audioCtx.destination);
      src.start(now);
      src.stop(now + 0.08);
    }
  }

  function playPass() {
    playKick(0.32);
  }

  function playShot(power = 0.85) {
    playKick(Math.max(0.7, power));
  }

  function playPostClang() {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const freqs = [520, 785, 1180];
    for (let i = 0; i < freqs.length; i += 1) {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqs[i], now);
      gain.gain.setValueAtTime(0.12 / (i + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.34);
    }
  }

  function playTackle() {
    const audioCtx = ensureContext();
    if (!audioCtx || !noiseBuffer) return;
    const now = audioCtx.currentTime;
    const src = audioCtx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(650, now);
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    src.start(now);
    src.stop(now + 0.16);
  }

  function playWhistleBurst(startOffset, duration) {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    const now = audioCtx.currentTime + startOffset;
    const osc = audioCtx.createOscillator();
    const lfo = audioCtx.createOscillator();
    const lfoGain = audioCtx.createGain();
    const gain = audioCtx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(2720, now);
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(34, now);
    lfoGain.gain.setValueAtTime(95, now);

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.02);
    gain.gain.setValueAtTime(0.14, now + Math.max(0.03, duration - 0.04));
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + duration + 0.02);
    lfo.stop(now + duration + 0.02);
  }

  function playKickoffWhistle() {
    playWhistleBurst(0, 0.34);
  }

  function playFullTimeWhistle() {
    playWhistleBurst(0, 0.22);
    playWhistleBurst(0.32, 0.22);
    playWhistleBurst(0.64, 0.52);
  }

  function playCrowdRoar(intensity = 1.0) {
    const audioCtx = ensureContext();
    if (!audioCtx || !noiseBuffer) return;
    const now = audioCtx.currentTime;
    const src = audioCtx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(480, now);
    filter.frequency.linearRampToValueAtTime(1120, now + 0.45);
    filter.frequency.linearRampToValueAtTime(640, now + 1.9);
    filter.Q.setValueAtTime(0.85, now);

    const gain = audioCtx.createGain();
    const peak = 0.24 * Math.min(1.2, Math.max(0.3, intensity));
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.22);
    gain.gain.setValueAtTime(peak * 0.85, now + 0.95);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2.1);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    src.start(now);
    src.stop(now + 2.15);
  }

  return {
    unlock: ensureContext,
    setMuted(value) {
      muted = Boolean(value);
    },
    isMuted() {
      return muted;
    },
    playPass,
    playShot,
    playPostClang,
    playTackle,
    playKickoffWhistle,
    playFullTimeWhistle,
    playCrowdRoar,
  };
}
