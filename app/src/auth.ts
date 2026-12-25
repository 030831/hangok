/* Spotify account: authorization code with PKCE. No client secret is involved; the Client ID is the
   listener's own app from developer.spotify.com, and the tokens stay in this browser's storage. */
import { KEY, saved, save, drop } from './store';

const SCOPES = 'streaming user-read-email user-read-private user-modify-playback-state user-read-playback-state user-library-read user-library-modify user-top-read user-read-recently-played';

/** Must equal the Redirect URI registered for the Spotify app, character for character.
    Subpath-safe so GitHub Pages (https://<user>.github.io/<repo>/), Tailscale, and 127.0.0.1 all work identically. */
export const REDIRECT = new URL('./', location.href).href;

type Session = { access: string; refresh: string; exp: number };

export const session = () => saved<Session | null>(KEY.auth, null);
export const clientId = () => saved(KEY.cid, '');

function randomText(n: number) {
  const set = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  return [...crypto.getRandomValues(new Uint8Array(n))].map(b => set[b % set.length]).join('');
}

/** Sends the browser to Spotify to ask the listener's permission. */
export async function connect(id: string) {
  const verifier = randomText(64);
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = btoa(String.fromCharCode(...new Uint8Array(hash))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const state = randomText(16);
  sessionStorage.setItem(KEY.pkce, JSON.stringify({ verifier, state }));
  save(KEY.cid, id);
  const q = new URLSearchParams({
    client_id: id, response_type: 'code', redirect_uri: REDIRECT, state,
    scope: SCOPES, code_challenge_method: 'S256', code_challenge: challenge,
  });
  location.assign(`https://accounts.spotify.com/authorize?${q}`);
}

async function askToken(fields: Record<string, string>): Promise<Session | null> {
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId(), ...fields }),
  });
  if (!res.ok) return null;
  const j = await res.json();
  // a refresh does not always return a new refresh token; when it does, the old one stops working
  const kept: Session = { access: j.access_token, refresh: j.refresh_token ?? fields.refresh_token, exp: Date.now() + j.expires_in * 1000 };
  save(KEY.auth, kept);
  return kept;
}

/** Spotify sends the browser back with ?code=… after the listener agrees. Returns a message when it did not work.
    Also accepts ?cid=<32-hex> once to pre-fill the Client ID on a new device (MacBook / phone) without retyping. */
export async function finishLogin(): Promise<string> {
  const q = new URLSearchParams(location.search);
  const incomingCid = q.get('cid');
  if (incomingCid && /^[0-9a-f]{32}$/i.test(incomingCid)) {
    save(KEY.cid, incomingCid);
    q.delete('cid');
    const rest = q.toString();
    history.replaceState(null, '', `${location.pathname}${rest ? `?${rest}` : ''}${location.hash}`);
  }
  if (!q.has('code') && !q.has('error')) return '';
  const kept = JSON.parse(sessionStorage.getItem(KEY.pkce) || 'null') as { verifier: string; state: string } | null;
  sessionStorage.removeItem(KEY.pkce);
  history.replaceState(null, '', location.pathname);
  if (q.has('error')) return 'Spotify 연결이 취소됐습니다. 다시 하려면 위의 "Spotify 연결"을 눌러 주세요.';
  if (!kept || kept.state !== q.get('state')) return 'Spotify 연결을 확인하지 못했습니다. "Spotify 연결"을 다시 눌러 주세요.';
  const ok = await askToken({ grant_type: 'authorization_code', code: q.get('code')!, redirect_uri: REDIRECT, code_verifier: kept.verifier });
  return ok ? '' : 'Spotify가 연결을 받아 주지 않았습니다. Client ID와 Redirect URI를 확인해 주세요.';
}

let refreshing: Promise<Session | null> | null = null;

/** A valid access token, refreshed when it is about to run out. null when not connected. */
export async function token(): Promise<string | null> {
  const s = session();
  if (!s) return null;
  if (Date.now() < s.exp - 60_000) return s.access;
  refreshing ??= askToken({ grant_type: 'refresh_token', refresh_token: s.refresh }).finally(() => { refreshing = null; });
  return (await refreshing)?.access ?? null;
}

export async function api(method: string, path: string, body?: unknown): Promise<{ ok: boolean; status: number; json: () => Promise<any> }> {
  const tk = await token();
  if (!tk) return { ok: false, status: 401, json: async () => null };
  return fetch(`https://api.spotify.com/v1${path}`, {
    method,
    headers: { Authorization: `Bearer ${tk}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
}

export function forget() {
  drop(KEY.auth);
  drop(KEY.liked);
}
