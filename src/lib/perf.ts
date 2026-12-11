/**
 * Runtime performance governor ("diagnóstico automático").
 *
 * 1. Motion flag: while anything scrolls or a tab transition runs, <html data-moving> is set, and
 *    Liquid Glass swaps its SVG refraction for a plain blur (refraction over moving content is the
 *    most expensive thing a WebView can paint). It comes back 160 ms after motion stops.
 * 2. Frame watchdog: frame times are sampled only while moving. If the 75th percentile stays above
 *    budget, the device is moved to the "lite" tier (persisted): no refraction at all, lighter blur.
 */

const TIER_KEY = '812.perf.tier';
const STATS_KEY = '812.perf.stats';
export type Tier = 'full' | 'lite';

const root = document.documentElement;
/** localStorage can throw (quota, private mode): diagnostics must never break the app. */
const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };
let tier: Tier = (localStorage.getItem(TIER_KEY) as Tier) === 'lite' ? 'lite' : 'full';
root.dataset.tier = tier;

export interface PerfStats { p50: number; p75: number; p95: number; frames: number; at: number; tier: Tier; reason?: string }
let last: PerfStats | null = (() => { try { return JSON.parse(localStorage.getItem(STATS_KEY) || 'null'); } catch { return null; } })();
export const perfStats = () => last;
export const perfTier = () => tier;

export function setTier(t: Tier, reason?: string) {
  tier = t;
  root.dataset.tier = t;
  save(TIER_KEY, t);
  if (t === 'full') strikes = 0;
  if (last) { last = { ...last, tier: t, reason }; save(STATS_KEY, JSON.stringify(last)); }
  window.dispatchEvent(new Event('glass:refresh'));
}

let still = 0;
let moving = false;
let frames: number[] = [];
let raf = 0, prev = 0, strikes = 0;

function sample(t: number) {
  if (prev) {
    const d = t - prev;
    if (d < 250) frames.push(d); // ignore background pauses
  }
  prev = t;
  if (frames.length >= 90) evaluate();
  raf = moving ? requestAnimationFrame(sample) : 0;
}

function evaluate() {
  const f = frames.sort((a, b) => a - b);
  frames = [];
  const q = (x: number) => +f[Math.min(f.length - 1, Math.floor(f.length * x))].toFixed(1);
  // Budget is relative to the display: a 90/120 Hz panel has shorter frames, so use the fastest
  // observed frame as the refresh interval.
  const vsync = Math.max(6.9, Math.min(16.7, f[Math.floor(f.length * 0.1)]));
  last = { p50: q(0.5), p75: q(0.75), p95: q(0.95), frames: f.length, at: Date.now(), tier };
  save(STATS_KEY, JSON.stringify(last));
  if (tier === 'full' && last.p75 > vsync * 1.6 + 4) {
    if (++strikes >= 2) setTier('lite', `quadros lentos (p75 ${last.p75} ms)`);
  } else strikes = Math.max(0, strikes - 1);
}

export function markMoving() {
  if (!moving) {
    moving = true;
    root.dataset.moving = '';
    prev = 0;
    if (!raf) raf = requestAnimationFrame(sample);
  }
  clearTimeout(still);
  still = window.setTimeout(() => {
    moving = false;
    delete root.dataset.moving;
    window.dispatchEvent(new Event('glass:refresh'));
  }, 160);
}

/** Keep the motion flag up for a whole transition (tab switch, sheet). */
export function holdMoving(ms: number) {
  const end = performance.now() + ms;
  const tick = () => { markMoving(); if (performance.now() < end) setTimeout(tick, 100); };
  tick();
}

let installed = false;
export function installPerfGovernor() {
  if (installed) return;
  installed = true;
  document.addEventListener('scroll', markMoving, { capture: true, passive: true });
  // a very weak device is lite from the first launch
  const nav = navigator as Navigator & { deviceMemory?: number };
  if (!localStorage.getItem(TIER_KEY) && ((nav.deviceMemory ?? 8) <= 2 || ((navigator.hardwareConcurrency ?? 8) <= 4 && (nav.deviceMemory ?? 8) <= 4))) {
    setTier('lite', 'aparelho com pouca memória/CPU');
  }
}
