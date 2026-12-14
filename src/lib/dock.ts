import { useSyncExternalStore } from 'react';

/**
 * X's tab bar behaviour: scrolling content down slides the dock away; scrolling back up,
 * switching tabs or getting back to the top brings it back.
 * The scroll listener only records the target; the geometry is read once per frame in rAF
 * (reading scrollHeight/clientHeight per scroll event forced layout on every event).
 */
let collapsed = false;
const subs = new Set<() => void>();
export function setDock(c: boolean) {
  if (c === collapsed) return;
  collapsed = c;
  subs.forEach((f) => f());
}
export const useDockCollapsed = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => collapsed, () => collapsed);

const last = new WeakMap<Element, number>();
const skip = new WeakMap<Element, boolean>();
let down = 0;
let scrolling: HTMLElement | null = null;
export function resetDock() {
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
  pending = scrolling = null;
  down = 0;
  setDock(false);
}
let installed = false;
let pending: HTMLElement | null = null;
let raf = 0;

function frame() {
  raf = 0;
  const el = pending;
  pending = null;
  if (!el || !el.isConnected || el.closest('.app-pane[aria-hidden=true], .chat-list')) return;
  if (scrolling !== el) { scrolling = el; down = 0; }
  const y = el.scrollTop;
  const prev = last.get(el);
  last.set(el, y);
  if (prev === undefined || y === prev) return; // horizontal rails keep scrollTop
  if (y < 12) { down = 0; setDock(false); return; }
  const d = y - prev;
  down = d > 0 ? Math.max(0, down) + d : Math.min(0, down) + d;
  if (down > 44) setDock(true);
  else if (down < -10) setDock(false); // like X: any scroll back up brings the bar back
}

export function installDock() {
  if (installed) return;
  installed = true;
  document.addEventListener('scroll', (e) => {
    const el = e.target;
    if (!(el instanceof HTMLElement)) return;
    let s = skip.get(el);
    if (s === undefined) { s = !!el.closest('[role="dialog"], .viewer, .clips-pager'); skip.set(el, s); }
    if (s) return;
    if (!el.closest('.app-pane[aria-hidden=false]')) return;
    pending = el;
    if (!raf) raf = requestAnimationFrame(frame);
  }, { capture: true, passive: true });
}
