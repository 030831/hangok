/* Physics-Driven Magnetic Proximity Tracklist Sidebar (inspired by Rauno Freiberg Dock Physics, Codrops 3D Perspective & NTS Radio):
   - Real-time Gaussian Magnetic Proximity Wave across neighboring ±3 rows driven by spring-damped rAF (impossible with plain CSS :hover!)
   - Continuous 3D perspective vinyl-jacket tilt + proportional grooved mini-LP slide-out per row proximity
   - Live cursor specular light tracking across the sidebar surface + quick Sort & Shuffle controls
   - Zero React re-renders on pointermove & zero WebGL backdrop-blur drag */
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDown, ArrowDownUp, ArrowUp, Play, Search, SearchX, Shuffle, X } from 'lucide-react';
import { useStore, cn, type Track } from '../store';
import { useLivePos } from '../hooks';
import { GROUPS, LIST, albumName, byline, cover, headline, pad, play, seconds, setList, setShuffle, setView, subline, total } from '../player';
import { By, Heart, Kbd } from './ui';

export const PANEL = 308;

type Tab = 'all' | Track['group'];
type SortMode = 'default' | 'artist' | 'short';
const TABS: [Tab, string][] = [['all', '전체'], ['liked', GROUPS.liked], ['keys', GROUPS.keys]];
const SORTS: [SortMode, string][] = [['default', '기본순'], ['artist', '가수순'], ['short', '짧은곡']];

const narrow = () => matchMedia('(max-width: 900px)').matches;
function pick(i: number, queued: boolean) {
  const s = useStore.getState();
  if (queued) play(s.queue, i, s.from);
  else play(s.tracks, i, LIST);
  if (narrow()) setList(false);
}

function Lit({ text, words }: { text: string; words: string[] }) {
  if (!words.length) return <>{text}</>;
  const find = new RegExp(`(${words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/['’`]/g, "['’`]")).join('|')})`, 'ig');
  return <>{text.split(find).map((part, k) => (k % 2 ? <mark key={k} className="rounded-[3px] bg-accent/22 text-accent">{part}</mark> : part))}</>;
}

function Bars() {
  return (
    <span className="flex h-3.5 items-end gap-[2.5px]" aria-hidden>
      {[0, 0.3, 0.15].map(d => <i key={d} className="h-full w-[2.5px] origin-bottom animate-eq rounded-full bg-accent" style={{ animationDelay: `-${d}s` }} />)}
    </span>
  );
}

function Played() {
  const pos = useLivePos(2);
  const all = total();
  return (
    <span aria-hidden className="absolute inset-x-3 bottom-0 h-[2px] overflow-hidden rounded-full bg-accent/20">
      <i className="block h-full rounded-full bg-accent transition-[width] duration-500 ease-linear" style={{ width: `${all ? Math.min(100, (pos / all) * 100) : 0}%` }} />
    </span>
  );
}

const Row = memo(function Row({ t, i, words, cursor, queued, number }: { queued: boolean; number: number; t: Track; i: number; words: string[]; cursor: boolean }) {
  const current = useStore(s => s.queue[s.i]?.id === t.id);
  const playing = useStore(s => s.queue[s.i]?.id === t.id && s.intent);
  const fresh = useStore(s => s.added === t.id);
  const isSwiss = useStore(s => s.look === 'swiss');
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (cursor) ref.current?.scrollIntoView({ block: 'nearest' }); }, [cursor]);
  const sub = subline(t);

  return (
    <div
      data-id={t.id}
      data-row
      className="group relative py-[2px] [contain-intrinsic-size:auto_3.95rem] [content-visibility:auto]"
      style={{ '--p': '0', '--dir': '0' } as React.CSSProperties}
    >
      {fresh && <i aria-hidden className="pointer-events-none absolute inset-0 animate-flash rounded-xl bg-accent/25 ring-1 ring-inset ring-accent/50" />}
      <button
        ref={ref}
        type="button"
        aria-current={current || undefined}
        onClick={() => pick(i, queued)}
        className={cn(
          'relative grid w-full grid-cols-[1.45rem_3.5rem_minmax(0,1fr)_auto] items-center gap-2.5 px-2.5 py-2 text-left outline-none will-change-transform max-[640px]:grid-cols-[1.45rem_3.5rem_minmax(0,1fr)] max-[640px]:pr-12',
          isSwiss ? 'rounded-[6px]' : 'rounded-xl',
          'focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ink/70',
          current
            ? (isSwiss
              ? 'bg-ink text-room shadow-[0_10px_24px_-12px_rgb(21_20_18/0.48)]'
              : 'bg-[linear-gradient(90deg,color-mix(in_oklab,var(--ui-accent)_18%,transparent),color-mix(in_oklab,var(--ui-accent)_5%,transparent)_68%,transparent)] ring-1 ring-inset ring-accent/35')
            : '',
          cursor && 'bg-ink/[0.09] ring-1 ring-inset ring-ink/45',
        )}
        style={{
          transformOrigin: 'left center',
          transform: 'translate3d(calc(var(--p, 0) * 3px), 0, 0) scale(calc(1 + var(--p, 0) * 0.005))',
          backgroundColor: !current && !cursor
            ? (isSwiss ? 'rgb(22 21 19 / calc(var(--p, 0) * 0.065))' : 'rgb(255 244 220 / calc(var(--p, 0) * 0.075))')
            : undefined,
        }}
      >
        {current && !isSwiss && <Played />}
        {/* Continuous proximity-driven glowing left edge rail */}
        <i
          aria-hidden
          className="absolute inset-y-2 left-0 w-[2.5px] rounded-full bg-accent"
          style={{
            opacity: current ? 1 : 'calc(var(--p, 0) * 0.92)',
            transform: current ? 'scaleY(1)' : 'scaleY(calc(0.35 + var(--p, 0) * 0.65))',
          }}
        />

        {/* Index number / Kinetic EQ / Play cue */}
        <span className={cn('relative grid h-5 place-items-center font-mono text-[10.5px] tabular-nums tracking-[0.04em]', current && isSwiss ? 'text-accent' : 'text-ink/40')}>
          {playing ? <Bars /> : (
            <>
              <span className={cn('whitespace-nowrap transition-opacity group-hover:hidden', current && 'font-semibold text-accent')}>{pad(number)}</span>
              <Play className={cn('hidden size-3.5 fill-current group-hover:block', current && isSwiss ? 'text-room' : 'text-accent')} aria-hidden />
            </>
          )}
        </span>

        {/* 3D Perspective Vinyl Jacket + Continuous Proximity Grooved Mini-LP Disc */}
        <span className="relative flex h-11 w-[3.5rem] items-center" style={{ perspective: '240px' }}>
          <span
            aria-hidden
            className={cn(
              'absolute left-2 top-0.5 size-10 rounded-full bg-[repeating-radial-gradient(circle,#0a0a0a_0_1.5px,#1e1d1b_1.5px_3px)] shadow-[0_5px_12px_rgb(0_0_0/0.62)] ring-1 ring-black/75 will-change-transform',
              playing && 'animate-turn',
            )}
            style={{
              transform: current
                ? 'translate3d(12px, 0, 0)'
                : 'translate3d(calc(var(--p, 0) * 13px), 0, 0) rotate(calc(var(--p, 0) * 52deg))',
            }}
          >
            <i className="absolute inset-0 rounded-full bg-[conic-gradient(from_35deg,transparent_0_10%,rgb(255_255_255/0.26)_16%,transparent_24%_55%,rgb(255_255_255/0.14)_64%,transparent_72%)]" />
            <i className={cn('absolute inset-[34%] rounded-full', current ? 'bg-accent/90' : 'bg-[#3c2f23]')} />
            <i className="absolute inset-[46%] rounded-full bg-[#090909]" />
          </span>
          {/* 3D tilting square sleeve front */}
          <span
            className={cn(
              'relative z-10 size-11 overflow-hidden rounded-[5px] bg-ink/10 shadow-[0_8px_18px_-6px_rgb(0_0_0/0.75)] ring-1 will-change-transform',
              current ? 'ring-accent/70' : 'ring-ink/15 group-hover:ring-accent/55',
            )}
            style={{
              transform: 'rotateY(calc(var(--p, 0) * -14deg)) rotateX(calc(var(--dir, 0) * 10deg)) scale(calc(1 + var(--p, 0) * 0.06))',
            }}
          >
            {t.cover && <img src={cover(t, '4851')} alt="" loading="lazy" decoding="async" className="size-full object-cover" />}
          </span>
        </span>

        {/* Kinetic track typography */}
        <span className="relative grid min-w-0 gap-0.5">
          <span className={cn('truncate text-[14px] font-medium leading-snug', current && !isSwiss && 'font-semibold text-accent', current && isSwiss && 'font-semibold text-room')}>
            <Lit text={headline(t)} words={words} />
            {sub && <span className={cn('ml-2 text-[12px] font-normal', current ? (isSwiss ? 'text-room/65' : 'text-accent/65') : 'text-ink/42')}><Lit text={sub} words={words} /></span>}
          </span>
          <span className={cn('text-[12px] leading-snug', current && isSwiss ? 'text-room/72' : 'text-ink/52', words.length ? 'overflow-hidden whitespace-nowrap [mask-image:linear-gradient(to_right,black_calc(100%-1.75rem),transparent)]' : 'truncate')}>
            {words.length ? <Lit text={`${byline(t)} · ${albumName(t)}`} words={words} /> : <By t={t} />}
          </span>
        </span>

        <span className={cn('relative w-10 text-right font-mono text-[11px] tabular-nums transition-opacity group-focus-within:opacity-0 group-hover:opacity-0 max-[640px]:hidden', current ? (isSwiss ? 'text-room/80' : 'text-accent/90') : 'text-ink/42')}>
          {t.len}
        </span>
      </button>
      <Heart t={t} className="absolute right-2.5 top-1/2 size-8 -translate-y-1/2 opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100 max-[640px]:right-2 max-[640px]:size-9 max-[640px]:opacity-75" />
    </div>
  );
});

function Count({ n }: { n: number }) {
  const before = useRef(n);
  const grew = n > before.current;
  useEffect(() => { before.current = n; }, [n]);
  return (
    <motion.span
      key={n}
      initial={grew ? { scale: 1.4 } : false}
      animate={{ scale: 1 }}
      transition={{ type: 'spring', stiffness: 300, damping: 16 }}
      className="inline-block origin-bottom-left font-medium text-ink"
    >
      {n}
    </motion.span>
  );
}

export function ListPanel() {
  const open = useStore(s => s.listOpen && !(s.focus && s.view === 'play'));
  const look = useStore(s => s.look);
  const [queued, setQueued] = useState(true);
  const tracks = useStore(s => queued ? s.queue : s.tracks);
  const order = useStore(s => s.order);
  const source = useStore(s => s.from);
  const onStage = useStore(s => s.queue[s.i]?.id);
  const sought = useStore(s => s.sought);
  const [top, setTop] = useState(0);
  const [q, setQ] = useState('');
  useEffect(() => { if (!open) setQ(''); }, [open]);
  const [tab, setTab] = useState<Tab>('all');
  const [sort, setSort] = useState<SortMode>('default');
  const [cursor, setCursor] = useState<number | null>(null);
  const [away, setAway] = useState<'up' | 'down' | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const sheen = useRef<HTMLDivElement>(null);
  const rowsRef = useRef<HTMLElement[]>([]);
  const isSwiss = look === 'swiss';

  const words = useMemo(() => q.trim().toLowerCase().split(/\s+/).filter(Boolean), [q]);
  const count = useMemo(() => ({ all: tracks.length, liked: tracks.filter(t => t.group === 'liked').length, keys: tracks.filter(t => t.group === 'keys').length }), [tracks]);
  const hours = useMemo(() => {
    const s = tracks.reduce((a, t) => a + seconds(t.len), 0);
    return `${Math.floor(s / 3600)}시간 ${Math.round((s % 3600) / 60)}분`;
  }, [tracks]);
  const rows = useMemo(() => {
    const out: { t: Track; i: number }[] = [];
    tracks.forEach((_, index) => {
      const k = queued && order.length === tracks.length ? order[index] : index;
      const t = tracks[k];
      if (!queued && tab !== 'all' && t.group !== tab) return;
      const hay = `${t.title} ${t.alt || ''} ${t.artists.join(' ')} ${t.album}`.toLowerCase();
      if (words.every(w => hay.includes(w))) out.push({ t, i: k });
    });
    if (!queued && sort === 'artist') {
      out.sort((a, b) => (a.t.artists[0] || '').localeCompare(b.t.artists[0] || '', 'ko'));
    } else if (!queued && sort === 'short') {
      out.sort((a, b) => seconds(a.t.len) - seconds(b.t.len));
    }
    return out;
  }, [tracks, words, tab, sort, queued, order]);

  const sections = useMemo(() => {
    if (queued || sort !== 'default') return [{ group: 'liked' as Track['group'], rows: rows.map((r, k) => ({ ...r, k })) }];
    const out: { group: Track['group']; rows: { t: Track; i: number; k: number }[] }[] = [];
    rows.forEach((r, k) => {
      if (out.at(-1)?.group !== r.t.group) out.push({ group: r.t.group, rows: [] });
      out.at(-1)!.rows.push({ ...r, k });
    });
    return out;
  }, [rows, sort, queued]);

  const group = sections[Math.min(top, sections.length - 1)]?.group ?? 'liked';

  useEffect(() => { setCursor(null); setTop(0); body.current?.scrollTo({ top: 0 }); }, [q, tab, sort, queued, tracks, order]);
  useEffect(() => {
    rowsRef.current = body.current ? Array.from(body.current.querySelectorAll<HTMLElement>('[data-row]')) : [];
  }, [rows, tab, sort]);

  /* ───────── Physics-Driven Magnetic Proximity Wave & Cursor Specular Light Engine (Zero React Re-Renders) ───────── */
  useEffect(() => {
    const el = body.current;
    if (!el || matchMedia('(pointer: coarse)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let raf = 0;
    let last = 0;
    let inside = false;
    let targetX = 180, targetY = 0;
    let curY = 0, strength = 0;
    const activeNodes = new Set<HTMLElement>();
    const measured: { node: HTMLElement; cy: number }[] = [];

    const tick = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      const want = inside ? 1 : 0;
      strength += (want - strength) * (1 - Math.exp(-(want ? 14 : 10) * dt));
      curY += (targetY - curY) * (1 - Math.exp(-18 * dt));

      // READ pass: measure visible cached row nodes without interleaved style writes (zero layout thrash).
      const rect = el.getBoundingClientRect();
      const nodes = rowsRef.current;
      measured.length = 0;
      if (strength > 0.008) {
        const minTop = rect.top - 60;
        const maxBottom = rect.bottom + 60;
        for (let k = 0; k < nodes.length; k++) {
          const node = nodes[k];
          const r = node.getBoundingClientRect();
          if (r.top > maxBottom) break;
          if (r.bottom < minTop) continue;
          measured.push({ node, cy: (r.top + r.bottom) * 0.5 });
        }
      }

      // WRITE pass: update cursor sheen and continuous Gaussian magnetic wave styles.
      if (sheen.current) {
        sheen.current.style.opacity = (strength * (isSwiss ? 0.5 : 0.72)).toFixed(3);
        sheen.current.style.transform = `translate3d(${(targetX - rect.left - 160).toFixed(1)}px, ${(curY - rect.top - 110).toFixed(1)}px, 0)`;
      }

      const radius = 128;
      const maxDy = radius * 1.9;
      const nextActive = new Set<HTMLElement>();
      for (let k = 0; k < measured.length; k++) {
        const { node, cy } = measured[k];
        const dy = cy - curY;
        const absDy = Math.abs(dy);
        if (absDy < maxDy && strength > 0.008) {
          const g = Math.exp(-((absDy / radius) ** 2) * 2.15) * strength;
          const dir = Math.max(-1, Math.min(1, dy / radius)) * strength;
          node.style.setProperty('--p', g.toFixed(3));
          node.style.setProperty('--dir', dir.toFixed(3));
          nextActive.add(node);
        }
      }

      activeNodes.forEach(node => {
        if (!nextActive.has(node)) {
          node.style.setProperty('--p', '0');
          node.style.setProperty('--dir', '0');
        }
      });
      activeNodes.clear();
      nextActive.forEach(n => activeNodes.add(n));

      const moving = strength > 0.008 || Math.abs(targetY - curY) > 0.5 || inside;
      if (moving && (inside || strength > 0.008)) {
        raf = requestAnimationFrame(tick);
      } else {
        activeNodes.forEach(n => { n.style.setProperty('--p', '0'); n.style.setProperty('--dir', '0'); });
        activeNodes.clear();
      }
    };

    const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
    const onMove = (e: PointerEvent) => {
      if (!inside) curY = e.clientY;
      inside = true;
      targetX = e.clientX;
      targetY = e.clientY;
      kick();
    };
    const onLeave = () => { inside = false; kick(); };

    el.addEventListener('pointermove', onMove, { passive: true });
    el.addEventListener('pointerleave', onLeave);
    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      cancelAnimationFrame(raf);
    };
  }, [isSwiss]);

  const onScroll = () => {
    const root = body.current!;
    let k = 0;
    root.querySelectorAll<HTMLElement>('[data-head]').forEach((h, n) => { if (h.offsetTop <= root.scrollTop + 26) k = n + 1; });
    setTop(k);
  };

  useEffect(() => {
    if (!sought) return;
    setQ('');
    setQueued(false);
    setTab('all');
    setSort('default');
    const id = setTimeout(() => {
      body.current?.querySelector(`[data-id="${sought}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      useStore.setState({ sought: '' });
    }, 60);
    return () => clearTimeout(id);
  }, [sought]);

  useEffect(() => {
    const root = body.current, row = root?.querySelector('[aria-current="true"]');
    if (!open || !root || !row) return;
    const b = root.getBoundingClientRect(), r = row.getBoundingClientRect();
    if (r.top < b.top + 20 || r.bottom > b.bottom - 56) row.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [onStage, open, queued, order, tracks]);

  useEffect(() => {
    const root = body.current;
    const row = root?.querySelector('[aria-current="true"]');
    if (!root || !row || !open) { setAway(null); return; }
    const watch = new IntersectionObserver(([e]) => {
      setAway(e.isIntersecting ? null : e.boundingClientRect.top < (e.rootBounds?.top ?? 0) ? 'up' : 'down');
    }, { root, threshold: 0.5 });
    watch.observe(row);
    return () => watch.disconnect();
  }, [onStage, rows, open]);

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Escape') { setQ(''); e.currentTarget.blur(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setCursor(c => Math.max(0, Math.min(rows.length - 1, (c ?? -1) + (e.key === 'ArrowDown' ? 1 : -1))));
    } else if (e.key === 'Enter' && rows.length) pick((rows[cursor ?? 0] ?? rows[0]).i, queued);
  };

  const shufflePlayAll = () => {
    if (!tracks.length) return;
    setShuffle(true);
    const k = Math.floor(Math.random() * tracks.length);
    play(tracks, k, LIST);
    if (narrow()) setList(false);
  };

  const cycleSort = () => {
    const idx = SORTS.findIndex(([k]) => k === sort);
    setSort(SORTS[(idx + 1) % SORTS.length][0]);
  };
  const sortLabel = SORTS.find(([k]) => k === sort)?.[1] ?? '기본순';

  return (
    <motion.aside
      aria-label="곡 목록"
      inert={!open}
      initial={false}
      animate={{ x: open ? 0 : '-110%' }}
      transition={{ type: 'spring', stiffness: 260, damping: 32 }}
      className={cn(
        'fixed z-30 flex flex-col overflow-hidden transition-[border-radius,border-color,background-color] duration-300 max-[900px]:inset-0 max-[900px]:w-full max-[900px]:rounded-none max-[900px]:border-0 max-[900px]:bg-surface',
        'inset-y-0 left-0 w-[308px] border-r border-[var(--border-subtle)] bg-surface',
      )}
    >
      <header className="relative grid gap-2.5 border-b border-[var(--border-subtle)] bg-surface px-4 pb-3 pt-[max(0.9rem,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between gap-1">
          <div>
            <h2 className="font-sans text-[1.1rem] font-bold leading-tight tracking-[-0.02em] text-ink">곡 목록</h2>
            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--muted)]"><Count n={tracks.length} />곡 · {hours}</p>
          </div>
          <div className="flex items-center gap-1.5">
            {queued ? <span className="max-w-32 truncate text-xs text-ink/65">{source === LIST ? '' : source}</span> : <>
            <button
              type="button"
              onClick={cycleSort}
              title="곡 정렬 방식 전환"
              className={cn(
                'inline-flex h-8 items-center gap-1 border border-ink/[0.15] bg-ink/[0.04] px-2.5 text-[11px] font-medium text-ink/70 transition-colors hover:border-ink/40 hover:text-ink',
                isSwiss ? 'rounded-[5px]' : 'rounded-full',
                sort !== 'default' && 'border-accent/45 text-accent',
              )}
            >
              <ArrowDownUp className="size-3" aria-hidden />
              <span>{sortLabel}</span>
            </button>
            <button
              type="button"
              onClick={shufflePlayAll}
              title="전체 곡 섞어 재생"
              className={cn(
                'inline-flex h-8 items-center gap-1 border border-accent/40 bg-accent/[0.12] px-2.5 text-[11.5px] font-medium text-accent transition-colors hover:bg-accent hover:text-room',
                isSwiss ? 'rounded-[5px]' : 'rounded-full',
              )}
            >
              <Shuffle className="size-3" aria-hidden />
              <span>셔플</span>
            </button>
            </>}
            <button type="button" aria-label="곡 목록 닫기" onClick={() => setList(false)} className="grid size-8 shrink-0 place-items-center rounded-full border border-ink/18 bg-ink/[0.06] text-ink/80 transition-colors active:bg-ink/15 max-[900px]:grid">
              <X className="size-4" aria-hidden />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 rounded-lg bg-ink/[0.06] p-1">
          {['재생 순서', '좋아요'].map((label, i) => (
            <button key={label} type="button" aria-pressed={queued === (i === 0)}
              onClick={() => { setQueued(i === 0); setQ(''); }}
              className={cn('rounded-md py-2 text-[13px] font-semibold transition-colors',
                queued === (i === 0) ? 'bg-surface-2 text-accent shadow-sm' : 'text-ink/60 hover:text-ink')}>
              {label}
            </button>
          ))}
        </div>
        <label className={cn('hardware-well group flex h-10 items-center gap-2.5 border border-ink/[0.14] pl-3.5 pr-2.5 transition-colors focus-within:border-accent/65', isSwiss ? 'rounded-md' : 'rounded-xl')}>
          <Search className="size-4 shrink-0 text-ink/50 transition-colors group-focus-within:text-accent" aria-hidden />
          <span className="sr-only">곡 목록에서 찾기</span>
          <input
            id="q"
            value={q}
            onChange={e => setQ(e.target.value)}
            onKeyDown={onKey}
            placeholder="곡 제목, 아티스트, 앨범 검색"
            autoComplete="off"
            spellCheck={false}
            className="w-full bg-transparent text-[13.5px] text-ink outline-none placeholder:text-ink/42"
          />
          {q
            ? <button type="button" aria-label="검색어 지우기" onClick={() => setQ('')} className="grid size-6 shrink-0 place-items-center rounded-full bg-ink/10 text-ink/70 hover:text-ink"><X className="size-3.5" /></button>
            : <Kbd>/</Kbd>}
        </label>

        {!queued && <div role="tablist" aria-label="묶음" className="flex gap-1.5">
          {TABS.map(([key, label]) => {
            const on = tab === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setTab(key)}
                className={cn('relative px-3.5 py-1.5 text-[12.5px] font-medium transition-colors', isSwiss ? 'rounded-[4px]' : 'rounded-full', on ? 'text-room' : 'text-ink/68 hover:text-ink')}
              >
                {on && <motion.span layoutId="tab" className={cn('absolute inset-0 bg-ink', isSwiss ? 'rounded-[4px]' : 'rounded-full')} transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
                <span className="relative">
                  {label}
                  {key !== 'all' && <span className={cn('ml-1.5 font-mono text-[10.5px] tabular-nums', on ? 'text-room/65' : 'text-ink/45')}>{count[key]}</span>}
                </span>
              </button>
            );
          })}
        </div>}
      </header>

      {words.length > 0 && rows.length > 0 && (
        <p className="relative flex items-center gap-1.5 px-5 pb-2 pt-1.5 text-[12px] text-ink/55">
          <span><span className="font-medium text-ink">{rows.length}</span>곡 찾음</span>
          <span className="ml-auto flex items-center gap-1"><Kbd>↑</Kbd><Kbd>↓</Kbd> 고르기</span>
          <span className="ml-2 flex items-center gap-1"><Kbd>Enter</Kbd> 재생</span>
        </p>
      )}
      {!queued && tab === 'all' && sort === 'default' && sections.length > 0 && (
        <p aria-hidden className="relative flex items-center gap-2.5 px-5 pt-2 font-mono text-[10.5px] uppercase tracking-[0.14em] text-ink/52">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={group} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.13 }}>{GROUPS[group]}</motion.span>
          </AnimatePresence>
          <i className="h-px grow bg-ink/10" />
        </p>
      )}

      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        {/* Live GPU cursor specular spotlight gliding behind hovered rows */}
        <div
          ref={sheen}
          aria-hidden
          className="pointer-events-none absolute left-0 top-0 z-0 h-[220px] w-[320px] rounded-full opacity-0 will-change-transform"
          style={{
            background: isSwiss
              ? 'radial-gradient(circle, rgb(217 70 18 / 0.14), transparent 68%)'
              : 'radial-gradient(circle, color-mix(in oklab, var(--accent) 18%, transparent), transparent 68%)',
          }}
        />
        <div
          ref={body}
          onScroll={onScroll}
          className="thin-scroll relative z-10 min-h-0 flex-1 overflow-x-hidden overflow-y-auto pl-2.5 pr-4 pb-12 pt-2.5 scroll-pb-12 scroll-pt-5 [mask-image:linear-gradient(to_bottom,transparent,black_0.75rem,black_calc(100%-3rem),transparent)]"
        >
          {sections.map((sec, n) => (
            <section key={`${sec.group}-${n}`} aria-label={queued ? '재생 순서' : GROUPS[sec.group]}>
              {!queued && tab === 'all' && sort === 'default' && n > 0 && (
                <h3 data-head aria-hidden className="flex items-center gap-2.5 px-2.5 pb-2 pt-5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-ink/52">
                  {GROUPS[sec.group]}
                  <i className="h-px grow bg-ink/10" />
                </h3>
              )}
              {sec.rows.map(r => <Row queued={queued} number={r.k + 1} key={r.t.id} t={r.t} i={r.i} words={words} cursor={cursor === r.k} />)}
            </section>
          ))}
          {!rows.length && (words.length ? (
            <div className="grid justify-items-center gap-3 px-6 pt-16 text-center">
              <SearchX className="size-7 text-ink/28" aria-hidden />
              <p className="text-[13.5px] leading-relaxed text-ink/65">“{q.trim()}”에 맞는 곡이 곡 목록에 없습니다.<br />다른 음악은 메인 페이지에서 찾을 수 있습니다.</p>
              <button
                type="button"
                onClick={() => { useStore.setState({ page: '검색' }); setView('home'); if (narrow()) setList(false); }}
                className={cn('mt-1 h-9 border border-[var(--border-strong)] px-4 text-[13px] font-medium text-ink/85 hover:border-accent/55 hover:text-accent', isSwiss ? 'rounded-[5px]' : 'rounded-full')}
              >
                전체 검색에서 찾기
              </button>
            </div>
          ) : queued ? <p className="p-6 text-center text-sm">재생할 곡을 선택해 주세요.</p> : (
            <p className="px-6 pt-16 text-center text-[13.5px] leading-relaxed text-ink/65">아직 좋아요한 곡이 없습니다.<br />메인 페이지에서 하트를 누르면 여기에 들어옵니다.</p>
          ))}
        </div>
      </div>

      <AnimatePresence>
        {away && (
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            onClick={() => body.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' })}
            className="absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-accent py-2 pl-3 pr-3.5 text-[12.5px] font-semibold text-room shadow-lg"
          >
            {away === 'up' ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" />}
            듣는 곡으로
          </motion.button>
        )}
      </AnimatePresence>
    </motion.aside>
  );
}
