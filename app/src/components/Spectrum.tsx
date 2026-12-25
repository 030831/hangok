/* 3-Mode Hi-Fi Audio Instrument adapting its geometry, materiality, and palette to all 3 Awwwards Looks:
     kissa  — 374px warm champagne-brass LED matrix / amber backlit VU / golden wave
     swiss  — 296px Braun Dieter Rams dark-bezel module with warm ivory VU dials & signal-orange needles
     cinema — 640px sweeping full-stage luminous harmonic aurora / 41-band neon spectrum / stealth VU
   Drives from real Web Audio tab FFT when enabled (audio.ts) or a lively musical synthesis engine,
   and displays an alive powered-on instrument resting state when paused with 0 idle CPU redraws. */
import { useEffect, useRef } from 'react';
import { AudioLines } from 'lucide-react';
import { KEY, save, useStore, cn, type Look, type VizMode } from '../store';
import { livePos } from '../player';
import { canListen, spectrum, toggleEars } from '../audio';
import { relayClick } from '../crackle';
import { useNarrow } from '../hooks';
import { Tip } from './ui';

const BANDS = 27;
const MARKS: [number, string][] = [[3, '100'], [13, '1k'], [23, '10k']];
const MODES: [VizMode, string, string][] = [
  ['bars', 'BAR', '스펙트럼 막대'],
  ['wave', 'WAVE', '하모닉 오실로스코프 파형'],
  ['vu', 'VU', '스테레오 아날로그 VU 미터'],
];
const HOLD = 0.38, FALL = 0.95;
const damp = (a: number, b: number, k: number, dt: number) => b + (a - b) * Math.exp(-k * dt);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

function hashId(id: string) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

function musical(out: Float32Array, tSec: number, seed: number, piano: boolean) {
  const bpm = piano ? 80 + (seed % 32) : 98 + (seed % 34);
  const beat = (tSec * bpm) / 60;
  const bar = beat * 0.25;
  const ph = (seed % 997) * 0.013;

  const bFrac = beat - Math.floor(beat);
  const kick = Math.exp(-bFrac * (piano ? 2.6 : 4.2)) * (0.78 + 0.22 * Math.sin(bar * 1.4 + ph));
  const halfFrac = (beat + 0.5) - Math.floor(beat + 0.5);
  const snare = Math.exp(-halfFrac * 5.0) * (0.65 + 0.35 * Math.sin(bar * 2.1 + ph * 1.7));
  const sixteenth = (beat * 2) - Math.floor(beat * 2);
  const hat = Math.exp(-sixteenth * 7.0);
  const phrase = 0.80 + 0.20 * (0.5 + 0.5 * Math.sin(tSec * 0.52 + ph));
  const melodyCenter = 0.44 + 0.16 * Math.sin(tSec * 0.9 + ph) + 0.06 * Math.cos(tSec * 2.1 - ph);

  for (let k = 0; k < BANDS; k++) {
    const x = k / (BANDS - 1);
    const waveA = 0.5 + 0.5 * Math.sin(tSec * (3.2 + (k % 5) * 0.65) - k * 0.62 + ph);
    const waveB = 0.5 + 0.5 * Math.sin(tSec * (5.1 + (k % 7) * 0.5) + k * 1.15 - ph * 1.4);
    const shimmer = 0.5 + 0.5 * Math.sin(tSec * (9.5 + k * 0.72) + ph * 2.3);

    const lowW = Math.exp(-((x - 0.13) ** 2) / 0.028);
    const midW = Math.exp(-((x - 0.46) ** 2) / 0.085);
    const leadW = Math.exp(-((x - melodyCenter) ** 2) / 0.016);
    const highW = Math.exp(-((x - 0.79) ** 2) / 0.055);

    const lowE = lowW * (0.42 + 0.74 * kick + 0.22 * waveA);
    const midE = midW * (0.34 + (piano ? 0.62 : 0.52) * (0.52 * waveA + 0.48 * waveB) + 0.34 * snare) + leadW * (0.38 * waveB + 0.22);
    const highE = highW * (0.18 + (piano ? 0.38 : 0.56) * (0.45 * shimmer + 0.55 * hat));

    const ridge = 0.74 + 0.36 * (0.5 + 0.5 * Math.sin(k * 2.15 + Math.floor(beat * 2) * 1.1 + tSec * 1.8 + ph));
    const v = (lowE + midE + highE) * phrase * ridge;
    out[k] = Math.min(0.97, Math.max(0.10, v ** 0.92));
  }
}

function drawBars(
  g: CanvasRenderingContext2D,
  level: Float32Array,
  peak: Float32Array,
  W: number,
  H: number,
  u: number,
  barW: number,
  gap: number,
  refl: number,
  accent: string,
  glowCol: string,
  look: Look,
) {
  const bw = Math.round(barW * u), step = Math.round((barW + gap) * u);
  const rest = Math.round(4 * u), capH = Math.max(2, Math.round(2.2 * u));
  const room = H - capH - Math.round(2 * u);
  const isSwiss = look === 'swiss';

  // Calibrated baseline rail
  g.fillStyle = isSwiss ? 'rgba(22, 21, 19, 0.2)' : 'rgba(244, 239, 228, 0.16)';
  g.fillRect(0, H, W, Math.max(1, Math.round(u)));

  const barGrad = g.createLinearGradient(0, 0, 0, H);
  if (isSwiss) {
    barGrad.addColorStop(0, '#e84d1c');
    barGrad.addColorStop(0.28, '#282623');
    barGrad.addColorStop(1, '#161513');
  } else {
    barGrad.addColorStop(0, '#fff8ea');
    barGrad.addColorStop(0.2, accent);
    barGrad.addColorStop(0.78, accent);
    barGrad.addColorStop(1, glowCol);
  }

  g.shadowBlur = 0;
  for (let k = 0; k < BANDS; k++) {
    const x = Math.round(k * step);
    const lv = level[k];
    const h = Math.round(lv * room);

    // Subtle unlit LED track column behind each bar (makes standby look like real hardware!)
    g.globalAlpha = isSwiss ? 0.08 : 0.065;
    g.fillStyle = isSwiss ? '#161513' : '#f4efe4';
    g.beginPath();
    g.roundRect(x, Math.round(4 * u), bw, H - Math.round(4 * u), [u, u, 0, 0]);
    g.fill();

    if (h <= rest) {
      g.globalAlpha = isSwiss ? 0.45 : 0.42;
      g.fillStyle = isSwiss ? '#d94612' : accent;
      g.beginPath();
      g.roundRect(x, H - rest, bw, rest, [u, u, 0, 0]);
      g.fill();
    } else {
      g.globalAlpha = isSwiss ? 0.92 : 0.78 + 0.22 * Math.min(1, lv / 0.45);
      g.fillStyle = barGrad;
      g.beginPath();
      g.roundRect(x, H - h, bw, h, [1.5 * u, 1.5 * u, 0, 0]);
      g.fill();

      const rh = Math.min(Math.round(refl * u), Math.round(h * 0.24));
      if (rh > 1 && !isSwiss) {
        g.globalAlpha = 0.18 * Math.min(1, lv / 0.5);
        g.fillStyle = accent;
        g.fillRect(x, H + Math.round(u), bw, rh);
      }
    }

    const top = Math.round(peak[k] * room);
    if (top > h + capH && top > rest + capH) {
      g.globalAlpha = 0.95;
      g.fillStyle = isSwiss ? '#e84d1c' : '#fff8ea';
      g.beginPath();
      g.roundRect(x, H - top - capH, bw, capH, u);
      g.fill();
    }
  }

  // Single fast pass of vintage LED matrix micro-slits
  g.globalCompositeOperation = 'destination-out';
  g.globalAlpha = isSwiss ? 0.35 : 0.28;
  g.fillStyle = '#000';
  const seg = Math.max(3, Math.round(4.5 * u));
  const slitH = Math.max(1, Math.round(0.95 * u));
  for (let sy = H - seg; sy > 0; sy -= seg) {
    g.fillRect(0, sy, W, slitH);
  }
  g.globalCompositeOperation = 'source-over';
}

function drawWave(
  g: CanvasRenderingContext2D,
  level: Float32Array,
  W: number,
  totalH: number,
  u: number,
  tSec: number,
  accent: string,
  glowCol: string,
  look: Look,
) {
  const midY = totalH * 0.52;
  const maxAmp = totalH * 0.42;
  const isSwiss = look === 'swiss';

  // Calibrated oscilloscope center graticule
  g.globalAlpha = isSwiss ? 0.2 : 0.16;
  g.strokeStyle = isSwiss ? '#161513' : '#f4efe4';
  g.lineWidth = Math.max(1, u * 0.75);
  g.beginPath();
  g.moveTo(0, midY);
  g.lineTo(W, midY);
  g.stroke();

  // Subtle standby carrier ripple so the scope always feels powered on
  let totalEnergy = 0;
  for (let k = 0; k < BANDS; k++) totalEnergy += level[k];
  const resting = totalEnergy < 0.08;

  const layers = isSwiss
    ? [
        { color: '#161513', alpha: 0.22, width: 1.5 * u, amp: 0.65, speed: 3.1, phase: 1.4, fill: true },
        { color: '#d94612', alpha: 0.96, width: 2.2 * u, amp: 1.0, speed: 4.8, phase: 0, fill: false },
        { color: '#161513', alpha: 0.72, width: 1.2 * u, amp: 0.52, speed: 6.7, phase: 2.8, fill: false },
      ]
    : [
        { color: glowCol, alpha: 0.48, width: 2.4 * u, amp: 0.74, speed: 3.1, phase: 1.4, fill: true },
        { color: accent, alpha: 0.95, width: 2.3 * u, amp: 1.0, speed: 4.8, phase: 0, fill: false },
        { color: '#fff7e6', alpha: 0.6, width: 1.2 * u, amp: 0.55, speed: 6.7, phase: 2.8, fill: false },
      ];

  const steps = look === 'cinema' ? 96 : 68;
  for (const layer of layers) {
    g.beginPath();
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const x = f * W;
      const bandF = f * (BANDS - 1);
      const b0 = Math.floor(bandF);
      const b1 = Math.min(BANDS - 1, b0 + 1);
      const energy = resting ? 0.09 : (level[b0] + (level[b1] - level[b0]) * (bandF - b0));
      const env = Math.sin(Math.PI * f) ** 0.72;
      const harmonic = Math.sin(f * Math.PI * (look === 'cinema' ? 8 : 6) + tSec * layer.speed + layer.phase) * 0.65
        + Math.sin(f * Math.PI * 13 - tSec * (layer.speed * 0.72) + layer.phase) * 0.35;
      const y = midY + harmonic * energy * maxAmp * layer.amp * env;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }

    if (layer.fill) {
      g.lineTo(W, midY);
      g.lineTo(0, midY);
      g.closePath();
      const grad = g.createLinearGradient(0, midY - maxAmp, 0, midY + maxAmp);
      grad.addColorStop(0, isSwiss ? '#d94612' : accent);
      grad.addColorStop(0.5, 'transparent');
      grad.addColorStop(1, isSwiss ? '#161513' : glowCol);
      g.globalAlpha = isSwiss ? 0.14 : 0.26;
      g.fillStyle = grad;
      g.fill();
    } else {
      g.globalAlpha = layer.alpha;
      g.strokeStyle = layer.color;
      g.lineWidth = layer.width;
      g.stroke();
    }
  }
}

function drawVu(
  g: CanvasRenderingContext2D,
  vuL: number,
  vuR: number,
  W: number,
  totalH: number,
  u: number,
  accent: string,
  look: Look,
) {
  const gapPx = Math.round(10 * u);
  const meterW = (W - gapPx) / 2;
  const meterH = totalH - Math.round(2 * u);
  const channels: [number, number, string][] = [[0, vuL, 'L'], [meterW + gapPx, vuR, 'R']];
  const isSwiss = look === 'swiss';

  for (const [ox, val, label] of channels) {
    // Meter face: warm ivory Braun gauge in Swiss, backlit warm dark glass in Kissa/Cinema
    g.globalAlpha = 1;
    g.fillStyle = isSwiss ? '#faf6ec' : look === 'kissa' ? 'rgba(26, 19, 13, 0.92)' : 'rgba(12, 15, 24, 0.86)';
    g.strokeStyle = isSwiss ? 'rgba(22, 21, 19, 0.22)' : look === 'kissa' ? 'rgba(224, 188, 120, 0.24)' : 'rgba(244, 239, 228, 0.16)';
    g.lineWidth = Math.max(1, u);
    g.beginPath();
    g.roundRect(ox + 0.5, 1, meterW - 1, meterH - 1, isSwiss ? 4 * u : 7 * u);
    g.fill();
    g.stroke();

    const cx = ox + meterW / 2;
    const cy = meterH * 1.15;
    const rad = Math.min(meterW * 0.42, meterH * 0.92);

    // Warm backlit vacuum-tube glow inside meter face
    if (!isSwiss) {
      const back = g.createRadialGradient(cx, meterH * 0.55, 2, cx, meterH * 0.55, meterW * 0.56);
      back.addColorStop(0, look === 'kissa' ? '#f5b960' : accent);
      back.addColorStop(1, 'transparent');
      g.globalAlpha = 0.18 + 0.14 * val;
      g.fillStyle = back;
      g.beginPath();
      g.roundRect(ox + 1, 1.5, meterW - 2, meterH - 2, 6 * u);
      g.fill();
    }

    // Calibrated dB arc (-20 dB to +3 dB)
    const startA = -Math.PI * 0.76;
    const endA = -Math.PI * 0.24;
    const redA = startA + (endA - startA) * 0.76;

    g.globalAlpha = isSwiss ? 0.65 : 0.48;
    g.strokeStyle = isSwiss ? '#161513' : '#f4efe4';
    g.lineWidth = 1.25 * u;
    g.beginPath();
    g.arc(cx, cy, rad, startA, redA);
    g.stroke();

    g.globalAlpha = 0.92;
    g.strokeStyle = isSwiss ? '#d94612' : '#ff6454';
    g.lineWidth = 2.2 * u;
    g.beginPath();
    g.arc(cx, cy, rad, redA, endA);
    g.stroke();

    // Scale tick marks
    for (let t = 0; t <= 8; t++) {
      const a = startA + (endA - startA) * (t / 8);
      const inner = rad - (t % 2 === 0 ? 6.5 * u : 3.5 * u);
      g.globalAlpha = t >= 6 ? 0.92 : isSwiss ? 0.58 : 0.45;
      g.strokeStyle = t >= 6 ? (isSwiss ? '#d94612' : '#ff6454') : (isSwiss ? '#161513' : '#f4efe4');
      g.lineWidth = u;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      g.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
      g.stroke();
    }

    // Channel badge & VU text
    g.globalAlpha = isSwiss ? 0.72 : 0.65;
    g.fillStyle = isSwiss ? '#161513' : '#f4efe4';
    g.font = `600 ${Math.round(9 * u)}px "IBM Plex Mono", monospace`;
    g.fillText(label, ox + 7 * u, 13 * u);
    g.globalAlpha = isSwiss ? 0.42 : 0.38;
    g.fillText('VU', cx - 6 * u, meterH - 7 * u);

    // Peak clip LED
    const hot = val > 0.78;
    g.globalAlpha = hot ? 1 : 0.25;
    g.fillStyle = hot ? (isSwiss ? '#d94612' : '#ff5b4a') : (isSwiss ? '#161513' : '#f4efe4');
    g.beginPath();
    g.arc(ox + meterW - 9 * u, 10 * u, 2.5 * u, 0, Math.PI * 2);
    g.fill();

    // Damped needle
    const angle = startA + (endA - startA) * Math.min(1, Math.max(0.03, val));
    g.globalAlpha = 0.96;
    g.strokeStyle = isSwiss ? '#d94612' : hot ? '#ff7c6e' : '#fff7e6';
    g.lineWidth = 1.75 * u;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.cos(angle) * (rad + 2 * u), cy + Math.sin(angle) * (rad + 2 * u));
    g.stroke();
  }
}

export function Spectrum({ compact }: { compact?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const ears = useStore(s => s.ears);
  const vizMode = useStore(s => s.vizMode);
  const look = useStore(s => s.look);
  const narrow = useNarrow();

  // Distinct sculptural proportions per Awwwards look (sleek low-profile meter bridge, zero heavy glow filters)
  const barW = narrow ? 6 : compact ? 6 : look === 'cinema' ? 14 : 8;
  const gap = narrow ? 3 : compact ? 4 : look === 'cinema' ? 7 : 4;
  const wide = BANDS * (barW + gap) - gap;
  const tall = narrow ? 44 : look === 'swiss' ? 60 : look === 'cinema' ? 50 : 48;
  const refl = narrow || look === 'swiss' ? 0 : 6;
  const canvasH = tall + refl;

  const setViz = (mode: VizMode) => {
    useStore.setState({ vizMode: mode });
    save(KEY.viz, mode);
    relayClick();
  };

  useEffect(() => {
    const canvas = ref.current!;
    const g = canvas.getContext('2d')!;
    const root = getComputedStyle(document.documentElement);
    const raw = new Float32Array(BANDS), sim = new Float32Array(BANDS), level = new Float32Array(BANDS), peak = new Float32Array(BANDS), held = new Float32Array(BANDS);
    let u = 1, last = 0, frame = 0, clock = 0;
    let vuL = 0, vuR = 0;

    const draw = (now: number) => {
      if (now - last < 14) { frame = requestAnimationFrame(draw); return; }
      frame = 0;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      (window as any).__hangokWaveFrames = ((window as any).__hangokWaveFrames || 0) + 1;

      const st = useStore.getState();
      const on = st.playing && st.scrub === null && !still;
      const real = on && spectrum(raw, dt);
      clock += dt;

      if (on && !real) {
        const track = st.queue[st.i];
        const seed = hashId(track?.id || 'hangok');
        const posSec = livePos() / 1000;
        musical(sim, posSec > 0.05 ? posSec : clock, seed, track?.group === 'keys');
      }

      let moving = 0;
      let leftEnergy = 0, rightEnergy = 0;
      for (let k = 0; k < BANDS; k++) {
        const to = on ? (real ? raw[k] : sim[k]) : 0;
        level[k] = damp(level[k], to, to > level[k] ? 32 : 9.5, dt);
        if (level[k] >= peak[k]) { peak[k] = level[k]; held[k] = HOLD; }
        else if ((held[k] -= dt) <= 0) peak[k] = Math.max(level[k], peak[k] - FALL * dt);
        moving += peak[k] + level[k];
        if (k < 15) leftEnergy += level[k];
        if (k >= 6) rightEnergy += level[k];
      }

      const targetL = on ? Math.min(0.98, (leftEnergy / 15) * 1.48) : 0;
      const targetR = on ? Math.min(0.98, (rightEnergy / 21) * 1.56) : 0;
      vuL = damp(vuL, targetL, targetL > vuL ? 16 : 6.5, dt);
      vuR = damp(vuR, targetR, targetR > vuR ? 16 : 6.5, dt);
      moving += vuL + vuR;

      const W = canvas.width, H = Math.round(tall * u), totalH = canvas.height;
      const accent = root.getPropertyValue('--ui-accent').trim() || st.accent;
      const glowCol = root.getPropertyValue('--glow').trim() || st.glow;

      g.clearRect(0, 0, W, totalH);

      if (st.vizMode === 'wave') {
        drawWave(g, level, W, totalH, u, clock, accent, glowCol, st.look);
      } else if (st.vizMode === 'vu') {
        drawVu(g, vuL, vuR, W, totalH, u, accent, st.look);
      } else {
        drawBars(g, level, peak, W, H, u, barW, gap, refl, accent, glowCol, st.look);
      }

      g.shadowBlur = 0;
      g.globalAlpha = 1;
      if (on || moving > 0.004) frame = requestAnimationFrame(draw);
    };

    const kick = () => { if (!frame) frame = requestAnimationFrame(draw); };
    const size = () => {
      u = Math.min(devicePixelRatio, 1.5);
      canvas.width = Math.round(wide * u);
      canvas.height = Math.round(canvasH * u);
      kick();
    };
    size();
    const dense = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
    dense.addEventListener('change', size);
    const off = useStore.subscribe(kick);
    return () => { dense.removeEventListener('change', size); off(); cancelAnimationFrame(frame); };
  }, [wide, tall, refl, canvasH, barW, gap, look]);

  const real = ears === 'on';
  const isSwiss = look === 'swiss';

  return (
    <div
      className={cn(
        'pointer-events-auto relative mx-auto max-w-full',
        look === 'kissa' && !narrow && 'border-l border-[#e6c278]/[0.16] pl-5',
        look === 'swiss' && 'rounded-md border border-ink/15 bg-surface px-3 pb-2 pt-2',
        look === 'cinema' && 'px-1',
      )}
      style={{ width: look === 'cinema' ? wide + 8 : wide + (narrow ? 0 : look === 'swiss' ? 26 : 22) }}
    >
      {/* Crisp Instrument Control Strip (always cleanly above canvas — zero collision in any layout!) */}
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div
          role="radiogroup"
          aria-label="비주얼라이저 모드"
          className={cn(
            'inline-flex w-max items-center gap-0.5 whitespace-nowrap p-0.5',
            isSwiss ? 'rounded-[4px] border border-ink/15 bg-room/80' : 'rounded-full border border-ink/12 bg-surface/90',
          )}
        >
          {MODES.map(([key, label, desc]) => {
            const active = vizMode === key;
            return (
              <Tip key={key} label={desc} side="top">
                <button
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setViz(key)}
                  className={cn(
                    'whitespace-nowrap px-2 py-0.5 font-mono text-[9.5px] font-medium tracking-[0.1em] transition-colors',
                    isSwiss ? 'rounded-[3px]' : 'rounded-full',
                    active ? 'bg-accent font-semibold text-room' : 'text-ink/55 hover:text-ink',
                  )}
                >
                  {label}
                </button>
              </Tip>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="hidden font-mono text-[9px] tracking-[0.14em] text-ink/42 sm:inline">
            {vizMode === 'vu' ? 'ANALOG VU' : vizMode === 'wave' ? 'OSCILLOSCOPE' : 'SPECTRUM'}
          </span>
          {canListen && (
            <Tip label={real ? '실시간 탭 오디오 반영 중 · 누르면 끕니다' : '실제 탭 오디오에 맞추기 · Chrome/Edge 허용 창이 뜹니다'} keys="W" side="top">
              <button
                type="button"
                aria-pressed={real}
                onClick={toggleEars}
                className={cn(
                  'grid size-6 place-items-center rounded-full border transition-colors',
                  real
                    ? 'border-[#1DB954]/60 bg-[#1DB954]/15 text-[#16a34a] shadow-[0_0_12px_rgb(29_185_84/0.35)]'
                    : 'border-ink/18 bg-surface/75 text-ink/60 hover:border-ink/45 hover:text-ink',
                  ears === 'asking' && 'animate-pulse',
                )}
              >
                <AudioLines className="size-3" aria-hidden />
                <span className="sr-only">이퀄라이저를 실제 소리에 맞추기</span>
              </button>
            </Tip>
          )}
        </div>
      </div>

      {/* Main Canvas (no expensive CSS drop-shadow filter during 60fps redraw) */}
      <canvas
        ref={ref}
        aria-hidden
        className="mx-auto block max-w-full"
        style={{ width: wide, height: canvasH }}
      />

      {/* Scale / Spec Footer */}
      <div className="mt-1 flex h-4 items-center justify-between">
        {vizMode === 'bars' ? (
          <div aria-hidden className="relative mx-auto h-4 whitespace-nowrap font-mono text-[9.5px] leading-none tabular-nums tracking-[0.04em] text-ink/45" style={{ width: wide }}>
            {MARKS.map(([k, name]) => (
              <span key={k} className="absolute bottom-0 grid -translate-x-1/2 justify-items-center gap-[2px]" style={{ left: k * (barW + gap) + barW / 2 }}>
                <i className="h-[3px] w-px bg-ink/25" />
                {name}
              </span>
            ))}
            <span className="absolute bottom-0 right-0 text-ink/35">Hz</span>
          </div>
        ) : (
          <div aria-hidden className="flex w-full items-center justify-between font-mono text-[9px] tracking-[0.14em] text-ink/45">
            <span>{vizMode === 'vu' ? 'L · -20..+3 dB' : 'HARMONIC RIBBON'}</span>
            <span>{vizMode === 'vu' ? 'R · STEREO' : '50Hz–20kHz'}</span>
          </div>
        )}
      </div>
    </div>
  );
}
