/**
 * Runtime performance governor ("diagnóstico automático").
 *
 * Frame times are sampled only while something scrolls or a transition runs. If the 75th percentile
 * stays above budget, the device moves to the "lite" tier (persisted): <html data-tier="lite">
 * turns every backdrop blur into an opaque surface, the only GPU-heavy effect left in the app.
 */

const TIER_KEY = '812.perf.tier';
/** set when the user picked a tier by hand: the governor then never overrides it */
const MANUAL_KEY = '812.perf.manual';
const STATS_KEY = '812.perf.stats';
export type Tier = 'full' | 'lite';

const root = document.documentElement;
/** localStorage can throw (quota, private mode): diagnostics must never break the app. */
const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };
const read = (k:string) => { try { return localStorage.getItem(k); } catch { return null; } };
let tier: Tier = read(TIER_KEY) === 'lite' ? 'lite' : 'full';
root.dataset.tier = tier;

export interface PerfStats { p50: number; p75: number; p95: number; frames: number; at: number; tier: Tier; reason?: string }
let last: PerfStats | null = (() => { try { return JSON.parse(localStorage.getItem(STATS_KEY) || 'null'); } catch { return null; } })();
export const perfStats = () => last;
export const perfTier = () => tier;

const manual = () => { try { return localStorage.getItem(MANUAL_KEY) === '1'; } catch { return false; } };
/** `byUser` pins the tier (Ajustes → Fluidez); `setTier(t, r, false)` hands control back to the governor. */
export function setTier(t: Tier, reason?: string, byUser?: boolean) {
  if (byUser !== undefined) save(MANUAL_KEY, byUser ? '1' : '0');
  tier = t;
  root.dataset.tier = t;
  save(TIER_KEY, t);
  if (t === 'full') strikes = 0;
  if (last) { last = { ...last, tier: t, reason }; save(STATS_KEY, JSON.stringify(last)); }
}

let lastMove = 0;
let moving = false;
/** <html data-moving> while something scrolls or animates: perf.css drops big backdrop blurs meanwhile */
const setMovingAttr = (on: boolean) => { if (on) root.dataset.moving = ''; else delete root.dataset.moving; };
let frames: number[] = [];
let raf = 0, prev = 0, strikes = 0;

function sample(t: number) {
  if (prev) {
    const d = t - prev;
    if (d < 250) frames.push(d); // ignore background pauses
  }
  prev = t;
  if (frames.length >= 60) evaluate();
  if (moving && t - lastMove > 160) { moving = false; setMovingAttr(false); }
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
  // slow device: p75 above ~1.4 frames, or p95 above ~3 frames (visible hitches), twice in a row
  if (tier === 'full' && !manual() && (last.p75 > vsync * 1.4 + 2 || last.p95 > vsync * 3)) {
    if (++strikes >= 2) setTier('lite', `quadros lentos (p75 ${last.p75} ms)`);
  } else strikes = Math.max(0, strikes - 1);
}

/** Called per scroll event: only stamps the time; the rAF sampler ends the motion window itself (no timer churn). */
export function markMoving() {
  lastMove = performance.now();
  if (!moving) {
    moving = true;
    prev = 0;
    setMovingAttr(true);
    if (!raf) raf = requestAnimationFrame(sample);
  }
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
  if (!read(TIER_KEY) && ((nav.deviceMemory ?? 8) <= 3 || (navigator.hardwareConcurrency ?? 8) <= 4)) {
    setTier('lite', 'aparelho com pouca memória/CPU');
  }
}
