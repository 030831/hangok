import { useEffect, useReducer, useSyncExternalStore } from 'react';
import { KEY, save, setAngle, setLook, toggleEq, useStore, type VizMode } from './store';
import { cur, livePos, toggle, next, prev, setVolume, toggleMute, setShuffle, setRepeat, setList, setView, toggleLike, canVolume, say } from './player';
import { toggleEars } from './audio';
import { relayClick } from './crackle';

const narrow = matchMedia('(max-width: 900px)');
const onNarrow = (tell: () => void) => { narrow.addEventListener('change', tell); return () => narrow.removeEventListener('change', tell); };
/** Whether the window is a narrow one (a phone, a slim window), where the list covers the stage instead of standing beside it. */
export function useNarrow() {
  return useSyncExternalStore(onNarrow, () => narrow.matches);
}

const phone = matchMedia('(max-width: 639px)');
const onPhone = (tell: () => void) => { phone.addEventListener('change', tell); return () => phone.removeEventListener('change', tell); };
/** Phone portrait width (< 640px, matching Tailwind's `sm:` breakpoint). */
export function usePhone() {
  return useSyncExternalStore(onPhone, () => phone.matches);
}

const compactToast = matchMedia('(max-width: 1360px), (max-height: 780px)');
const onCompactToast = (tell: () => void) => { compactToast.addEventListener('change', tell); return () => compactToast.removeEventListener('change', tell); };
/** Whether the top bar middle lacks room for a hanging toast (phones or 1280x720 laptops where it would touch the turntable). */
export function useCompactToast() {
  return useSyncExternalStore(onCompactToast, () => compactToast.matches);
}

/** Playback position in ms, re-read a few times a second while a song plays. */
export function useLivePos(perSecond = 4) {
  const playing = useStore(s => s.playing);
  const scrub = useStore(s => s.scrub);
  useStore(s => s.pos);
  useStore(s => s.posAt);
  const [, bump] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(bump, 1000 / perSecond);
    return () => clearInterval(id);
  }, [playing, perSecond]);
  return scrub ?? livePos();
}

/** Keyboard: Space, arrows, and one letter per switch. */
export function useKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useStore.getState();
      const el = e.target;
      if (!s.ready || s.setupOpen || e.ctrlKey || e.metaKey || e.altKey) return;
      if (!(el instanceof Element) || el.matches('input, textarea')) return;   // a key event can also arrive on the document itself
      const onSlider = el.getAttribute('role') === 'slider';      // arrows on a focused slider move that slider
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (key === ' ') { e.preventDefault(); toggle(); }
      else if (key === '/') { e.preventDefault(); setList(true); requestAnimationFrame(() => document.getElementById('q')?.focus()); }
      else if (key === 'l') setList(!s.listOpen);
      else if (key === 's') setShuffle(!s.shuffle);
      else if (key === 'r') setRepeat(!s.repeat);
      else if (key === 'm') { if (canVolume()) toggleMute(); }
      else if (key === 'w') toggleEars();
      else if (key === 'e') { toggleEq(); relayClick(); }
      else if (key === 'v') {
        const order: VizMode[] = ['bars', 'wave', 'vu'];
        const nextMode = order[(order.indexOf(s.vizMode) + 1) % order.length];
        useStore.setState({ vizMode: nextMode });
        save(KEY.viz, nextMode);
        relayClick();
      } else if (key === '1') {
        setLook('kissa');
        relayClick();
      } else if (key === '2') {
        setLook('swiss');
        relayClick();
      } else if (key === '3') {
        setLook('cinema');
        relayClick();
      } else if (key === 'a') {
        setAngle(s.angle === 'lounge' ? 'top' : 'lounge');
        relayClick();
      } else if (key === 'z') {
        if (s.view !== 'play') setView('play');
        useStore.setState(st => ({ focus: !st.focus }));
      } else if (key === 'Escape' && s.focus) {
        useStore.setState({ focus: false });
      }
      else if (key === 'h') setView('home');
      else if (key === 't') setView('play');
      else if (key === 'f') { if (cur()) toggleLike(cur()); }
      else if (onSlider) return;
      else if (key === 'ArrowRight') next();
      else if (key === 'ArrowLeft') prev();
      else if (key === 'ArrowUp' || key === 'ArrowDown') {
        e.preventDefault();
        if (canVolume()) setVolume(s.volume + (key === 'ArrowUp' ? 5 : -5));
        else say('소리 크기는 "Spotify 연결"을 한 뒤에 조절할 수 있습니다.');
      }
    };
    // Space pressed on a focused button would also "click" it; one press should do one thing
    const onKeyUp = (e: KeyboardEvent) => { if (e.key === ' ' && (e.target as HTMLElement).matches('button')) e.preventDefault(); };
    addEventListener('keydown', onKey);
    addEventListener('keyup', onKeyUp);
    return () => { removeEventListener('keydown', onKey); removeEventListener('keyup', onKeyUp); };
  }, []);
}
