/* Three genuinely different Awwwards Stage Compositions built around the 3D LP Turntable:
     01 kissa  — Asymmetric Listening Bar Liner Plaque (3D walnut turntable above, left-aligned gold display + right Hi-Fi console)
     02 swiss  — True Left/Right Swiss Museum Exhibition Split (3D Braun turntable in gallery bay on left, architectural typography placard + VU on right)
     03 cinema — Full-Bleed Active Theory Audiovisual Stage (turntable floating over monumental backdrop type + sweeping 640px harmonic stage) */
import { useEffect, useRef } from 'react';
import { AnimatePresence, motion, type Variants } from 'motion/react';
import { ChevronRight, Minimize2, Shuffle, Layers, Disc3 } from 'lucide-react';
import { useStore, cn, setAngle } from '../store';
import { albumName, cover, credits, headline, next, nextIndex, pad, prev, subline } from '../player';
import { reportStage } from '../bridge';
import { Spectrum } from './Spectrum';

function sizeFor(text: string) {
  const w = [...text].reduce((a, ch) => a + (ch.charCodeAt(0) > 0x2e7f ? 2 : 1), 0);
  return w <= 14 ? 'xl' : w <= 26 ? 'l' : w <= 52 ? 'm' : 's';
}
const SIZE_CENTER = {
  xl: 'text-[clamp(2.4rem,7.2cqw,5.5rem)] leading-[1.03]',
  l: 'text-[clamp(2.05rem,5.3cqw,4.1rem)] leading-[1.06]',
  m: 'text-[clamp(1.8rem,3.8cqw,2.8rem)] leading-[1.12]',
  s: 'text-[clamp(1.55rem,3cqw,2.15rem)] leading-[1.18]',
};
const SIZE_LEFT = {
  xl: 'text-[clamp(2.1rem,5cqw,4.1rem)] leading-[1.04]',
  l: 'text-[clamp(1.85rem,3.9cqw,3.2rem)] leading-[1.08]',
  m: 'text-[clamp(1.55rem,2.9cqw,2.35rem)] leading-[1.14]',
  s: 'text-[clamp(1.35rem,2.3cqw,1.85rem)] leading-[1.2]',
};

const block: Variants = {
  hidden: {},
  shown: { transition: { staggerChildren: 0.02 } },
  gone: { opacity: 0, y: -12, transition: { duration: 0.16 } },
};
const letter: Variants = {
  hidden: { opacity: 0, y: '0.55em', rotate: 5 },
  shown: { opacity: 1, y: 0, rotate: 0, transition: { type: 'spring', stiffness: 360, damping: 28 } },
};
const line: Variants = {
  hidden: { opacity: 0, y: 10 },
  shown: { opacity: 1, y: 0, transition: { duration: 0.48, ease: [0.2, 0.75, 0.2, 1] } },
};

function AnimatedTitle({ align, tone, sizeMap }: { align: 'left' | 'center'; tone: 'accent' | 'ink'; sizeMap: typeof SIZE_CENTER }) {
  const t = useStore(s => s.queue[s.i]);
  const text = headline(t);
  const size = sizeFor(text);
  const words = text.split(' ');
  const { by, composer } = credits(t);
  const small = [composer, subline(t)].filter(Boolean).join(' · ');

  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.div key={t.id} variants={block} initial="hidden" animate="shown" exit="gone" className={align === 'center' ? 'text-center' : 'text-left'}>
        <h1
          aria-label={text}
          className={cn(
            'type-display text-balance',
            align === 'center' ? 'mx-auto max-w-[min(100%,22ch)]' : 'max-w-[18ch]',
            tone === 'accent'
              ? 'text-accent drop-shadow-[0_4px_28px_rgb(0_0_0/0.6)]'
              : 'text-ink',
            size === 'm' && (align === 'center' ? 'max-w-[min(100%,30ch)]' : 'max-w-[24ch]'),
            size === 's' && (align === 'center' ? 'max-w-[min(100%,40ch)]' : 'max-w-[30ch]'),
            sizeMap[size],
          )}
        >
          {words.map((word, w) => (
            <span key={w} aria-hidden className="inline-block max-w-full">
              {[...word].map((ch, k) => (
                <motion.span key={k} variants={letter} className={cn('inline-block', /[.,…]/.test(ch) && "[font-family:'Noto_Serif_KR',serif]")}>{ch}</motion.span>
              ))}
              {w < words.length - 1 && '\u00a0'}
            </span>
          ))}
        </h1>
        <motion.p variants={line} className={cn('mt-2 text-[clamp(0.95rem,1.5cqw,1.2rem)] font-medium text-ink/90 sm:mt-2.5')}>{by}</motion.p>
        {small && <motion.p variants={line} className={cn('mt-1 max-w-[56ch] text-balance text-[12px] leading-relaxed text-ink/60 sm:text-[13px]', align === 'center' && 'mx-auto')}>{small}</motion.p>}
      </motion.div>
    </AnimatePresence>
  );
}

/** Corner telemetry tailored to each Awwwards look. */
function StageTelemetry() {
  const angle = useStore(s => s.angle);
  const i = useStore(s => s.i);
  const n = useStore(s => s.queue.length);
  const from = useStore(s => s.from);
  const focus = useStore(s => s.focus);
  const isSwiss = useStore(s => s.look === 'swiss');
  return (
    <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex items-center justify-between px-[clamp(1rem,2.6vw,2.5rem)]">
      <span
        className={cn(
          'max-[680px]:hidden truncate border border-[var(--border-subtle)] bg-surface/85 px-2.5 py-1 font-mono text-[11px] tracking-[0.05em] text-[var(--muted)]',
          isSwiss ? 'rounded-[4px]' : 'rounded-full',
        )}
      >
        {from} · {i + 1} / {n}
      </span>
      <div className="pointer-events-auto shrink-0">
        {!focus && <button type="button" className="stage-angle"
          onClick={() => setAngle(angle === 'top' ? 'lounge' : 'top')}
          aria-label={angle === 'top' ? '비스듬히 보기' : '위에서 보기'}
          title="카메라 전환 (A)">
          {angle === 'top' ? <Layers size={14}/> : <Disc3 size={14}/>}
          {angle === 'top' ? '비스듬히 보기' : '위에서 보기'}
        </button>}
        {focus && (
          <button
            type="button"
            onClick={() => useStore.setState({ focus: false })}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-surface/95 px-3 py-1 font-mono text-[10.5px] tracking-[0.1em] text-ink/85 transition-colors hover:border-accent/55 hover:text-accent"
          >
            <Minimize2 className="size-3" aria-hidden />집중 모드 종료
          </button>
        )}
      </div>
    </div>
  );
}

/** Swiss corner '+' registration crosshairs inside the left museum turntable bay. */
function SwissCrosshairs() {
  const mark = 'pointer-events-none absolute font-mono text-[13px] leading-none text-ink/28 select-none';
  return (
    <>
      <span aria-hidden className={cn(mark, 'left-5 top-10')}>+</span>
      <span aria-hidden className={cn(mark, 'right-5 top-10')}>+</span>
      <span aria-hidden className={cn(mark, 'bottom-5 left-5')}>+</span>
      <span aria-hidden className={cn(mark, 'bottom-5 right-5')}>+</span>
    </>
  );
}

/** Mobile next-track glass pill when 3D right sleeve is hidden (< 680px). */
function MobileUpNext() {
  const shuffle = useStore(s => s.shuffle);
  const nxt = useStore(s => {
    const k = nextIndex(s);
    return k === null ? null : s.queue[k];
  });
  if (!nxt) return null;
  return (
    <div className="hidden justify-center pb-1.5 pt-1 max-[680px]:flex">
      <motion.button
        type="button"
        whileTap={{ scale: 0.96 }}
        onClick={() => next()}
        className="hardware-well pointer-events-auto inline-flex max-w-[min(92vw,23rem)] items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-surface/95 py-1 pl-1.5 pr-3 text-[12px] text-ink/85 transition-colors active:bg-ink/15"
      >
        <span className="size-6 shrink-0 overflow-hidden rounded-full bg-ink/10 ring-1 ring-ink/15">
          {nxt.cover && <img src={cover(nxt, '4851')} alt="" className="size-full object-cover" />}
        </span>
        {shuffle && <Shuffle className="size-3 shrink-0 text-accent" aria-hidden />}
        <span className="shrink-0 text-[11px] font-medium text-ink/48">다음 곡</span>
        <span className="truncate font-medium text-ink/90">{headline(nxt)}</span>
        <ChevronRight className="size-3.5 shrink-0 text-ink/45" aria-hidden />
      </motion.button>
    </div>
  );
}

export function Stage() {
  const ref = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const flat = useStore(s => s.flat);
  const look = useStore(s => s.look);
  const focus = useStore(s => s.focus);
  const eqOpen = useStore(s => s.eqOpen);
  const t = useStore(s => s.queue[s.i]);
  const i = useStore(s => s.i);
  const n = useStore(s => s.queue.length);
  const from = useStore(s => s.from);
  const playing = useStore(s => s.intent);

  useEffect(() => {
    const el = ref.current!;
    useStore.setState({ sceneOn: true });
    const report = () => { if (useStore.getState().view === 'play') reportStage(el); };
    const ro = new ResizeObserver(report);
    ro.observe(el);
    ro.observe(document.documentElement);
    report();
    const id = requestAnimationFrame(report);
    return () => { cancelAnimationFrame(id); ro.disconnect(); };
  }, [look, focus]);

  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touch.current;
    touch.current = null;
    if (!start || !e.changedTouches.length) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.45) {
      if (dx < 0) next();
      else prev();
    }
  };

  /* ───────── 02 SWISS GALLERY: Asymmetric Left 3D Gallery Bay + Right Exhibition Placard ───────── */
  if (look === 'swiss' && !focus) {
    return (
      <main className="@container relative min-h-0">
        <div className="grid h-full min-h-0 grid-rows-[minmax(0,1fr)_auto] @[58rem]:grid-cols-[minmax(0,1fr)_clamp(20.5rem,27cqw,24.5rem)] @[58rem]:grid-rows-1">
          {/* Left Gallery Bay for 3D Braun Turntable */}
          <div className="relative min-h-0">
            <StageTelemetry />
            <SwissCrosshairs />
            <div ref={ref} className="relative h-full min-h-0 w-full">
              {flat && (
                <img src={cover(t, 'b273')} alt={`${albumName(t)} 앨범 커버`} className="absolute left-1/2 top-[10%] h-[80%] -translate-x-1/2 rounded-[2px] shadow-[0_30px_70px_-25px_rgb(22_21_19/0.35)]" />
              )}
            </div>
            <p className="micro-label pointer-events-none absolute bottom-3 left-11 hidden text-ink/38 @[58rem]:block">
              OBJECT NO. {pad(i + 1)} — HANGOK
            </p>
          </div>

          {/* Right Swiss Exhibition Placard (stacks cleanly on narrow screens) */}
          <aside data-panel="swiss"
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
            className="pointer-events-auto flex flex-col justify-between border-t border-ink/15 bg-surface/[0.94] px-5 py-3 @[58rem]:border-l @[58rem]:border-t-0 @[58rem]:px-6 @[58rem]:py-5"
          >
            <div className="hidden items-center justify-between border-b border-ink/12 pb-3 @[58rem]:flex">
              <span className="micro-label text-accent">재생 정보</span>
              <span className="font-mono text-[11px] font-semibold tabular-nums text-ink/55">№ {pad(i + 1)} / {n}</span>
            </div>

            <div className="my-auto py-1 @[58rem]:py-4">
              <p className="swiss-number type-display hidden text-[2.8rem] leading-none text-ink/22 @[58rem]:block">{pad(i + 1)}</p>
              <div className="@[58rem]:mt-2">
                <div className="hidden @[58rem]:block">
                  <AnimatedTitle align="left" tone="ink" sizeMap={SIZE_LEFT} />
                </div>
                <div className="@[58rem]:hidden">
                  <AnimatedTitle align="center" tone="ink" sizeMap={SIZE_CENTER} />
                </div>
              </div>

              {/* Structured Swiss Archival Metadata Ledger */}
              <dl className="mt-5 hidden divide-y divide-ink/12 border-y border-ink/12 text-[12px] @[58rem]:block">
                <div className="flex items-baseline justify-between gap-4 py-2">
                  <dt className="micro-label text-ink/45">ALBUM</dt>
                  <dd className="truncate text-right font-medium text-ink/85">{albumName(t)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 py-2">
                  <dt className="micro-label text-ink/45">CRATE</dt>
                  <dd className="truncate text-right font-medium text-ink/85">{from}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 py-2">
                  <dt className="micro-label text-ink/45">DURATION</dt>
                  <dd className="font-mono font-medium tabular-nums text-accent">{t.len}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 py-2">
                  <dt className="micro-label text-ink/45">STATE</dt>
                  <dd className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink/75">{playing ? '● SPINNING 33⅓' : '○ STANDBY'}</dd>
                </div>
              </dl>
            </div>

            <div className="mt-2 @[58rem]:mt-4">
              {eqOpen && <Spectrum compact />}
              <MobileUpNext />
            </div>
          </aside>
        </div>
      </main>
    );
  }

  /* ───────── 01 KISSA: Asymmetric Listening-Bar Liner Plaque under Walnut 3D Turntable ───────── */
  if (look === 'kissa' && !focus) {
    return (
      <main className="@container relative grid min-h-0 grid-rows-[minmax(0,1fr)_auto]">
        <StageTelemetry />
        <div ref={ref} className="relative min-h-0">
          {flat && (
            <img src={cover(t, 'b273')} alt={`${albumName(t)} 앨범 커버`} className="absolute left-1/2 top-[8%] h-[84%] -translate-x-1/2 rounded-[2px] shadow-[0_40px_80px_-30px_rgb(0_0_0/0.9)]" />
          )}
        </div>
        <div
          className="stage-readout pointer-events-auto mx-[clamp(0.75rem,2.6vw,2.5rem)] mb-2 border-t border-[var(--border-subtle)] pt-2.5 sm:mb-2.5 sm:pt-3"
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          <div className={cn('grid grid-cols-1 items-end gap-3', eqOpen && '@[50rem]:grid-cols-[minmax(0,1fr)_auto] @[50rem]:gap-7')}>
            <div className="min-w-0">
              <p className="stage-source mb-2 hidden truncate text-sm text-ink/60 @[50rem]:block">{playing ? "재생 중" : "대기 중"} · 33⅓ RPM · {t.len}{albumName(t) !== headline(t) && " · " + albumName(t)}</p>
              <div className="hidden @[50rem]:block">
                <AnimatedTitle align="left" tone="accent" sizeMap={SIZE_LEFT} />
              </div>
              <div className="phone-record @[50rem]:hidden">
                <img src={cover(t,'1e02')} alt="" className="size-14 rounded-[3px]"/>
                <AnimatedTitle align="center" tone="accent" sizeMap={SIZE_CENTER} />
              </div>
            </div>
            {eqOpen && (
              <div className="stage-meter shrink-0">
                <Spectrum />
              </div>
            )}
          </div>
          <MobileUpNext />
        </div>
      </main>
    );
  }

  /* ───────── 03 CINEMA AURA (and Focus Sanctuary Mode): Monumental Full-Bleed Audiovisual Stage ───────── */
  return (
    <main className="@container relative grid min-h-0 grid-rows-[minmax(0,1fr)_auto]">
      <StageTelemetry />
      <div ref={ref} className="relative min-h-0">
        {flat && (
          <img src={cover(t, 'b273')} alt={`${albumName(t)} 앨범 커버`} className="absolute left-1/2 top-[8%] h-[84%] -translate-x-1/2 rounded-[2px] shadow-[0_40px_80px_-30px_rgb(0_0_0/0.9)]" />
        )}
      </div>
      <div className="stage-theater pointer-events-auto px-4 pb-2 pt-1 sm:px-6 sm:pb-2.5" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <AnimatedTitle align="center" tone={look === 'swiss' ? 'ink' : 'accent'} sizeMap={SIZE_CENTER} />
        {eqOpen && (
          <div className="mt-2 sm:mt-2.5">
            <Spectrum />
          </div>
        )}
        <MobileUpNext />
      </div>
    </main>
  );
}
