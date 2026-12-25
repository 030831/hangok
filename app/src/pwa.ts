/* PWA registration and native "Add to Home Screen / Install App" state. */
import { useSyncExternalStore } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type Platform = 'android' | 'ios' | 'mac' | 'desktop';
type PwaSnap = { standalone: boolean; canPrompt: boolean; installed: boolean; platform: Platform };

function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'mac';
  return 'desktop';
}

function isStandalone() {
  return matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
}

let deferred: BeforeInstallPromptEvent | null = null;
let snap: PwaSnap = {
  standalone: isStandalone(),
  canPrompt: false,
  installed: false,
  platform: detectPlatform(),
};
const listeners = new Set<() => void>();
const emit = () => {
  snap = { ...snap };
  listeners.forEach(fn => fn());
};

let initialized = false;
export function initPwa() {
  if (initialized) return;
  initialized = true;

  const mq = matchMedia('(display-mode: standalone)');
  const onMode = () => { snap.standalone = isStandalone(); emit(); };
  mq.addEventListener?.('change', onMode);

  addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    snap.canPrompt = true;
    emit();
  });

  addEventListener('appinstalled', () => {
    deferred = null;
    snap.canPrompt = false;
    snap.installed = true;
    snap.standalone = true;
    emit();
  });

  // Register Service Worker on HTTPS or localhost/127.0.0.1
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === '127.0.0.1' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => { /* ignore registration errors in private/restricted browsers */ });
    }, { once: true });
  }
}

export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'manual'> {
  if (!deferred) return 'manual';
  const ev = deferred;
  deferred = null;
  snap.canPrompt = false;
  emit();
  await ev.prompt();
  const res = await ev.userChoice;
  if (res.outcome === 'accepted') {
    snap.installed = true;
    emit();
  }
  return res.outcome;
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
};

export function usePwa() {
  return useSyncExternalStore(subscribe, () => snap);
}
