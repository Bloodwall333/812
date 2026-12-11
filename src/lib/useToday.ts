import { useSyncExternalStore } from 'react';
import { todayKey } from './date';

/**
 * The current day as a reactive value. Screens that read todayKey() at render time froze on the
 * previous day when the app stayed open (or in the background) past midnight. This re-renders its
 * users exactly at midnight and whenever the app comes back to the foreground.
 */
const listeners = new Set<() => void>();
let current = todayKey();
let timer = 0;

function check() {
  const k = todayKey();
  if (k !== current) { current = k; listeners.forEach((l) => l()); }
  schedule();
}
function schedule() {
  window.clearTimeout(timer);
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
  // capped: timers drift while the WebView is paused, so re-check at least hourly
  timer = window.setTimeout(check, Math.min(next.getTime() - now.getTime(), 3600e3));
}

if (typeof window !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  window.addEventListener('focus', check);
  schedule();
}

export function useToday() {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    () => current,
  );
}
