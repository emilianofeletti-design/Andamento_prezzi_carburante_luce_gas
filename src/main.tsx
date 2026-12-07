import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

const SW_RELOAD_GUARD_KEY = 'osservatorio_pwa_last_reload_ts';
const SW_CHECK_THROTTLE_MS = 15_000;

function safeReloadOnce() {
  try {
    const now = Date.now();
    const last = Number(window.sessionStorage.getItem(SW_RELOAD_GUARD_KEY) ?? '0');
    if (Number.isFinite(last) && now - last < 10_000) {
      return;
    }
    window.sessionStorage.setItem(SW_RELOAD_GUARD_KEY, String(now));
  } catch {
    // Ignore sessionStorage restrictions
  }
  window.location.reload();
}

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const hadControllerOnBoot = Boolean(navigator.serviceWorker.controller);
  let hasTriggeredReload = false;

  // Automatically reload the installed PWA as soon as an updated Service Worker takes control
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadControllerOnBoot || hasTriggeredReload) return;
    hasTriggeredReload = true;
    safeReloadOnce();
  });

  let lastUpdateCheckAt = 0;

  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      // Force the waiting SW to activate immediately and reload into the new build
      void updateSW(true);
    },
    onRegisteredSW(swUrl, registration) {
      if (!registration) return;

      const triggerSwUpdateCheck = async (force = false) => {
        if (typeof navigator !== 'undefined' && !navigator.onLine) return;
        const now = Date.now();
        if (!force && now - lastUpdateCheckAt < SW_CHECK_THROTTLE_MS) return;
        lastUpdateCheckAt = now;

        try {
          // Bypass intermediate HTTP caches when checking for a newer sw.js
          if (swUrl) {
            await fetch(swUrl, {
              cache: 'no-store',
              headers: {
                'cache-control': 'no-cache',
              },
            });
          }
          await registration.update();
          if (registration.waiting) {
            void updateSW(true);
          }
        } catch {
          // Offline or transient network error — keep using cached PWA seamlessly
        }
      };

      // 1. Force an update check immediately when the PWA opens
      void triggerSwUpdateCheck(true);

      // 2. Re-check every time the installed PWA returns to foreground (iOS/Android/Desktop)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          void triggerSwUpdateCheck();
        }
      });

      window.addEventListener('pageshow', (event) => {
        if (event.persisted) {
          void triggerSwUpdateCheck(true);
        }
      });

      window.addEventListener('focus', () => {
        void triggerSwUpdateCheck();
      });

      window.addEventListener('online', () => {
        void triggerSwUpdateCheck(true);
      });

      // 3. Periodic background check while app stays open (every 30 minutes)
      window.setInterval(() => {
        void triggerSwUpdateCheck();
      }, 30 * 60 * 1000);
    },
  });
} else {
  registerSW({ immediate: true });
}

createRoot(document.getElementById('root')!).render(<App />);
