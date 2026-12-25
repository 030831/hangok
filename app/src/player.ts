/* What plays, and when. Two players sit behind one set of controls:
     embed — Spotify's own player bar (works without setup, but has no volume control)
     sdk   — playback inside this page through the listener's Spotify app (volume, and the liked list kept fresh) */
import { useStore, KEY, saved, save, drop, type State, type Track } from './store';
import * as auth from './auth';
import { paletteFor } from './palette';
import { headline } from './words';

export { albumName, byline, credits, headline, subline } from './words';

declare global {
  interface Window {
    Spotify: any;
    onSpotifyWebPlaybackSDKReady: () => void;
    onSpotifyIframeApiReady: (api: any) => void;
  }
}

const get = useStore.getState;
const set = useStore.setState;

export const GROUPS = { liked: '노래', keys: '피아노' } as const;
export const LIST = '곡 목록';                    // the name of the queue that is the list itself
/** b273 = 640px, 1e02 = 300px, 4851 = 64px */
export const cover = (t: Track | undefined, size: 'b273' | '1e02' | '4851') =>
  t && t.cover ? `https://i.scdn.co/image/ab67616d0000${size}${t.cover}` : '';
export const seconds = (len: string) => len.split(':').reduce((a, p) => a * 60 + Number(p), 0);
export const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
export const pad = (n: number) => String(n).padStart(3, '0');
export const cur = () => get().queue[get().i];
export const total = () => get().dur || seconds(cur().len) * 1000;
/** Position right now: the players only report a few times a second, so the time since the last report is added. */
export const livePos = () => {
  const s = get();
  return s.playing ? Math.min(total(), s.pos + performance.now() - s.posAt) : s.pos;
};
const uri = (t: Track) => `spotify:track:${t.id}`;

let loadTimer = 0;
let noticeTimer = 0;
let switchUntil = 0;              // while a song is being swapped in, a "paused" report does not mean the listener paused
let wantPlay = false;
let loadedId: string | null = null;
let lastShuffled: number | null = null;
const trail: number[] = [];       // songs passed through, so "previous" works in shuffle

/** Pick a random queue index different from `curIdx` (and ideally from `avoid`) so shuffle previews are lively and deterministic. */
function pickNext(n: number, curIdx: number, avoid?: number | null): number | null {
  if (n < 2) return null;
  let k = curIdx;
  const skip = n > 2 && avoid != null && avoid !== curIdx ? avoid : -1;
  for (let tries = 0; tries < 8; tries++) {
    k = Math.floor(Math.random() * n);
    if (k !== curIdx && k !== skip) break;
  }
  if (k === curIdx) k = (curIdx + 1) % n;
  lastShuffled = k;
  return k;
}

/** Which track in `queue` comes next, in both sequential and shuffle modes. */
export function nextIndex(s: Pick<State, 'queue' | 'i' | 'shuffle' | 'upNext'>): number | null {
  const n = s.queue.length;
  if (n < 2) return null;
  if (!s.shuffle) return (s.i + 1) % n;
  if (s.upNext !== null && s.upNext >= 0 && s.upNext < n && s.upNext !== s.i) return s.upNext;
  return (s.i + 1) % n;
}

/** One line of news above the controls, with at most one thing it offers to do.
    `polite` news (a tip, not an answer to something just pressed) waits its turn while another line is up. */
let queued: (() => void)[] = [];
export function say(text: string, stay = false, act: State['act'] = null, polite = false) {
  if (polite && text && get().notice) { queued.push(() => say(text, stay, act)); return; }
  clearTimeout(noticeTimer);
  set({ notice: text, act });
  if (text && !stay) noticeTimer = window.setTimeout(() => say(''), Math.max(8000, text.length * 130));   // a longer line is given longer
  else if (!text) noticeTimer = window.setTimeout(() => queued.shift()?.(), 450);
}

async function paint(t: Track) {
  const p = await paletteFor(t.cover, cover(t, '4851'));
  if (!p || cur().id !== t.id) return;
  set(p);
  document.documentElement.style.setProperty('--accent', p.accent);
  document.documentElement.style.setProperty('--glow', p.glow);
}

/* ───────── choosing a song ───────── */
export function show(i: number, opt: { play?: boolean; load?: boolean; dir?: 1 | -1; list?: Track[]; from?: string; upNext?: number | null } = {}) {
  const s = get();
  const list = opt.list ?? s.queue;
  const n = list.length;
  if (!n) return;
  const k = ((i % n) + n) % n;
  const t = list[k];
  const play = opt.play ?? s.intent;
  const upNext = s.shuffle
    ? (opt.upNext !== undefined && opt.upNext !== null && opt.upNext >= 0 && opt.upNext < n && opt.upNext !== k
      ? opt.upNext
      : pickNext(n, k, s.upNext))
    : null;
  const where = { queue: list, from: opt.from ?? s.from, i: k, upNext, dir: opt.dir ?? (k >= s.i ? 1 : -1) };

  save(KEY.last, t.id);
  if (location.hash.slice(1) !== t.id) history.replaceState(history.state, '', `#${t.id}`);
  document.title = `${headline(t)} · 한 곡`;

  if (opt.load ?? true) {
    set({ ...where, pos: 0, dur: 0, posAt: performance.now(), intent: play, scrub: null });
    if (play) switchUntil = Date.now() + 4000;
    // paging quickly through songs should not ask Spotify for every one passed on the way
    clearTimeout(loadTimer);
    wantPlay = play;
    loadTimer = window.setTimeout(() => loadShown(t), 260);
  } else {
    set(where);
  }
  paint(t);
}

/** Put a song from any list on the platter: the list of liked songs, a shelf of the main page, search results.
    That list is then what "previous" and "next" walk through. */
export function play(list: Track[], k: number, from: string) {
  const fresh = get().queue !== list;
  if (fresh) trail.length = 0;
  show(k, { play: true, list, from, ...(fresh ? { dir: 1 as const } : {}) });
}

export function setView(view: State['view']) {
  if (get().view === view) return;
  set({ view, ...(view === 'home' ? { focus: false } : {}) });
  save(KEY.view, view);
  history.pushState({ view }, '', location.href);   // so the browser's Back button leads back to the page left behind
}

function loadShown(t: Track) {
  const s = get();
  if (s.backend === 'embed' && embed.ctrl) {
    loadedId = t.id;
    embed.ctrl.loadUri(uri(t));
    if (wantPlay) embed.ctrl.play();
  } else if (s.backend === 'sdk') {
    if (wantPlay) sdkPlay(t);
    else if (s.playing) sdk.player.pause();
  }
}

export function next(auto = false) {
  const s = get();
  trail.push(s.i);
  if (trail.length > 300) trail.shift();
  const k = nextIndex(s) ?? 0;
  show(k, { dir: 1, play: auto ? true : undefined });
}

export function prev() {
  const s = get();
  if (s.shuffle && trail.length) {
    const p = trail.pop()!;
    show(p, { dir: -1, upNext: p !== s.i ? s.i : undefined });
  } else {
    show(s.i - 1, { dir: -1 });
  }
}

function onEnded() {
  if (get().repeat) show(get().i, { play: true });
  else next(true);
}

/* every report from either player ends up here */
function tick(paused: boolean, pos: number, dur: number, endSlack: number) {
  const s = get();
  const ended = paused && s.playing && s.dur > 0 && s.pos >= s.dur - endSlack;
  let intent = s.intent;
  if (!paused) { intent = true; switchUntil = 0; }
  else if (Date.now() > switchUntil) intent = false;
  set({ playing: !paused, intent, pos: pos || 0, posAt: performance.now(), dur: dur || s.dur });
  if (ended) onEnded();
}

export function toggle() {
  const s = get();
  const t = cur();
  if (!t) return;
  if (s.backend === 'pending') { say('Spotify에 연결하는 중입니다. 잠시 뒤에 다시 눌러 주세요.'); return; }
  if (s.backend === 'sdk') {
    sdk.player.activateElement();
    if (loadedId !== t.id) { set({ intent: true }); switchUntil = Date.now() + 4000; sdkPlay(t); }
    else sdk.player.togglePlay();
  } else if (s.backend === 'embed' && embed.ctrl) {
    if (!s.playing) { set({ intent: true }); switchUntil = Date.now() + 4000; }
    embed.ctrl.togglePlay();
  }
}

export function seekTo(fraction: number) {
  const s = get();
  const ms = Math.round(total() * Math.min(1, Math.max(0, fraction)));
  set({ pos: ms, posAt: performance.now() });
  if (s.backend === 'sdk' && loadedId === cur().id) sdk.player.seek(ms);
  else if (s.backend === 'embed' && embed.ctrl) embed.ctrl.seek(Math.round(ms / 1000));
}

/* turning the record by hand: `scratch` previews, `endScratch` lands */
let scratchFrom = 0;
export function scratch(deltaMs: number, begin = false) {
  if (begin) scratchFrom = livePos();
  set({ scrub: Math.min(total(), Math.max(0, scratchFrom + deltaMs)) });
}
export function endScratch(commit: boolean) {
  const s = get();
  if (commit && s.scrub !== null) seekTo(s.scrub / total());
  set({ scrub: null });
}

/* ───────── volume, shuffle, repeat ───────── */
export const canVolume = () => get().backend === 'sdk';

export function setVolume(v: number) {
  const volume = Math.min(100, Math.max(0, Math.round(v)));
  set({ volume, muted: false });
  save(KEY.vol, volume);
  if (canVolume()) sdk.player.setVolume(volume / 100);
}
export function toggleMute() {
  const muted = !get().muted;
  set({ muted });
  if (canVolume()) sdk.player.setVolume(muted ? 0 : get().volume / 100);
}
export function setShuffle(on: boolean) {
  const s = get();
  const n = s.queue.length;
  const avoid = lastShuffled ?? (n > 2 ? (s.i + 1) % n : null);
  set({ shuffle: on, upNext: on ? pickNext(n, s.i, avoid) : null });
  save(KEY.shuffle, on);
}
export function setRepeat(on: boolean) { set({ repeat: on }); save(KEY.repeat, on); }
export function setList(on: boolean) {
  set({ listOpen: on, ...(on ? { focus: false } : {}) });
  if (!matchMedia('(max-width: 900px)').matches) save(KEY.list, on);
}

/* ───────── player A: Spotify's own bar ───────── */
const embed: { api: any; ctrl: any; creating: boolean; asked: boolean; host: HTMLElement | null } =
  { api: null, ctrl: null, creating: false, asked: false, host: null };

/** The page hands over the element the bar should live in. */
export function mountEmbed(host: HTMLElement | null) {
  embed.host = host;
  if (get().backend === 'embed') ensureEmbed();
}

function useEmbed() {
  set({ backend: 'embed' });
  if (!embed.asked) {
    embed.asked = true;
    window.onSpotifyIframeApiReady = api => { embed.api = api; if (get().backend === 'embed') ensureEmbed(); };
    const s = document.createElement('script');
    s.src = 'https://open.spotify.com/embed/iframe-api/v1';
    s.async = true;
    document.head.append(s);
  }
  ensureEmbed();
}

function ensureEmbed() {
  if (!embed.api || !embed.host || embed.ctrl || embed.creating || !get().queue.length) return;
  embed.creating = true;
  const t = cur();
  const slot = document.createElement('div');
  embed.host.replaceChildren(slot);
  embed.api.createController(slot, { uri: uri(t), width: '100%', height: 80 }, (ctrl: any) => {
    embed.creating = false;
    if (get().backend !== 'embed') { ctrl.destroy(); return; }
    embed.ctrl = ctrl;
    loadedId = t.id;
    ctrl.addListener('playback_update', (e: any) => onEmbed(e.data));
    if (cur().id !== t.id) loadShown(cur());        // the listener moved on while the bar was being made
  });
}

function onEmbed(d: any) {
  if (get().backend !== 'embed') return;
  const t = cur();
  if (d.playingURI && d.playingURI !== uri(t)) return;
  tick(d.isPaused, d.position, d.duration, 1500);
  // a browser that is not logged in to Spotify only gets the 30-second preview: said once a visit, not at every song
  if (d.duration > 0 && d.duration < 31000 && seconds(t.len) > 40 && !previewTold()) {
    say('30초 미리듣기입니다. Spotify에 로그인하거나 연결하면 전곡이 재생됩니다.', false, { label: 'Spotify 연결', run: () => { set({ setupOpen: true }); say(''); } }, true);
  }
}

let toldPreview = false;
/** Whether the preview has been explained in this visit already; asking marks it as explained. */
function previewTold() {
  if (toldPreview) return true;
  toldPreview = true;
  try {
    if (sessionStorage.getItem('hangok.preview')) return true;
    sessionStorage.setItem('hangok.preview', '1');
  } catch { /* no storage: once for as long as the page stays open */ }
  return false;
}

function dropEmbed() {
  if (embed.ctrl) embed.ctrl.destroy();
  embed.ctrl = null;
  embed.host?.replaceChildren();
}

/* ───────── player B: playback inside this page (Web Playback SDK) ───────── */
const sdk: { player: any; deviceId: string | null; wantId: string | null; oursUri: string | null; seenOurs: boolean; askedAt: number; poll: number; giveUp: number } =
  { player: null, deviceId: null, wantId: null, oursUri: null, seenOurs: false, askedAt: 0, poll: 0, giveUp: 0 };

function useSdk() {
  set({ backend: 'pending' });
  window.onSpotifyWebPlaybackSDKReady = startSdk;
  const s = document.createElement('script');
  s.src = 'https://sdk.scdn.co/spotify-player.js';
  s.async = true;
  s.onerror = () => sdkFailed('Spotify 재생기를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.');
  document.head.append(s);
  sdk.giveUp = window.setTimeout(() => {
    if (get().backend === 'pending') sdkFailed('Spotify 재생기가 응답하지 않아 기본 재생 막대로 바꿨습니다.');
  }, 15000);
}

function startSdk() {
  const s = get();
  const p = new window.Spotify.Player({
    name: '한 곡',
    getOAuthToken: (cb: (t: string) => void) => { auth.token().then(tk => cb(tk || '')); },
    volume: s.volume / 100,
    enableMediaSession: true,
  });
  sdk.player = p;
  p.addListener('ready', ({ device_id }: { device_id: string }) => { sdk.deviceId = device_id; becomeSdk(); });
  p.addListener('not_ready', () => { sdk.deviceId = null; });
  p.addListener('player_state_changed', onSdkState);
  p.addListener('autoplay_failed', () => say('브라우저가 자동 재생을 막았습니다. 재생 버튼을 한 번 눌러 주세요.'));
  p.addListener('initialization_error', () => sdkFailed('이 브라우저에서는 사이트 안 Spotify 재생기를 쓸 수 없어 기본 재생 막대로 바꿨습니다.'));
  p.addListener('authentication_error', () => { auth.forget(); set({ linked: false }); sdkFailed('Spotify 연결이 만료됐습니다. "Spotify 연결"을 다시 눌러 주세요.'); });
  p.addListener('account_error', () => sdkFailed('Spotify 프리미엄 계정이 아니어서 사이트 안 재생기를 쓸 수 없습니다. 기본 재생 막대로 바꿨습니다.'));
  p.addListener('playback_error', () => say('Spotify가 이 곡을 재생하지 못했습니다. 재생 버튼을 다시 눌러 주세요.'));
  p.connect().then((ok: boolean) => { if (!ok) sdkFailed('Spotify 재생기에 연결하지 못해 기본 재생 막대로 바꿨습니다.'); });
}

function becomeSdk() {
  clearTimeout(sdk.giveUp);
  dropEmbed();
  loadedId = null;
  set({ backend: 'sdk', playing: false, intent: false });
  clearInterval(sdk.poll);
  sdk.poll = window.setInterval(async () => {
    if (get().backend !== 'sdk' || !get().intent) return;
    const st = await sdk.player.getCurrentState();
    if (st) onSdkState(st);
  }, 500);
  syncLiked();
}

function sdkFailed(message: string) {
  clearTimeout(sdk.giveUp);
  clearInterval(sdk.poll);
  if (sdk.player) sdk.player.disconnect();
  sdk.player = null;
  sdk.deviceId = null;
  const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  // On mobile browsers Web Playback SDK is not supported by Spotify, while OAuth search/likes still work fine
  if (get().linked) {
    syncLiked();
    say(mobile ? '모바일 브라우저에서는 기본 Spotify 재생 막대로 재생됩니다. 검색·추천·좋아요 동기화는 그대로 동작합니다.' : message, !mobile);
  } else {
    say(message, true);
  }
  useEmbed();
}

async function sdkPlay(t: Track) {
  if (!sdk.deviceId) { say('Spotify 재생기가 아직 준비되지 않았습니다. 잠시 뒤에 다시 눌러 주세요.'); return; }
  sdk.wantId = t.id;
  sdk.oursUri = null;
  sdk.seenOurs = false;
  sdk.askedAt = Date.now();
  loadedId = t.id;
  const res = await auth.api('PUT', `/me/player/play?device_id=${encodeURIComponent(sdk.deviceId)}`, { uris: [uri(t)] });
  if (res.ok || sdk.wantId !== t.id) return;
  loadedId = null;
  set({ intent: false });
  if (res.status === 401) { auth.forget(); set({ linked: false }); sdkFailed('Spotify 연결이 만료됐습니다. "Spotify 연결"을 다시 눌러 주세요.'); }
  else if (res.status === 403) say('Spotify가 재생을 거절했습니다(403). 프리미엄 계정인지, 앱을 등록한 계정과 같은 계정인지 확인해 주세요.', true);
  else if (res.status === 429) say('Spotify에 요청이 너무 잦았습니다. 조금 뒤에 다시 눌러 주세요.');
  else say(`Spotify가 재생 요청을 받아 주지 않았습니다(${res.status}). 재생 버튼을 다시 눌러 주세요.`);
}

function onSdkState(st: any) {
  if (get().backend !== 'sdk' || !st || !sdk.wantId) return;
  const c = st.track_window && st.track_window.current_track;
  if (!c) return;
  const ours = c.id === sdk.wantId || (c.linked_from && c.linked_from.id === sdk.wantId);
  if (ours) { sdk.seenOurs = true; sdk.oursUri = c.uri; }
  else if (!sdk.seenOurs) {
    // Spotify can hand back the same recording under another id; accept what is playing a while after our request
    if (!st.paused && Date.now() - sdk.askedAt > 3000) { sdk.seenOurs = true; sdk.oursUri = c.uri; }
    else return;                                    // still the previous song, on its way out
  } else if (c.uri !== sdk.oursUri) {               // our song finished and Spotify went on by itself
    onEnded();
    return;
  }
  tick(st.paused, st.position, st.duration || c.duration_ms || 0, 2500);
}

/* ───────── the list: the songs the listener has liked ───────── */
let spotify: Track[] | null = null;               // the account's own liked songs, once it is connected

/** A song as Spotify describes it, as this page keeps it. */
export function toTrack(tr: any): Track | null {
  if (!tr || !tr.id || tr.is_local) return null;
  const m = ((tr.album?.images?.[0]?.url as string) || '').match(/([0-9a-f]{24})$/);
  return {
    id: tr.id, title: tr.name, artists: (tr.artists || []).map((a: any) => a.name), album: tr.album?.name || '',
    len: clock(tr.duration_ms || 0), cover: m ? m[1] : '', group: 'liked',
  };
}

/** The list is: what was liked on this page, then the liked songs themselves (the account's, or while it is not
    connected the ones written down in tracks.json), less what was taken off on this page. Songs first, piano pieces after. */
function compose(base: Track[]) {
  const known = new Map(base.map(t => [t.id, t]));  // the file's entries keep their Korean names and their group
  const gone = new Set(saved<string[]>(KEY.unlikes, []));
  const out = new Map<string, Track>();
  for (const t of [...saved<Track[]>(KEY.likes, []), ...(spotify ?? base.filter(t => t.group === 'liked'))]) {
    if (!gone.has(t.id) && !out.has(t.id)) out.set(t.id, known.get(t.id) ?? t);
  }
  const all = [...out.values()];
  return [...all.filter(t => t.group !== 'keys'), ...all.filter(t => t.group === 'keys')];
}

function relist() {
  const s = get();
  const tracks = compose(s.base);
  const patch: Partial<State> = { tracks, ids: new Set(tracks.map(t => t.id)) };
  if (s.queue === s.tracks) {
    // the song on the platter stays on it; one that was just taken off the list plays on, from the list as it was
    const k = tracks.findIndex(t => t.id === cur()?.id);
    if (k >= 0) {
      let upNext: number | null = null;
      if (s.shuffle) {
        const prevNextId = s.upNext !== null ? s.queue[s.upNext]?.id : null;
        const kept = prevNextId ? tracks.findIndex(t => t.id === prevNextId) : -1;
        upNext = kept >= 0 && kept !== k ? kept : pickNext(tracks.length, k);
      }
      Object.assign(patch, { queue: tracks, i: k, upNext });
    }
  }
  set(patch);
}

/** The heart: onto the list, or off it. */
export function toggleLike(t: Track, quiet = false) {
  const on = !get().ids.has(t.id);
  const inCore = (spotify ?? get().base.filter(x => x.group === 'liked')).some(x => x.id === t.id);
  const likes = saved<Track[]>(KEY.likes, []).filter(x => x.id !== t.id);
  const gone = saved<string[]>(KEY.unlikes, []).filter(id => id !== t.id);
  save(KEY.likes, on && !inCore ? [t, ...likes] : likes);
  save(KEY.unlikes, !on && inCore ? [...gone, t.id] : gone);
  relist();
  if (get().linked) push(t, on);
  if (on) {
    // the list answers: the count ticks, the new row lights up, and the news offers the way to it
    clearTimeout(addedTimer);
    set({ added: t.id });
    addedTimer = window.setTimeout(() => set({ added: '' }), 2600);
    if (!quiet) say(`곡 목록에 넣었습니다 · ${headline(t)}`, false, { label: '목록에서 보기', run: () => { pointOut(t); say(''); } });
  } else if (!quiet) say(`곡 목록에서 뺐습니다 · ${headline(t)}`, false, { label: '되돌리기', run: () => { toggleLike(t, true); say(''); } });
}

let addedTimer = 0;
/** Open the list at a song and light its row. */
export function pointOut(t: Track) {
  setList(true);
  clearTimeout(addedTimer);
  set({ sought: t.id, added: t.id });
  addedTimer = window.setTimeout(() => set({ added: '' }), 2600);
}

/** The same change in the account's own liked songs. Once Spotify has it, this page's note of it is no longer needed. */
async function push(t: Track, on: boolean) {
  const res = await auth.api(on ? 'PUT' : 'DELETE', `/me/library?uris=${encodeURIComponent(uri(t))}`);
  if (!res.ok) {
    say(`Spotify의 좋아요에는 반영하지 못했습니다(${res.status}). 이 사이트의 곡 목록에만 ${on ? '넣었습니다' : '뺐습니다'}.`);
    return;
  }
  if (!spotify) return;
  spotify = on ? [t, ...spotify.filter(x => x.id !== t.id)] : spotify.filter(x => x.id !== t.id);
  save(KEY.liked, spotify);
  save(KEY.likes, saved<Track[]>(KEY.likes, []).filter(x => x.id !== t.id));
  save(KEY.unlikes, saved<string[]>(KEY.unlikes, []).filter(id => id !== t.id));
  relist();
}

async function syncLiked() {
  const fresh: Track[] = [];
  let path: string | null = '/me/tracks?limit=50&offset=0';
  while (path) {
    const res = await auth.api('GET', path);
    if (!res.ok) return;                            // keep the list already on screen
    const page = await res.json();
    for (const item of page.items) {
      const t = toTrack(item.track);
      if (t) fresh.push(t);
    }
    path = page.next ? String(page.next).replace('https://api.spotify.com/v1', '') : null;
  }
  if (!fresh.length) return;
  spotify = fresh;
  save(KEY.liked, fresh);
  relist();
}

export function disconnect() {
  auth.forget();
  location.reload();
}

/** Import personal backup JSON (hangok-my-data.json or raw tracks.json array) into this browser's localStorage only. */
export async function importPersonalData(file: File): Promise<{ tracksCount: number; hasTaste: boolean }> {
  const text = await file.text();
  const parsed = JSON.parse(text);
  const rawTracks = Array.isArray(parsed) ? parsed : parsed?.tracks;
  const rawTaste = Array.isArray(parsed) ? null : parsed?.taste;

  const validTracks = Array.isArray(rawTracks)
    ? rawTracks.filter((t: any) => t && typeof t.id === 'string' && typeof t.title === 'string' && Array.isArray(t.artists))
    : [];
  const hasTaste = !!(rawTaste && typeof rawTaste === 'object' && Array.isArray(rawTaste.discover));

  if (!validTracks.length && !hasTaste) {
    throw new Error('유효한 한 곡 백업 파일(hangok-my-data.json)이 아닙니다.');
  }
  if (validTracks.length) {
    save(KEY.personalTracks, validTracks);
    drop(KEY.likes);
    drop(KEY.unlikes);
  }
  if (hasTaste) {
    save(KEY.personalTaste, rawTaste);
  }
  set({ hasPersonalData: true });
  return { tracksCount: validTracks.length, hasTaste };
}

/** Export current tracks + taste data as hangok-my-data.json for syncing across Phone, MacBook, and PC. */
export async function exportPersonalData() {
  const s = get();
  const personalTracks = saved<Track[] | null>(KEY.personalTracks, null);
  const personalTaste = saved<unknown>(KEY.personalTaste, null)
    ?? await fetch('./data/taste.json').then(r => (r.ok ? r.json() : null)).catch(() => null);
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    tracks: personalTracks?.length ? personalTracks : s.tracks.length ? s.tracks : s.base,
    taste: personalTaste,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'hangok-my-data.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Remove personal backup data from this browser and return to the public demo library. */
export function clearPersonalData() {
  drop(KEY.personalTracks);
  drop(KEY.personalTaste);
  drop(KEY.likes);
  drop(KEY.unlikes);
  set({ hasPersonalData: false });
  location.reload();
}

/* ───────── start ───────── */
let booted = false;
export async function boot() {
  if (booted) return;
  booted = true;
  // Spotify only sends the browser back to 127.0.0.1, never to "localhost"
  if (location.hostname === 'localhost') {
    location.replace(`http://127.0.0.1:${location.port}${location.pathname}${location.search}${location.hash}`);
    return;
  }
  let base: Track[];
  const localPersonal = saved<Track[] | null>(KEY.personalTracks, null);
  if (localPersonal && localPersonal.length) {
    base = localPersonal;
  } else {
    try {
      const res = await fetch('data/tracks.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error(String(res.status));
      base = await res.json();
    } catch {
      set({ fatal: '곡 목록을 불러오지 못했습니다. start.bat으로 사이트를 열어 주세요.' });
      return;
    }
  }
  const wanted = location.hash.slice(1) || saved(KEY.last, '');
  const problem = await auth.finishLogin();
  const linked = !!auth.session();
  spotify = linked ? saved<Track[] | null>(KEY.liked, null) : null;
  if (saved<Track[] | null>(KEY.likes, null) === null) save(KEY.likes, base.filter(t => t.mine));   // the piano pieces the listener named start out liked
  const tracks = compose(base);
  const queue = tracks.length ? tracks : base;      // a listener who has taken every song off the list still gets a record to look at
  const startIdx = Math.max(0, queue.findIndex(t => t.id === wanted));
  const upNext = get().shuffle ? pickNext(queue.length, startIdx, queue.length > 2 ? (startIdx + 1) % queue.length : null) : null;
  set({
    base, tracks, ids: new Set(tracks.map(t => t.id)), queue, from: tracks.length ? LIST : '추천',
    i: startIdx, upNext, linked, ready: true,
  });
  history.replaceState({ view: get().view }, '', location.href);
  addEventListener('popstate', e => {
    const view = (e.state as { view?: State['view'] } | null)?.view;
    if (view) { set({ view }); save(KEY.view, view); }
  });
  document.title = `${headline(cur())} · 한 곡`;
  paint(cur());
  if (problem) say(problem, true);
  if (auth.session()) useSdk(); else useEmbed();
}
