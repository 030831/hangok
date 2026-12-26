import type { Track } from './store';

export type ClassicalSub = 'storm' | 'moonlight' | 'nocturne' | 'grand';
export type PickTrack = Track & {
  category?: string;
  sub?: ClassicalSub;
  note?: string;
  source?: 'discover' | 'forgotten' | 'piano';
};
export type HistoryProfile = { ids: string[]; artists: Record<string, number>; plays: number };
export type Mode = 'mix' | 'new' | 'artist' | 'gems';
export type Mood = 'all' | 'classical' | 'night' | 'focus' | 'energy' | 'warm';
export type CuratedMix = {
  id: string;
  title: string;
  subtitle: string;
  mood: Mood;
  genreTint: string;
  tracks: PickTrack[];
  covers: PickTrack[];
  totalPool?: number;
};

export const CLASSICAL_SUBS: readonly {
  id: ClassicalSub;
  label: string;
  short: string;
  subtitle: string;
  tint: string;
}[] = [
  {
    id: 'storm',
    label: '격정 · 비르투오소',
    short: '격정·기교',
    subtitle: '월광 3악장 · 추격 · 라 캄파넬라 · 마제파 · 스카르보',
    tint: '#74362a',
  },
  {
    id: 'moonlight',
    label: '달빛 · 인상주의',
    short: '달빛·몽환',
    subtitle: '드뷔시 달빛 · 물의 반영 · 라벨 온딘 · 파반느 · 사티',
    tint: '#2c4c63',
  },
  {
    id: 'nocturne',
    label: '밤의 서정 · 야상곡',
    short: '서정·야상곡',
    subtitle: '월광 1악장 · 쇼팽 녹턴 · 사랑의 꿈 · 트로이메라이 · 브람스',
    tint: '#5d4736',
  },
  {
    id: 'grand',
    label: '협주곡 · 대곡 · 바로크',
    short: '협주곡·바로크',
    subtitle: '라흐마니노프 피협 2·3번 · 황제 · 골드베르크 · 비발디 사계',
    tint: '#41406a',
  },
];

const aliases: Record<string, string> = {
  '임창정': 'lim changjung', '노을': 'noel', '성시경': 'sung si kyung', '엠씨더맥스': 'mc the max',
  '박효신': 'park hyo shin', '다비치': 'davichi', '김동률': 'kim dong ryul', '로이킴': 'roy kim',
  '양다일': 'yang da il', '이은미': 'lee eun mi', '김범수': 'kim bumsoo', '요네즈 켄시': 'kenshi yonezu',
  '조성진': 'seong-jin cho', '임윤찬': 'yunchan lim',
};
export function artistKey(name: string) {
  const key = name.normalize('NFKC').toLowerCase().replaceAll('.', '').trim();
  return Object.hasOwn(aliases, key) ? aliases[key] : key;
}

const NIGHT_ARTISTS = new Set([
  'chet baker', 'laufey', 'nujabes', 'ryuichi sakamoto', 'cigarettes after sex',
  'radiohead', 'max richter', 'billie eilish', 'kim dong ryul', 'sung si kyung', 'v',
  'claude debussy', 'erik satie', 'frédéric chopin', 'maurice ravel', 'johannes brahms',
  'robert schumann', 'franz schubert', 'hayato sumino',
]);
const ENERGY_ARTISTS = new Set([
  'nf', 'linkin park', 'imagine dragons', 'twenty one pilots', 'zutomayo',
  'yoasobi', 'king gnu', 'radwimps', 'the weeknd', 'coldplay', 'rüfüs du sol',
]);
const CLASSICAL_COMPOSERS = new Set([
  'ludwig van beethoven', 'claude debussy', 'frédéric chopin', 'franz liszt',
  'antonio vivaldi', 'sergei rachmaninoff', 'maurice ravel', 'erik satie', 'nikolai rimsky-korsakov',
  'johann sebastian bach', 'wolfgang amadeus mozart', 'johannes brahms', 'franz schubert',
  'robert schumann', 'pyotr ilyich tchaikovsky', 'felix mendelssohn', 'edvard grieg',
  'sergei prokofiev', 'alexander scriabin', 'modest mussorgsky', 'camille saint-saëns',
  'györgy ligeti', 'vladimir horowitz', 'hayato sumino', 'christoph willibald gluck',
]);

export function isClassicalTrack(t: PickTrack): boolean {
  const cat = t.category ?? '';
  const artist = artistKey(t.artists[0] ?? '');
  return cat === 'classical' || t.group === 'keys' || CLASSICAL_COMPOSERS.has(artist);
}

export function matchesMood(t: PickTrack, mood: Mood): boolean {
  if (mood === 'all') return true;
  const cat = t.category ?? '';
  const artist = artistKey(t.artists[0] ?? '');
  const classical = isClassicalTrack(t);
  if (mood === 'classical') {
    return classical;
  }
  if (mood === 'night') {
    if (classical) return !t.sub || t.sub === 'moonlight' || t.sub === 'nocturne';
    return cat === 'jazz' || NIGHT_ARTISTS.has(artist) || cat === 'indie';
  }
  if (mood === 'focus') {
    return cat === 'score' || classical || cat === 'jazz';
  }
  if (mood === 'energy') {
    return cat === 'rap_rock' || cat === 'jpop' || ENERGY_ARTISTS.has(artist);
  }
  if (mood === 'warm') {
    return cat === 'ballad' || cat === 'indie' || cat === 'jpop';
  }
  return true;
}

export async function readHistory(file: File): Promise<HistoryProfile> {
  if (file.size > 48 * 1024 ** 2) throw Error('ZIP 파일이 48MB를 넘습니다.');
  const { unzipSync, strFromU8 } = await import('fflate');
  let total = 0;
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter(entry) {
      if (!/(^|\/)Streaming_History_Audio[^/]*\.json$/i.test(entry.name)) return false;
      total += entry.originalSize;
      if (total > 96 * 1024 ** 2) throw Error('읽을 기록이 너무 큽니다.');
      return true;
    },
  });
  const ids = new Set<string>();
  const artists: Record<string, number> = Object.create(null);
  let plays = 0;
  for (const data of Object.values(files)) {
    for (const row of JSON.parse(strFromU8(data))) {
      const id = /^spotify:track:([a-zA-Z0-9]{22})$/.exec(row?.spotify_track_uri)?.[1];
      if (!id || !row.master_metadata_album_artist_name || !(row.ms_played > 0)) continue;
      ids.add(id);
      const key = artistKey(row.master_metadata_album_artist_name);
      artists[key] ??= 0;
      if (row.ms_played < 30000) continue;
      plays++;
      artists[key] += Math.min(1, row.ms_played / 150000);
    }
  }
  if (!ids.size) throw Error('오디오 기록이 없습니다.');
  return { ids: [...ids], artists, plays };
}

function hashTrack(id: string, seed: number) {
  let hash = seed;
  for (const c of id) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  hash ^= hash >>> 16;
  return (hash >>> 0) / 2 ** 32;
}

// A high score earns more slots, while repeated artists, duplicate album covers, and consecutive genres cost progressively more.
export function recommend(
  pool: PickTrack[],
  library: Track[],
  history: HistoryProfile | null,
  mode: Mode,
  hidden: string[],
  recent: string[],
  seed: number,
  size: number,
  mood: Mood = 'all',
  classicalSub: ClassicalSub | 'all' = 'all',
) {
  const heard = new Set([...(history?.ids ?? []), ...library.map(t => t.id)]);
  const libIds = new Set(library.map(t => t.id));
  const weights = new Map(Object.entries(history?.artists ?? {}));
  for (const t of library) {
    for (const name of t.artists) {
      const key = artistKey(name);
      weights.set(key, (weights.get(key) ?? 0) + 2);
    }
  }
  const blocked = new Set(hidden);
  const genre = new Map<string, number>();

  const moodPool = mood === 'all' ? pool : pool.filter(t => matchesMood(t, mood));
  const subFiltered = classicalSub === 'all' ? moodPool : moodPool.filter(t => t.sub === classicalSub);
  const activePool = subFiltered.length >= Math.min(4, size)
    ? subFiltered
    : moodPool.length >= Math.min(4, size) ? moodPool : pool;

  const candidates = activePool.flatMap(t => {
    const artist = artistKey(t.artists[0] ?? '');
    const performer = t.group === 'keys' && t.artists[1] ? artistKey(t.artists[1]) : artist;
    const cat = t.category ?? (t.group === 'keys' ? 'classical' : '');
    const affinity = Math.log1p(Math.max(weights.get(artist) ?? 0, weights.get(performer) ?? 0));
    genre.set(cat, Math.max(genre.get(cat) ?? 0, affinity));
    if (blocked.has(t.id)) return [];
    if ((mode === 'new' || mode === 'artist') && heard.has(t.id)) return [];
    if (mode === 'artist' && t.artists.some(a => weights.has(artistKey(a)))) return [];
    if (mode === 'gems' && libIds.has(t.id)) return [];
    blocked.add(t.id);

    const age = recent.indexOf(t.id);
    const rand = hashTrack(t.id, seed) * 3.1;
    const gemBonus = mode === 'gems'
      ? (t.source === 'forgotten' ? 3.6 : t.source === 'piano' ? 1.5 : affinity < 1.2 ? 1.4 : -0.6)
      : 0;
    const affinityTerm = mode === 'gems' ? Math.min(affinity, 3) * 0.2 : Math.min(affinity, 5) * 0.52;
    const score = rand + affinityTerm + gemBonus
      - (heard.has(t.id) ? 2 : 0)
      - (age < 0 ? 0 : age < size ? 14 : 5);
    return [{ t, artist, performer, cat, sub: t.sub ?? '', cover: t.cover ?? '', score }];
  });

  const uniqueGenres = new Set(candidates.map(c => c.cat).filter(Boolean)).size;
  const classicalOnly = uniqueGenres <= 1 && candidates.length > 0 && candidates.every(c => c.cat === 'classical');
  const uniqueSubs = new Set(candidates.map(c => c.sub).filter(Boolean)).size;

  const out: PickTrack[] = [];
  const counts = new Map<string, number>();
  const performerCounts = new Map<string, number>();
  const genres = new Map<string, number>();
  const subs = new Map<string, number>();
  const covers = new Map<string, number>();
  let lastArtist = '';
  let lastPerformer = '';
  let lastCat = '';
  let lastSub = '';

  while (out.length < size && candidates.length) {
    let best = 0;
    let high = -Infinity;
    candidates.forEach(({ artist, performer, cat, sub, cover, score }, i) => {
      const consecutiveGenrePenalty = uniqueGenres > 1 && lastCat && lastCat === cat ? 2.2 : 0;
      const consecutiveSubPenalty = classicalOnly && uniqueSubs > 1 && lastSub && lastSub === sub ? 1.6 : 0;
      const coverPenalty = cover ? (covers.get(cover) ?? 0) * 3.8 : 0;
      const artistRepeatPenalty = classicalOnly ? (counts.get(artist) ?? 0) * 2.3 : (counts.get(artist) ?? 0) * 5;
      const performerPenalty = classicalOnly
        ? (performerCounts.get(performer) ?? 0) * 1.4 + (lastPerformer === performer ? 2.5 : 0)
        : 0;
      const subBalancePenalty = classicalOnly && uniqueSubs > 1 && sub ? (subs.get(sub) ?? 0) * 0.75 : 0;
      const value = score + Math.min(genre.get(cat) ?? 0, 5) * 0.38
        - artistRepeatPenalty
        - performerPenalty
        - (genres.get(cat) ?? 0) * 1.25
        - subBalancePenalty
        - coverPenalty
        - consecutiveGenrePenalty
        - consecutiveSubPenalty
        - (lastArtist === artist ? (classicalOnly ? 12 : 30) : 0);
      if (value > high) { high = value; best = i; }
    });
    const { t, artist, performer, cat, sub, cover } = candidates.splice(best, 1)[0];
    lastArtist = artist;
    lastPerformer = performer;
    lastCat = cat;
    lastSub = sub;
    counts.set(artist, (counts.get(artist) ?? 0) + 1);
    performerCounts.set(performer, (performerCounts.get(performer) ?? 0) + 1);
    genres.set(cat, (genres.get(cat) ?? 0) + 1);
    if (sub) subs.set(sub, (subs.get(sub) ?? 0) + 1);
    if (cover) covers.set(cover, (covers.get(cover) ?? 0) + 1);
    out.push(t);
  }
  return out;
}

function dedupeCovers(tracks: PickTrack[], count = 4): PickTrack[] {
  const seen = new Set<string>();
  const out: PickTrack[] = [];
  for (const t of tracks) {
    if (!t.cover || seen.has(t.cover)) continue;
    seen.add(t.cover);
    out.push(t);
    if (out.length === count) break;
  }
  return out;
}

/** Radio-style similar tracks anchored to whatever song is currently on the turntable. */
export function similarTracks(target: Track | undefined, pool: PickTrack[], library: Track[], limit = 10): PickTrack[] {
  if (!target || !pool.length) return [];
  const targetArtists = new Set(target.artists.map(artistKey));
  const matchInPool = pool.find(p => p.id === target.id);
  const targetSub = matchInPool?.sub;
  const targetCat = matchInPool?.category
    ?? (target.group === 'keys' || target.artists.some(a => CLASSICAL_COMPOSERS.has(artistKey(a)))
      ? 'classical'
      : target.artists.some(a => ['lim changjung', 'noel', 'sung si kyung', 'mc the max', 'park hyo shin', 'kim bumsoo', 'davichi', 'kim dong ryul', 'roy kim', 'yang da il', 'lee eun mi'].includes(artistKey(a)))
        ? 'ballad'
        : target.artists.some(a => ENERGY_ARTISTS.has(artistKey(a)))
          ? 'rap_rock'
          : target.artists.some(a => NIGHT_ARTISTS.has(artistKey(a)))
            ? 'jazz'
            : '');
  const libIds = new Set(library.map(t => t.id));
  const seen = new Set<string>([target.id]);

  const scored = pool.flatMap(t => {
    if (seen.has(t.id)) return [];
    seen.add(t.id);
    const sameArtist = t.artists.some(a => targetArtists.has(artistKey(a)));
    const sameCat = !!targetCat && t.category === targetCat;
    const sameSub = !!targetSub && t.sub === targetSub;
    const sameGroup = target.group === 'keys' && (t.group === 'keys' || t.category === 'classical');
    const score = (sameCat ? 5 : 0)
      + (sameSub ? 3.5 : 0)
      + (sameGroup ? 4 : 0)
      + (sameArtist ? 2.6 : 0)
      + (libIds.has(t.id) ? -0.4 : 0.8)
      + hashTrack(t.id + target.id, 17) * 1.6;
    return [{ t, artist: artistKey(t.artists[0] ?? ''), cover: t.cover ?? '', score }];
  });

  const out: PickTrack[] = [];
  const artistCount = new Map<string, number>();
  const coverCount = new Map<string, number>();
  while (out.length < limit && scored.length) {
    let best = 0;
    let high = -Infinity;
    scored.forEach(({ artist, cover, score }, i) => {
      const v = score - (artistCount.get(artist) ?? 0) * 3.5 - (cover ? (coverCount.get(cover) ?? 0) * 4 : 0);
      if (v > high) { high = v; best = i; }
    });
    const pick = scored.splice(best, 1)[0];
    artistCount.set(pick.artist, (artistCount.get(pick.artist) ?? 0) + 1);
    if (pick.cover) coverCount.set(pick.cover, (coverCount.get(pick.cover) ?? 0) + 1);
    out.push(pick.t);
  }
  return out;
}

/** Four curated thematic listening mixes built from real Spotify tracks across all 7 genres, each with 4 distinct covers for large 2x2 art mosaics. */
export function buildCuratedMixes(
  discover: PickTrack[],
  forgotten: PickTrack[],
  base: Track[],
  library: Track[],
  seed: number,
): CuratedMix[] {
  const libIds = new Set(library.map(t => t.id));
  const pianoExtras: PickTrack[] = base
    .filter(t => t.group === 'keys' && !libIds.has(t.id))
    .map(t => ({ ...t, category: 'classical', source: 'piano', note: '고전 피아노 · 클래식 명곡' }));
  const forgottenTagged: PickTrack[] = forgotten.map(t => ({ ...t, source: 'forgotten' }));

  const dedupeTracks = (items: PickTrack[]) => {
    const seen = new Set<string>();
    return items.filter(t => !seen.has(t.id) && !!seen.add(t.id));
  };
  const pickOrdered = (items: PickTrack[], max = 20) => {
    const unique = dedupeTracks(items);
    return recommend(unique, library, null, 'mix', [], [], seed, Math.min(max, unique.length));
  };

  const classicalRaw = dedupeTracks([
    ...discover.filter(t => t.category === 'classical' || t.group === 'keys'),
    ...pianoExtras,
  ]);
  const balladRaw = dedupeTracks([...discover.filter(t => t.category === 'ballad'), ...forgottenTagged]);
  const energyRaw = dedupeTracks(discover.filter(t => t.category === 'rap_rock' || t.category === 'score'));
  const nightRaw = dedupeTracks(discover.filter(t => t.category === 'indie' || t.category === 'jazz' || t.category === 'jpop'));

  const specs: { id: string; title: string; subtitle: string; mood: Mood; genreTint: string; raw: PickTrack[]; max: number }[] = [
    {
      id: 'classical-piano',
      title: '고전 피아노 · 클래식',
      subtitle: `쇼팽 · 리스트 · 드뷔시 · 베토벤 · 라흐마니노프 (총 ${classicalRaw.length}곡)`,
      mood: 'classical',
      genreTint: '#5e4934',
      raw: classicalRaw,
      max: 32,
    },
    {
      id: 'ballad-vocal',
      title: 'K-발라드 · 감성 가요',
      subtitle: '박효신 · 성시경 · 김동률 · 로이킴 · 양다일',
      mood: 'warm',
      genreTint: '#7c4630',
      raw: balladRaw,
      max: 18,
    },
    {
      id: 'cinematic-rap-ost',
      title: '시네마틱 랩 · 록 · OST',
      subtitle: 'NF · Linkin Park · 한스 짐머 · 루드비히 요란손',
      mood: 'energy',
      genreTint: '#2a4c62',
      raw: energyRaw,
      max: 18,
    },
    {
      id: 'global-indie-jazz',
      title: '외국 팝 · 인디 · 심야 재즈',
      subtitle: 'Radiohead · Coldplay · Chet Baker · ZUTOMAYO',
      mood: 'night',
      genreTint: '#3a4178',
      raw: nightRaw,
      max: 18,
    },
  ];

  return specs
    .map(s => {
      const tracks = pickOrdered(s.raw, s.max);
      return {
        id: s.id,
        title: s.title,
        subtitle: s.subtitle,
        mood: s.mood,
        genreTint: s.genreTint,
        tracks,
        covers: dedupeCovers(tracks, 4),
        totalPool: s.raw.length,
      };
    })
    .filter(m => m.tracks.length >= 3);
}

/** Four dedicated classical-piano sub-theme mixes (Virtuoso / Impressionism / Nocturne / Concerto & Baroque) with full queues and distinct 2x2 art mosaics. */
export function buildClassicalSubMixes(
  discover: PickTrack[],
  base: Track[],
  library: Track[],
  seed: number,
): CuratedMix[] {
  const seen = new Set<string>();
  const allClassical: PickTrack[] = [];
  for (const t of [
    ...discover.filter(t => t.category === 'classical' || t.group === 'keys'),
    ...base.filter(t => t.group === 'keys').map(t => ({ ...t, category: 'classical', source: 'piano' as const })),
  ]) {
    if (seen.has(t.id)) continue;
    seen.add(t.id);
    allClassical.push(t);
  }

  return CLASSICAL_SUBS
    .map((meta, idx) => {
      const raw = allClassical.filter(t => t.sub === meta.id);
      const tracks = recommend(raw, library, null, 'mix', [], [], seed + idx * 13, Math.min(36, raw.length));
      return {
        id: `classical-${meta.id}`,
        title: meta.label,
        subtitle: meta.subtitle,
        mood: 'classical' as Mood,
        genreTint: meta.tint,
        tracks,
        covers: dedupeCovers(tracks, 4),
        totalPool: raw.length,
      };
    })
    .filter(m => m.tracks.length >= 4);
}
