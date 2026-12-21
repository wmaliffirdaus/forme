import { useSyncExternalStore } from 'react';

/** Chromium's install event (not in the TS DOM types). */
export interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PwaState {
  installPrompt: InstallPromptEvent | null;
  installed: boolean;
  /** Set when a new version is waiting; calling it activates and reloads. */
  applyUpdate: (() => Promise<void>) | null;
}

let state: PwaState = { installPrompt: null, installed: false, applyUpdate: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<PwaState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

export const pwa = {
  setInstallPrompt: (e: InstallPromptEvent | null) => set({ installPrompt: e }),
  setInstalled: () => set({ installed: true, installPrompt: null }),
  setUpdate: (fn: () => Promise<void>) => set({ applyUpdate: fn })
};

export function usePwa(): PwaState {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => state,
    () => state
  );
}

export function isStandalone(): boolean {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** iPhone/iPad Safari, where installing is manual (Share → Add to Home Screen). */
export function isIosSafari(): boolean {
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
  return ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
}
