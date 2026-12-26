import { Discovery } from './Discovery';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, ChevronLeft, ChevronRight, Dices, HardDrive, LoaderCircle, Maximize2, Pause, Play, RefreshCw, Search, Shuffle, X } from 'lucide-react';
import { KEY, saved, useStore, cn, type Track } from '../store';
import { albumName, cover, headline, next, nextIndex, pad, play, setView, subline, toggle } from '../player';
import { dealt, search, shelves as accountShelves, shuffled, spread, today, type Shelf } from '../catalogue';
import { CLASSICAL_SUBS, type ClassicalSub } from '../discovery';
import { reportStage } from '../bridge';
import { By, Heart } from './ui';

let daily: { day: number; list: Track[] } | null = null;
let fromAccount: Promise<Shelf[]> | null = null;

type TasteCategory = { id: string; label: string; desc: string };
type TasteTrack = Track & { note?: string; category?: string; sub?: ClassicalSub };
type TasteData = {
  profile?: { totalHours: number; totalPlays: number; uniqueTracks: number; peakHourKst: number; topArtists: { name: string; hours: number; plays: number }[] };
  categories?: TasteCategory[];
  discover: TasteTrack[];
  forgotten: TasteTrack[];
  hallOfFame: { id: string; plays: number; minutes: number; skip_rate: number; badge: string }[];
};
let tastePromise: Promise<TasteData | null> | null = null;
function mergeTaste(local: TasteData | null, remote: TasteData | null): TasteData | null {
  if (!local) return remote;
  if (!remote) return local;
  const byId = new Map<string, TasteTrack>();
  for (const t of local.discover ?? []) byId.set(t.id, t);
  for (const t of remote.discover ?? []) byId.set(t.id, { ...(byId.get(t.id) ?? {}), ...t });
  return {
    ...remote,
    ...local,
    categories: remote.categories?.length ? remote.categories : local.categories,
    discover: [...byId.values()],
  };
}
function loadTaste() {
  const local = saved<TasteData | null>(KEY.personalTaste, null);
  return (tastePromise ??= fetch('./data/taste.json', { cache: 'no-cache' })
    .then(r => (r.ok ? r.json() : null))
    .catch(() => null)
    .then(remote => mergeTaste(local && Array.isArray(local.discover) ? local : null, remote)));
}

const openSetup = () => useStore.setState({ setupOpen: true });

function useOnPlatter(t: Track) {
  const current = useStore(s => s.queue[s.i]?.id === t.id);
  const playing = useStore(s => s.queue[s.i]?.id === t.id && s.intent);
  return { current, playing };
}

function MiniBars() {
  return (
    <span className="flex h-3 items-end gap-[2px]" aria-hidden>
      {[0, 0.3, 0.15].map(d => <i key={d} className="h-full w-[2px] origin-bottom animate-eq rounded-full bg-accent" style={{ animationDelay: `-${d}s` }} />)}
    </span>
  );
}

/** A grooved vinyl pressing that slides smoothly out from behind its card sleeve. */
function Disc({ t, out, turning, className }: { t: Track; out: boolean; turning: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'absolute inset-y-[3%] right-0 aspect-square rounded-full bg-[repeating-radial-gradient(circle,#0b0b0b_0_1.5px,#1a1918_1.5px_3px)] shadow-[0_10px_24px_-8px_rgb(0_0_0/0.85)] transition-[translate] duration-500 ease-soft',
        out ? 'translate-x-[26%]' : 'translate-x-0 group-hover:translate-x-[20%] group-focus-within:translate-x-[20%]',
        className,
      )}
    >
      <i className="absolute inset-0 rounded-full bg-[conic-gradient(from_25deg,transparent_0_7%,rgb(255_255_255/0.18)_12%,transparent_18%_50%,rgb(255_255_255/0.11)_61%,transparent_67%)]" />
      {t.cover && <img src={cover(t, '4851')} alt="" className={cn('absolute inset-[32%] size-[36%] rounded-full object-cover ring-1 ring-black/60', turning && 'animate-turn')} />}
      <i className="absolute inset-[48.5%] rounded-full bg-[#0b0b0b]" />
    </span>
  );
}

/* ───────── Record-store vinyl pressing card ───────── */
function Card({ t, queue, from, offer, badge }: { t: Track & { note?: string }; queue: Track[]; from: string; offer: boolean; badge?: string }) {
  const { current, playing } = useOnPlatter(t);
  const liked = useStore(s => s.ids.has(t.id));
  const isSwiss = useStore(s => s.look === 'swiss');
  const sub = subline(t);

  return (
    <div className="group relative w-[8.6rem] shrink-0 snap-start transition-transform duration-300 ease-soft hover:-translate-y-1 sm:w-[10.25rem]">
      <button
        type="button"
        onClick={() => (current ? toggle() : play(queue, queue.indexOf(t), from))}
        className={cn(
          'block w-full text-left outline-none focus-visible:ring-1 focus-visible:ring-accent/70 focus-visible:ring-offset-4 focus-visible:ring-offset-room',
          isSwiss ? 'rounded-[2px]' : 'rounded-[6px]',
        )}
      >
        <span className="relative block aspect-square">
          <Disc t={t} out={current} turning={playing} />
          <span
            className={cn(
              'relative block size-full overflow-hidden bg-ink/10 ring-1 transition-all duration-300',
              isSwiss
                ? 'rounded-[2px] shadow-[0_12px_24px_-14px_rgb(21_20_18/0.3)]'
                : 'rounded-[6px] shadow-[0_18px_36px_-16px_rgb(0_0_0/0.68)]',
              current ? 'ring-accent/75' : isSwiss ? 'ring-ink/[0.12] group-hover:ring-ink/45' : 'ring-white/[0.08] group-hover:ring-ink/35',
            )}
          >
            {t.cover && <img src={cover(t, '1e02')} alt="" loading="lazy" decoding="async" className="size-full object-cover transition-transform duration-500 ease-soft group-hover:scale-[1.035]" />}
            <span className={cn('absolute inset-0 grid place-items-center bg-black/42 transition-opacity duration-200', current ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100')}>
              <span className={cn('grid size-11 place-items-center shadow-lg', isSwiss ? 'rounded-[4px]' : 'rounded-full', current ? (isSwiss ? 'bg-accent text-white' : 'bg-accent text-room') : 'bg-white text-black')}>
                {playing ? <Pause className="size-[1.1rem] fill-current" /> : <Play className="size-[1.1rem] translate-x-px fill-current" />}
              </span>
            </span>
          </span>
        </span>
        <span className={cn('mt-2.5 block truncate text-[14px] font-semibold leading-snug text-ink', current && 'text-accent')}>
          {headline(t)}
          {sub && !t.alt && <span className={cn('ml-1.5 text-[12px] font-normal', current ? 'text-accent/65' : 'text-[var(--faint)]')}>{sub}</span>}
        </span>
        <span className="mt-0.5 flex items-baseline justify-between gap-2 text-[12px] leading-snug text-[var(--muted)]">
          <span className="min-w-0 truncate"><By t={t} /></span>
          <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-[var(--faint)]">{t.len}</span>
        </span>
        {badge && (
          <span
            className={cn(
              'mt-1.5 inline-flex max-w-full truncate border border-accent/35 bg-accent/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-accent',
              isSwiss ? 'rounded-[3px]' : 'rounded-full',
            )}
          >
            {badge}
          </span>
        )}
        {!badge && t.note && <span className="mt-1 block truncate text-[10.5px] leading-snug text-accent/80">{t.note}</span>}
        <span className="sr-only">{current ? (playing ? ' · 멈추기' : ' · 재생') : ' · 턴테이블에 올리기'}</span>
      </button>
      <Heart
        t={t}
        className={cn(
          'absolute left-1.5 top-1.5 size-8 bg-black/68 text-white ring-1 ring-white/15 transition-[opacity,background-color] duration-200 hover:bg-black/85 focus-visible:opacity-100 group-hover:opacity-100 [&_svg]:size-[0.9rem]',
          !offer ? 'opacity-0 max-[640px]:opacity-80' : liked ? 'opacity-100 text-accent' : 'opacity-85',
        )}
      />
    </div>
  );
}

/* ───────── Clean Korean Section Header ───────── */
function Head({ title, count, note, children }: { title: string; count: number; note?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-3.5 border-t border-[var(--border-subtle)] pt-4 sm:mb-4 sm:pt-5">
      <div className="flex items-end justify-between gap-4 sm:gap-6">
        <div className="min-w-0">
          <h2 className="font-sans text-[1.2rem] font-bold leading-tight tracking-[-0.025em] text-ink sm:text-[1.35rem]">
            {title}
            <span className="ml-2 font-mono text-[11.5px] font-medium tabular-nums text-[var(--faint)]">{count}곡</span>
          </h2>
          {note && <p className="mt-1 text-[12.5px] leading-snug text-[var(--muted)] sm:text-[13px]">{note}</p>}
        </div>
        {children}
      </div>
    </div>
  );
}

function Row({ shelf, badges }: { shelf: Shelf; badges?: Record<string, string> }) {
  const rail = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ left: false, right: false });
  const measure = () => {
    const el = rail.current;
    if (el) setMore({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  };
  useEffect(() => {
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(rail.current!);
    return () => ro.disconnect();
  }, [shelf.tracks.length]);
  const go = (dir: 1 | -1) => rail.current?.scrollBy({ left: dir * rail.current.clientWidth * 0.82, behavior: 'smooth' });
  const arrow = 'grid size-8 place-items-center rounded-full border border-[var(--border-subtle)] bg-ink/[0.03] text-[var(--muted)] transition-colors enabled:hover:border-accent/55 enabled:hover:text-accent disabled:opacity-25';

  return (
    <section aria-label={shelf.title}>
      <Head title={shelf.title} count={shelf.tracks.length} note={shelf.note}>
        <div className="flex shrink-0 gap-1.5">
          <button type="button" aria-label="앞쪽 곡" disabled={!more.left} onClick={() => go(-1)} className={arrow}><ChevronLeft className="size-4" /></button>
          <button type="button" aria-label="뒤쪽 곡" disabled={!more.right} onClick={() => go(1)} className={arrow}><ChevronRight className="size-4" /></button>
        </div>
      </Head>
      <div
        ref={rail}
        onScroll={measure}
        className="-mx-3 flex snap-x scroll-px-3 gap-6 overflow-x-auto px-3 pb-2 pt-1 [scrollbar-width:none] sm:gap-8 [&::-webkit-scrollbar]:hidden"
        style={more.right ? { maskImage: 'linear-gradient(to right, black calc(100% - 4rem), transparent)' } : undefined}
      >
        {shelf.tracks.map(t => (
          <Card
            key={t.id}
            t={t as TasteTrack}
            queue={shelf.queue ?? shelf.tracks}
            from={shelf.title}
            offer={shelf.key !== 'again' && shelf.key !== 'hall'}
            badge={badges?.[t.id]}
          />
        ))}
        <i className="w-6 shrink-0" />
      </div>
    </section>
  );
}

/* ───────── 3D Vinyl Crate Cover Flow ───────── */
function CrateFlow({ list, pickIdx, onSelect }: { list: Track[]; pickIdx: number; onSelect: (i: number) => void }) {
  const look = useStore(s => s.look);
  const isSwiss = look === 'swiss';
  const t = list[pickIdx] ?? list[0];
  const { current, playing } = useOnPlatter(t);
  const sub = subline(t);
  const n = list.length;

  const step = (dir: -1 | 1) => onSelect((pickIdx + dir + n) % n);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) swipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start || !e.changedTouches.length) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) step(dx < 0 ? 1 : -1);
  };

  const slots = [-2, -1, 0, 1, 2].map(offset => {
    const idx = (pickIdx + offset + n) % n;
    return { offset, idx, track: list[idx] };
  });

  // Asymmetric horizontal offsets leave room on the right for the center sleeve's peeking vinyl disc.
  const txFor = (offset: number) => {
    if (offset === -2) return -232;
    if (offset === -1) return -128;
    if (offset === 1) return 158;
    if (offset === 2) return 256;
    return 0;
  };

  return (
    <section
      aria-label="오늘의 바이닐 크레이트"
      className={cn(
        'relative overflow-hidden border p-4 transition-colors sm:p-6',
        isSwiss
          ? 'rounded-[6px] border-[var(--border-strong)] bg-surface-2 shadow-[0_14px_36px_-26px_rgb(21_20_18/0.22)]'
          : look === 'kissa'
            ? 'rounded-[18px] border-[var(--border-subtle)] bg-[linear-gradient(145deg,rgb(32_23_17/0.94),rgb(14_10_8/0.97))] shadow-[0_24px_70px_-32px_rgb(0_0_0/0.9)]'
            : 'rounded-[18px] border-[var(--border-subtle)] bg-[linear-gradient(145deg,rgb(16_22_38/0.92),rgb(6_8_16/0.96))] shadow-[0_24px_70px_-32px_rgb(0_0_0/0.9)]',
      )}
    >
      {!isSwiss && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{ background: 'radial-gradient(60% 55% at 50% 8%, color-mix(in oklab, var(--ui-accent) 13%, transparent), transparent 70%)' }}
        />
      )}

      {/* Top Korean Control Strip */}
      <div className="relative mb-4 flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
        <div className="flex items-center gap-2.5 text-[12.5px] font-semibold text-ink/85">
          <span className="size-1.5 rounded-full bg-accent" aria-hidden />
          <span>오늘의 바이닐 크레이트</span>
          <span className="font-mono text-[11px] font-medium tabular-nums text-[var(--faint)]">
            {String(pickIdx + 1).padStart(2, '0')} / {String(n).padStart(2, '0')}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {playing && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/14 px-2.5 py-0.5 text-[10.5px] font-semibold text-accent">
              <MiniBars />재생 중
            </span>
          )}
          <button
            type="button"
            aria-label="이전 LP"
            onClick={() => step(-1)}
            className={cn(
              'grid size-7 place-items-center border border-[var(--border-subtle)] bg-ink/[0.04] text-[var(--muted)] transition-colors hover:border-accent/55 hover:text-accent',
              isSwiss ? 'rounded-[4px]' : 'rounded-full',
            )}
          >
            <ChevronLeft className="size-3.5" />
          </button>
          <button
            type="button"
            aria-label="다음 LP"
            onClick={() => step(1)}
            className={cn(
              'grid size-7 place-items-center border border-[var(--border-subtle)] bg-ink/[0.04] text-[var(--muted)] transition-colors hover:border-accent/55 hover:text-accent',
              isSwiss ? 'rounded-[4px]' : 'rounded-full',
            )}
          >
            <ChevronRight className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onSelect((pickIdx + 1 + Math.floor(Math.random() * Math.max(1, n - 1))) % n)}
            title="랜덤 LP 뽑기"
            className={cn(
              'inline-flex h-7 items-center gap-1 border border-[var(--border-subtle)] bg-ink/[0.04] px-2.5 text-[11px] font-medium text-[var(--muted)] transition-colors hover:border-accent/55 hover:text-accent',
              isSwiss ? 'rounded-[4px]' : 'rounded-full',
            )}
          >
            <RefreshCw className="size-3" aria-hidden />
            <span className="hidden sm:inline">랜덤 뽑기</span>
          </button>
        </div>
      </div>

      {/* Interactive 3D Perspective Record-Shop Crate Stage */}
      <div
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        className="relative mx-auto flex h-[12.25rem] items-center justify-center overflow-hidden [--cf-unit:0.78] sm:h-[15rem] sm:[--cf-unit:0.92] xl:[--cf-unit:1]"
        style={{ perspective: '1050px' }}
      >
        {slots.map(({ offset, idx, track }) => {
          const isCenter = offset === 0;
          const abs = Math.abs(offset);
          const tx = txFor(offset);
          const rotY = offset * -34;
          const scale = isCenter ? 1 : abs === 1 ? 0.8 : 0.62;
          const opacity = isCenter ? 1 : abs === 1 ? 0.72 : 0.34;
          return (
            <button
              key={`${track.id}-${offset}`}
              type="button"
              onClick={() => {
                if (isCenter) {
                  if (!current) play(list, pickIdx, '오늘 다시 들을 곡');
                  else if (!playing) toggle();
                  setView('play');
                } else {
                  onSelect(idx);
                }
              }}
              aria-label={isCenter ? `${headline(track)} 턴테이블에 올리기` : `${headline(track)} 선택`}
              className={cn(
                'group absolute size-[9.5rem] outline-none transition-all duration-500 ease-soft sm:size-[11.75rem]',
                isSwiss ? 'rounded-[2px]' : 'rounded-[6px]',
                abs === 2 && 'max-[640px]:hidden',
              )}
              style={{
                transform: `translateX(calc(${tx}px * var(--cf-unit, 1))) scale(${scale}) rotateY(${rotY}deg)`,
                zIndex: 10 - abs,
                opacity,
                transformStyle: 'preserve-3d',
              }}
            >
              {isCenter && (
                <Disc t={track} out turning={playing} className="translate-x-[28%]" />
              )}
              <span
                className={cn(
                  'relative block size-full overflow-hidden bg-ink/10 shadow-[0_24px_50px_-18px_rgb(0_0_0/0.75)] ring-1 transition-all',
                  isSwiss ? 'rounded-[2px]' : 'rounded-[6px]',
                  isCenter ? 'ring-black/25' : 'ring-black/20 hover:ring-ink/40',
                )}
              >
                {track.cover && <img src={cover(track, 'b273')} alt={`${track.album} 앨범 커버`} className="size-full object-cover" />}
                {isCenter && (
                  <span className="absolute inset-0 grid place-items-center bg-black/28 opacity-0 transition-opacity group-hover:opacity-100">
                    <span className={cn('grid size-12 place-items-center shadow-lg', isSwiss ? 'rounded-[5px] bg-accent text-white' : 'rounded-full bg-accent text-room')}>
                      <Play className="size-5 translate-x-px fill-current" />
                    </span>
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {/* Selected Sleeve Editorial Liner Bar */}
      <div className="relative mt-4 grid grid-cols-1 items-center gap-3 border-t border-[var(--border-subtle)] pt-4 @[34rem]:grid-cols-[minmax(0,1fr)_auto]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.2, 0.75, 0.2, 1] }}
            className="min-w-0 text-center @[34rem]:text-left"
          >
            <p className="truncate text-[12px] text-[var(--muted)]">
              {albumName(t)} <span className="mx-1.5 text-ink/25">·</span>
              <span className="font-mono text-[11px] tabular-nums text-accent">{t.len}</span>
            </p>
            <h2 className="type-display mt-1 truncate text-[clamp(1.55rem,3.1cqw,2.35rem)] leading-[1.08] text-ink">{headline(t)}</h2>
            <p className="mt-1 truncate text-[13.5px] font-medium text-ink/78">
              <By t={t} />
              {sub && <span className="ml-2 text-[12px] font-normal text-[var(--faint)]">{sub}</span>}
            </p>
          </motion.div>
        </AnimatePresence>

        <div className="flex shrink-0 items-center justify-center gap-2 @[34rem]:justify-end">
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => { if (!current) play(list, pickIdx, '오늘 다시 들을 곡'); else if (!playing) toggle(); setView('play'); }}
            className={cn(
              'flex h-10 items-center gap-2 bg-accent pl-4 pr-5 text-[13.5px] font-semibold shadow-lg transition-[filter] hover:brightness-105 sm:h-11',
              isSwiss ? 'rounded-[5px] text-white' : 'rounded-full text-room',
            )}
          >
            <Play className="size-4 fill-current" aria-hidden />턴테이블에 올리기
          </motion.button>
          <Heart t={t} tip className={cn('size-10 border border-[var(--border-subtle)] bg-ink/[0.04] hover:border-[var(--border-strong)] sm:size-11', isSwiss && 'rounded-[5px]')} />
        </div>
      </div>
    </section>
  );
}

/* ───────── Shared Korean Top Artists Helper ───────── */
function useTopArtists(tracks: Track[], limit = 6) {
  return useMemo(() => {
    const map = new Map<string, Track[]>();
    for (const t of tracks) {
      const key = t.group === 'keys' ? '피아노 살롱' : (t.artists[0] || '');
      if (!key) continue;
      const arr = map.get(key) ?? [];
      arr.push(t);
      map.set(key, arr);
    }
    return [...map.entries()]
      .filter(([, arr]) => arr.length >= 4)
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, limit);
  }, [tracks, limit]);
}

/* ───────── Curated Artist Crate Lenses ───────── */
function CrateLenses({ tracks }: { tracks: Track[] }) {
  const [selected, setSelected] = useState<string | null>(null);
  const isSwiss = useStore(s => s.look === 'swiss');
  const artists = useTopArtists(tracks, 6);

  const activeCrate = useMemo(() => artists.find(([name]) => name === selected) ?? null, [artists, selected]);
  if (!artists.length) return null;

  return (
    <section aria-label="아티스트별 모아듣기">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-[12px] font-semibold text-[var(--muted)]">아티스트별 모아듣기</span>
        {artists.map(([name, list]) => {
          const on = selected === name;
          return (
            <button
              key={name}
              type="button"
              onClick={() => setSelected(on ? null : name)}
              className={cn(
                'inline-flex items-center gap-1.5 border px-2.5 py-1 text-[12px] font-medium transition-colors',
                isSwiss ? 'rounded-[4px]' : 'rounded-full',
                on
                  ? 'border-accent/65 bg-accent/14 text-accent'
                  : 'border-[var(--border-subtle)] bg-ink/[0.03] text-ink/76 hover:border-[var(--border-strong)] hover:text-ink',
              )}
            >
              <span>{name}</span>
              <span className={cn('font-mono text-[10.5px] tabular-nums', on ? 'text-accent/85' : 'text-[var(--faint)]')}>{list.length}</span>
            </button>
          );
        })}
      </div>

      {activeCrate && (
        <div className={cn('mt-4 border border-[var(--border-subtle)] bg-surface p-4', isSwiss ? 'rounded-[6px]' : 'rounded-2xl')}>
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11.5px] font-medium text-accent">{activeCrate[1].length}곡</p>
              <h3 className="type-display mt-0.5 text-[1.25rem] text-ink">{activeCrate[0]}</h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => { play(activeCrate[1], 0, `${activeCrate[0]} 모아듣기`); setView('play'); }}
                className={cn('flex h-8 items-center gap-1.5 bg-accent px-3.5 text-[12px] font-semibold', isSwiss ? 'rounded-[5px] text-white' : 'rounded-full text-room')}
              >
                <Play className="size-3 fill-current" aria-hidden />전체 재생
              </button>
              <button
                type="button"
                aria-label="아티스트 목록 닫기"
                onClick={() => setSelected(null)}
                className="grid size-8 place-items-center rounded-full border border-[var(--border-subtle)] text-[var(--muted)] hover:text-ink"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>
          <div className="-mx-2 flex snap-x gap-5 overflow-x-auto px-2 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {activeCrate[1].slice(0, 12).map(t => (
              <Card key={t.id} t={t} queue={activeCrate[1]} from={`${activeCrate[0]} 모아듣기`} offer={false} />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

/* ───────── Catalogue Search ───────── */
function Hit({ list, k }: { list: Track[]; k: number }) {
  const t = list[k];
  const { current, playing } = useOnPlatter(t);
  const isSwiss = useStore(s => s.look === 'swiss');
  return (
    <div className="group relative border-b border-[var(--border-subtle)] last:border-b-0 @[58rem]:[&:nth-last-child(2):nth-child(odd)]:border-b-0">
      <button
        type="button"
        onClick={() => (current ? toggle() : play(list, k, '검색 결과'))}
        className={cn(
          'grid w-full grid-cols-[1.6rem_2.75rem_minmax(0,1fr)_auto] items-center gap-3 py-2.5 pl-2.5 pr-14 text-left outline-none transition-colors focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent/70',
          isSwiss ? 'rounded-[4px]' : 'rounded-xl',
          current ? 'bg-accent/[0.12]' : 'hover:bg-ink/[0.055]',
        )}
      >
        <span className={cn('grid place-items-center font-mono text-[10.5px] tabular-nums', current ? 'text-accent font-semibold' : 'text-[var(--faint)]')}>
          {playing ? <MiniBars /> : String(k + 1).padStart(2, '0')}
        </span>
        <span className={cn('relative size-11 overflow-hidden bg-ink/10 ring-1 ring-[var(--border-subtle)]', isSwiss ? 'rounded-[2px]' : 'rounded-[5px]')}>
          {t.cover && <img src={cover(t, '4851')} alt="" loading="lazy" decoding="async" className="size-full object-cover" />}
          <span className={cn('absolute inset-0 grid place-items-center bg-black/50 text-white transition-opacity', current ? 'opacity-100' : 'opacity-0 group-hover:opacity-100')}>
            {playing ? <Pause className="size-3.5 fill-current" /> : <Play className="size-3.5 translate-x-px fill-current" />}
          </span>
        </span>
        <span className="grid min-w-0 gap-0.5">
          <span className={cn('truncate text-[14px] font-medium leading-snug text-ink', current && 'text-accent font-semibold')}>
            {headline(t)}
            {subline(t) && <span className={cn('ml-2 text-[12px] font-normal', current ? 'text-accent/65' : 'text-[var(--faint)]')}>{subline(t)}</span>}
          </span>
          <span className="truncate text-[12px] leading-snug text-[var(--muted)]"><By t={t} /><span className="mx-1.5 text-ink/25">·</span>{albumName(t)}</span>
        </span>
        <span className="font-mono text-[11px] tabular-nums text-[var(--faint)]">{t.len}</span>
      </button>
      <Heart t={t} tip className="absolute right-2 top-1/2 size-9 -translate-y-1/2" />
    </div>
  );
}

const GENRE_STOCK: Record<string, string> = {
  ballad: '#7c4630',
  classical: '#5e4934',
  score: '#2a4c62',
  indie: '#603152',
  rap_rock: '#612d2d',
  jpop: '#3a4178',
  jazz: '#224f47',
};

function Finder({ taste }: { taste: TasteData | null }) {
  const library = useStore(s => s.tracks);
  const local = useMemo(
    () => [...new Map([...library, ...(taste?.discover ?? []), ...(taste?.forgotten ?? [])].map(t => [t.id, t])).values()],
    [library, taste],
  );
  const linked = useStore(s => s.linked);
  const isSwiss = useStore(s => s.look === 'swiss');
  const topArtists = useTopArtists(library, 5);
  const [q, setQ] = useState('');
  const [genre, setGenre] = useState<string | null>(null);
  const [genreSub, setGenreSub] = useState<ClassicalSub | 'all'>('all');
  const [hits, setHits] = useState<Track[] | null>(null);
  const [state, setState] = useState({ busy: false, more: false, error: '' });
  const turn = useRef(0);

  // Localized Korean quick suggestion chips derived directly from the user's library top artists
  const quickChips = useMemo(() => {
    const names = topArtists.map(([name]) => name).filter(name => name !== '피아노 살롱');
    const defaults = ['피아노', '베토벤', '쇼팽', 'NF', '박효신', 'ZUTOMAYO'];
    for (const d of defaults) {
      if (names.length >= 6) break;
      if (!names.includes(d)) names.push(d);
    }
    return names.slice(0, 6);
  }, [topArtists]);

  const genreCards = useMemo(() => {
    const cats = taste?.categories ?? [];
    const pool = taste?.discover ?? [];
    return cats.map(c => {
      const tracks = pool.filter(t => t.category === c.id);
      const seenCovers = new Set<string>();
      const covers: TasteTrack[] = [];
      for (const tr of tracks) {
        if (!tr.cover || seenCovers.has(tr.cover)) continue;
        seenCovers.add(tr.cover);
        covers.push(tr);
        if (covers.length === 3) break;
      }
      return { ...c, tracks, covers };
    });
  }, [taste]);

  const activeGenre = useMemo(() => genreCards.find(c => c.id === genre) ?? null, [genreCards, genre]);
  const activeGenreTracks = useMemo(() => {
    if (!activeGenre) return [];
    if (activeGenre.id === 'classical') {
      const list = genreSub === 'all' ? activeGenre.tracks : activeGenre.tracks.filter(t => t.sub === genreSub);
      return spread(list) as TasteTrack[];
    }
    return activeGenre.tracks;
  }, [activeGenre, genreSub]);

  useEffect(() => {
    const text = q.trim();
    const mine = ++turn.current;
    if (!text) { setHits(null); setState({ busy: false, more: false, error: '' }); return; }
    setGenre(null);
    if (!linked) {
      const tokens = text.toLowerCase().split(/\s+/);
      setHits(local.filter(t => {
        const key = [t.title, t.alt, t.album, ...t.artists].join(' ').toLowerCase();
        return tokens.every(word => key.includes(word));
      }));
      setState({ busy: false, more: false, error: '' });
      return;
    }
    setState(s => ({ ...s, busy: true }));
    const timer = setTimeout(async () => {
      const found = await search(text);
      if (turn.current !== mine) return;
      setHits(found.tracks);
      setState({ busy: false, more: found.more, error: found.error ?? '' });
    }, 320);
    return () => clearTimeout(timer);
  }, [q, linked, local]);

  const more = async () => {
    const mine = turn.current, have = hits ?? [];
    setState(s => ({ ...s, busy: true }));
    const found = await search(q.trim(), have.length);
    if (turn.current !== mine) return;
    setHits([...have, ...found.tracks.filter(t => !have.some(x => x.id === t.id))]);
    setState({ busy: false, more: found.more && found.tracks.length > 0, error: found.error ?? '' });
  };

  const chipCls = (on: boolean) => cn(
    'inline-flex h-8 shrink-0 items-center border px-3 text-[12px] font-medium transition-colors',
    isSwiss ? 'rounded-[5px]' : 'rounded-full',
    on
      ? 'border-accent/65 bg-accent/14 text-accent'
      : 'border-[var(--border-subtle)] bg-ink/[0.03] text-[var(--muted)] hover:border-[var(--border-strong)] hover:text-ink',
  );

  return (
    <section aria-label="다른 음악 찾기" className="grid gap-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="type-display text-[1.75rem] leading-none text-ink sm:text-[2.05rem]">검색</h1>
        <p className="text-[12.5px] text-[var(--muted)]">
          {linked ? 'Spotify 전체 카탈로그에서 실시간 검색합니다.' : `보관함과 추천 컬렉션 ${local.length}곡에서 즉시 검색합니다.`}
        </p>
      </div>

      <div className="grid gap-3">
        <label className={cn('hardware-well group flex h-12 items-center gap-3 border border-[var(--border-subtle)] pl-4 pr-3 transition-colors focus-within:border-accent/65', isSwiss ? 'rounded-[6px]' : 'rounded-2xl')}>
          <Search className="size-[1.05rem] shrink-0 text-[var(--faint)] transition-colors group-focus-within:text-accent" aria-hidden />
          <span className="sr-only">곡 제목, 가수, 앨범으로 찾기</span>
          <input
            id="find"
            value={q}
            onChange={e => setQ(e.target.value)}
            onKeyDown={e => { if (e.key === 'Escape') { setQ(''); e.currentTarget.blur(); } }}
            placeholder="곡 제목, 아티스트, 앨범 검색"
            autoComplete="off"
            spellCheck={false}
            className="w-full bg-transparent text-[14.5px] text-ink outline-none placeholder:text-[var(--faint)]"
          />
          {state.busy && <LoaderCircle className="size-4 shrink-0 animate-spin text-accent" aria-hidden />}
          {q ? (
            <button type="button" aria-label="검색어 지우기" onClick={() => setQ('')} className="grid size-7 shrink-0 place-items-center rounded-full bg-ink/10 text-ink/70 hover:text-ink">
              <X className="size-3.5" />
            </button>
          ) : (
            <span className="hidden shrink-0 whitespace-nowrap rounded-[5px] border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--faint)] sm:inline">ESC</span>
          )}
        </label>

        {quickChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[12px] font-medium text-[var(--faint)]">자주 찾는</span>
            {quickChips.map(name => (
              <button
                key={name}
                type="button"
                onClick={() => setQ(prev => (prev.trim().toLowerCase() === name.toLowerCase() ? '' : name))}
                className={chipCls(q.trim().toLowerCase() === name.toLowerCase())}
              >
                {name}
              </button>
            ))}
          </div>
        )}
      </div>

      {state.error && <p role="alert" className={cn('px-1 text-[13px] leading-relaxed', isSwiss ? 'text-[#c82d16]' : 'text-[#ff8f7a]')}>{state.error}</p>}

      {hits && !state.error ? (
        hits.length ? (
          <div className="grid gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
              <p className="text-[13px] text-[var(--muted)]">
                <span className="font-mono font-semibold tabular-nums text-ink">{hits.length}</span>곡 찾음
              </p>
              <button
                type="button"
                onClick={() => { play(hits, 0, `검색: ${q.trim()}`); setView('play'); }}
                className={cn('inline-flex h-8 items-center gap-1.5 bg-accent px-3.5 text-[12px] font-semibold', isSwiss ? 'rounded-[5px] text-white' : 'rounded-full text-room')}
              >
                <Play className="size-3 fill-current" aria-hidden />전체 재생
              </button>
            </div>
            <div className={cn('grid gap-x-8 border border-[var(--border-subtle)] bg-surface px-2 py-1 @[58rem]:grid-cols-2', isSwiss ? 'rounded-[6px]' : 'rounded-2xl')}>
              {hits.map((t, k) => <Hit key={t.id} list={hits} k={k} />)}
            </div>
            {state.more && (
              <div className="flex justify-center">
                <button type="button" disabled={state.busy} onClick={more} className={cn('h-9 border border-[var(--border-subtle)] px-4 font-mono text-[12px] tracking-[0.06em] text-ink/80 transition-colors hover:border-accent/55 hover:text-accent disabled:opacity-50', isSwiss ? 'rounded-[5px]' : 'rounded-full')}>
                  10곡 더 보기
                </button>
              </div>
            )}
          </div>
        ) : !state.busy && (
          <p className="py-6 text-center text-[13.5px] text-[var(--muted)]">“{q.trim()}”에 맞는 곡을 찾지 못했습니다.</p>
        )
      ) : activeGenre ? (
        <div className="grid gap-4">
          <div
            className={cn(
              'relative flex flex-wrap items-center justify-between gap-4 overflow-hidden border p-5',
              isSwiss ? 'rounded-[6px] border-[var(--border-strong)] bg-surface-2' : 'rounded-[18px] border-[var(--border-subtle)] bg-surface',
            )}
            style={isSwiss ? undefined : {
              background: `radial-gradient(60% 110% at 88% 50%, color-mix(in srgb, ${GENRE_STOCK[activeGenre.id] ?? '#4c3e35'} 52%, transparent), transparent 72%), var(--surface)`,
            }}
          >
            {isSwiss && <i aria-hidden className="absolute inset-y-0 left-0 w-[4px]" style={{ background: GENRE_STOCK[activeGenre.id] ?? '#4c3e35' }} />}
            <div className="flex min-w-0 items-center gap-4">
              {activeGenre.covers.length > 0 && (
                <div className="hidden shrink-0 -space-x-4 sm:flex">
                  {activeGenre.covers.map((tr, ci) => (
                    <span
                      key={tr.id}
                      className={cn('size-16 overflow-hidden bg-ink/10 shadow-xl ring-1 ring-black/25', isSwiss ? 'rounded-[2px]' : 'rounded-[6px]')}
                      style={{ transform: `rotate(${(ci - 1) * 5}deg)` }}
                    >
                      <img src={cover(tr, '1e02')} alt="" className="size-full object-cover" />
                    </span>
                  ))}
                </div>
              )}
              <div className="min-w-0">
                <p className="font-mono text-[11px] font-medium tabular-nums text-accent">
                  {activeGenreTracks.length}곡{activeGenre.id === 'classical' && genreSub !== 'all' ? ` / 전체 ${activeGenre.tracks.length}곡` : ''}
                </p>
                <h2 className="type-display mt-0.5 text-[1.55rem] leading-tight text-ink">{activeGenre.label}</h2>
                <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--muted)]">{activeGenre.desc}</p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => { setGenre(null); setGenreSub('all'); }}
                className={cn('h-9 border border-[var(--border-subtle)] bg-ink/[0.04] px-3.5 text-[12.5px] font-medium text-ink/80 transition-colors hover:border-[var(--border-strong)] hover:text-ink', isSwiss ? 'rounded-[5px]' : 'rounded-full')}
              >
                장르 목록
              </button>
              {activeGenreTracks.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    const mix = shuffled(activeGenreTracks, Date.now() & 0x7fffffff);
                    play(mix, 0, `${activeGenre.label} 셔플`);
                    setView('play');
                  }}
                  className={cn('inline-flex h-9 items-center gap-1.5 border border-accent/40 bg-accent/12 px-3.5 text-[12.5px] font-semibold text-accent transition-colors hover:bg-accent', isSwiss ? 'rounded-[5px] hover:text-white' : 'rounded-full hover:text-room')}
                >
                  <Shuffle className="size-3.5" aria-hidden />셔플 재생
                </button>
              )}
              {activeGenreTracks.length > 0 && (
                <button
                  type="button"
                  onClick={() => { play(activeGenreTracks, 0, activeGenre.label); setView('play'); }}
                  className={cn('inline-flex h-9 items-center gap-1.5 bg-accent px-4 text-[12.5px] font-semibold', isSwiss ? 'rounded-[5px] text-white' : 'rounded-full text-room')}
                >
                  <Play className="size-3.5 fill-current" aria-hidden />전체 재생
                </button>
              )}
            </div>
          </div>
          {activeGenre.id === 'classical' && (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="고전 피아노 세부 결">
              <button
                type="button"
                aria-pressed={genreSub === 'all'}
                onClick={() => setGenreSub('all')}
                className={chipCls(genreSub === 'all')}
              >
                전체 {activeGenre.tracks.length}
              </button>
              {CLASSICAL_SUBS.map(s => {
                const cnt = activeGenre.tracks.filter(t => t.sub === s.id).length;
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={genreSub === s.id}
                    onClick={() => setGenreSub(s.id)}
                    className={chipCls(genreSub === s.id)}
                  >
                    {s.label} · {cnt}
                  </button>
                );
              })}
            </div>
          )}
          <div className={cn('grid gap-x-8 border border-[var(--border-subtle)] bg-surface px-2 py-1 @[58rem]:grid-cols-2', isSwiss ? 'rounded-[6px]' : 'rounded-2xl')}>
            {activeGenreTracks.map((t, k) => <Hit key={t.id} list={activeGenreTracks} k={k} />)}
          </div>
        </div>
      ) : genreCards.length > 0 && (
        <div className="grid gap-3.5 border-t border-[var(--border-subtle)] pt-4">
          <h2 className="font-sans text-[1.2rem] font-bold tracking-[-0.025em] text-ink">장르별 둘러보기</h2>
          <div className="grid gap-3.5 sm:grid-cols-2 @[58rem]:grid-cols-3">
            {genreCards.map(c => {
              const tint = GENRE_STOCK[c.id] ?? '#4c3e35';
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => { setGenre(c.id); setGenreSub('all'); }}
                  className={cn(
                    'group relative flex min-h-[152px] flex-col justify-between overflow-hidden border p-4 text-left transition-all duration-200 hover:-translate-y-0.5',
                    isSwiss
                      ? 'rounded-[6px] border-[var(--border-strong)] bg-surface-2 pl-5 hover:border-ink'
                      : 'rounded-[16px] border-[var(--border-subtle)] bg-surface hover:border-[var(--border-strong)]',
                  )}
                  style={isSwiss ? undefined : {
                    background: `radial-gradient(85% 90% at 100% 100%, color-mix(in srgb, ${tint} 56%, transparent), transparent 70%), var(--surface)`,
                  }}
                >
                  {isSwiss && <i aria-hidden className="absolute inset-y-0 left-0 w-[3px]" style={{ background: tint }} />}
                  <div className="relative z-10 flex items-start justify-between gap-2">
                    <h3 className="font-sans text-[1.15rem] font-bold leading-tight tracking-[-0.02em] text-ink transition-colors group-hover:text-accent">{c.label}</h3>
                    <span
                      className={cn(
                        'shrink-0 border border-[var(--border-subtle)] bg-ink/[0.04] px-2 py-0.5 font-mono text-[10.5px] tabular-nums text-[var(--muted)]',
                        isSwiss ? 'rounded-[4px]' : 'rounded-full',
                      )}
                    >
                      {c.tracks.length}곡
                    </span>
                  </div>
                  <div className="relative z-10 mt-3 flex items-end justify-between gap-3">
                    <p className="line-clamp-2 max-w-[20ch] text-[12px] leading-relaxed text-[var(--muted)]">{c.desc}</p>
                    {c.covers.length > 0 && (
                      <div className="relative flex shrink-0 items-end -space-x-7 pb-0.5 pr-1">
                        {c.covers.map((tr, ci) => (
                          <span
                            key={tr.id}
                            className={cn(
                              'size-14 overflow-hidden bg-ink/10 shadow-[0_10px_20px_-8px_rgb(0_0_0/0.7)] ring-1 transition-transform duration-300 ease-soft sm:size-[3.75rem]',
                              isSwiss ? 'rounded-[2px] ring-black/15' : 'rounded-[5px] ring-white/15',
                              ci === 0 && '-rotate-6 group-hover:-translate-x-1.5 group-hover:-rotate-12',
                              ci === 1 && 'z-10 translate-y-[-3px] rotate-0 group-hover:-translate-y-2',
                              ci === 2 && 'rotate-6 group-hover:translate-x-1.5 group-hover:rotate-12',
                            )}
                          >
                            <img src={cover(tr, '1e02')} alt="" loading="lazy" className="size-full object-cover" />
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {!linked && (
        <div className="pt-1">
          <button type="button" onClick={openSetup} className="inline-flex items-center gap-1 py-1 text-[13px] font-medium text-accent hover:underline">
            Spotify 연결하고 전체 카탈로그 검색 <ArrowUpRight size={15} aria-hidden />
          </button>
        </div>
      )}
    </section>
  );
}

/* ───────── Framed Editorial Listening Column (Desktop Right Rail) ───────── */
function Now() {
  const t = useStore(s => s.queue[s.i]);
  const i = useStore(s => s.i);
  const n = useStore(s => s.queue.length);
  const playing = useStore(s => s.intent);
  const isSwiss = useStore(s => s.look === 'swiss');
  const nxt = useStore(s => {
    const k = nextIndex(s);
    return k === null ? null : s.queue[k];
  });
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current!;
    const report = () => {
      if (useStore.getState().view !== 'home') return;
      const on = el.offsetWidth > 0;
      if (useStore.getState().sceneOn !== on) useStore.setState({ sceneOn: on });
      if (on) reportStage(el);
    };
    const ro = new ResizeObserver(report);
    ro.observe(el);
    ro.observe(document.documentElement);
    report();
    return () => ro.disconnect();
  }, []);

  return (
    <aside aria-label="지금 턴테이블" className="hidden min-h-0 content-center border-l border-[var(--border-subtle)] pb-4 pl-[clamp(1rem,1.9cqw,1.75rem)] pr-[clamp(1rem,2.2vw,2rem)] @[68rem]:grid">
      <div className="mb-3 flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
        <span className="inline-flex items-center gap-2 font-mono text-[10.5px] font-medium tracking-[0.06em] text-[var(--muted)]">
          <i className={cn('size-1.5 rounded-full', playing ? 'bg-accent' : 'bg-ink/30')} />
          33⅓ RPM · {playing ? '재생 중' : '대기 중'}
        </span>
        <span className="font-mono text-[10.5px] tabular-nums text-[var(--faint)]">{pad(i + 1)} / {n}</span>
      </div>
      <div ref={box} className="aspect-[7/4.4] w-full" />
      <div className="pointer-events-auto mt-3 border-t border-[var(--border-subtle)] pt-3.5 text-center">
        <h2 className={cn('type-display mx-auto max-w-[16ch] text-balance text-[clamp(1.35rem,2cqw,1.8rem)] leading-[1.14]', isSwiss ? 'text-ink' : 'text-accent')}>{headline(t)}</h2>
        <p className="mt-1 truncate text-[13.5px] font-medium text-ink/84"><By t={t} /></p>
        <p className="mx-auto mt-0.5 max-w-[30ch] truncate text-[12px] text-[var(--faint)]">{albumName(t)}</p>
        <div className="mt-4 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={toggle}
            aria-label={playing ? '멈춤' : '재생'}
            className={cn('grid size-9 place-items-center bg-accent shadow-md transition-transform active:scale-95', isSwiss ? 'rounded-[5px] text-white' : 'rounded-full text-room')}
          >
            {playing ? <Pause className="size-4 fill-current" /> : <Play className="size-4 translate-x-px fill-current" />}
          </button>
          <button
            type="button"
            onClick={() => setView('play')}
            className={cn('flex h-9 items-center gap-2 border border-[var(--border-subtle)] bg-ink/[0.04] px-4 text-[12.5px] font-medium text-ink/85 transition-colors hover:border-accent/55 hover:text-accent', isSwiss ? 'rounded-[5px]' : 'rounded-full')}
          >
            <Maximize2 className="size-3.5" aria-hidden />전체 턴테이블
          </button>
        </div>
        {nxt && (
          <button
            type="button"
            onClick={() => next()}
            className={cn(
              'mx-auto mt-4 flex w-full max-w-[18.5rem] items-center gap-2.5 border border-[var(--border-subtle)] bg-ink/[0.025] px-2.5 py-1.5 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-ink/[0.055]',
              isSwiss ? 'rounded-[5px]' : 'rounded-xl',
            )}
          >
            <span className={cn('size-7 shrink-0 overflow-hidden bg-ink/10', isSwiss ? 'rounded-[2px]' : 'rounded-[4px]')}>
              {nxt.cover && <img src={cover(nxt, '4851')} alt="" className="size-full object-cover" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[10px] font-medium text-[var(--faint)]">다음 곡</span>
              <span className="block truncate text-[12px] font-medium text-ink/85">{headline(nxt)}</span>
            </span>
            <ChevronRight className="size-3.5 shrink-0 text-[var(--faint)]" aria-hidden />
          </button>
        )}
      </div>
    </aside>
  );
}

export function Home() {
  const tracks = useStore(s => s.tracks);
  const base = useStore(s => s.base);
  const linked = useStore(s => s.linked);
  const [account, setAccount] = useState<Shelf[] | null>(null);
  const [taste, setTaste] = useState<TasteData | null>(null);
  const [pickIdx, setPickIdx] = useState(0);

  useEffect(() => {
    let alive = true;
    loadTaste().then(d => { if (alive) { setTaste(d); setFailed(!d?.discover?.length); } });
    return () => { alive = false; };
  }, []);

  const again = useMemo(() => {
    if (!daily || daily.day !== today() || !daily.list.length) daily = { day: today(), list: spread(dealt(tracks, today()).slice(0, 13)) };
    return daily.list;
  }, [tracks.length > 0]);                                  // eslint-disable-line react-hooks/exhaustive-deps
  const pianoPool = useMemo(() => {
    const likedIds = useStore.getState().ids;
    const seen = new Set<string>();
    const combined: Track[] = [];
    for (const t of [
      ...(taste?.discover ?? []).filter(t => t.category === 'classical' || t.group === 'keys'),
      ...base.filter(t => t.group === 'keys'),
    ]) {
      if (seen.has(t.id) || likedIds.has(t.id)) continue;
      seen.add(t.id);
      combined.push(t);
    }
    return spread(dealt(combined, today()));
  }, [base, taste, tracks.length]);
  const piano = useMemo(() => pianoPool.slice(0, 30), [pianoPool]);

  const [failed, setFailed] = useState(false);
  const page = useStore(s => s.page);
  useEffect(() => { pane.current?.scrollTo(0, 0); }, [page]);
  const pane = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!linked) return;
    let alive = true;
    (fromAccount ??= accountShelves()).then(found => { if (alive) setAccount(found); });
    return () => { alive = false; };
  }, [linked]);

  const hallResolved = useMemo(() => {
    if (!taste?.hallOfFame?.length) return { list: [] as Track[], badges: {} as Record<string, string> };
    const byId = new Map(tracks.map(t => [t.id, t]));
    const list: Track[] = [];
    const badges: Record<string, string> = {};
    for (const h of taste.hallOfFame) {
      const tr = byId.get(h.id);
      if (tr) {
        list.push(tr);
        badges[tr.id] = h.badge;
      }
    }
    return { list, badges };
  }, [taste, tracks]);

  const hasDiscover = !!taste?.discover?.length;
  const shelves: { shelf: Shelf; badges?: Record<string, string> }[] = [
    ...(taste?.forgotten?.length
      ? [{
          shelf: {
            key: 'forgotten',
            title: '자주 들었지만 아직 목록에 없는 곡',
            note: 'Spotify에서 여러 번 들었던 곡',
            tracks: taste.forgotten,
          },
        }]
      : []),
    ...(hallResolved.list.length
      ? [{
          shelf: {
            key: 'hall',
            title: '반복해서 들은 곡',
            note: taste?.profile
              ? `총 ${Math.round(taste.profile.totalHours)}시간 · ${taste.profile.totalPlays.toLocaleString()}회 재생 기준 상위권`
              : '반복 재생 상위권',
            tracks: hallResolved.list,
          },
          badges: hallResolved.badges,
        }]
      : []),
    ...(again.length > 1
      ? [{ shelf: { key: 'again', title: '오늘 다시 들을 곡', note: `곡 목록에서 오늘 골라 낸 ${['한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열', '열한', '열두'][again.length - 2]} 곡`, tracks: again.slice(1), queue: again } }]
      : []),
    ...(account ?? []).map(sh => ({ shelf: sh })),
    ...(piano.length
      ? [{
          shelf: {
            key: 'piano',
            title: '피아노 추천',
            note: pianoPool.length > piano.length
              ? `취향에 맞춘 고전 피아노 ${pianoPool.length}곡 중 오늘 고른 ${piano.length}곡`
              : '취향에 맞춘 고전 피아노 · 클래식 명곡',
            tracks: piano,
            queue: pianoPool,
          },
        }]
      : []),
  ];
  const isSwiss = useStore(s => s.look === 'swiss');
  const hasPersonal = useStore(s => s.hasPersonalData);
  const onPlatter = useStore(s => s.queue[s.i]);
  const turning = useStore(s => s.intent);

  return (
    <main className="@container min-h-0">
      <div className={cn('grid h-full min-h-0 grid-cols-[minmax(0,1fr)]', page === '보관함' && '@[68rem]:grid-cols-[minmax(0,1fr)_clamp(19rem,26cqw,23.5rem)] @[68rem]:gap-x-5')}>
        <div ref={pane} className="thin-scroll pointer-events-auto min-h-0 overflow-y-auto overscroll-contain px-[clamp(1rem,2.3vw,2.5rem)] pb-8 pt-3 sm:pt-3.5">
          <div className="mx-auto grid max-w-[80rem] grid-cols-[minmax(0,1fr)] gap-y-4 sm:gap-y-5">
            <div hidden={page !== '발견'} className="min-w-0">
              {taste && hasDiscover ? <Discovery taste={taste} /> :
                <p className="py-5">{failed ? '추천을 불러오지 못했어요. 새로고침하거나 보관함을 확인해 주세요.' : '추천을 불러오는 중입니다.'}</p>}
            </div>
            {page === '검색' && (
              <motion.div key="page-search" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18, ease: [0.2, 0.75, 0.2, 1] }} className="min-w-0">
                <Finder taste={taste} />
              </motion.div>
            )}
            {page === '보관함' && (
              <motion.div key="page-library" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18, ease: [0.2, 0.75, 0.2, 1] }} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-y-4 sm:gap-y-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-x-3">
                  <h1 className="type-display text-[1.75rem] leading-none text-ink sm:text-[2.05rem]">보관함</h1>
                  <span className="truncate text-[12px] text-[var(--muted)] sm:text-[12.5px]">
                    {tracks.length}곡{taste?.profile ? ` · ${Math.round(taste.profile.totalHours)}시간 · ${taste.profile.totalPlays.toLocaleString()}회 재생` : ''}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => useStore.setState({ dataOpen: true })}
                    className={cn(
                      'inline-flex h-9 shrink-0 items-center gap-1.5 border border-[var(--border-subtle)] bg-ink/[0.035] px-3 text-[12px] font-medium text-[var(--muted)] transition-colors hover:border-[var(--border-strong)] hover:text-ink',
                      isSwiss ? 'rounded-[5px]' : 'rounded-full',
                      hasPersonal && 'border-accent/35 text-accent',
                    )}
                  >
                    <HardDrive size={14} aria-hidden />
                    <span className="hidden sm:inline">{hasPersonal ? '내 데이터' : '내 데이터 불러오기'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!tracks.length}
                    onClick={() => {
                      play(tracks, Math.floor(Math.random() * tracks.length), '랜덤 재생');
                      setView('play');
                    }}
                    className={cn(
                      'inline-flex h-9 shrink-0 items-center gap-2 border border-accent/40 bg-accent/12 px-4 text-[12.5px] font-semibold text-accent transition-colors hover:bg-accent disabled:opacity-45',
                      isSwiss ? 'rounded-[5px] hover:text-white' : 'rounded-full hover:text-room',
                    )}
                  >
                    <Dices size={15} aria-hidden />랜덤 재생
                  </button>
                </div>
              </div>

              {onPlatter && (
                <button
                  type="button"
                  onClick={() => setView('play')}
                  className={cn('hidden items-center gap-3 border border-[var(--border-subtle)] bg-surface px-3 py-2 text-left transition-colors hover:border-accent/45 sm:flex @[68rem]:hidden', isSwiss ? 'rounded-[6px]' : 'rounded-xl')}
                >
                  <span className="relative size-8 shrink-0 overflow-hidden rounded-full bg-[#111] ring-1 ring-ink/15">
                    {onPlatter.cover && <img src={cover(onPlatter, '4851')} alt="" className={cn('size-full object-cover', turning && 'animate-turn')} />}
                    <i className="absolute inset-[41%] rounded-full bg-[#0a0908] ring-1 ring-ink/25" />
                  </span>
                  <span className="flex min-w-0 grow items-center gap-2.5">
                    {turning && <MiniBars />}
                    <span className="font-mono text-[10.5px] shrink-0 text-[var(--faint)]">33⅓ RPM</span>
                    <span className={cn('truncate text-[13.5px] font-semibold', isSwiss ? 'text-ink' : 'text-accent')}>{headline(onPlatter)}</span>
                    <span className="hidden truncate text-[12.5px] text-[var(--muted)] md:inline"><By t={onPlatter} /></span>
                  </span>
                  <span className={cn('inline-flex shrink-0 items-center gap-1.5 border border-[var(--border-subtle)] px-3 py-1 text-[12px] font-medium text-ink/85', isSwiss ? 'rounded-[4px]' : 'rounded-full')}>
                    <Maximize2 className="size-3" aria-hidden />크게 보기
                  </span>
                </button>
              )}

              {again.length > 0 && (
                <CrateFlow list={again} pickIdx={pickIdx} onSelect={setPickIdx} />
              )}
              <CrateLenses tracks={tracks} />

              {shelves.map(s => <Row key={s.shelf.key} shelf={s.shelf} badges={s.badges} />)}
              {linked && !account && <p className="flex items-center gap-2.5 text-[13px] text-[var(--muted)]"><LoaderCircle className="size-4 animate-spin text-accent" aria-hidden />Spotify에서 추천할 곡을 고르는 중입니다.</p>}
              </motion.div>
            )}
          </div>
        </div>
        <div className={page === '보관함' ? 'contents' : 'hidden'}><Now /></div>
      </div>
    </main>
  );
}
