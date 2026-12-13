/**
 * Self-healing ("o app se regenera sozinho"). errors.ts records what went wrong; this module names it
 * and, wherever it safely can, fixes it and says so in the ErrorCenter ("Corrigido automaticamente"):
 *  - lazy chunk missing after an update → one guarded reload (sessionStorage, never a loop);
 *  - localStorage full → every write prunes known caches (never user data) and retries itself;
 *  - unreadable JSON in a cache key → the key is dropped (it is rebuilt from the network);
 *  - unreadable user store → newest durable copy / daily backup is put back (persist.ts);
 *  - watchdog: frozen main thread (logged), a scroll/touch lock left behind with no sheet open
 *    (unlocked), an AudioContext stuck 'interrupted' (resumed).
 * TabBoundary (App.tsx) talks to it with window events: heal:render, heal:recovered, heal:restore.
 */
import { markHealed, report, reportHealed, setHealHook, type ErrKind, type ErrReport } from './errors';
import { flush, storeLoadIssue } from './store';
import { restoreLatestBackup } from './persist';

/* ───────────────────────── classification ───────────────────────── */

export type ErrClass = 'network' | 'quota' | 'chunk' | 'render' | 'native' | 'json' | 'other';

const text = (err: unknown) => {
  const e = err as { name?: string; message?: string; code?: unknown } | null | undefined;
  if (typeof err === 'string') return err;
  return [e?.name, e?.message, typeof e?.code === 'string' ? e.code : ''].filter(Boolean).join(': ');
};

export function isChunkError(err: unknown): boolean {
  const e = err as { name?: string } | null;
  return e?.name === 'ChunkLoadError' || /failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|loading (css )?chunk [\w-]+ failed|unable to preload css|failed to load module script/i.test(text(err));
}

export function isQuotaError(err: unknown): boolean {
  const e = err as { name?: string; code?: number } | null;
  return e?.name === 'QuotaExceededError' || e?.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e?.code === 22 || e?.code === 1014
    || /quota|exceeded the quota|storage (is )?full|armazenamento cheio|no space left|disk full/i.test(text(err));
}

/** Which bucket an uncaught error belongs to. Order matters: a chunk failure is also a "failed to fetch". */
export function classify(err: unknown): ErrClass {
  if (err == null) return 'other';
  if (isChunkError(err)) return 'chunk';
  if (isQuotaError(err)) return 'quota';
  const e = err as { name?: string; code?: unknown; message?: string; componentStack?: unknown };
  const t = text(err);
  // Capacitor plugins reject with { code } / CapacitorException, or "... not implemented on web"
  if (e.name === 'CapacitorException' || /not implemented|plugin is not|capacitor|UNIMPLEMENTED|UNAVAILABLE|permission (was )?denied|user (cancel|denied)/i.test(t)) return 'native';
  if (e.name === 'SyntaxError' && /json|unexpected (token|end)|unterminated string/i.test(t)) return 'json';
  if (e.name === 'AbortError' || e.name === 'TimeoutError' || /failed to fetch|networkerror|network request failed|load failed|sem conexão|tempo esgotado|timed? ?out|err_(internet|network|connection|name)|econn|socket/i.test(t)) return 'network';
  if (typeof e.componentStack === 'string' || /minified react error|rendered (more|fewer) hooks|hydrat|is not a function|cannot read propert|undefined is not an object/i.test(t)) return 'render';
  return 'other';
}

const KIND: Record<ErrClass, ErrKind | null> = { network: 'network', quota: 'quota', chunk: 'chunk', render: null, native: 'native', json: 'storage', other: null };

/* ───────────────────────── chunk reload guard ───────────────────────── */

export const CHUNK_FLAG = 'misanthropy.heal.chunk-reload';
const CHUNK_WINDOW = 60_000;

/**
 * One automatic reload for a missing chunk. If the flag says we already reloaded in the last minute,
 * the reload did not help: do nothing (no loop) and let the section show its buttons.
 */
export function reloadForChunk(deps: { session?: Pick<Storage, 'getItem' | 'setItem'>; reload?: () => void; now?: () => number } = {}): boolean {
  const ss = deps.session ?? (typeof sessionStorage !== 'undefined' ? sessionStorage : undefined);
  const now = (deps.now ?? Date.now)();
  try {
    const last = Number(ss?.getItem(CHUNK_FLAG) || 0);
    if (last && now - last < CHUNK_WINDOW) return false;
    ss?.setItem(CHUNK_FLAG, String(now));
  } catch { return false; } // no sessionStorage: no guard, so no automatic reload either
  try { flush(); } catch { /* best effort */ }
  (deps.reload ?? (() => location.reload()))();
  return true;
}

/* ───────────────────────── storage: caches vs user data ───────────────────────── */

/**
 * Keys that only hold things fetched from the network (or derived from it). Dropping them costs a
 * re-download, never user data. Anything not listed here is never touched by the pruner.
 */
export const CACHE_KEYS = [
  'misanthropy.clips.v3', // clip feed cache
  'misanthropy.clips.seen', // "already shown" ids for the feed shuffle
  'misanthropy.pub.v1', // public chat messages/profiles (refetched on open)
  '812.previews', // link preview cache
  '812.update.cache', // last release manifest
  'misanthropy.music.mix', // daily mix (rebuilt)
  'misanthropy.music.host', // chosen Audius host
  '812.perf.stats', // frame statistics
] as const;

/** Never pruned, never scrubbed, even if someone adds them to CACHE_KEYS by mistake. */
export const PROTECTED_KEYS = [
  '812.state.v1', '812.state.v1.bak', '812.state.savedAt', // the store: water, sessions, notes, protocols, settings…
  'misanthropy.auth', 'misanthropy.ux.accounts', 'misanthropy.ux.threads', 'misanthropy.ux.replies', 'misanthropy.ux.order',
  'misanthropy.music.likes', 'misanthropy.clips.saved', 'misanthropy.chat.v1', 'misanthropy.vfs',
  'misanthropy.void.map', 'misanthropy.void.term', 'misanthropy.void.deploy', 'misanthropy.launcher.order', 'misanthropy.lang',
  'misanthropy.oauth.pending', '812.perf.tier',
];
const PROTECTED_PREFIXES = ['812.state', 'misanthropy.ux.', 'misanthropy.void.'];
export const isProtectedKey = (k: string) => PROTECTED_KEYS.includes(k) || PROTECTED_PREFIXES.some((p) => k.startsWith(p));

const TRACKS = 'misanthropy.music.tracks';
const LIKES = 'misanthropy.music.likes';
const ERRORS = 'misanthropy.errors.v1';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/**
 * Frees localStorage: drops the cache keys, shrinks the music track cache to the liked tracks (the
 * likes list needs their titles) and trims the error log. Returns the characters freed.
 * `skip` is the key being written right now (its new value replaces it anyway).
 */
export function pruneCaches(ls: Store, skip?: string): number {
  let freed = 0;
  const len = (k: string) => { try { return ls.getItem(k)?.length ?? 0; } catch { return 0; } };
  for (const k of CACHE_KEYS) {
    if (k === skip || isProtectedKey(k)) continue;
    const n = len(k);
    if (!n) continue;
    try { ls.removeItem(k); freed += n; } catch { /* ignore */ }
  }
  if (skip !== TRACKS) {
    try {
      const before = len(TRACKS);
      if (before) {
        const liked = new Set<string>(JSON.parse(ls.getItem(LIKES) || '[]'));
        const all = JSON.parse(ls.getItem(TRACKS) || '{}') as Record<string, unknown>;
        const kept = Object.fromEntries(Object.entries(all).filter(([id]) => liked.has(id)));
        const next = JSON.stringify(kept);
        ls.removeItem(TRACKS);
        if (Object.keys(kept).length) ls.setItem(TRACKS, next);
        freed += before - (Object.keys(kept).length ? next.length : 0);
      }
    } catch { try { const n = len(TRACKS); ls.removeItem(TRACKS); freed += n; } catch { /* ignore */ } }
  }
  if (skip !== ERRORS) {
    try {
      const before = len(ERRORS);
      if (before > 20_000) { const next = JSON.stringify((JSON.parse(ls.getItem(ERRORS) || '[]') as unknown[]).slice(0, 10)); ls.setItem(ERRORS, next); freed += before - next.length; }
    } catch { /* ignore */ }
  }
  return freed;
}

/** Cache keys holding unreadable JSON are dropped (their readers would fall back to empty anyway). */
export function scrubCorruptCaches(ls: Store): string[] {
  const dropped: string[] = [];
  for (const k of [...CACHE_KEYS, TRACKS]) {
    if (isProtectedKey(k)) continue;
    try {
      const v = ls.getItem(k);
      if (v == null) continue;
      JSON.parse(v);
    } catch {
      try { ls.removeItem(k); dropped.push(k); } catch { /* ignore */ }
    }
  }
  return dropped;
}

let pruning = false;
/** Every localStorage.setItem that hits the quota prunes the caches and tries once more. */
function healQuota() {
  const proto = Storage.prototype;
  const orig = proto.setItem;
  if ((orig as { healed?: boolean }).healed) return;
  const patched = function (this: Storage, key: string, value: string) {
    try { return orig.call(this, key, value); } catch (e) {
      if (pruning || !isQuotaError(e) || this !== globalThis.localStorage) throw e;
      pruning = true;
      let freed = 0;
      try { freed = pruneCaches(this, key); } finally { pruning = false; }
      if (!freed) throw e;
      orig.call(this, key, value); // still full: this throws to the caller as before
      healedLater('quota', e, `Espaço liberado (${Math.max(1, Math.round(freed / 1024))} KB de cache) e salvo de novo`, { key });
    }
  } as typeof orig & { healed?: boolean };
  patched.healed = true;
  proto.setItem = patched;
}
/** reporting writes to localStorage too: never from inside the patched setItem */
const healedLater = (kind: ErrKind, err: unknown, how: string, data?: Record<string, unknown>) =>
  setTimeout(() => reportHealed(kind, err, how, data), 0);

/* ───────────────────────── store repair ───────────────────────── */

async function repairStore() {
  const issue = storeLoadIssue();
  if (!issue) return;
  if (issue === 'backup') {
    reportHealed('storage', 'cópia principal dos dados estava ilegível', 'Dados recuperados da cópia local');
    return;
  }
  const r = report('storage', 'nenhuma cópia local legível dos dados', { issue }, 'minor');
  try {
    const got = await restoreLatestBackup();
    if (got) markHealed(r, `Dados restaurados (${got.from}${got.date ? ', ' + got.date : ''})`);
  } catch (e) { report('storage', e, { where: 'restoreLatestBackup' }, 'minor'); }
}

/* ───────────────────────── watchdog ───────────────────────── */

const FROZEN_MS = 5000;

/** Timer drift instead of a perpetual rAF loop (which would keep the GPU awake): same signal, no cost. */
function watchFrozen() {
  let last = performance.now();
  let visible = document.visibilityState === 'visible';
  document.addEventListener('visibilitychange', () => { visible = document.visibilityState === 'visible'; last = performance.now(); });
  setInterval(() => {
    const t = performance.now();
    const gap = t - last;
    last = t;
    if (visible && document.visibilityState === 'visible' && gap > FROZEN_MS + 1000) {
      report('freeze', `thread principal congelada por ${(gap / 1000).toFixed(1)} s`, { ms: Math.round(gap), detectedBy: 'watchdog' }, 'minor');
    }
  }, 1000);
}

/** A sheet that unmounted mid-animation can leave the page unscrollable / untouchable. */
export function unlockStuckOverlay(doc: Document = document): boolean {
  const open = doc.querySelector('[aria-modal="true"], [role="dialog"], [role="alertdialog"]');
  if (open) return false;
  const b = doc.body.style, h = doc.documentElement.style;
  const locked = b.overflow === 'hidden' || h.overflow === 'hidden' || b.pointerEvents === 'none' || b.position === 'fixed';
  if (!locked) return false;
  if (b.overflow === 'hidden') b.overflow = '';
  if (h.overflow === 'hidden') h.overflow = '';
  if (b.pointerEvents === 'none') b.pointerEvents = '';
  if (b.position === 'fixed') { b.position = ''; b.top = ''; }
  return true;
}

const contexts = new Set<WeakRef<AudioContext>>();
/** Wraps AudioContext so every instance (recorder, synth…) is known and can be woken up. */
function trackAudio() {
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const Orig = w.AudioContext ?? w.webkitAudioContext;
  if (!Orig || (Orig as { healed?: boolean }).healed || typeof WeakRef === 'undefined') return;
  const Tracked = class extends Orig {
    static healed = true;
    constructor(...a: ConstructorParameters<typeof AudioContext>) {
      super(...a);
      contexts.add(new WeakRef(this));
      this.addEventListener('statechange', () => { if (String(this.state) === 'interrupted') setTimeout(wakeAudio, 400); });
    }
  };
  w.AudioContext = Tracked;
  if (w.webkitAudioContext) w.webkitAudioContext = Tracked;
}
function wakeAudio() {
  if (document.visibilityState !== 'visible') return;
  for (const ref of contexts) {
    const ac = ref.deref();
    if (!ac || ac.state === 'closed') { contexts.delete(ref); continue; }
    if (String(ac.state) === 'interrupted') {
      ac.resume().then(() => reportHealed('native', 'AudioContext preso em "interrupted"', 'Áudio retomado')).catch(() => { /* the OS still holds it: next tick */ });
    }
  }
}

function watchdog() {
  watchFrozen();
  trackAudio();
  let strikes = 0;
  setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    // two checks in a row (≥ 2 s) so a sheet that is just opening/closing is never touched
    const looksStuck = !document.querySelector('[aria-modal="true"], [role="dialog"], [role="alertdialog"]')
      && (document.body.style.overflow === 'hidden' || document.documentElement.style.overflow === 'hidden' || document.body.style.pointerEvents === 'none' || document.body.style.position === 'fixed');
    strikes = looksStuck ? strikes + 1 : 0;
    if (strikes >= 2 && unlockStuckOverlay()) { strikes = 0; reportHealed('freeze', 'tela travada por uma camada fechada', 'Toque e rolagem liberados'); }
    wakeAudio();
  }, 2000);
  document.addEventListener('visibilitychange', wakeAudio);
}

/* ───────────────────────── install ───────────────────────── */

let installed = false;
export function installHeal() {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  setHealHook((err) => {
    // React already redrew the tree synchronously after a concurrent-render error: fixed, not a crash
    if (/able to recover by (instead )?synchronously rendering/i.test(text(err))) return { kind: 'render', severity: 'minor', heal: () => 'Tela redesenhada automaticamente' };
    const c = classify(err);
    const kind = KIND[c];
    if (c === 'chunk') return { kind: 'chunk', severity: 'minor', heal: () => (reloadForChunk() ? 'Recarregando a versão nova do app' : null) };
    if (c === 'quota') return { kind: 'quota', severity: 'minor', heal: () => { const n = pruneCaches(localStorage); return n ? `Espaço liberado (${Math.max(1, Math.round(n / 1024))} KB de cache)` : null; } };
    if (c === 'json') return { kind: 'storage', severity: 'minor', heal: () => { const d = scrubCorruptCaches(localStorage); return d.length ? `Cache ilegível descartado (${d.join(', ')})` : null; } };
    if (c === 'network' || c === 'native') return { kind: kind!, severity: 'minor' };
    return null;
  });

  healQuota();
  try {
    const dropped = scrubCorruptCaches(localStorage);
    if (dropped.length) reportHealed('storage', `cache ilegível: ${dropped.join(', ')}`, 'Cache ilegível descartado');
  } catch { /* storage unavailable */ }
  repairStore().catch(() => {});

  // Vite tells us before the import even rejects
  window.addEventListener('vite:preloadError', (ev) => {
    ev.preventDefault();
    const r = report('chunk', (ev as Event & { payload?: unknown }).payload ?? 'falha ao pré-carregar parte do app', undefined, 'minor');
    if (reloadForChunk()) markHealed(r, 'Recarregando a versão nova do app');
  });
  // a minute of running fine: a future update in this session may reload once again
  setTimeout(() => { try { sessionStorage.removeItem(CHUNK_FLAG); } catch { /* ignore */ } }, CHUNK_WINDOW + 5000);

  // TabBoundary (App.tsx) ↔ heal
  window.addEventListener('heal:render', (ev) => {
    const err = (ev as CustomEvent).detail;
    if (isChunkError(err)) reloadForChunk();
  });
  window.addEventListener('heal:recovered', (ev) => {
    const d = (ev as CustomEvent<{ incident?: ErrReport | null; tries?: number }>).detail;
    markHealed(d?.incident ?? null, d?.tries && d.tries > 1 ? `Seção recarregada (${d.tries} tentativas)` : 'Seção recarregada');
  });
  window.addEventListener('heal:restore', (ev) => {
    const done = (ev as CustomEvent<{ done?: (ok: boolean, msg: string) => void }>).detail?.done;
    restoreLatestBackup({ dailyOnly: true }).then((got) => {
      if (got) { reportHealed('storage', 'restauração pedida na tela de erro', `Dados restaurados (${got.from}, ${got.date})`); done?.(true, `Restaurado do backup de ${got.date}.`); }
      else done?.(false, 'Nenhum backup disponível neste aparelho.');
    }).catch((e) => done?.(false, 'Não deu para restaurar: ' + ((e as Error)?.message || 'erro')));
  });

  watchdog();
  if (import.meta.env.DEV) devHooks();
}

/* ───────────────────────── dev-only test hooks ───────────────────────── */

/**
 * ?heal-test=render[&heal-n=2]  — the next N tab renders throw (sections recover by themselves);
 * ?heal-test=render-hard        — they keep throwing (section shows "Recarregar seção");
 * ?heal-test=chunk              — an unhandled "Failed to fetch dynamically imported module";
 * ?heal-test=quota              — fills localStorage with cache, then writes (prune + retry);
 * ?heal-test=overlay            — leaves body scroll locked with no sheet open.
 * Stripped from production builds (import.meta.env.DEV is false there).
 */
function devHooks() {
  const q = new URLSearchParams(location.search);
  const mode = q.get('heal-test');
  if (!mode) return;
  const w = window as unknown as { __healBomb?: () => void };
  if (mode === 'render' || mode === 'render-hard') {
    let left = mode === 'render-hard' ? Infinity : Number(q.get('heal-n') || 2);
    w.__healBomb = () => { if (left > 0) { left--; throw new Error('heal-test: falha de renderização simulada'); } };
  } else if (mode === 'chunk') {
    setTimeout(() => { void Promise.reject(new TypeError('Failed to fetch dynamically imported module: /src/screens/Fake.tsx')); }, 1500);
  } else if (mode === 'quota') {
    setTimeout(() => {
      const w2 = window as unknown as { __healQuota?: string };
      // fill storage to the brim with a cache key only (the pruner skips the key being written)
      const parts: string[] = [];
      try { for (let i = 0; i < 64; i++) { parts.push('x'.repeat(256 * 1024)); localStorage.setItem('812.previews', JSON.stringify(parts)); } } catch { /* full */ }
      // then an ordinary write must still go through: prune + retry
      try { localStorage.setItem('misanthropy.heal.probe', 'z'.repeat(1024 * 1024)); w2.__healQuota = 'ok'; }
      catch (e) { w2.__healQuota = 'fail: ' + (e as Error).message; }
      localStorage.removeItem('misanthropy.heal.probe');
    }, 1500);
  } else if (mode === 'overlay') {
    setTimeout(() => { document.body.style.overflow = 'hidden'; document.body.style.pointerEvents = 'none'; }, 1500);
  }
}
