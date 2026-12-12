import { useSyncExternalStore } from 'react';

/**
 * Soft keyboard state. Capacitor's SystemBars pads the WebView by the IME height (the page shrinks),
 * so "open" = the window got much shorter than its full height for this width. If a WebView ever
 * overlays the keyboard instead, the visual viewport shrinks and `inset` says by how much.
 * <html data-kb> lets CSS hide the tab bar while typing.
 */
interface Kb { open: boolean; inset: number }
let kb: Kb = { open: false, inset: 0 };
const subs = new Set<() => void>();
const full = new Map<number, number>();

function measure() {
  const w = window.innerWidth, h = window.innerHeight;
  const vv = window.visualViewport;
  const max = Math.max(full.get(w) ?? 0, h);
  full.set(w, max);
  const overlay = vv ? Math.max(0, h - vv.height - vv.offsetTop) : 0;
  const open = max - h > 140 || overlay > 140;
  const next = { open, inset: overlay > 140 ? Math.round(overlay) : 0 };
  if (next.open !== kb.open || next.inset !== kb.inset) {
    kb = next;
    if (open) document.documentElement.dataset.kb = ''; else delete document.documentElement.dataset.kb;
    subs.forEach((f) => f());
  }
}

let installed = false;
function install() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  measure();
  window.addEventListener('resize', measure);
  window.visualViewport?.addEventListener('resize', measure);
  window.visualViewport?.addEventListener('scroll', measure);
  // focus leaving every field means the keyboard is going away even before the resize lands
  document.addEventListener('focusout', () => setTimeout(measure, 120));
}

export function useKeyboard(): Kb {
  install();
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => kb, () => kb);
}
export const installKeyboard = install;
