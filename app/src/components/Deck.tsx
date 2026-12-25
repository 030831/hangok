/* Three distinct Awwwards Hi-Fi Consoles (zero redundant bottom-left timer, uniform precision timeline, zero WebGL backdrop-blur drag):
     01 kissa  — Floating Smoked-Walnut & Champagne-Brass Hardware Island with Uniform Machined Groove Timeline
     02 swiss  — Flush Dieter Rams Architectural Hardware Bar with Uniform Carbon-Paper Precision Rail
     03 cinema — Weightless Translucent Floating Pill Island with Uniform Luminous Plasma Seek Beam */
import { useMemo, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Popover, Slider } from 'radix-ui';
import { ArrowUpRight, Disc3, Expand, ListOrdered, Minimize2, Pause, Play, Radio, Repeat1, Shuffle, SkipBack, SkipForward, SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import { toggleEq, useStore, cn } from '../store';
import { useLivePos, usePhone } from '../hooks';
import { albumName, clock, cover, headline, next, nextIndex, prev, seconds, seekTo, setRepeat, setShuffle, setView, setVolume, show, toggle, toggleMute } from '../player';
import { relayClick, toggleWarmth } from '../crackle';
import { MainNav } from './TopBar';
import { EmbedDock } from './Overlays';
import { By, Heart, Tip } from './ui';

const openSetup = () => useStore.setState({ setupOpen: true });
const caption = 'font-mono text-[10.5px] uppercase tracking-[0.14em]';

/* ───────── Uniform Precision Audiophile Timeline (Teenage Engineering / Bang & Olufsen inspired) ───────── */
function Seek() {
  const t = useStore(s => s.queue[s.i]);
  const dur = useStore(s => s.dur);
  const playing = useStore(s => s.playing);
  const look = useStore(s => s.look);
  const live = useLivePos();
  const [drag, setDrag] = useState<number | null>(null);
  const [hover, setHover] = useState<{ x: number; f: number } | null>(null);
  const total = dur || seconds(t.len) * 1000;
  const pos = drag ?? live;
  const frac = total ? Math.min(1, Math.max(0, pos / total)) : 0;
  const isSwiss = look === 'swiss';

  return (
    <div className="grid grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center gap-x-2.5 font-mono text-[11.5px] tabular-nums sm:gap-x-3">
      <span className={cn('text-right transition-colors duration-300', playing ? 'font-medium text-accent' : 'text-ink/68')}>{clock(pos)}</span>
      <div
        className="relative"
        onPointerMove={e => {
          const r = e.currentTarget.getBoundingClientRect();
          const x = Math.min(r.width, Math.max(0, e.clientX - r.left));
          setHover({ x, f: x / r.width });
        }}
        onPointerLeave={() => setHover(null)}
      >
        <Slider.Root
          className="group relative flex h-5 w-full cursor-pointer touch-none select-none items-center sm:h-6"
          min={0}
          max={1000}
          step={1}
          value={[Math.round(frac * 1000)]}
          onValueChange={([v]) => setDrag((v / 1000) * total)}
          onValueCommit={([v]) => { seekTo(v / 1000); setDrag(null); }}
        >
          {/* Uniform-height precision groove track across all 3 looks (zero uneven rectangle blocks) */}
          <Slider.Track
            className={cn(
              'relative grow overflow-hidden transition-[height] duration-150',
              isSwiss
                ? 'h-[2px] rounded-none bg-ink/24 group-hover:h-[4px]'
                : look === 'kissa'
                  ? 'h-[3px] rounded-full bg-ink/[0.24] shadow-[inset_0_1px_1px_rgb(0_0_0/0.6)] group-hover:h-[5px]'
                  : 'h-[3px] rounded-full bg-ink/[0.24] group-hover:h-[5px]',
            )}
          >
            {/* Hover preview fill */}
            {hover && drag === null && (
              <span
                aria-hidden
                className={cn('pointer-events-none absolute inset-y-0 left-0', isSwiss ? 'bg-ink/16' : 'bg-ink/20')}
                style={{ width: `${hover.f * 100}%` }}
              />
            )}
            <Slider.Range
              className={cn(
                'absolute h-full bg-accent',
                !isSwiss && 'rounded-full shadow-[0_0_12px_var(--accent)]',
              )}
            />
          </Slider.Track>

          {/* Calibrated tactile playhead */}
          <Slider.Thumb
            aria-label="재생 위치"
            aria-valuetext={`${clock(pos)} / ${clock(total)}`}
            className={cn(
              'block outline-none transition-transform duration-150 focus-visible:ring-2 focus-visible:ring-accent',
              isSwiss
                ? 'h-4 w-[3px] rounded-[1px] bg-accent group-hover:scale-y-125'
                : look === 'kissa'
                  ? 'h-4 w-[3px] rounded-full bg-[#fff6e0] shadow-[0_0_10px_var(--accent)] group-hover:scale-y-125'
                  : 'size-3 rounded-full bg-[#fffaf0] shadow-[0_0_0_3px_color-mix(in_oklab,var(--accent)_30%,transparent),0_0_16px_var(--accent)] group-hover:scale-125',
            )}
          />
        </Slider.Root>

        {hover && drag === null && (
          <>
            <i className="pointer-events-none absolute top-1/2 h-3.5 w-px -translate-y-1/2 bg-accent/80" style={{ left: hover.x }} />
            <span className="pointer-events-none absolute -top-5 -translate-x-1/2 rounded-md border border-ink/16 bg-surface px-1.5 py-0.5 text-[11px] text-ink shadow-md" style={{ left: hover.x }}>
              {clock(hover.f * total)}
            </span>
          </>
        )}
      </div>
      <span className="text-left text-ink/58">{clock(total)}</span>
    </div>
  );
}

/* ───────── Stepped Gain Meter (SDK mode) ───────── */
const TICKS = 22;

function Volume() {
  const volume = useStore(s => s.volume);
  const muted = useStore(s => s.muted);
  const on = useStore(s => s.backend === 'sdk');
  const level = muted ? 0 : volume;
  const lit = Math.round((level / 100) * TICKS);
  const Icon = level === 0 ? VolumeX : Volume2;

  return (
    <div className="volume-control flex shrink-0 items-center gap-2" onWheel={e => { if (on) setVolume(volume + (e.deltaY < 0 ? 4 : -4)); }}>
      <Tip label={on ? '음소거' : 'Spotify를 연결하면 여기서 소리 크기를 조절합니다'} keys={on ? 'M' : undefined}>
        <button type="button" onClick={on ? toggleMute : openSetup} className={cn('grid size-9 shrink-0 place-items-center rounded-full border border-transparent transition-colors hover:border-ink/15 hover:bg-ink/[0.06]', on ? 'text-ink' : 'text-ink/38 hover:text-ink/75')}>
          <Icon className="size-[1.1rem]" />
          <span className="sr-only">{on ? '음소거' : 'Spotify 연결'}</span>
        </button>
      </Tip>

      <Slider.Root
        disabled={!on}
        min={0}
        max={100}
        step={1}
        value={[level]}
        onValueChange={([v]) => setVolume(v)}
        className={cn('relative flex h-5 w-[clamp(3.5rem,6cqw,6rem)] shrink-0 touch-none select-none items-center', !on && 'opacity-35')}
      >
        <Slider.Track className="relative h-[3px] grow rounded-full bg-ink/18">
          <Slider.Range className="absolute h-full rounded-full bg-accent" />
        </Slider.Track>
        <Slider.Thumb aria-label="소리 크기" className="block size-3 rounded-full bg-ink shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-accent" />
      </Slider.Root>
      {on && <span className="w-7 font-mono text-[11.5px] tabular-nums text-accent">{lit > 0 ? level : 0}</span>}
    </div>
  );
}

/* ───────── Clean Audio Source Pill (replaces redundant Spotify timer box in Embed mode) ───────── */
function SourceStatus({ onOpenEmbed, embedOpen }: { onOpenEmbed: () => void; embedOpen: boolean }) {
  const playing = useStore(s => s.intent);
  const isSwiss = useStore(s => s.look === 'swiss');
  return (
    <div className="flex shrink-0 items-center gap-2">
      <button
        type="button"
        onClick={openSetup}
        className={cn(
          'preview-link inline-flex h-9 items-center gap-2 border border-[var(--border-subtle)] bg-ink/[0.04] px-3 text-[12px] font-medium text-ink/78 transition-colors hover:border-[#1DB954]/55 hover:text-ink',
          isSwiss ? 'rounded-[5px]' : 'rounded-full',
        )}
      >
        <i className={cn('size-2 shrink-0 rounded-full', playing ? 'bg-[#1DB954] shadow-[0_0_8px_#1DB954]' : 'bg-ink/35')} />
        <span className="whitespace-nowrap">미리듣기</span>
      </button>
      <Tip label={embedOpen ? 'Spotify 원본 바 닫기' : 'Spotify 원본 재생 바 열기 (자동재생이 막힐 때)'} side="top">
        <button
          type="button"
          aria-pressed={embedOpen}
          onClick={onOpenEmbed}
          className={cn(
            'grid size-9 shrink-0 place-items-center border transition-colors',
            isSwiss ? 'rounded-[5px]' : 'rounded-full',
            embedOpen
              ? 'border-[#1DB954]/60 bg-[#1DB954]/15 text-[#1DB954]'
              : 'border-[var(--border-subtle)] bg-ink/[0.03] text-ink/60 hover:border-[var(--border-strong)] hover:text-ink',
          )}
        >
          <Radio className="size-4" aria-hidden />
          <span className="sr-only">Spotify 원본 바</span>
        </button>
      </Tip>
    </div>
  );
}

/* ───────── Equalizer Visibility Toggle ───────── */
function EqToggleButton({ compact }: { compact?: boolean }) {
  const eqOpen = useStore(s => s.eqOpen);
  const view = useStore(s => s.view);
  const isSwiss = useStore(s => s.look === 'swiss');
  if (view !== 'play') return null;
  return (
    <Tip label={eqOpen ? '이퀄라이저 숨기기' : '이퀄라이저 표시'} keys="E" side="top">
      <button
        type="button"
        aria-pressed={eqOpen}
        onClick={() => { toggleEq(); relayClick(); }}
        className={cn(
          'grid shrink-0 place-items-center border transition-colors',
          isSwiss ? 'rounded-[5px]' : 'rounded-full',
          compact ? 'size-9' : 'size-10',
          eqOpen
            ? 'border-accent/55 bg-accent/14 text-accent'
            : 'border-[var(--border-subtle)] bg-ink/[0.03] text-ink/65 hover:border-[var(--border-strong)] hover:text-ink',
        )}
      >
        <SlidersHorizontal className="size-4" aria-hidden />
        <span className="sr-only">이퀄라이저 표시 전환</span>
      </button>
    </Tip>
  );
}

/* ───────── Analog LP Warmth Toggle ───────── */
function WarmthButton({ compact }: { compact?: boolean }) {
  const warmth = useStore(s => s.warmth);
  const isSwiss = useStore(s => s.look === 'swiss');
  return (
    <Tip label={warmth ? '아날로그 LP 질감 켜짐 · 누르면 끕니다' : '아날로그 LP 질감 (은은한 바이닐 룸 사운드)'} side="top">
      <button
        type="button"
        aria-pressed={warmth}
        onClick={() => toggleWarmth()}
        className={cn(
          'relative grid shrink-0 place-items-center border transition-colors',
          isSwiss ? 'rounded-[5px]' : 'rounded-full',
          compact ? 'size-9' : 'size-10',
          warmth
            ? 'border-accent/60 bg-accent/15 text-accent'
            : 'border-[var(--border-subtle)] bg-ink/[0.03] text-ink/65 hover:border-[var(--border-strong)] hover:text-ink',
        )}
      >
        <Disc3 className={cn('size-4', warmth && 'animate-turn')} aria-hidden />
        <span className="sr-only">아날로그 LP 질감</span>
      </button>
    </Tip>
  );
}

/* ───────── Sanctuary Focus Mode Toggle ───────── */
function FocusButton({ compact }: { compact?: boolean }) {
  const focus = useStore(s => s.focus);
  const view = useStore(s => s.view);
  const isSwiss = useStore(s => s.look === 'swiss');
  const on = focus && view === 'play';
  const toggleFocus = () => {
    if (view !== 'play') setView('play');
    useStore.setState(st => ({ focus: !st.focus }));
  };
  return (
    <Tip label={on ? '집중 모드 끄기' : '집중 감상 모드 (턴테이블만 남기기)'} keys="Z" side="top">
      <button
        type="button"
        aria-pressed={on}
        onClick={toggleFocus}
        className={cn(
          'hidden shrink-0 place-items-center border transition-colors sm:grid',
          isSwiss ? 'rounded-[5px]' : 'rounded-full',
          compact ? 'size-9' : 'size-10',
          on
            ? 'border-accent/60 bg-accent/15 text-accent'
            : 'border-[var(--border-subtle)] bg-ink/[0.03] text-ink/65 hover:border-[var(--border-strong)] hover:text-ink',
        )}
      >
        {on ? <Minimize2 className="size-4" aria-hidden /> : <Expand className="size-4" aria-hidden />}
        <span className="sr-only">집중 감상 모드</span>
      </button>
    </Tip>
  );
}

/* ───────── Upcoming Queue Quick Popover ───────── */
function QueuePopover({ compact }: { compact?: boolean }) {
  const queue = useStore(s => s.queue);
  const i = useStore(s => s.i);
  const from = useStore(s => s.from);
  const shuffle = useStore(s => s.shuffle);
  const upNext = useStore(s => s.upNext);
  const isSwiss = useStore(s => s.look === 'swiss');
  const [open, setOpen] = useState(false);

  const upcoming = useMemo(() => {
    const n = queue.length;
    if (n < 2) return [];
    const first = nextIndex({ queue, i, shuffle, upNext });
    const out: { idx: number; label?: string }[] = [];
    if (first !== null) out.push({ idx: first, label: shuffle ? '다음 곡 · 섞어 듣기' : '다음 곡' });
    if (!shuffle) {
      for (let step = 2; step <= Math.min(7, n - 1); step++) out.push({ idx: (i + step) % n });
    } else {
      for (let step = 1; step < n && out.length < 7; step++) {
        const idx = (i + step) % n;
        if (idx !== first && idx !== i) out.push({ idx });
      }
    }
    return out;
  }, [queue, i, shuffle, upNext]);

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Tip label="재생 대기열" side="top">
        <Popover.Trigger asChild>
          <button
            type="button"
            aria-label="재생 대기열"
            className={cn(
              'grid shrink-0 place-items-center border border-[var(--border-subtle)] bg-ink/[0.03] text-ink/65 transition-colors hover:border-[var(--border-strong)] hover:text-ink data-[state=open]:border-accent/60 data-[state=open]:bg-accent/12 data-[state=open]:text-accent',
              isSwiss ? 'rounded-[5px]' : 'rounded-full',
              compact ? 'size-9' : 'size-10',
            )}
          >
            <ListOrdered className="size-4" aria-hidden />
          </button>
        </Popover.Trigger>
      </Tip>
      <Popover.Portal>
        <Popover.Content
          align="end"
          side="top"
          sideOffset={12}
          collisionPadding={12}
          className="z-[60] w-[min(22rem,calc(100vw-1.5rem))] origin-(--radix-popover-content-transform-origin) animate-pop rounded-2xl border border-ink/15 bg-surface/[0.97] p-4 shadow-[0_24px_70px_rgb(0_0_0/0.35)] outline-none"
        >
          <div className="flex items-baseline justify-between gap-2 border-b border-ink/12 pb-2.5">
            <div className="min-w-0">
              <p className="micro-label text-accent">UP NEXT QUEUE</p>
              <p className="mt-0.5 truncate text-[12px] text-ink/55">{from} · {i + 1} / {queue.length}</p>
            </div>
            {shuffle && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-medium text-accent">
                <Shuffle className="size-3" aria-hidden />섞어 듣기
              </span>
            )}
          </div>
          <div className="mt-2.5 grid max-h-72 gap-1 overflow-y-auto thin-scroll">
            {upcoming.map(({ idx, label }, pos) => {
              const tr = queue[idx];
              if (!tr) return null;
              return (
                <button
                  key={`${tr.id}-${pos}`}
                  type="button"
                  onClick={() => { show(idx, { dir: 1, play: true }); setOpen(false); }}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-ink/[0.08]',
                    pos === 0 && 'bg-accent/[0.1] ring-1 ring-inset ring-accent/30',
                  )}
                >
                  <span className="size-9 shrink-0 overflow-hidden rounded-[4px] bg-ink/10 ring-1 ring-ink/10">
                    {tr.cover && <img src={cover(tr, '4851')} alt="" className="size-full object-cover" />}
                  </span>
                  <span className="grid min-w-0 grow gap-0.5">
                    {label && <span className="text-[10.5px] font-medium text-accent">{label}</span>}
                    <span className="truncate text-[13px] font-medium text-ink">{headline(tr)}</span>
                    <span className="truncate text-[11.5px] text-ink/55"><By t={tr} /></span>
                  </span>
                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-ink/45">{tr.len}</span>
                </button>
              );
            })}
            {!upcoming.length && <p className="py-4 text-center text-[12.5px] text-ink/50">다음 대기 곡이 없습니다.</p>}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/* ───────── Recessed Hardware Transport Deck ───────── */
function Small({ on, label, keys, onClick, compact, children }: { on?: boolean; label: string; keys: string; onClick: () => void; compact?: boolean; children: ReactNode }) {
  return (
    <Tip label={label} keys={keys}>
      <motion.button
        type="button"
        whileTap={{ scale: 0.86 }}
        onClick={onClick}
        aria-pressed={on}
        className={cn('relative grid place-items-center rounded-full transition-colors hover:bg-ink/[0.08]', compact ? 'size-8 sm:size-9' : 'size-10 sm:size-11', on ? 'text-accent' : 'text-ink/62 hover:text-ink')}
      >
        {children}
        {on && <i className="absolute bottom-0.5 size-1 rounded-full bg-accent" />}
        <span className="sr-only">{label}</span>
      </motion.button>
    </Tip>
  );
}

function Transport({ compact = false }: { compact?: boolean }) {
  const playing = useStore(s => s.intent);
  const waiting = useStore(s => s.backend === 'pending');
  const shuffle = useStore(s => s.shuffle);
  const repeat = useStore(s => s.repeat);
  const look = useStore(s => s.look);
  const isSwiss = look === 'swiss';
  const Icon = playing ? Pause : Play;

  return (
    <div
      className={cn(
        'hardware-well flex items-center gap-[clamp(0.1rem,0.5vw,0.4rem)] border px-2 py-1',
        isSwiss ? 'rounded-[6px] border-[var(--border-strong)]' : look === 'kissa' ? 'rounded-full border-[#e6c278]/[0.24]' : 'rounded-full border-[var(--border-strong)]',
      )}
    >
      <Small compact={compact} on={shuffle} label="섞어 듣기" keys="S" onClick={() => setShuffle(!shuffle)}><Shuffle className={compact ? 'size-3.5' : 'size-[1.05rem]'} /></Small>
      <Small compact={compact} label="이전 곡" keys="←" onClick={prev}><SkipBack className={cn('fill-current', compact ? 'size-4' : 'size-[1.25rem]')} /></Small>
      <Tip label={playing ? '멈춤' : '재생'} keys="Space">
        <motion.button
          type="button"
          onClick={toggle}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.93 }}
          transition={{ type: 'spring', stiffness: 420, damping: 22 }}
          className={cn(
            'relative mx-1 grid place-items-center',
            isSwiss
              ? 'rounded-[5px] bg-accent text-white shadow-[0_6px_18px_-6px_rgb(217_70_18/0.55)]'
              : look === 'cinema'
                ? 'rounded-full bg-ink text-room shadow-[0_8px_28px_-8px_rgb(158_184_255/0.48)]'
                : 'rounded-full bg-accent text-room shadow-[0_8px_28px_-6px_var(--glow),inset_0_1px_0_rgb(255_255_255/0.45)]',
            compact ? 'size-10' : 'size-12 sm:size-13',
            waiting && 'opacity-50',
          )}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={playing ? 'pause' : 'play'} initial={{ scale: 0.4, opacity: 0, rotate: -30 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} exit={{ scale: 0.4, opacity: 0, rotate: 30 }} transition={{ duration: 0.14 }}>
              <Icon className={cn('fill-current', compact ? 'size-[1.1rem]' : 'size-[1.35rem]', !playing && 'translate-x-[1px]')} />
            </motion.span>
          </AnimatePresence>
          <span className="sr-only">{playing ? '멈춤' : '재생'}</span>
        </motion.button>
      </Tip>
      <Small compact={compact} label="다음 곡" keys="→" onClick={() => next()}><SkipForward className={cn('fill-current', compact ? 'size-4' : 'size-[1.25rem]')} /></Small>
      <Small compact={compact} on={repeat} label="한 곡 반복" keys="R" onClick={() => setRepeat(!repeat)}><Repeat1 className={compact ? 'size-3.5' : 'size-[1.05rem]'} /></Small>
    </div>
  );
}

/* ───────── Mobile Home Floating Hardware Mini-Player ───────── */
function MobileMiniPlayer() {
  const t = useStore(s => s.queue[s.i]);
  const playing = useStore(s => s.intent);
  const waiting = useStore(s => s.backend === 'pending');
  const dur = useStore(s => s.dur);
  const isSwiss = useStore(s => s.look === 'swiss');
  const live = useLivePos(2);
  const total = dur || seconds(t.len) * 1000;
  const pct = total ? Math.min(100, (live / total) * 100) : 0;

  return (
    <div className={cn('relative overflow-hidden border bg-surface-2', isSwiss ? 'rounded-md border-[var(--border-strong)]' : 'rounded-xl border-[var(--border-subtle)]')}>
      <span aria-hidden className="absolute inset-x-0 top-0 h-[2px] bg-ink/10">
        <i className="block h-full bg-accent transition-[width] duration-300 ease-linear" style={{ width: `${pct}%` }} />
      </span>
      <div className="flex items-center gap-2.5 p-2 pl-2.5">
        <button
          type="button"
          onClick={() => setView('play')}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-xl py-0.5 text-left outline-none active:opacity-80"
        >
          <span className="relative size-11 shrink-0 overflow-hidden rounded-full bg-[#111] shadow-[0_4px_14px_rgb(0_0_0/0.35)] ring-1 ring-ink/15">
            {t.cover && <img src={cover(t, '4851')} alt="" className={cn('size-full object-cover', playing && 'animate-turn')} />}
            <i className="absolute inset-[41%] rounded-full bg-[#0a0908] ring-1 ring-ink/25" />
          </span>
          <span className="grid min-w-0 gap-0.5">
            <span className={cn('truncate text-[14px] font-semibold leading-snug', isSwiss ? 'text-ink' : 'text-accent')}>{headline(t)}</span>
            <span className="truncate text-[12px] leading-snug text-ink/62"><By t={t} /></span>
          </span>
        </button>
        <div className="flex shrink-0 items-center gap-0.5">
          <Heart t={t} className="size-9" />
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            onClick={toggle}
            aria-label={playing ? '멈춤' : '재생'}
            className={cn('grid size-10 place-items-center bg-accent shadow-md', isSwiss ? 'rounded-[5px] text-white' : 'rounded-full text-room', waiting && 'opacity-50')}
          >
            {playing ? <Pause className="size-4 fill-current" /> : <Play className="size-4 translate-x-px fill-current" />}
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.88 }}
            onClick={() => next()}
            aria-label="다음 곡"
            className="grid size-9 place-items-center rounded-full text-ink/75 active:bg-ink/10"
          >
            <SkipForward className="size-[1.1rem] fill-current" />
          </motion.button>
        </div>
      </div>
    </div>
  );
}

/* ───────── Unified-Height Compact Stage Readout ───────── */
function Readout() {
  const t = useStore(s => s.queue[s.i]);
  const i = useStore(s => s.i);
  const n = useStore(s => s.queue.length);
  const from = useStore(s => s.from);
  const isSwiss = useStore(s => s.look === 'swiss');

  return (
    <div className="flex min-w-0 grow items-center gap-3">
      <span className={cn('relative size-[42px] shrink-0 overflow-hidden bg-ink/10 ring-1 ring-[var(--border-subtle)]', isSwiss ? 'rounded-[3px]' : 'rounded-[6px]')}>
        {t.cover && <img alt="" src={cover(t, '4851')} className="size-full object-cover" />}
      </span>
      <div className="grid min-w-0 grow gap-0.5 leading-snug">
        <span className="min-w-0 truncate text-[13px] font-semibold text-ink">{albumName(t)}</span>
        <div className="flex min-w-0 items-baseline gap-1.5 text-[11.5px] text-[var(--muted)]">
          <span className="shrink-0 font-mono text-[11px] tabular-nums">{i + 1} / {n}</span>
          <span className="text-ink/25">·</span>
          <span className="min-w-0 truncate">{from}</span>
          <span className="text-ink/25">·</span>
          <a
            href={`https://open.spotify.com/track/${t.id}`}
            target="_blank"
            rel="noopener"
            aria-label="Spotify에서 열기"
            className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap text-[11px] text-[var(--muted)] transition-colors hover:text-accent"
          >
            <span>Spotify</span><ArrowUpRight className="size-3" aria-hidden />
          </a>
        </div>
      </div>
    </div>
  );
}

export function Deck() {
  const embedOn = useStore(s => s.backend === 'embed');
  const view = useStore(s => s.view);
  const focus = useStore(s => s.focus);
  const playing = useStore(s => s.intent);
  const t = useStore(s => s.queue[s.i]);
  const i = useStore(s => s.i);
  const n = useStore(s => s.queue.length);
  const from = useStore(s => s.from);
  const phone = usePhone();
  const [embedOpen, setEmbedOpen] = useState(false);
  const miniPhone = phone && view === 'home';
  const immersed = focus && view === 'play';

  /* Silent, viewport-resident EmbedDock keeps Spotify IFrame API audio alive without rendering any duplicate bottom-left timer!
     Only floats visibly as a compact popover drawer if the user explicitly clicks the Spotify Source icon. */
  const embedHost = embedOn ? (
    <div
      className={cn(
        'fixed z-40 transition-all duration-200',
        embedOpen && !immersed
          ? 'bottom-24 left-4 w-[min(22rem,calc(100vw-2rem))] opacity-100 pointer-events-auto shadow-2xl'
          : 'bottom-0 left-0 w-[300px] opacity-0 pointer-events-none -z-10',
      )}
    >
      <EmbedDock />
    </div>
  ) : null;

  /* Focus Sanctuary Mode: floating minimal hardware pill */
  if (immersed && !phone) {
    return (
      <>
        <footer className="pointer-events-auto flex flex-col items-center gap-2 px-6 pb-6 pt-1">
          <div className="flex items-center gap-3">
            <Heart t={t} tip className="size-10 border border-ink/18 bg-surface/92 hover:border-ink/45" />
            <Transport />
            <WarmthButton />
            <FocusButton />
          </div>

        </footer>
        {embedHost}
      </>
    );
  }

  if (phone) {
    return (
      <>
        <footer
          className={cn(
            'pointer-events-auto pb-[max(0.75rem,env(safe-area-inset-bottom))]',
            miniPhone
              ? 'px-3 pt-1'
              : 'border-t border-ink/[0.12] bg-surface/[0.97] px-4 pt-1.5',
          )}
        >
          {miniPhone ? (
            <MobileMiniPlayer />
          ) : (
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1.5">
              <Seek />
              <div className="flex min-w-0 items-center justify-between gap-1.5">
                <Heart t={t} className="size-9 shrink-0 border border-ink/18" />
                <p className="min-w-0 flex-1 truncate text-center text-[11.5px] tabular-nums text-ink/58">
                  {i + 1} / {n}
                  <span className="mx-1.5 text-ink/25">·</span>
                  {from}
                  <span className="mx-1.5 text-ink/25">·</span>
                  {albumName(t)}
                </p>
                <div className="flex shrink-0 items-center gap-1">
                  {embedOn && (
                    <button
                      type="button"
                      aria-label="Spotify 원본 바"
                      aria-pressed={embedOpen}
                      onClick={() => setEmbedOpen(v => !v)}
                      className={cn(
                        'grid size-9 shrink-0 place-items-center rounded-full border transition-colors',
                        embedOpen ? 'border-[#1DB954]/60 bg-[#1DB954]/15 text-[#1DB954]' : 'border-ink/18 text-ink/65',
                      )}
                    >
                      <Radio className="size-4" aria-hidden />
                    </button>
                  )}
                  <WarmthButton compact />
                  <QueuePopover compact />
                  <a
                    href={`https://open.spotify.com/track/${t.id}`}
                    target="_blank"
                    rel="noopener"
                    aria-label="Spotify에서 열기"
                    className="grid size-9 shrink-0 place-items-center rounded-full border border-ink/18 text-ink/70 transition-colors active:bg-ink/10"
                  >
                    <ArrowUpRight className="size-4" aria-hidden />
                  </a>
                </div>
              </div>
              <div className="flex justify-center py-0.5"><Transport /></div>
            </div>
          )}
          {!immersed && <MainNav mobile/>}
        </footer>
        {embedHost}
      </>
    );
  }

  return <>
    <footer className="listening-bar pointer-events-auto @container">
      <div className="flex min-w-0 items-center gap-2.5">
        {view === 'play' ? <Readout/> : (
          <button
            type="button"
            onClick={() => setView('play')}
            className="group flex min-w-0 items-center gap-3 rounded-lg pr-2 text-left transition-colors hover:bg-ink/[0.04]"
          >
            <span className="relative size-[46px] shrink-0 overflow-hidden rounded-[6px] bg-ink/10 ring-1 ring-[var(--border-subtle)]">
              {t.cover && <img alt="" src={cover(t,'4851')} className="size-full object-cover"/>}
              {playing && (
                <span aria-hidden className="absolute bottom-1 right-1 flex h-3 items-end gap-[1.5px] rounded-sm bg-black/65 px-1 py-0.5">
                  {[0, 0.3, 0.15].map(d => <i key={d} className="h-full w-[1.5px] origin-bottom animate-eq rounded-full bg-accent" style={{ animationDelay: `-${d}s` }} />)}
                </span>
              )}
              <span className="absolute inset-0 grid place-items-center bg-black/48 text-white opacity-0 transition-opacity group-hover:opacity-100">
                <Expand className="size-4" aria-hidden />
              </span>
            </span>
            <span className="min-w-0">
              <b className="block truncate text-[13.5px] font-semibold text-ink group-hover:text-accent transition-colors">{headline(t)}</b>
              <span className="block truncate text-[12px] text-[var(--muted)]"><By t={t}/></span>
            </span>
          </button>
        )}
        <Heart t={t} className="bar-heart size-9 shrink-0"/>
      </div>
      <div className="player-core"><Transport compact/><Seek/></div>
      <div className="flex min-w-0 items-center justify-end gap-1.5">
        {embedOn ? <SourceStatus embedOpen={embedOpen} onOpenEmbed={() => setEmbedOpen(v => !v)}/> : <Volume/>}
        {view==='play' && <><EqToggleButton compact/><WarmthButton compact/></>}
        <QueuePopover compact/><FocusButton compact/>
      </div>
    </footer>
    {embedHost}
  </>;

}
