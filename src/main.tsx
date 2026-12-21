import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { pwa, type InstallPromptEvent } from './lib/pwa';
import './index.css';

// A new version waits until the user taps "Update", so nobody is reloaded
// in the middle of a set. Workout data is in IndexedDB either way.
const updateSW = registerSW({
  immediate: true,
  onNeedRefresh: () => pwa.setUpdate(() => updateSW(true)),
  onRegisteredSW(_url, registration) {
    // Long gym sessions keep the app open: look for updates every hour.
    if (registration) setInterval(() => { if (navigator.onLine) void registration.update(); }, 60 * 60 * 1000);
  }
});

// Capture the install prompt early; the Profile screen offers it later.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  pwa.setInstallPrompt(e as InstallPromptEvent);
});
window.addEventListener('appinstalled', () => pwa.setInstalled());

// Ask the browser not to evict workout data under storage pressure.
if (navigator.storage?.persist) void navigator.storage.persist();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
