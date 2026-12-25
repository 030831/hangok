/* Spotify's catalogue, for the main page: finding other songs, and shelves of songs the listener might want on the list.
   All of it needs the account to be connected (auth.ts); each request is the listener's own, made with their own token.
   What Spotify offers a personal app (its documentation, December 2026): search returns 10 songs a page, and there is
   neither "recommendations" nor "an artist's top songs". So the shelves are made from what the listener has been
   playing and from other songs by the artists they like most. */
import * as auth from './auth';
import { KEY, saved, save, useStore, type Track } from './store';
import { toTrack } from './player';

/** `queue`: what "previous" and "next" walk through when a song of this shelf is put on, where that is more than the shelf shows. */
export type Shelf = { key: string; title: string; note: string; tracks: Track[]; queue?: Track[] };
export type Found = { tracks: Track[]; more: boolean; error?: string };

const why = (status: number) =>
  status === 401 ? 'Spotify 연결이 만료됐습니다. 위의 “Spotify 연결”을 다시 눌러 주세요.'
  : status === 403 ? 'Spotify가 요청을 거절했습니다(403). 연결을 해제한 뒤 다시 연결해 주세요.'
  : status === 429 ? 'Spotify에 요청이 너무 잦았습니다. 조금 뒤에 다시 찾아 주세요.'
  : `Spotify가 응답하지 않았습니다(${status}). 조금 뒤에 다시 찾아 주세요.`;

function unique(list: (Track | null)[]) {
  const seen = new Set<string>();
  return list.filter((t): t is Track => !!t && !seen.has(t.id) && !!seen.add(t.id));
}

/** Songs from all of Spotify that match the words, ten at a time. */
export async function search(q: string, offset = 0): Promise<Found> {
  const res = await auth.api('GET', `/search?${new URLSearchParams({ q, type: 'track', limit: '10', offset: String(offset) })}`);
  if (!res.ok) return { tracks: [], more: false, error: why(res.status) };
  const page = (await res.json())?.tracks;
  return { tracks: unique((page?.items ?? []).map(toTrack)), more: !!page?.next };
}

/** A number that stays the same all day (the listener's own day), to pick with. */
export const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / 86_400_000);

/** A shuffle that comes out the same for the same seed. */
export function shuffled<T>(list: T[], seed: number) {
  const out = [...list];
  let x = Math.imul(seed, 2654435761) >>> 0 || 1;
  for (let k = out.length - 1; k > 0; k--) {
    x ^= x << 13; x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5; x >>>= 0;
    const j = x % (k + 1);
    [out[k], out[j]] = [out[j], out[k]];
  }
  return out;
}

/** The songs in an order drawn for the day. Each song's place comes from its own id and the day, not from where it
    stands in the list: a song liked or taken off moves no other song, so the day's picks stay the day's picks. */
export function dealt<T extends { id: string }>(list: T[], seed: number) {
  const lot = (id: string) => {
    let h = (2166136261 ^ Math.imul(seed, 2654435761)) >>> 0;
    for (let k = 0; k < id.length; k++) h = Math.imul(h ^ id.charCodeAt(k), 16777619) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
    return (h ^ (h >>> 16)) >>> 0;
  };
  return list.map(t => [lot(t.id), t] as const).sort((a, b) => a[0] - b[0] || (a[1].id < b[1].id ? -1 : 1)).map(([, t]) => t);
}

/** The same songs in nearly the same order, with no two alike side by side where that can be helped:
    the same sleeve three times running reads as one record, not three songs. The first stays first. */
export function spread(list: Track[]) {
  const who = (t: Track) => (t.group === 'keys' ? t.artists[1] : undefined) ?? t.artists[0];   // for a piano piece the player; the composer is listed first
  const alike = (a: Track, b: Track) => (a.cover && a.cover === b.cover ? 4 : 0) + (who(a) === who(b) ? 2 : 0) + (a.group === 'keys' && b.group === 'keys' && a.artists[0] === b.artists[0] ? 1 : 0);
  const rest = [...list], out: Track[] = [];
  while (rest.length) {
    let best = 0, least = Infinity;
    for (let k = 0; k < rest.length && least > 0; k++) {
      const cost = 2 * (out.length ? alike(rest[k], out[out.length - 1]) : 0) + (out.length > 1 ? alike(rest[k], out[out.length - 2]) : 0);
      if (cost < least) { least = cost; best = k; }
    }
    out.push(rest.splice(best, 1)[0]);
  }
  return out;
}

async function pull(path: string, pick: (item: any) => any) {
  const res = await auth.api('GET', path);
  if (!res.ok) return [];
  return unique(((await res.json())?.items ?? []).map((it: any) => toTrack(pick(it))));
}

/** The shelves that need the account: only songs that are not on the list yet.
    Kept for six hours, so opening the main page does not ask Spotify every time. */
export async function shelves(): Promise<Shelf[]> {
  const { tracks, ids } = useStore.getState();
  const fresh = (list: Shelf[]) => list.map(sh => ({ ...sh, tracks: sh.tracks.filter(t => !ids.has(t.id)).slice(0, 20) })).filter(sh => sh.tracks.length);
  const kept = saved<{ at: number; day: number; shelves: Shelf[] } | null>(KEY.recs, null);
  if (kept && kept.day === today() && Date.now() - kept.at < 6 * 3_600_000) return fresh(kept.shelves);

  // the artists with the most liked songs; a different handful of them each day
  const count = new Map<string, number>();
  for (const t of tracks) if (t.group === 'liked' && t.artists[0]) count.set(t.artists[0], (count.get(t.artists[0]) || 0) + 1);
  const names = shuffled([...count].sort((a, b) => b[1] - a[1]).slice(0, 16).map(([name]) => name), today()).slice(0, 4);

  const [top, recent, ...byArtist] = await Promise.all([
    pull('/me/top/tracks?time_range=short_term&limit=50', it => it),
    pull('/me/player/recently-played?limit=50', it => it.track),
    ...names.map(async name => {
      const pages = await Promise.all([0, 10].map(offset => search(`artist:"${name}"`, offset)));
      return unique(pages.flatMap(p => p.tracks)).filter(t => t.artists.some(a => a.toLowerCase() === name.toLowerCase()));
    }),
  ]);
  const out = fresh([
    { key: 'top', title: '요즘 많이 들은 곡', note: '최근 4주쯤 자주 들었지만 아직 곡 목록에 없는 곡', tracks: top },
    { key: 'recent', title: '최근에 들은 곡', note: '방금까지 들은 곡 가운데 곡 목록에 없는 곡', tracks: recent },
    ...names.map((name, k) => ({ key: `by:${name}`, title: `${name}의 다른 곡`, note: `좋아요한 곡이 ${count.get(name)}곡 있는 가수`, tracks: byArtist[k] })),
  ]);
  if (out.length) save(KEY.recs, { at: Date.now(), day: today(), shelves: out });
  return out;
}
