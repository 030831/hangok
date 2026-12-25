import { useEffect, useRef } from 'react';
import { useStore, cn } from '../store';

const TAU = Math.PI * 2;
const RINGS = 28;
const PER_RING = 56;
const TOTAL_PARTICLES = RINGS * PER_RING;

export type VortexPortalProps = {
  width?: number;
  height?: number;
  className?: string;
  interactive?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
};

/** 3D elevated-perspective particle-tunnel vortex faithfully matching React Bits Pro Vortex (elliptical rings + orbiting pinpoint stars). */
export function VortexPortal({
  width = 420,
  height = 245,
  className,
  interactive = true,
  onClick,
  ariaLabel,
}: VortexPortalProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const look = useStore(s => s.look);

  useEffect(() => {
    const maybeCanvas = ref.current;
    const maybeCtx = maybeCanvas?.getContext('2d');
    if (!maybeCanvas || !maybeCtx) return;
    const canvas = maybeCanvas;
    const ctx = maybeCtx;

    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const isSwiss = look === 'swiss';
    const ringColor = isSwiss ? '#18181b' : '#d4d4d8';
    const dotPrimary = isSwiss ? '#18181b' : '#ffffff';
    const dotSecondary = isSwiss ? '#52525b' : '#cbd5e1';
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');

    // Flat typed-array particle buffers (zero GC per frame).
    const ringIdx = new Uint8Array(TOTAL_PARTICLES);
    const theta = new Float32Array(TOTAL_PARTICLES);
    const speedMul = new Float32Array(TOTAL_PARTICLES);
    const bright = new Float32Array(TOTAL_PARTICLES);
    const sizeMul = new Float32Array(TOTAL_PARTICLES);

    let p = 0;
    for (let r = 0; r < RINGS; r++) {
      for (let k = 0; k < PER_RING; k++) {
        ringIdx[p] = r;
        theta[p] = (k / PER_RING) * TAU + Math.random() * 0.12;
        speedMul[p] = 0.72 + Math.random() * 0.62;
        bright[p] = 0.42 + Math.random() * 0.58;
        sizeMul[p] = 0.68 + Math.random() * 0.68;
        p++;
      }
    }

    const rMax = width * 0.47;
    const rMin = width * 0.1;
    const yTop = height * 0.34;
    const funnelDepth = height * 0.61;
    const baseCx = width * 0.5;
    const dotScale = Math.max(0.7, Math.min(1.15, width / 380));

    // Reusable per-ring geometry caches.
    const ringU = new Float32Array(RINGS);
    const ringRx = new Float32Array(RINGS);
    const ringRy = new Float32Array(RINGS);
    const ringCy = new Float32Array(RINGS);

    let phase = 0;
    let frame = 0;
    let lastAt = 0;
    let visible = true;
    let hovered = false;
    let tiltX = 0;
    let tiltY = 0;
    let targetTiltX = 0;
    let targetTiltY = 0;
    let speedBoost = 1;

    function render(dt: number, advance: boolean) {
      const playing = useStore.getState().intent;
      const targetBoost = hovered ? 1.4 : playing ? 1.2 : 1;
      if (advance) {
        speedBoost += (targetBoost - speedBoost) * (1 - Math.exp(-6 * dt));
        tiltX += (targetTiltX - tiltX) * (1 - Math.exp(-8 * dt));
        tiltY += (targetTiltY - tiltY) * (1 - Math.exp(-8 * dt));
        phase = (phase + dt * 0.055 * speedBoost) % 1;
      }

      ctx.clearRect(0, 0, width, height);

      // Draw 28 thin concentric elliptical rings forming the curved Flamm's funnel / gravity well.
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = Math.max(0.65, width * 0.0018);

      for (let r = 0; r < RINGS; r++) {
        const u = (r / RINGS + phase) % 1;
        const rx = rMin + (rMax - rMin) * (1 - u) ** 2.35;
        const ry = rx * (0.37 - u * 0.06);
        const cy = yTop + funnelDepth * u ** 2.55 + tiltY * (u - 0.35) * 0.6;
        const cx = baseCx + tiltX * u;

        ringU[r] = u;
        ringRx[r] = rx;
        ringRy[r] = ry;
        ringCy[r] = cy;

        const fadeIn = Math.min(1, u / 0.12);
        const fadeOut = Math.min(1, (1 - u) / 0.16);
        const throatBoost = Math.exp(-(((u - 0.64) / 0.22) ** 2));
        const strokeAlpha = fadeIn * fadeOut * (0.11 + throatBoost * 0.22);
        if (strokeAlpha < 0.015) continue;

        ctx.globalAlpha = strokeAlpha;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU);
        ctx.stroke();
      }

      // Draw ~1,288 pinpoint white/silver orbiting dots using crisp fillRect calls.
      const spin = 0.28 * speedBoost;
      for (let i = 0; i < TOTAL_PARTICLES; i++) {
        const r = ringIdx[i];
        const u = ringU[r];
        let a = theta[i];
        if (advance) {
          a += spin * (0.45 + 1.9 * u) * speedMul[i] * dt;
          if (a >= TAU) a -= TAU;
          theta[i] = a;
        }

        const cx = baseCx + tiltX * u;
        const x = cx + Math.cos(a) * ringRx[r];
        const sinA = Math.sin(a);
        const y = ringCy[r] + sinA * ringRy[r];

        const fadeIn = Math.min(1, u / 0.1);
        const fadeOut = Math.min(1, (1 - u) / 0.14);
        const depthShade = sinA > 0 ? 1 : 0.42;
        const throatSpark = 0.45 + 0.72 * Math.exp(-(((u - 0.62) / 0.22) ** 2));
        const alpha = Math.min(0.95, fadeIn * fadeOut * depthShade * throatSpark * bright[i]);
        if (alpha < 0.05) continue;

        const s = (u > 0.45 && u < 0.8 ? 1.18 : 0.92) * sizeMul[i] * dotScale;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = (i & 3) === 0 ? dotSecondary : dotPrimary;
        ctx.fillRect(x - s * 0.5, y - s * 0.5, s, s);
      }

      ctx.globalAlpha = 1;
    }

    function loop(now: number) {
      frame = 0;
      if (!visible || document.hidden || reduced.matches) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastAt) / 1000));
      lastAt = now;
      render(dt, true);
      frame = requestAnimationFrame(loop);
    }

    function kick() {
      if (!frame && visible && !document.hidden && !reduced.matches) {
        lastAt = performance.now();
        frame = requestAnimationFrame(loop);
      }
    }

    function stop() {
      if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    }

    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible) kick();
        else stop();
      },
      { threshold: 0.05 },
    );
    io.observe(canvas);

    function onVisibility() {
      if (document.hidden) stop();
      else if (visible) kick();
    }

    function onReducedChange() {
      if (reduced.matches) {
        stop();
        render(0, false);
      } else if (visible) {
        kick();
      }
    }

    function onMove(e: PointerEvent) {
      if (!interactive) return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      hovered = true;
      targetTiltX = Math.max(-1, Math.min(1, nx)) * 10;
      targetTiltY = Math.max(-1, Math.min(1, ny)) * 8;
    }

    function onLeave() {
      hovered = false;
      targetTiltX = 0;
      targetTiltY = 0;
    }

    document.addEventListener('visibilitychange', onVisibility);
    reduced.addEventListener('change', onReducedChange);
    if (interactive) {
      canvas.addEventListener('pointermove', onMove, { passive: true });
      canvas.addEventListener('pointerleave', onLeave);
    }

    if (reduced.matches) render(0, false);
    else kick();

    return () => {
      stop();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      reduced.removeEventListener('change', onReducedChange);
      if (interactive) {
        canvas.removeEventListener('pointermove', onMove);
        canvas.removeEventListener('pointerleave', onLeave);
      }
    };
  }, [width, height, look, interactive]);

  const canvasEl = (
    <canvas
      ref={ref}
      style={{ width, height }}
      className={cn('block h-auto max-w-full', className)}
      aria-hidden={onClick ? true : undefined}
    />
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel || '블랙홀 랜덤 재생'}
        className="group relative inline-grid max-w-full shrink-0 place-items-center rounded-2xl outline-none transition-transform duration-300 hover:scale-[1.02] active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-accent"
      >
        {canvasEl}
      </button>
    );
  }

  return canvasEl;
}
