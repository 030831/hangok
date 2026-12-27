import type { Track } from './store';

export type ClassicalSub = 'storm' | 'moonlight' | 'nocturne' | 'grand';
export type PickTrack = Track & {
  category?: string;
  style?: string;
  otherTitle?: string;
  sub?: ClassicalSub;
  note?: string;
  source?: 'discover' | 'forgotten' | 'piano';
};
export type HistoryProfile = { ids: string[]; works?: string[]; unique?: number; saved?: number; artists: Record<string, number>; plays: number };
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
  '이승기':'lee seung gi','김연우':'kim yeon woo','휘성':'realslow','바이브':'vibe','허각':'huh gak',
  '임재범':'lim jae beum','정승환':'jung seung hwan','김경호':'kim kyung ho','나얼':'naul','박용하':'park young ha',
  '백지영':'baek ji young','왁스':'wax','김필':'kim feel','에픽하이':'epik high','윤종신':'yoon jong shin',
  '이수':'isu','거미':'gummy','한동근':'han dong geun','박재정':'parc jae jung','플라이 투 더 스카이':'fly to the sky',
  '신예영':'sin ye young','벤':'ben','에일리':'ailee','포맨':'4men','케이윌':'kwill','아이유':'iu','태연':'taeyeon',
  '한로로':'hanroro','버즈':'buzz','먼데이키즈':'monday kiz','윤하':'younha','엠씨몽':'mc mong','빅뱅':'bigbang',
  'sg워너비':'sg wannabe','sg 워너비':'sg wannabe','명조':'wuthering waves','호시마치 스이세이':'hoshimachi suisei',
  '요아소비':'yoasobi','즈토마요':'zutomayo','히사이시 조':'joe hisaishi','한스 짐머':'hans zimmer',
  '링킨 파크':'linkin park','에미넴':'eminem','콜드플레이':'coldplay','루드비히 고란손':'ludwig göransson',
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
    return cat === 'rap_rock' || cat === 'electronic' || cat === 'jpop' || ENERGY_ARTISTS.has(artist);
  }
  if (mood === 'warm') {
    return cat === 'ballad' || cat === 'indie' || cat === 'jpop';
  }
  return true;
}

// A recording can have several Spotify IDs (single, album, reissue). Keep the
// movement number on classical records. Do not collapse all works in one opus.
export function workKey(artist: string, title: string) {
  const plain = title.normalize('NFKC').toLowerCase()
    .replace(/\s*(?:[-–—]|\(|\[)\s*(?:(?:\d{4}\s+)?remaster|live\b|remix|album version|radio edit|acoustic|instrumental|feat\.?|ft\.?|with\b|deluxe|original soundtrack|재발매|리마스터).*$/i, '')
    .replace(/\s+(?:feat\.|ft\.)\s+.*$/i,'')
    .replace(/[^\p{L}\p{N}]+/gu, '');
  return artistKey(artist) + '|' + plain;
}

export function searchKey(t: PickTrack) {
  return [t.title, t.otherTitle, t.alt, t.album, t.note, t.style, ...t.artists,
    ...t.artists.map(a => reverseAliases.get(artistKey(a)))].join(' ').normalize('NFKC').toLowerCase();
}
const reverseAliases = new Map(Object.entries(aliases).map(([k,v]) => [v,k]));

export type Listen = {
  artistName?: string; trackName?: string; msPlayed?: number; endTime?: string;
  spotify_track_uri?: string; master_metadata_album_artist_name?: string;
  master_metadata_track_name?: string; ms_played?: number; ts?: string;
};
type LibraryItem = { artist?: string; track?: string; uri?: string };
const trackId = (uri?: string) => /^spotify:track:([a-zA-Z0-9]{22})$/.exec(uri ?? '')?.[1];
const dateOf = (row: Listen) => Date.parse(row.ts ?? (row.endTime?.replace(' ', 'T') + 'Z')) || 0;
const DAY = 86400000;

export function summarize(rows: Listen[], library: LibraryItem[] = []): HistoryProfile {
  const ids = new Set<string>(), works = new Set<string>(), unique = new Set<string>();
  const artists: Record<string, number> = Object.create(null);
  const stats = new Map<string, { mass: number; skips: number; listens: number; songs: Set<string> }>();
  const latest = rows.reduce((n,r) => Math.max(n, dateOf(r)), 0);
  let plays = 0;
  const repeats = new Map<string,number>();
  for (const row of rows) {
    const id = trackId(row.spotify_track_uri);
    const name = row.master_metadata_album_artist_name ?? row.artistName;
    const title = row.master_metadata_track_name ?? row.trackName;
    const ms = row.ms_played ?? row.msPlayed ?? 0;
    if (!name || (!id && !title) || !(ms > 0)) continue;
    const work = title ? workKey(name, title) : id!;
    if (id) ids.add(id);
    if (title) works.add(work);
    unique.add(work);
    const a = artistKey(name);
    const s = stats.get(a) ?? { mass: 0, skips: 0, listens: 0, songs: new Set<string>() };
    stats.set(a, s);
    if (ms < 30000) { if (ms < 15000) s.skips++; continue; }
    plays++;
    const when = dateOf(row);
    // A loop left playing all day carries less weight than coming back tomorrow.
    const key = work + '|' + Math.floor(when / DAY);
    const count = (repeats.get(key) ?? 0) + 1;
    repeats.set(key, count);
    const recency = when ? .42 + .58 * 2 ** (-(latest - when) / (DAY * 80)) : 1;
    s.mass += Math.min(1, ms / 150000) * recency / Math.sqrt(count);
    s.songs.add(work);
    s.listens++;
  }
  if (!unique.size) throw Error('음악 청취 기록이 없습니다.');
  for (const [a, s] of stats) {
    const skip = s.skips / (s.skips + s.listens + 5);
    artists[a] = (s.mass + .85 * Math.max(0, s.songs.size - 1)) * (1 - .6 * skip);
  }
  const saved = new Set<string>();
  for (const item of library) {
    const id = trackId(item.uri);
    if (!item.artist || !item.track) continue;
    const work = workKey(item.artist, item.track);
    if (id) ids.add(id);
    works.add(work);
    if (saved.has(work)) continue;
    saved.add(work);
    const a = artistKey(item.artist);
    artists[a] = (artists[a] ?? 0) + 3;
  }
  return { ids:[...ids], works:[...works], artists, plays, unique:unique.size, saved:saved.size };
}

export async function readHistory(file: File): Promise<HistoryProfile> {
  if (file.size > 48 * 1024 ** 2) throw Error('ZIP 파일이 48MB를 넘습니다.');
  const { unzipSync, strFromU8 } = await import('fflate');
  let total = 0;
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter(entry) {
      if (!/(^|\/)(?:Streaming_History_Audio[^/]*|StreamingHistory_music_\d+|YourLibrary)\.json$/i.test(entry.name)) return false;
      total += entry.originalSize;
      if (total > 96 * 1024 ** 2) throw Error('읽을 기록이 너무 큽니다.');
      return true;
    },
  });
  const rows: Listen[] = [];
  let library: LibraryItem[] = [];
  const extended = Object.keys(files).some(name => /Streaming_History_Audio/i.test(name));
  for (const [name,data] of Object.entries(files)) {
    if (extended && /StreamingHistory_music/i.test(name)) continue;
    const parsed = JSON.parse(strFromU8(data).replace(/^\uFEFF/, ''));
    if (/YourLibrary\.json$/i.test(name)) library = parsed.tracks ?? [];
    else for (const row of parsed) if (row) rows.push(row);
  }
  return summarize(rows, library);
}

function hashTrack(id: string, seed: number) {
  let hash = seed;
  for (const c of id) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  hash ^= hash >>> 16;
  return (hash >>> 0) / 2 ** 32;
}

export function eligibleTracks(pool: PickTrack[], library: Track[], history: HistoryProfile | null,
  mode: Mode, hidden: string[], recent: string[], mood: Mood = 'all', sub: ClassicalSub | 'all' = 'all') {
  const ids = new Set([...(history?.ids ?? []), ...library.map(t => t.id), ...hidden, ...recent]);
  const works = new Set([...(history?.works ?? []), ...library.map(t => workKey(t.artists[0], t.title))]);
  const known = new Set([...Object.keys(history?.artists ?? {}), ...library.flatMap(t => t.artists.map(artistKey))]);
  // Block alternate editions of dismissed tracks too.
  for (const t of pool) if (ids.has(t.id)) works.add(workKey(t.artists[0],t.title));
  return pool.filter(t => {
    if (ids.has(t.id) || !matchesMood(t,mood) || (sub !== 'all' && t.sub !== sub)) return false;
    if (mode === 'new' && !t.artists.some(a => known.has(artistKey(a)))) return false;
    if (mode === 'artist' && t.artists.some(a => known.has(artistKey(a)))) return false;
    const key = workKey(t.artists[0],t.title);
    if (works.has(key) || t.artists.some(a => works.has(workKey(a,t.title))
      || (!!t.otherTitle && works.has(workKey(a,t.otherTitle))))) return false;
    if (t.otherTitle) works.add(workKey(t.artists[0], t.otherTitle));
    ids.add(t.id);
    works.add(key);
    return true;
  });
}

function affinityMap(library: Track[], history: HistoryProfile | null) {
  const weights = new Map(Object.entries(history?.artists ?? {}));
  for (const t of library) for (const name of t.artists) {
    const key = artistKey(name);
    weights.set(key,(weights.get(key) ?? 0) + 2);
  }
  return weights;
}

// Score each artist once per style, even for artists with a long discography.
// No per-listener data goes into the public catalogue.
export function recommend(
  pool: PickTrack[], library: Track[], history: HistoryProfile | null, mode: Mode,
  hidden: string[], recent: string[], seed: number, size: number, mood: Mood = 'all',
  classicalSub: ClassicalSub | 'all' = 'all',
) {
  const weights = affinityMap(library, history);
  const styles = new Map<string, Set<string>>();
  for (const t of pool) {
    const a = artistKey(t.artists[0]);
    if (!weights.get(a)) continue;
    for (const tag of [t.category, t.style]) if (tag) {
      if (!styles.has(tag)) styles.set(tag, new Set());
      styles.get(tag)!.add(a);
    }
  }
  const strength = new Map<string,number>();
  for (const [tag,names] of styles) {
    const mass = Array.from(names, a => Math.log1p(weights.get(a)!)).reduce((n,v)=>n+v,0);
    strength.set(tag, Math.log1p(mass));
  }
  const candidates = eligibleTracks(pool,library,history,mode,hidden,recent,mood,classicalSub).map(t => {
    const artist = artistKey(t.artists[0]);
    const performer = t.group === 'keys' && t.artists[1] ? artistKey(t.artists[1]) : artist;
    const cat = t.category ?? (t.group === 'keys' ? 'classical' : '');
    const affinity = Math.log1p(Math.max(...t.artists.map(a => weights.get(artistKey(a)) ?? 0)));
    const relative = (strength.get(cat) ?? 0) * .41 + (strength.get(t.style ?? '') ?? 0) * .42;
    const explore = mode === 'gems' ? (t.source === 'forgotten' ? 6 : affinity < .6 ? 1.5 : 0) : 0;
    const artistWeight = mode === 'gems' ? .12 : mode === 'new' ? 1.08 : .78;
    const score = affinity * artistWeight + relative + explore + hashTrack(t.id,seed) * (history ? 1.45 : 2.5);
    return { t, artist, performer, cat, sub:t.sub ?? '', cover:t.cover, score };
  }).sort((a,b) => b.score - a.score || a.t.id.localeCompare(b.t.id));
  // Diversify with a rolling window and stop scanning once no remaining track can win.
  const classicalOnly = candidates.every(c => c.cat === 'classical');
  const out: PickTrack[] = [];
  const window: typeof candidates = [];
  const recentCounts = new Map<string,number>();
  const mark = (key:string, delta:number) => {
    if (key) recentCounts.set(key, (recentCounts.get(key) ?? 0) + delta);
  };
  const count = (key:string) => recentCounts.get(key) ?? 0;
  const track = (c:typeof candidates[number], delta:number) => {
    for (const key of [c.artist, c.cover, c.cat, c.sub]) mark(key,delta);
  };
  // Keep a short history for each facet, not an ever-growing penalty that
  // would give a niche genre as many slots as the listener's favourite.
  while (out.length < size && candidates.length) {
    const last = window.at(-1);
    let best = 0, high = -Infinity;
    for (let i=0; i<candidates.length; i++) {
      const c = candidates[i];
      // The remaining scores are upper bounds. A fixed cut-off here would
      // silently remove less common genres from a large catalogue.
      if (c.score < high) break;
      const value = c.score
        - (last?.artist === c.artist ? 25 : 0) - count(c.artist) * (classicalOnly ? 1.1 : 3.6)
        - (last?.performer === c.performer ? 4 : 0) - count(c.cover) * 4
        - (last?.cat === c.cat ? 1.7 : 0) - count(c.cat) * (history ? .49 : .77)
        - (c.sub && last?.sub === c.sub ? 2 : 0) - count(c.sub) * .75;
      if (value > high) { high = value; best = i; }
    }
    const c = candidates.splice(best,1)[0];
    out.push(c.t);
    window.push(c);
    track(c,1);
    if (window.length > 12) track(window.shift()!, -1);
  }
  return out;
}

export function whyTrack(t: PickTrack, library: Track[], history: HistoryProfile | null) {
  const artist = t.artists[0];
  const score = history?.artists[artistKey(artist)] ?? 0;
  if (score >= 5) return artist + '의 곡을 자주 들으셨어요.';
  if (library.some(row => row.artists.some(a => artistKey(a) === artistKey(artist))))
    return '보관함에 담은 ' + artist + '의 다른 곡이에요.';
  if (t.style) return t.style + ' 선곡에서 찾은 곡이에요.';
  return t.note;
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
  const matchInPool = pool.find(p => p.id === target.id) ?? target as PickTrack;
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
    if (seen.has(t.id) || workKey(t.artists[0],t.title) === workKey(target.artists[0],target.title)) return [];
    seen.add(t.id);
    const sameArtist = t.artists.some(a => targetArtists.has(artistKey(a)));
    const sameCat = !!targetCat && t.category === targetCat;
    const sameSub = !!targetSub && t.sub === targetSub;
    const sameGroup = target.group === 'keys' && (t.group === 'keys' || t.category === 'classical');
    if (targetCat && !sameCat && !sameArtist && !sameGroup) return [];
    const score = (sameCat ? 5 : 0) + (matchInPool.style && t.style === matchInPool.style ? 3 : 0)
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
        subtitle: [...new Set(tracks.map(t=>t.artists[0]))].slice(0,4).join(' · '),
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
