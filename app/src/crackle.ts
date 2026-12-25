/* Optional Tokyo Jazz Kissa analog LP room warmth: gentle filtered vinyl floor + delicate needle dust crackle.
   Pure Web Audio API synthesis, zero network files, 0% CPU when turned off. */
import { useStore } from './store';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let src: AudioBufferSourceNode | null = null;

function buildVinylBuffer(c: AudioContext) {
  const seconds = 6;
  const len = c.sampleRate * seconds;
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0;
    for (let i = 0; i < len; i++) {
      // warm pink-tinted analog surface floor
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      b3 = 0.850 * b3 + white * 0.060;
      let sample = (b0 + b1 + b2 + b3) * 0.14;
      // sparse delicate vinyl dust micro-pops
      const r = Math.random();
      if (r < 0.00018) sample += (Math.random() * 2 - 1) * 0.52;
      else if (r < 0.00075) sample += (Math.random() * 2 - 1) * 0.16;
      data[i] = sample;
    }
  }
  return buf;
}

/** Tactile whisper-soft Braun mechanical click when flipping switches (only if audio context is active). */
export function relayClick() {
  if (!ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(1400, now);
  osc.frequency.exponentialRampToValueAtTime(220, now + 0.018);
  gain.gain.setValueAtTime(0.035, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.024);
}

export async function toggleWarmth() {
  const nextOn = !useStore.getState().warmth;
  if (!nextOn) {
    if (master && ctx) {
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(0.0001, now, 0.12);
    }
    useStore.setState({ warmth: false });
    setTimeout(() => {
      if (!useStore.getState().warmth && ctx?.state === 'running') ctx.suspend().catch(() => {});
    }, 450);
    return;
  }

  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      ctx = new AC();
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3200;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 180;
      master = ctx.createGain();
      master.gain.value = 0.0001;

      src = ctx.createBufferSource();
      src.buffer = buildVinylBuffer(ctx);
      src.loop = true;
      src.connect(hp).connect(lp).connect(master).connect(ctx.destination);
      src.start();
    }
    if (ctx.state === 'suspended') await ctx.resume();
    const now = ctx.currentTime;
    master!.gain.cancelScheduledValues(now);
    master!.gain.setTargetAtTime(0.075, now, 0.25);
    useStore.setState({ warmth: true });
    relayClick();
  } catch {
    useStore.setState({ warmth: false });
  }
}
