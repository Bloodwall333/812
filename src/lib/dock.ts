import { useSyncExternalStore } from 'react';

/**
 * X's tab bar behaviour: scrolling content down slides the dock away; scrolling back up,
 * switching tabs or getting back to the top brings it back.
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
let down = 0;
let installed = false;
export function installDock() {
  if (installed) return;
  installed = true;
  document.addEventListener('scroll', (e) => {
    const el = e.target as HTMLElement;
    if (!(el instanceof HTMLElement) || el.closest('[role="dialog"], .viewer, .clips-pager')) return;
    const y = el.scrollTop;
    const prev = last.get(el);
    last.set(el, y);
    if (prev === undefined || y === prev) return; // horizontal rails keep scrollTop
    const atBottom = el.scrollHeight - y - el.clientHeight < 4;
    // the chat lives at the bottom: there, "down" means reading back up
    const inverted = el.classList.contains('chat-list');
    if (!inverted && y < 12) { down = 0; setDock(false); return; }
    const d = (y - prev) * (inverted ? -1 : 1);
    down = d > 0 ? down + d : Math.min(0, down + d);
    if (down > 44 && !(inverted && atBottom)) setDock(true);
    else if (down < -10) setDock(false); // like X: any scroll back up brings the bar back
  }, { capture: true, passive: true });
}
