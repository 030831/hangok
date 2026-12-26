import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, ChevronLeft, ChevronRight, CircleMinus, Dices, Disc3, LayoutGrid, Library, List, Pause, Play, Radio, RefreshCw, Search, Shuffle, SlidersHorizontal, Sparkles, Undo2, X } from 'lucide-react';
import { drop, save, saved, useStore, cn } from '../store';
import { byline, cover, headline, play, setView, toggle } from '../player';
import { search, shuffled, spread, today } from '../catalogue';
import {
  artistKey,
  buildClassicalSubMixes,
  buildCuratedMixes,
  CLASSICAL_SUBS,
  isClassicalTrack,
  readHistory,
  recommend,
  similarTracks,
  type ClassicalSub,
  type HistoryProfile,
  type Mode,
  type Mood,
  type PickTrack,
} from '../discovery';
import { Heart } from './ui';
import { VortexPortal } from './Vortex';

const HISTORY = 'hangok.privateHistory.1';
const HIDDEN = 'hangok.hide.1';
const RECENT = 'hangok.discovery.2';
const modes: readonly [Mode, string][] = [
  ['mix', '취향 믹스'],
  ['new', '안 들은 곡'],
  ['artist', '새 아티스트'],
  ['gems', '숨은 명곡'],
];
const moods: readonly [Mood, string][] = [
  ['all', '전체 무드'],
  ['classical', '고전 피아노'],
  ['warm', '발라드 · 가요'],
  ['energy', '랩 · 록 · J-Rock'],
  ['night', '심야 · 잔잔'],
  ['focus', '집중 · OST'],
];
const SHORT_CAT: Record<string, string> = {
  ballad: 'K-발라드',
  classical: '고전 피아노',
  rap_rock: '랩·록',
  indie: '외국 팝·인디',
  score: 'OST',
  jpop: 'J-Rock',
  jazz: '재즈·로파이',
};
const SHORT_SUB: Record<ClassicalSub, string> = {
  storm: '격정·기교',
  moonlight: '달빛·몽환',
  nocturne: '서정·야상곡',
  grand: '협주곡·바로크',
};
const COMPOSER_FILTERS: readonly { id: string; label: string; match: string[] }[] = [
  { id: 'all', label: '전체', match: [] },
  { id: 'chopin', label: '쇼팽', match: ['frédéric chopin'] },
  { id: 'liszt', label: '리스트', match: ['franz liszt'] },
  { id: 'beethoven', label: '베토벤', match: ['ludwig van beethoven'] },
  { id: 'debussy', label: '드뷔시', match: ['claude debussy'] },
  { id: 'rachmaninoff', label: '라흐마니노프', match: ['sergei rachmaninoff'] },
  { id: 'ravel', label: '라벨', match: ['maurice ravel'] },
  { id: 'bach', label: '바흐', match: ['johann sebastian bach'] },
  { id: 'mozart', label: '모차르트', match: ['wolfgang amadeus mozart'] },
  { id: 'brahms', label: '브람스', match: ['johannes brahms'] },
  { id: 'romantic', label: '슈베르트·슈만', match: ['franz schubert', 'robert schumann', 'felix mendelssohn', 'edvard grieg'] },
  { id: 'etc', label: '러시아·기타', match: ['pyotr ilyich tchaikovsky', 'sergei prokofiev', 'alexander scriabin', 'modest mussorgsky', 'erik satie', 'antonio vivaldi', 'nikolai rimsky-korsakov', 'camille saint-saëns', 'györgy ligeti', 'vladimir horowitz', 'hayato sumino', 'christoph willibald gluck'] },
];
const neighbours: Record<string, string[]> = {
  rap_rock: ['Witt Lowry', 'grandson', 'Nothing But Thieves', 'The Score', 'Woodkid', 'Ren'],
  score: ['Ólafur Arnalds', 'Hildur Guðnadóttir', 'Lorne Balfe', 'Austin Wintory', 'Kevin Penkin', 'Jo Yeong Wook'],
  ballad: ['정승환', '하동균', '이진성', '이소라', '나얼', '김필'],
  classical: ['Seong-Jin Cho', 'Yunchan Lim', 'Krystian Zimerman', 'Martha Argerich', 'Daniil Trifonov', 'Evgeny Kissin', 'Yuja Wang', 'Víkingur Ólafsson', 'Bruce Liu', 'Khatia Buniatishvili'],
  jpop: ['Vaundy', 'Aimer', 'Eve', 'Yorushika', 'BUMP OF CHICKEN', 'milet'],
  jazz: ['Hania Rani', 'Bill Evans', 'Yussef Dayes', 'Uyama Hiroto', 'Hiromi', 'GoGo Penguin'],
  indie: ['Men I Trust', 'The Marías', 'Beach House', 'The Black Skirts', 'M83', 'HYUKOH'],
};

function MiniBars() {
  return (
    <span className="flex h-3 items-end gap-[2px]" aria-hidden>
      {[0, 0.3, 0.15].map(d => (
        <i key={d} className="h-full w-[2px] origin-bottom animate-eq rounded-full bg-current" style={{ animationDelay: `-${d}s` }} />
      ))}
    </span>
  );
}

export function Discovery({
  taste,
}: {
  taste: { discover: PickTrack[]; forgotten?: PickTrack[]; categories?: { id: string; label: string }[] };
}) {
  const tracks = useStore(s => s.tracks);
  const base = useStore(s => s.base);
  const linked = useStore(s => s.linked);
  const vortexOn = useStore(s => s.vortexOn);
  const isSwiss = useStore(s => s.look === 'swiss');
  const activeTrack = useStore(s => s.queue[s.i]);
  const current = activeTrack?.id;
  const playing = useStore(s => s.intent);
  const [profile, setProfile] = useState(() => saved<HistoryProfile | null>(HISTORY, null));
  const [hidden, setHidden] = useState(() => saved<string[]>(HIDDEN, []));
  const [recent, setRecent] = useState(() => saved<string[]>(RECENT, []));
  const [mode, setMode] = useState<Mode>('mix');
  const [mood, setMood] = useState<Mood>('all');
  const [cat, setCat] = useState('all');
  const [classicalSub, setClassicalSub] = useState<ClassicalSub | 'all'>('all');
  const [browseAll, setBrowseAll] = useState(false);
  const [composerFilter, setComposerFilter] = useState('all');
  const [catalogQuery, setCatalogQuery] = useState('');
  const [spin, setSpin] = useState(0);
  const [settings, setSettings] = useState(false);
  const [message, setMessage] = useState('');
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [extra, setExtra] = useState<PickTrack[]>([]);
  const [cursor, setCursor] = useState(0);
  const [status, setStatus] = useState('');
  const cats = taste.categories ?? [];

  const inClassical = mood === 'classical' || cat === 'classical';
  const activeClassicalSub: ClassicalSub | 'all' = inClassical ? classicalSub : 'all';

  // Unified real playable track pool across all 7 genres (including 164 classical piano masterpieces) + forgotten gems + extra Spotify hits
  const allPool = useMemo(() => {
    const libIds = new Set(tracks.map(t => t.id));
    const forgottenPool: PickTrack[] = (taste.forgotten ?? []).map(t => ({
      ...t,
      source: 'forgotten' as const,
      note: t.note ? `청취 기록 숨은 곡 · ${t.note}` : '청취 기록에 남은 숨은 곡',
    }));
    const pianoPool: PickTrack[] = base
      .filter(t => t.group === 'keys' && !libIds.has(t.id))
      .map(t => ({ ...t, category: 'classical', source: 'piano' as const, note: '고전 피아노 · 클래식 명곡' }));
    const seen = new Set<string>();
    const combined: PickTrack[] = [];
    for (const t of [...extra, ...taste.discover, ...forgottenPool, ...pianoPool]) {
      if (seen.has(t.id)) continue;
      seen.add(t.id);
      combined.push(t);
    }
    return combined;
  }, [extra, taste, base, tracks]);

  const classicalPool = useMemo(
    () => allPool.filter(t => isClassicalTrack(t)),
    [allPool],
  );
  const classicalSubCounts = useMemo(() => {
    const map: Record<ClassicalSub, number> = { storm: 0, moonlight: 0, nocturne: 0, grand: 0 };
    for (const t of classicalPool) if (t.sub) map[t.sub]++;
    return map;
  }, [classicalPool]);

  const pool = useMemo(
    () => allPool.filter(t => cat === 'all' || cat === t.category),
    [cat, allPool],
  );

  // Scoped classical/category catalog when user toggles "전체 N곡 보기" — spread apart so identical album covers never bunch up
  const scopedCatalog = useMemo(() => {
    const hiddenSet = new Set(hidden);
    const baseList = inClassical ? classicalPool : pool;
    const bySub = activeClassicalSub === 'all'
      ? baseList
      : baseList.filter(t => t.sub === activeClassicalSub);
    return spread(bySub.filter(t => !hiddenSet.has(t.id))) as PickTrack[];
  }, [inClassical, classicalPool, pool, activeClassicalSub, hidden]);

  const composerCounts = useMemo(() => {
    const counts: Record<string, number> = { all: scopedCatalog.length };
    for (const cf of COMPOSER_FILTERS) {
      if (!cf.match.length) continue;
      const set = new Set(cf.match);
      counts[cf.id] = scopedCatalog.filter(t => set.has(artistKey(t.artists[0] ?? ''))).length;
    }
    return counts;
  }, [scopedCatalog]);

  const filteredCatalog = useMemo(() => {
    let list = scopedCatalog;
    if (inClassical && composerFilter !== 'all') {
      const group = COMPOSER_FILTERS.find(f => f.id === composerFilter);
      if (group?.match.length) {
        const set = new Set(group.match);
        list = list.filter(t => set.has(artistKey(t.artists[0] ?? '')));
      }
    }
    const q = catalogQuery.trim().toLowerCase();
    if (q) {
      const tokens = q.split(/\s+/);
      list = list.filter(t => {
        const hay = [t.alt, t.title, t.album, t.note, ...t.artists].join(' ').toLowerCase();
        return tokens.every(tok => hay.includes(tok));
      });
    }
    return spread(list) as PickTrack[];
  }, [scopedCatalog, inClassical, composerFilter, catalogQuery]);

  const batchSize = inClassical ? 21 : cat === 'all' ? 16 : 11;
  const batch = useMemo(
    () => recommend(pool, tracks, profile, mode, hidden, recent, today() + spin, batchSize, mood, activeClassicalSub),
    [pool, tracks, profile, mode, hidden, recent, spin, batchSize, mood, activeClassicalSub],
  );
  const curatedMixes = useMemo(
    () => (inClassical
      ? buildClassicalSubMixes(taste.discover, base, tracks, today() + spin)
      : buildCuratedMixes(taste.discover, taste.forgotten ?? [], base, tracks, today() + spin)),
    [inClassical, taste, base, tracks, spin],
  );
  const similar = useMemo(
    () => similarTracks(activeTrack, allPool, tracks, 10),
    [activeTrack, allPool, tracks],
  );

  const [spot, setSpot] = useState(0);
  const [rows, setRows] = useState(() => saved('hangok.rows', false));
  const index = spot < batch.length ? spot : 0;
  const first = batch[index];
  const change = (step: number) => setSpot((index + step + batch.length) % batch.length);
  const seenArtists = useMemo(() => new Set(tracks.flatMap(t => t.artists.map(artistKey))), [tracks]);
  const why = first && (
    first.source === 'forgotten'
      ? first.note
      : first.category === 'classical' && first.note
        ? first.note
        : profile && (profile.artists[artistKey(first.artists[0])] ?? 0) >= 2
          ? '청취 기록에서 자주 들은 아티스트예요.'
          : seenArtists.has(artistKey(first.artists[0])) ? '보관함에 있는 아티스트의 곡이에요.' : first.note
  );
  const label = (t: PickTrack) => cats.find(c => c.id === t.category)?.label;
  const shortLabel = (t: PickTrack) => {
    if (inClassical && t.sub) return SHORT_SUB[t.sub];
    return (t.category && SHORT_CAT[t.category]) || label(t) || (t.source === 'forgotten' ? '숨은 명곡' : t.len);
  };
  const divePool = inClassical ? scopedCatalog : (pool.length ? pool : tracks);
  const isFirstPlaying = !!first && current === first.id && playing;
  const canBrowseAll = scopedCatalog.length > batch.length;

  function start(i: number) {
    if (current === batch[i].id) return toggle();
    const queue = [...batch.slice(index), ...batch.slice(0, index)];
    play(queue, (i - index + batch.length) % batch.length, inClassical ? '고전 피아노 발견' : '발견');
  }

  function startCatalog(list: PickTrack[], i: number) {
    if (current === list[i].id) return toggle();
    const labelName = inClassical
      ? (activeClassicalSub === 'all' ? '고전 피아노 전체' : CLASSICAL_SUBS.find(s => s.id === activeClassicalSub)?.label ?? '고전 피아노')
      : '전체 카탈로그';
    play(list, i, labelName);
  }

  function playCatalogShuffled() {
    if (!filteredCatalog.length) return;
    const mix = shuffled(filteredCatalog, Date.now() & 0x7fffffff);
    play(mix, 0, inClassical ? '고전 피아노 셔플' : '전체 셔플');
    setView('play');
  }

  function diveRandom() {
    if (!divePool.length) return;
    play(divePool, Math.floor(Math.random() * divePool.length), inClassical ? '고전 피아노 랜덤 다이브' : '랜덤 다이브');
    setView('play');
  }

  const hide = (ids: string[]) => { setHidden(ids); save(HIDDEN, ids); };
  function refresh() {
    const seen = [...new Set([...batch.map(t => t.id), ...recent])].slice(0, 120);
    setRecent(seen);
    save(RECENT, seen);
    setSpot(0);
    setSpin(n => n + 1);
  }
  async function upload(file: File) {
    setReading(true);
    setMessage('기록을 읽고 있어요…');
    try {
      const data = await readHistory(file);
      setProfile(data);
      save(HISTORY, data);
      setMessage(saved(HISTORY, null) ? '' : '저장 공간이 부족해 이 화면에서만 적용됩니다.');
    } catch { setMessage('Spotify 확장 스트리밍 기록 ZIP인지 확인해 주세요. 최대 48MB까지 읽을 수 있어요.'); } finally { setReading(false); }
  }
  async function expand() {
    setBusy(true);
    setStatus('');
    const choices = cat === 'all' ? cats : cats.filter(c => c.id === cat);
    const known = new Set([...tracks.flatMap(t => t.artists.map(artistKey)), ...Object.keys(profile?.artists ?? {})]);
    const seeds = choices.flatMap((c, i) => {
      const names = neighbours[c.id] ?? [];
      return names.map((_, j) => ({ c, name: names[(today() + cursor + i + j) % names.length], j }));
    }).sort((a, b) => a.j - b.j);
    const used = new Set(extra.map(t => t.category + ':' + artistKey(t.artists[0])));
    const added: PickTrack[] = [];
    try {
      for (const { c, name } of seeds.filter(s => !used.has(s.c.id + ':' + artistKey(s.name)) &&
          (mode !== 'artist' || !known.has(artistKey(s.name)))).slice(0, 3)) {
        const result = await search('artist:"' + name + '"');
        if (result.error) { setStatus(result.error); return; }
        for (const t of result.tracks.filter(t => artistKey(t.artists[0]) === artistKey(name)).slice(0, 4)) {
          if (!pool.some(p => p.id === t.id) && !added.some(p => p.id === t.id))
            added.push({ ...t, category: c.id, note: c.label + '에서 더 찾아본 곡' });
        }
      }
      setExtra(prev => [...added, ...prev]);
      setStatus(added.length ? '추천 후보에 ' + added.length + '곡을 더했어요.' : '지금 조건에서 더 찾은 곡이 없어요.');
      if (added.length) refresh();
    } catch { setStatus('Spotify 검색에 실패했어요. 잠시 뒤 다시 시도해 주세요.'); }
    finally { setCursor(n => n + 1); setBusy(false); }
  }

  const pillBtn = cn(
    'inline-flex shrink-0 items-center justify-center gap-1.5 px-4 min-h-9 text-[13px] font-semibold transition-colors',
    isSwiss ? 'rounded-[5px]' : 'rounded-full',
  );
  const viewToggleBtn = cn(
    'grid size-9 shrink-0 place-items-center border border-[var(--border-subtle)] bg-ink/[0.03] text-[var(--muted)] transition-colors hover:border-[var(--border-strong)] hover:text-ink',
    isSwiss ? 'rounded-[5px]' : 'rounded-full',
  );

  const renderSleeveCard = (
    t: PickTrack,
    orderIndex: number,
    onPlay: () => void,
    allowHide: boolean,
  ) => {
    const isCurrent = current === t.id;
    const isPlaying = isCurrent && playing;
    return (
      <div key={t.id} className="song" data-current={isCurrent} data-playing={isPlaying ? 'true' : undefined}>
        {isSwiss && (
          <span className="song-catalog-idx">{String(orderIndex + 1).padStart(2, '0')}</span>
        )}
        <button type="button" className="song-start" onClick={onPlay}>
          <span className="sleeve-wrap">
            <span className="sleeve-vinyl" aria-hidden><i /></span>
            <span className="artwork">
              {t.cover && <img loading="lazy" alt="" src={cover(t, '1e02')} />}
              <span className="artwork-play">
                {isPlaying ? <MiniBars /> : <Play size={16} fill="currentColor" className="translate-x-px" aria-hidden />}
              </span>
            </span>
          </span>
          <span className="song-copy">
            <b title={headline(t)}>{headline(t)}</b>
            <span title={byline(t)}>{byline(t)}</span>
          </span>
        </button>
        <div className="song-meta">
          <span className="genre-chip">{shortLabel(t)}</span>
          <div className="flex shrink-0 items-center gap-1.5">
            <span>{t.len}</span>
            <Heart t={t} className="save-song" />
          </div>
        </div>
        {allowHide && (
          <button type="button" className="skip-song" aria-label={t.title + ' 숨기기'} title="이 곡 숨기기" onClick={() => hide([...hidden, t.id])}>
            <CircleMinus size={15} aria-hidden />
          </button>
        )}
      </div>
    );
  };

  const renderListRow = (
    t: PickTrack,
    orderIndex: number,
    onPlay: () => void,
    allowHide: boolean,
  ) => {
    const isCurrent = current === t.id;
    const isPlaying = isCurrent && playing;
    return (
      <div key={t.id} className="song" data-current={isCurrent}>
        <button type="button" className="song-start" onClick={onPlay}>
          <span className={cn('hidden w-7 shrink-0 font-mono text-[11px] tabular-nums sm:inline', isCurrent ? 'text-accent font-semibold' : 'text-[var(--faint)]')}>
            {String(orderIndex + 1).padStart(2, '0')}
          </span>
          <span className="artwork">
            {t.cover && <img loading="lazy" alt="" src={cover(t, '1e02')} />}
            <span className="artwork-play">
              {isPlaying ? <MiniBars /> : <Play size={16} fill="currentColor" className="translate-x-px" aria-hidden />}
            </span>
          </span>
          <span className="song-copy">
            <b title={headline(t)}>{headline(t)}</b>
            <span title={byline(t)}>{byline(t)}</span>
          </span>
          <span className="hidden items-center gap-2 font-mono text-[11px] tabular-nums text-[var(--faint)] md:flex">
            {shortLabel(t) && (
              <span className={cn('border border-[var(--border-subtle)] px-2 py-0.5 font-sans text-[11px] text-[var(--muted)]', isSwiss ? 'rounded-[4px]' : 'rounded-full')}>
                {shortLabel(t)}
              </span>
            )}
            <span className="w-10 text-right">{t.len}</span>
          </span>
        </button>
        <Heart t={t} className="save-song size-9 shrink-0" />
        {allowHide && (
          <button type="button" className="skip-song" aria-label={t.title + ' 숨기기'} title="이 곡 숨기기" onClick={() => hide([...hidden, t.id])}>
            <CircleMinus size={16} aria-hidden />
          </button>
        )}
      </div>
    );
  };

  return (
    <section aria-label="맞춤 추천" className="discovery min-w-0">
      {/* Clean Editorial Discovery Header */}
      <div className="discovery-head mb-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 flex-wrap items-baseline gap-2.5">
          <h1 className="type-display text-[1.75rem] leading-none text-ink sm:text-[2.05rem]">발견</h1>
          <span
            className={cn(
              'inline-flex items-center gap-1.5 border border-[var(--border-subtle)] bg-ink/[0.035] px-2.5 py-0.5 text-[11px] font-medium text-[var(--muted)]',
              isSwiss ? 'rounded-[4px]' : 'rounded-full',
            )}
          >
            <i className={cn('size-1.5 rounded-full', profile ? 'bg-accent' : 'bg-ink/38')} aria-hidden />
            {inClassical
              ? `고전 피아노 ${classicalPool.length}곡 큐레이션`
              : profile ? `청취 기록 반영 · ${allPool.length}곡` : `${allPool.length}곡 큐레이션`}
          </span>
        </div>
        <div className="mix-controls">
          <div className="mode-switch">
            {modes.map(([id, title]) => (
              <button
                key={id}
                type="button"
                disabled={busy}
                aria-pressed={mode === id}
                onClick={() => { setMode(id); setSpot(0); setStatus(''); }}
              >
                {title}
              </button>
            ))}
          </div>
          <label className="genre-picker">
            <span>{cats.find(c => c.id === cat)?.label ?? '모든 장르'}</span>
            <ChevronDown size={14} aria-hidden />
            <select
              aria-label="추천 장르"
              value={cat}
              disabled={busy}
              onChange={e => {
                const nextCat = e.target.value;
                setCat(nextCat);
                setSpot(0);
                setStatus('');
                if (nextCat !== 'classical' && mood !== 'classical') {
                  setBrowseAll(false);
                  setComposerFilter('all');
                  setCatalogQuery('');
                }
              }}
            >
              <option value="all">모든 장르</option>
              {cats.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </label>
          <button type="button" className="history-button" aria-expanded={settings} onClick={() => setSettings(!settings)}>
            <SlidersHorizontal size={14} aria-hidden />
            {profile ? '기록 적용 중' : '내 청취 기록'}
          </button>
        </div>
      </div>

      {/* Compact Mood Filter Strip */}
      <div className="mood-bar mb-2 flex items-center gap-1.5 overflow-x-auto pb-0.5 pr-6 [mask-image:linear-gradient(to_right,black_calc(100%-1.75rem),transparent)] [scrollbar-width:none] sm:pr-0 sm:[mask-image:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="무드 필터">
        {moods.map(([id, text]) => {
          const on = mood === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              onClick={() => {
                setMood(id);
                setSpot(0);
                if (id !== 'classical' && cat !== 'classical') {
                  setBrowseAll(false);
                  setComposerFilter('all');
                  setCatalogQuery('');
                }
              }}
              className={cn(
                'relative inline-flex h-7 shrink-0 items-center gap-1.5 px-3 text-[12px] font-medium transition-colors',
                isSwiss ? 'rounded-[4px]' : 'rounded-full',
                on ? 'text-accent font-semibold' : 'text-[var(--muted)] hover:text-ink',
              )}
            >
              {on && (
                <motion.span
                  layoutId="mood-pill"
                  transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                  className={cn(
                    'pointer-events-none absolute inset-0 border border-accent/45 bg-accent/[0.12]',
                    isSwiss ? 'rounded-[4px]' : 'rounded-full',
                  )}
                />
              )}
              <span className="relative z-10">{text}</span>
              {id === 'classical' && (
                <span className="relative z-10 font-mono text-[10px] tabular-nums opacity-70">{classicalPool.length}</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Classical Piano Sub-Mood Filter Strip (appears cleanly whenever exploring classical piano) */}
      {inClassical && (
        <div
          className="mb-3 flex items-center gap-1.5 overflow-x-auto pb-0.5 pr-6 [mask-image:linear-gradient(to_right,black_calc(100%-1.75rem),transparent)] [scrollbar-width:none] sm:pr-0 sm:[mask-image:none] [&::-webkit-scrollbar]:hidden"
          role="group"
          aria-label="고전 피아노 세부 결 필터"
        >
          <button
            type="button"
            aria-pressed={activeClassicalSub === 'all'}
            onClick={() => { setClassicalSub('all'); setSpot(0); }}
            className={cn(
              'inline-flex h-7 shrink-0 items-center gap-1.5 border px-2.5 text-[11.5px] font-medium transition-colors',
              isSwiss ? 'rounded-[4px]' : 'rounded-full',
              activeClassicalSub === 'all'
                ? 'border-accent/55 bg-accent/[0.14] text-accent font-semibold'
                : 'border-[var(--border-subtle)] bg-ink/[0.03] text-[var(--muted)] hover:border-[var(--border-strong)] hover:text-ink',
            )}
          >
            <span>전체 클래식</span>
            <span className="font-mono text-[10px] tabular-nums opacity-75">{classicalPool.length}</span>
          </button>
          {CLASSICAL_SUBS.map(sub => {
            const on = activeClassicalSub === sub.id;
            return (
              <button
                key={sub.id}
                type="button"
                aria-pressed={on}
                onClick={() => { setClassicalSub(sub.id); setSpot(0); }}
                className={cn(
                  'inline-flex h-7 shrink-0 items-center gap-1.5 border px-2.5 text-[11.5px] font-medium transition-colors',
                  isSwiss ? 'rounded-[4px]' : 'rounded-full',
                  on
                    ? 'border-accent/55 bg-accent/[0.14] text-accent font-semibold'
                    : 'border-[var(--border-subtle)] bg-ink/[0.03] text-[var(--muted)] hover:border-[var(--border-strong)] hover:text-ink',
                )}
              >
                <span>{sub.label}</span>
                <span className="font-mono text-[10px] tabular-nums opacity-75">{classicalSubCounts[sub.id]}</span>
              </button>
            );
          })}
        </div>
      )}

      {settings && (
        <div
          className={cn(
            'mb-3 border border-[var(--border-subtle)] bg-surface-2 p-4 text-[13px] leading-relaxed text-ink/90',
            isSwiss ? 'rounded-[6px]' : 'rounded-2xl',
          )}
        >
          <p className="font-semibold">
            {profile ? `${profile.ids.length.toLocaleString()}곡 · 30초 이상 재생 ${profile.plays.toLocaleString()}회` : '기본 추천은 보관함과 장르 큐레이션 데이터를 참고해요.'}
          </p>
          <p className="mt-1 text-[var(--muted)]">
            Spotify 확장 스트리밍 기록 ZIP을 선택하면 이 브라우저에 곡 ID와 아티스트별 집계만 저장해요. 원본 파일은 업로드하지 않아요.
          </p>
          <input
            className={cn(
              'mt-3 block w-full text-[12.5px] text-[var(--muted)] file:mr-3 file:border file:border-[var(--border-subtle)] file:bg-ink/[0.06] file:px-3 file:py-1.5 file:font-medium file:text-ink hover:file:bg-ink/[0.12]',
              isSwiss ? 'file:rounded-[5px]' : 'file:rounded-full',
            )}
            type="file"
            disabled={reading}
            aria-label="Spotify 기록 ZIP 선택"
            accept=".zip"
            onChange={e => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ''; }}
          />
          {message && <p role="status" className="mt-2 text-[12.5px] text-accent">{message}</p>}
          {profile && (
            <button type="button" disabled={reading} className="mt-3 text-[12.5px] font-medium text-[var(--muted)] underline hover:text-ink" onClick={() => { drop(HISTORY); setProfile(null); setMessage(''); }}>
              이 기기에서 기록 삭제
            </button>
          )}
        </div>
      )}

      {mode !== 'mix' && (
        <p className="mb-2.5 text-[12px] text-[var(--muted)]">
          {mode === 'gems'
            ? '보관함에 아직 없는 숨은 명곡과 새로운 결의 곡을 우선으로 골랐어요.'
            : `${profile ? '청취 기록과 보관함' : '보관함'}에 없는 ${mode === 'new' ? '곡' : '아티스트'}만 표시해요.${!profile ? ' 내 청취 기록에서 ZIP을 추가할 수 있어요.' : ''}`}
        </p>
      )}

      {first ? (
        <article className="spotlight" data-genre={first.category || 'ballad'}>
          <div className="spotlight-top">
            <div className="spotlight-kicker">
              <Disc3 size={14} className={isFirstPlaying ? 'animate-turn' : undefined} aria-hidden />
              <span>{inClassical ? '고전 피아노 큐레이션' : '오늘의 발견'}</span>
              {(inClassical && first.sub ? SHORT_SUB[first.sub] : (label(first) || (first.source === 'forgotten' ? '숨은 명곡' : ''))) && (
                <span className="spotlight-badge">
                  {inClassical && first.sub ? SHORT_SUB[first.sub] : (label(first) ?? '숨은 명곡')}
                </span>
              )}
            </div>
            {batch.length > 1 && (
              <div className="browse">
                <button type="button" aria-label="이전 추천곡 보기" onClick={() => change(-1)}><ChevronLeft size={16} aria-hidden /></button>
                <span>{String(index + 1).padStart(2, '0')} / {String(batch.length).padStart(2, '0')}</span>
                <button type="button" aria-label="다음 추천곡 보기" onClick={() => change(1)}><ChevronRight size={16} aria-hidden /></button>
              </div>
            )}
          </div>

          <div className="spotlight-body">
            <div className="sleeve-copy">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={first.id}
                  initial={{ opacity: 0, y: 7 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -5 }}
                  transition={{ duration: 0.2, ease: [0.2, 0.75, 0.2, 1] }}
                  aria-live="polite"
                  aria-atomic="true"
                >
                  <h2 title={headline(first)} className={headline(first).length > 17 ? 'long-title' : ''}>{headline(first)}</h2>
                  <p className="credits">{byline(first)}</p>
                  {why && <p className="why">{why}</p>}
                </motion.div>
              </AnimatePresence>
              <div className="spotlight-controls">
                <div className="feature-actions">
                  <button type="button" className="primary-play" onClick={() => start(index)}>
                    {isFirstPlaying ? <><Pause size={15} fill="currentColor" aria-hidden />일시정지</> : <><Play fill="currentColor" size={15} aria-hidden />재생</>}
                  </button>
                  <Heart t={first} className="spotlight-icon-btn size-11" />
                  <button type="button" className="spotlight-icon-btn size-11" title="이 곡 숨기기" aria-label={first.title + ' 숨기기'} onClick={() => hide([...hidden, first.id])}>
                    <CircleMinus size={18} aria-hidden />
                  </button>
                </div>
                {batch.length > 1 && (
                  <div className="browse browse-mobile">
                    <button type="button" aria-label="이전 추천곡 보기" onClick={() => change(-1)}><ChevronLeft size={16} aria-hidden /></button>
                    <span>{String(index + 1).padStart(2, '0')} / {String(batch.length).padStart(2, '0')}</span>
                    <button type="button" aria-label="다음 추천곡 보기" onClick={() => change(1)}><ChevronRight size={16} aria-hidden /></button>
                  </div>
                )}
              </div>
            </div>

            <div className="spotlight-stage">
              <AnimatePresence mode="wait" initial={false}>
                <motion.button
                  key={first.id}
                  type="button"
                  className="jacket"
                  data-spinning={isFirstPlaying ? 'true' : undefined}
                  initial={{ opacity: 0, x: 14, scale: 0.96 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: -10, scale: 0.97 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                  onClick={() => start(index)}
                  aria-label={headline(first) + ' 재생 전환'}
                >
                  <span className={cn('pressing', isFirstPlaying && 'animate-turn')}><i /></span>
                  {first.cover && <img alt="" src={cover(first, 'b273')} />}
                </motion.button>
              </AnimatePresence>
            </div>
          </div>
        </article>
      ) : (
        <p className="py-8 text-center text-[14px] text-[var(--muted)]">조건에 맞는 곡이 없어요. 다른 무드나 장르를 선택해 보세요.</p>
      )}

      <div className="shelf-title flex-wrap">
        <h2>
          {browseAll ? (inClassical ? '고전 피아노 전체 카탈로그' : '전체 카탈로그') : '이어 듣기'}
          <span>
            {browseAll
              ? `${filteredCatalog.length}곡`
              : inClassical
                ? `${Math.max(0, batch.length - 1)}곡 · 전체 ${scopedCatalog.length}곡`
                : `${Math.max(0, batch.length - 1)}곡`}
          </span>
        </h2>
        {canBrowseAll && (
          <button
            type="button"
            aria-pressed={browseAll}
            onClick={() => setBrowseAll(v => !v)}
            className={cn(
              'new-mix',
              browseAll && '!border-accent/55 !bg-accent/[0.12] !text-accent',
            )}
          >
            <Library size={14} aria-hidden />
            {browseAll ? (
              <span>추천 묶음</span>
            ) : (
              <>
                <span className="hidden sm:inline">전체 {scopedCatalog.length}곡 보기</span>
                <span className="sm:hidden">전체 {scopedCatalog.length}곡</span>
              </>
            )}
          </button>
        )}
        {!browseAll ? (
          <button type="button" className="new-mix" disabled={busy} onClick={refresh}>
            <RefreshCw size={14} aria-hidden />새로 추천
          </button>
        ) : (
          <button type="button" className="new-mix" disabled={!filteredCatalog.length} onClick={playCatalogShuffled}>
            <Shuffle size={14} aria-hidden />전체 셔플
          </button>
        )}
        <button
          type="button"
          className={viewToggleBtn}
          title={rows ? '표지로 보기' : '목록으로 보기'}
          aria-label={rows ? '표지로 보기' : '목록으로 보기'}
          onClick={() => { save('hangok.rows', !rows); setRows(!rows); }}
        >
          {rows ? <LayoutGrid size={16} aria-hidden /> : <List size={17} aria-hidden />}
        </button>
      </div>

      {/* Inline Composer + Search Bar when browsing full 100+ catalog */}
      {browseAll && (
        <div className={cn('mb-3.5 grid gap-2.5 border border-[var(--border-subtle)] bg-surface/80 p-3', isSwiss ? 'rounded-[6px]' : 'rounded-2xl')}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className={cn('flex h-9 min-w-[12rem] flex-1 items-center gap-2 border border-[var(--border-subtle)] bg-ink/[0.03] px-3 focus-within:border-accent/55', isSwiss ? 'rounded-[5px]' : 'rounded-full')}>
              <Search size={14} className="shrink-0 text-[var(--faint)]" aria-hidden />
              <input
                value={catalogQuery}
                onChange={e => setCatalogQuery(e.target.value)}
                placeholder="곡명·작곡가·피아니스트 검색 (예: 조성진, 임윤찬, 녹턴, 달빛)"
                className="w-full bg-transparent text-[12.5px] text-ink outline-none placeholder:text-[var(--faint)]"
              />
              {catalogQuery && (
                <button type="button" aria-label="검색어 지우기" onClick={() => setCatalogQuery('')} className="text-[var(--muted)] hover:text-ink">
                  <X size={13} />
                </button>
              )}
            </label>
            <button
              type="button"
              disabled={!filteredCatalog.length}
              onClick={() => { play(filteredCatalog, 0, inClassical ? '고전 피아노 카탈로그' : '전체 카탈로그'); setView('play'); }}
              className={cn(
                'inline-flex h-9 shrink-0 items-center gap-1.5 bg-accent px-3.5 text-[12px] font-semibold transition-[filter] hover:brightness-105 disabled:opacity-45',
                isSwiss ? 'rounded-[5px] text-white' : 'rounded-full text-room',
              )}
            >
              <Play size={13} fill="currentColor" aria-hidden />{filteredCatalog.length}곡 전체 재생
            </button>
          </div>
          {inClassical && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 pr-6 [mask-image:linear-gradient(to_right,black_calc(100%-1.75rem),transparent)] [scrollbar-width:none] sm:pr-0 sm:[mask-image:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="작곡가 필터">
              {COMPOSER_FILTERS.filter(cf => cf.id === 'all' || (composerCounts[cf.id] ?? 0) > 0).map(cf => {
                const on = composerFilter === cf.id;
                const count = composerCounts[cf.id] ?? 0;
                return (
                  <button
                    key={cf.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setComposerFilter(cf.id)}
                    className={cn(
                      'inline-flex h-7 shrink-0 items-center gap-1.5 border px-2.5 text-[11.5px] font-medium transition-colors',
                      isSwiss ? 'rounded-[4px]' : 'rounded-full',
                      on
                        ? 'border-accent/55 bg-accent/[0.14] text-accent font-semibold'
                        : 'border-[var(--border-subtle)] bg-ink/[0.025] text-[var(--muted)] hover:border-[var(--border-strong)] hover:text-ink',
                    )}
                  >
                    <span>{cf.label}</span>
                    <span className="font-mono text-[10px] tabular-nums opacity-70">{count}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {!!hidden.length && (
        <button type="button" className={cn(pillBtn, 'mb-3 border border-accent/35 bg-accent/10 text-accent hover:bg-accent/18')} onClick={() => hide(hidden.slice(0, -1))}>
          <Undo2 size={14} aria-hidden />숨김 취소 ({hidden.length})
        </button>
      )}

      {browseAll ? (
        filteredCatalog.length > 0 ? (
          <div className={rows ? 'song-list' : 'covers'}>
            {filteredCatalog.map((t, idx) =>
              rows
                ? renderListRow(t, idx, () => startCatalog(filteredCatalog, idx), true)
                : renderSleeveCard(t, idx, () => startCatalog(filteredCatalog, idx), true),
            )}
          </div>
        ) : (
          <p className="py-8 text-center text-[13.5px] text-[var(--muted)]">검색 조건에 맞는 곡이 없어요. 필터를 초기화해 보세요.</p>
        )
      ) : (
        <motion.div
          key={`${mode}-${mood}-${cat}-${activeClassicalSub}-${spin}-${rows ? 'r' : 'g'}`}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.2, 0.75, 0.2, 1] }}
          className={rows ? 'song-list' : 'covers'}
        >
          {batch.map((_, offset) => {
            const i = (index + offset + 1) % batch.length;
            if (i === index) return null;
            const t = batch[i];
            if (!rows) {
              return renderSleeveCard(t, offset, () => start(i), true);
            }
            const cardPos = offset <= index ? offset : offset - 1;
            return renderListRow(t, cardPos, () => start(i), true);
          })}
        </motion.div>
      )}

      {/* Section A: Curated Theme Mixes — Full Large Square 2x2 Album Mosaics (transforms into 4 Classical Sub-Theme Mixes when exploring classical!) */}
      {curatedMixes.length > 0 && (
        <section aria-label={inClassical ? '고전 피아노 테마별 믹스' : '오늘의 테마 믹스'} className="mt-9 border-t border-[var(--border-subtle)] pt-5">
          <div className="mb-3.5 flex items-baseline justify-between gap-3">
            <h2 className="flex items-center gap-2 font-sans text-[1.2rem] font-bold tracking-[-0.025em] text-ink">
              <Sparkles className="size-4 text-accent" aria-hidden />
              {inClassical ? '고전 피아노 테마별 믹스' : '오늘의 테마 믹스'}
            </h2>
            <span className="text-[12px] text-[var(--muted)]">클릭하면 바로 재생돼요</span>
          </div>
          <div className="mix-grid">
            {curatedMixes.map(mix => (
              <button
                key={mix.id}
                type="button"
                onClick={() => { play(mix.tracks, 0, mix.title); setView('play'); }}
                className={cn(
                  'mix-card group relative flex flex-col text-left transition-transform duration-200 hover:-translate-y-1',
                  isSwiss
                    ? 'rounded-[6px] border border-[var(--border-strong)] bg-surface-2 p-2.5'
                    : 'rounded-[14px] border border-[var(--border-subtle)] bg-surface/85 p-2.5 hover:border-[var(--border-strong)]',
                )}
              >
                <span className="mix-mosaic relative block aspect-square w-full overflow-hidden">
                  <span className="grid size-full grid-cols-2 grid-rows-2 gap-[2px] bg-black/30">
                    {mix.covers.slice(0, 4).map(tr => (
                      <img key={tr.id} src={cover(tr, '1e02')} alt="" loading="lazy" className="size-full object-cover transition-transform duration-500 ease-soft group-hover:scale-[1.04]" />
                    ))}
                  </span>
                  <span className="mix-mosaic-badge">
                    {mix.totalPool && mix.totalPool > mix.tracks.length
                      ? `${mix.tracks.length} / ${mix.totalPool}곡`
                      : `${mix.tracks.length}곡`}
                  </span>
                  <span
                    className={cn(
                      'mix-mosaic-play grid size-10 place-items-center bg-accent shadow-lg transition-transform duration-200 group-hover:scale-105',
                      isSwiss ? 'rounded-[5px] text-white' : 'rounded-full text-room',
                    )}
                  >
                    <Play className="size-4 translate-x-px fill-current" aria-hidden />
                  </span>
                </span>
                <span className="mt-2.5 block truncate text-[14.5px] font-bold leading-snug tracking-[-0.02em] text-ink transition-colors group-hover:text-accent">
                  {mix.title}
                </span>
                <span className="mt-0.5 line-clamp-2 text-[12px] leading-relaxed text-[var(--muted)]">{mix.subtitle}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Section B: Live Now-Playing Radio — Exact Same Large LP-Sleeve Grid (.covers) as 이어 듣기 */}
      {activeTrack && similar.length > 0 && (
        <section aria-label="지금 듣는 곡과 비슷한 결" className="mt-9 border-t border-[var(--border-subtle)] pt-5">
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="flex items-center gap-2 font-sans text-[1.2rem] font-bold tracking-[-0.025em] text-ink">
                <Radio className="size-4 text-accent" aria-hidden />
                <span className="truncate">지금 듣는 곡과 비슷한 결</span>
              </h2>
              <p className="mt-0.5 truncate text-[12.5px] text-[var(--muted)]">
                “{headline(activeTrack)}” 분위기에 맞춘 추천 {similar.length}곡
              </p>
            </div>
            <button
              type="button"
              onClick={() => { play(similar, 0, `${headline(activeTrack)} 라디오`); setView('play'); }}
              className={cn(
                'inline-flex h-8 shrink-0 items-center gap-1.5 border border-accent/40 bg-accent/12 px-3.5 text-[12px] font-semibold text-accent transition-colors hover:bg-accent',
                isSwiss ? 'rounded-[5px] hover:text-white' : 'rounded-full hover:text-room',
              )}
            >
              <Play className="size-3 fill-current" aria-hidden />라디오 재생
            </button>
          </div>
          <div className="covers">
            {similar.slice(0, 5).map((t, idx) =>
              renderSleeveCard(
                t,
                idx,
                () => (current === t.id ? toggle() : play(similar, idx, `${headline(activeTrack)} 라디오`)),
                false,
              ),
            )}
          </div>
        </section>
      )}

      {/* Seamless Interactive 3D Vortex Random Dive Portal */}
      {vortexOn && (
        <section aria-label="블랙홀 랜덤 다이브" className="vortex-showcase mt-9">
          <div className="vortex-copy grid gap-2.5">
            <h3 className="type-display text-[clamp(1.35rem,2.4cqw,1.8rem)] leading-tight text-ink">우연한 한 곡으로 빠져들기</h3>
            <p className="max-w-[38ch] text-[13.5px] leading-relaxed text-[var(--muted)]">
              현재 선택한 장르·취향 후보 {divePool.length}곡 중 한 곡을 뽑아 3D 턴테이블에 바로 올립니다.
            </p>
            <div className="mt-1.5">
              <button
                type="button"
                onClick={diveRandom}
                className={cn(
                  pillBtn,
                  'h-10 px-5 transition-all hover:brightness-105',
                  isSwiss
                    ? 'bg-accent text-white'
                    : 'bg-accent text-room',
                )}
              >
                <Dices size={15} aria-hidden />랜덤 다이브
              </button>
            </div>
          </div>
          <div className="vortex-aperture">
            <VortexPortal width={380} height={215} ariaLabel="랜덤 한 곡 재생" onClick={diveRandom} />
          </div>
        </section>
      )}

      <div className="my-6 flex flex-col items-center gap-2 text-center">
        {linked ? (
          <button type="button" disabled={busy} className={cn(pillBtn, 'border border-accent/35 bg-accent/10 text-accent hover:bg-accent/18 disabled:opacity-50')} onClick={expand}>
            {busy ? '검색 중…' : 'Spotify에서 더 찾기'}
          </button>
        ) : (
          <button type="button" className={cn(pillBtn, 'border border-[var(--border-subtle)] bg-ink/[0.04] text-ink/85 hover:border-accent/50 hover:text-accent')} onClick={() => useStore.setState({ setupOpen: true })}>
            Spotify 연결해 더 찾기
          </button>
        )}
        {status && <p role="status" className="text-[13px] text-[var(--muted)]">{status}</p>}
      </div>
    </section>
  );
}
