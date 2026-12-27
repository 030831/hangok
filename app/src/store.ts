import { create } from 'zustand';

export type Track = {
  id: string;            // Spotify track id
  title: string;
  artists: string[];
  album: string;
  len: string;           // m:ss
  cover: string;         // 24-hex id of the album cover on Spotify's image CDN
  group: 'liked' | 'keys';
  alt?: string;          // Korean headline for the piano pieces
  mine?: boolean;        // a piano piece the listener named as one they like: it starts out on the list
};

/** embed = Spotify's own player bar (no volume control); sdk = playback inside this page */
export type Backend = 'none' | 'embed' | 'pending' | 'sdk';

export type VizMode = 'bars' | 'wave' | 'vu';
export type Look = 'kissa' | 'swiss' | 'cinema';
export type CameraAngle = 'lounge' | 'top';

export const KEY = {
  last: 'hangok.last', list: 'hangok.list', vol: 'hangok.volume', shuffle: 'hangok.shuffle', repeat: 'hangok.repeat',
  tints: 'hangok.palette3', ears: 'hangok.ears', hint: 'hangok.hint', cid: 'hangok.clientId', auth: 'hangok.auth', liked: 'hangok.liked', pkce: 'hangok.pkce',
  likes: 'hangok.likes', unlikes: 'hangok.unlikes', view: 'hangok.view', recs: 'hangok.recs', viz: 'hangok.viz',
  look: 'hangok.look', angle: 'hangok.angle', eq: 'hangok.eq',
  vortexOn: 'hangok.vortexOn',
  history: 'hangok.privateHistory.1',
  skipLocal: 'hangok.skipLocalProfile',
  personalTracks: 'hangok.personalTracks.1',
  personalTaste: 'hangok.personalTaste.1',
} as const;

export function saved<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : (JSON.parse(v) as T);
  } catch {
    return fallback;
  }
}
export function save(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* no storage: the choice is just not remembered */ }
}
export function drop(key: string) {
  try { localStorage.removeItem(key); } catch { /* same */ }
}

const LOOKS: Look[] = ['kissa', 'swiss', 'cinema'];
const THEME_BG: Record<Look, string> = {
  kissa: '#0b0806',
  swiss: '#ece7dd',
  cinema: '#05070e',
};

function readInitialLook(): Look {
  try {
    const q = new URLSearchParams(location.search).get('look') as Look | null;
    if (q && LOOKS.includes(q)) return q;
  } catch { /* ignore */ }
  const s = saved<Look>(KEY.look, 'kissa');
  return LOOKS.includes(s) ? s : 'kissa';
}

export function applyLook(look: Look) {
  document.documentElement.dataset.look = look;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = THEME_BG[look];
}

const initLook = readInitialLook();
applyLook(initLook);

export type State = {
  ready: boolean;
  fatal: string;
  flat: boolean;          // true when the 3D scene could not start
  base: Track[];          // data/tracks.json
  tracks: Track[];        // the list: the songs the listener has liked
  ids: Set<string>;       // the same songs, for asking "is this one liked"
  queue: Track[];         // what "previous" and "next" walk through: the list, a shelf of the main page, or search results
  from: string;           // the name of that queue
  i: number;              // the song on the platter, counted in the queue
  order: number[];  // A single permutation shared by the deck and the queue preview.
  page: '발견' | '보관함' | '검색';
  view: 'home' | 'play';  // the main page, or the turntable alone
  sceneOn: boolean;       // false while the page has no room for the turntable
  linked: boolean;        // a Spotify account is connected: search works, likes are saved to Spotify too
  dir: 1 | -1;            // which way the listener last moved, for the direction of the animations
  backend: Backend;
  playing: boolean;       // what the player reports
  intent: boolean;        // what the listener asked for; survives the gap while one song is swapped for the next
  pos: number;            // ms, as last reported
  posAt: number;          // performance.now() at that report
  dur: number;            // ms, 0 until the player knows
  scrub: number | null;   // ms while the record is being turned by hand
  volume: number;         // 0–100
  muted: boolean;
  shuffle: boolean;
  repeat: boolean;
  listOpen: boolean;
  setupOpen: boolean;
  dataOpen: boolean;
  hasPersonalData: boolean;
  ears: 'off' | 'asking' | 'on';   // whether the page is listening to its own sound, to draw it (audio.ts)
  vizMode: VizMode;       // Hi-Fi instrument mode: 27-band LED bars, harmonic wave ribbon, or twin analog VU meters
  eqOpen: boolean;        // whether the stage Hi-Fi meter/equalizer bridge is visible
  vortexOn: boolean;      // whether the interactive Black Hole Vortex random-dive portal is visible
  look: Look;             // 3 distinct Awwwards design directions: kissa (walnut/brass), swiss (Braun gallery), cinema (aurora/obsidian)
  angle: CameraAngle;     // 3D turntable perspective: 3/4 lounge view or overhead top view
  focus: boolean;         // immersive sanctuary mode on stage: hides surrounding chrome for pure listening
  warmth: boolean;        // optional Tokyo Jazz Kissa analog LP vinyl crackle atmosphere
  notice: string;
  act: { label: string; run: () => void } | null;   // what the notice offers to do
  added: string;          // id of the song that was just put on the list: its row lights up for a moment
  sought: string;         // id of the song the list is asked to bring into view
  accent: string;         // hex, from the album cover
  glow: string;
};

export const useStore = create<State>(() => ({
  ready: false,
  fatal: '',
  flat: false,
  base: [],
  tracks: [],
  ids: new Set(),
  queue: [],
  from: '',
  i: 0,
  order: [],
  page: '발견',
  view: saved<'home' | 'play'>(KEY.view, 'home'),
  sceneOn: false,
  linked: false,
  dir: 1,
  backend: 'none',
  playing: false,
  intent: false,
  pos: 0,
  posAt: 0,
  dur: 0,
  scrub: null,
  volume: saved(KEY.vol, 70),
  muted: false,
  shuffle: saved(KEY.shuffle, false),
  repeat: saved(KEY.repeat, false),
  listOpen: matchMedia('(max-width: 900px)').matches ? false : saved(KEY.list, matchMedia('(min-width: 1280px)').matches),
  setupOpen: false,
  dataOpen: false,
  hasPersonalData: !!(saved<Track[] | null>(KEY.personalTracks, null)?.length || saved<unknown>(KEY.personalTaste, null)),
  ears: 'off',
  vizMode: saved<VizMode>(KEY.viz, initLook === 'swiss' ? 'vu' : initLook === 'cinema' ? 'wave' : 'bars'),
  eqOpen: saved<boolean>(KEY.eq, true),
  vortexOn: saved<boolean>(KEY.vortexOn, true),
  look: initLook,
  angle: saved<CameraAngle>(KEY.angle, initLook === 'swiss' ? 'top' : 'lounge'),
  focus: false,
  warmth: false,
  notice: '',
  act: null,
  added: '',
  sought: '',
  accent: '#f0c648',
  glow: '#8d6a2a',
}));

/** Switch between the 3 full Awwwards design directions, pairing each with its signature camera angle & instrument. */
export function setLook(look: Look) {
  applyLook(look);
  const angle: CameraAngle = look === 'swiss' ? 'top' : 'lounge';
  const vizMode: VizMode = look === 'swiss' ? 'vu' : look === 'cinema' ? 'wave' : 'bars';
  save(KEY.look, look);
  save(KEY.angle, angle);
  save(KEY.viz, vizMode);
  useStore.setState({ look, angle, vizMode });
}

export function setAngle(angle: CameraAngle) {
  save(KEY.angle, angle);
  useStore.setState({ angle });
}

export function toggleEq() {
  const next = !useStore.getState().eqOpen;
  save(KEY.eq, next);
  useStore.setState({ eqOpen: next });
}

export function setVortexOn(vortexOn: boolean) {
  save(KEY.vortexOn, vortexOn);
  useStore.setState({ vortexOn });
}

export const cn = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');
