/* The sound itself, so the stage can draw it (components/Spectrum.tsx).
   Spotify never hands a page the audio it plays, so the page listens to its own tab instead: the listener
   allows that once a visit (Chrome asks), and from then on the samples pass through an analyser and stop there.
   Nothing is recorded, played back or sent anywhere. */
import { useStore, KEY, save, saved } from './store';
import { say } from './player';

const get = useStore.getState;
const set = useStore.setState;

export const LOW = 44.7, HIGH = 22387;                 // Hz: the edges of the third-octave bands centred on 50 Hz … 20 kHz
const RANGE = 42;                                 // dB between a band drawn at full height and one not drawn at all
const TILT = 10;                                  // dB added by the top of the range: balances highs without letting 15–20 kHz dominate
export const canListen = typeof navigator !== 'undefined'
  && !!navigator.mediaDevices?.getDisplayMedia
  && !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
let ears: { ctx: AudioContext; node: AnalyserNode; stream: MediaStream; spec: Float32Array<ArrayBuffer> } | null = null;
let top = -200;                                   // the loudest band lately, in dB

/** Fill `out` with how much sound there is in each band of pitch right now, low to high, 0…1 each.
    The bands are equal steps of pitch (each a fixed ratio wider than the last), as the ear hears them.
    False while the page is not listening. Call once per drawn frame. */
export function spectrum(out: Float32Array, dt: number) {
  if (!ears) return false;
  const { ctx, node, spec } = ears;
  node.getFloatFrequencyData(spec);
  const hz = ctx.sampleRate / node.fftSize, n = out.length, last = spec.length - 2;
  const db = (k: number) => Math.max(-200, spec[k]);
  let peak = -200;
  for (let b = 0; b < n; b++) {
    const from = (LOW * (HIGH / LOW) ** (b / n)) / hz, to = (LOW * (HIGH / LOW) ** ((b + 1) / n)) / hz;
    const steps = Math.max(1, Math.round(to - from));
    let power = 0;
    for (let s = 0; s < steps; s++) {
      const at = Math.min(last, from + ((s + 0.5) / steps) * (to - from)), k = Math.floor(at);
      power += 10 ** ((db(k) + (db(k + 1) - db(k)) * (at - k)) / 10);
    }
    out[b] = 10 * Math.log10((power / steps) * (to - from) + 1e-20) + (TILT * b) / n;
    if (out[b] > peak) peak = out[b];
  }
  if (peak < -95) { out.fill(0); return true; }                          // silence
  top = Math.max(peak, top - 2.4 * dt);                                  // tracks dynamic swings briskly while adapting to quiet volumes
  for (let b = 0; b < n; b++) out[b] = Math.min(1, Math.max(0, (out[b] - (top - RANGE)) / RANGE)) ** 1.15;
  return true;
}

/** Start analysing a stream of sound. */
export function feed(stream: MediaStream) {
  stop();
  const ctx = new AudioContext();
  const node = new AnalyserNode(ctx, { fftSize: 4096, smoothingTimeConstant: 0.3 });
  ctx.createMediaStreamSource(stream).connect(node);                     // into the analyser and no further
  ears = { ctx, node, stream, spec: new Float32Array(node.frequencyBinCount) };
  top = -200;
  for (const t of stream.getTracks()) t.addEventListener('ended', () => deafen());   // "공유 중지" on Chrome's own bar
  set({ ears: 'on' });
}

function stop() {
  if (!ears) return;
  const { ctx, stream } = ears;
  ears = null;
  stream.getTracks().forEach(t => t.stop());
  ctx.close();
}

/** Stop listening, and do not ask again until the listener turns it back on. */
export function deafen() {
  stop();
  save(KEY.ears, false);
  set({ ears: 'off' });
}

/** Ask Chrome for this tab's sound. Has to be called from a click or a key press. */
export async function listen() {
  if (get().ears !== 'off') return;
  if (!navigator.mediaDevices?.getDisplayMedia) {
    say('이 브라우저는 탭 소리를 들려주지 않아, 이퀄라이저를 노래에 맞추지 못하고 잔잔하게만 그립니다.');
    return;
  }
  set({ ears: 'asking' });
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: 1, width: 64, height: 36 },     // Chrome shares no sound without a picture; ask for almost none of it
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false },
      preferCurrentTab: true, selfBrowserSurface: 'include', systemAudio: 'exclude', surfaceSwitching: 'exclude', monitorTypeSurfaces: 'exclude',
    } as DisplayMediaStreamOptions);
  } catch (e) {
    if ((e as DOMException).name === 'NotAllowedError') save(KEY.ears, false);   // the listener said no
    set({ ears: 'off' });
    return;
  }
  if (!stream.getAudioTracks().length) {
    stream.getTracks().forEach(t => t.stop());
    set({ ears: 'off' });
    say('탭 소리가 함께 공유되지 않았습니다. 다시 눌러서 "탭 오디오도 공유"를 켠 채로 허용해 주세요.');
    return;
  }
  feed(stream);
  save(KEY.ears, true);
}

export const toggleEars = () => (get().ears === 'on' ? deafen() : listen());

// the first time a song starts in a visit: a listener who turned this on before is asked again (Chrome wants a yes every visit),
// and one who never has is told, once, that it exists
let asked = false;
useStore.subscribe((s, before) => {
  if (!canListen || asked || !s.intent || before.intent || s.ears !== 'off') return;
  asked = true;
  const wanted = saved<boolean | null>(KEY.ears, null);
  if (wanted) listen();
  else if (wanted === null && !saved(KEY.hint, false)) {
    save(KEY.hint, true);
    say('오른쪽 파형 버튼(또는 W 키)으로 탭 오디오를 공유하면 이퀄라이저가 실제 노래 소리에 그대로 반응합니다.', false, null, true);
  }
});

(window as any).__hangokEars = feed;                                     // diagnostic: feed a test tone without making a sound
