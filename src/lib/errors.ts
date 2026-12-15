import {resuming} from './resume';
/**
 * Error capture for everyone who runs the app. Catches crashes (window errors, unhandled promise
 * rejections, React render failures), freezes (long main-thread tasks, stalled frames) and slow or
 * failing calls to the Misanthropy backend. Each report:
 *  - is kept on the device (last 50, localStorage) so it can be read and exported as JSON;
 *  - is shown on screen (ErrorCenter): fatal ones open the panel, minor ones show a small pill;
 *  - is sent to the backend table mz_errors (write-only from the app), so problems can be fixed
 *    without asking anyone to reproduce them.
 * No supabase-js here: plain fetch keeps this in the first chunk and working even if that fails.
 */

export type ErrKind = 'crash' | 'promise' | 'render' | 'latency' | 'network' | 'freeze' | 'realtime' | 'quota' | 'chunk' | 'native' | 'storage';
export type Severity = 'minor' | 'fatal';
export interface ErrReport {
  id: string;
  kind: ErrKind;
  severity: Severity;
  title: string;
  explain: string;
  at: string;
  message: string;
  stack?: string;
  data?: Record<string, unknown>;
  app: Record<string, unknown>;
  /** set when the app fixed it by itself (see heal.ts): what was done */
  healed?: string;
  healedAt?: string;
}

declare const __APP_VERSION__: string;
declare const __APP_BUILD__: number;
const SB_URL = 'https://cugkqkzoohwwyrfooysh.supabase.co';
const SB_HOST = 'cugkqkzoohwwyrfooysh.supabase.co';
const SB_KEY = 'sb_publishable_X_paTpaB79udk2sg47d9Sw_Lms7LC4V';
const STORE = 'misanthropy.errors.v1';
const SLOW_MS = 6000;
// a phone back from the background reopens its sockets (TLS on 4G): calls in that window are not the server being slow
let wokeAt = 0;
document.addEventListener('visibilitychange', () => { if (!document.hidden) wokeAt = performance.now(); });
const FREEZE_MS = 700;

const EXPLAIN: Record<ErrKind, { title: string; explain: string }> = {
  crash: { title: 'Erro no app', explain: 'Um trecho do código quebrou. Nada do que você salvou foi perdido; se algo parou de responder, feche e abra a tela de novo.' },
  promise: { title: 'Operação falhou', explain: 'Uma tarefa em segundo plano terminou com erro e ninguém tratou. Costuma ser algo pontual, como rede ou arquivo indisponível.' },
  render: { title: 'Tela quebrou', explain: 'Esta tela não conseguiu ser desenhada. Seus dados estão salvos; toque em tentar de novo ou recarregue o app.' },
  latency: { title: 'Lentidão no servidor', explain: 'Uma chamada ao servidor demorou demais para responder. Normalmente é rede fraca (dados móveis, Wi-Fi ruim) ou o servidor sob carga.' },
  network: { title: 'Falha de conexão', explain: 'Não deu para falar com o servidor. Verifique a internet; o app tenta de novo sozinho onde dá.' },
  freeze: { title: 'Travada na interface', explain: 'O app ficou sem responder por um instante (trabalho pesado na tela). Se acontecer sempre no mesmo lugar, o relatório mostra onde.' },
  realtime: { title: 'Chat ao vivo caiu', explain: 'A conexão em tempo real do chat público caiu. O app reconecta sozinho e busca o que você perdeu.' },
  quota: { title: 'Armazenamento cheio', explain: 'O espaço do app no aparelho encheu. O app apaga só caches (feeds, prévias, listas baixadas) e tenta salvar de novo; seus dados nunca são apagados.' },
  chunk: { title: 'Parte do app não carregou', explain: 'Um pedaço do app (normalmente logo depois de uma atualização) não foi encontrado. O app recarrega sozinho uma vez para pegar a versão nova.' },
  native: { title: 'Recurso do aparelho falhou', explain: 'Um recurso do Android (arquivos, notificações, compartilhar…) recusou o pedido. O resto do app segue normal.' },
  storage: { title: 'Dados corrompidos', explain: 'Uma cópia salva estava ilegível. O app recupera da cópia de segurança mais recente e avisa aqui.' },
};

let reports: ErrReport[] = (() => { try { return JSON.parse(localStorage.getItem(STORE) || '[]'); } catch { return []; } })();
const KEEP = 50;
const listeners = new Set<(r: ErrReport) => void>();
const byKey = new Map<string, ErrReport>();
const recent = new Map<string, number>();
let outbox: ErrReport[] = [];
let sendTimer: ReturnType<typeof setTimeout> | undefined;
let rawFetch: typeof fetch = (...a) => fetch(...a);

export const getReports = () => reports;
/** Every incident as it happens, and again when it gets fixed (`r.healed` set). Returns the unsubscribe. */
export const subscribeIncidents = (fn: (r: ErrReport) => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const onReport = subscribeIncidents;
const emit = (r: ErrReport) => listeners.forEach((fn) => { try { fn(r); } catch { /* a listener must not break reporting */ } });
const keep = () => { try { localStorage.setItem(STORE, JSON.stringify(reports)); } catch { /* full: keep in memory */ } };
export function clearReports() { reports = []; byKey.clear(); recent.clear(); try { localStorage.removeItem(STORE); } catch { /* ignore */ } }

function appInfo(): Record<string, unknown> {
  const nav = navigator as Navigator & { connection?: { effectiveType?: string; downlink?: number; rtt?: number }; deviceMemory?: number };
  const mem = (performance as Performance & { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory;
  return {
    version: typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev',
    build: typeof __APP_BUILD__ === 'number' ? __APP_BUILD__ : null,
    tab: document.querySelector('[role="tab"][aria-selected="true"]')?.getAttribute('aria-label') ?? null,
    online: navigator.onLine,
    visible: document.visibilityState,
    net: nav.connection ? { type: nav.connection.effectiveType, downlinkMbps: nav.connection.downlink, rttMs: nav.connection.rtt } : null,
    deviceMemoryGb: nav.deviceMemory ?? null,
    heapMb: mem ? Math.round(mem.usedJSHeapSize / 1048576) : null,
    screen: `${screen.width}x${screen.height}@${devicePixelRatio}`,
    uptimeS: Math.round(performance.now() / 1000),
    ua: navigator.userAgent,
  };
}

function token(): string | null {
  try { return JSON.parse(localStorage.getItem('misanthropy.auth') || 'null')?.access_token ?? null; } catch { return null; }
}

function ship() {
  sendTimer = undefined;
  const batch = outbox.splice(0, 10);
  if (!batch.length || !navigator.onLine) return;
  post(batch, token());
  if (outbox.length) sendTimer = setTimeout(ship, 4000);
}

function post(batch: ErrReport[], t: string | null) {
  rawFetch(`${SB_URL}/rest/v1/mz_errors`, {
    method: 'POST',
    headers: { apikey: SB_KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal', ...(t ? { Authorization: `Bearer ${t}` } : {}) },
    body: JSON.stringify(batch.map((r) => ({
      kind: r.kind, severity: r.severity, title: r.title.slice(0, 200), app_version: String(r.app.version).slice(0, 40),
      payload: { message: r.kind, app: { version: r.app.version, build: r.app.build, online: r.app.online, visible: r.app.visible }, at: r.at },
    }))),
    keepalive: true,
  }).then((res) => {
    if (res.status === 401 && t) post(batch, null); // expired session token: send anonymously
  }).catch(() => { /* reporting must never cause more reports */ });
}

export function report(kind: ErrKind, err: unknown, data?: Record<string, unknown>, severity?: Severity): ErrReport | null {
  const e = err as { message?: string; stack?: string; name?: string } | undefined;
  const message = (e?.message ?? (typeof err === 'string' ? err : JSON.stringify(err ?? null))) || 'sem mensagem';
  const key = kind + '|' + message.slice(0, 120);
  const now = Date.now();
  // same thing twice in 30 s: one report (the earlier one is returned so it can still be marked healed)
  if ((recent.get(key) ?? 0) > now - 30_000) return byKey.get(key) ?? null;
  recent.set(key, now);
  const sev: Severity = severity ?? (kind === 'crash' || kind === 'render' ? 'fatal' : 'minor');
  const r: ErrReport = {
    id: now.toString(36) + Math.random().toString(36).slice(2, 6),
    kind, severity: sev, ...EXPLAIN[kind],
    at: new Date(now).toISOString(),
    message: (e?.name && e.name !== 'Error' ? e.name + ': ' : '') + message,
    stack: e?.stack, data, app: appInfo(),
  };
  byKey.set(key, r);
  reports = [r, ...reports].slice(0, KEEP);
  keep();
  emit(r);
  // Local diagnostics are detailed; network reports contain only minimal structured metrics.
  if (navigator.onLine) { outbox.push(r); if (outbox.length > 50) outbox = outbox.slice(-50); sendTimer ??= setTimeout(ship, 1500); }
  return r;
}

/** The app fixed this one by itself: recorded on the report (and in the copy still waiting to be sent). */
export function markHealed(r: ErrReport | null | undefined, how: string) {
  if (!r || r.healed) return r ?? null;
  r.healed = how;
  r.healedAt = new Date().toISOString();
  r.severity = 'minor';
  const i = reports.findIndex((x) => x.id === r.id);
  if (i >= 0) reports[i] = r;
  keep();
  emit(r);
  return r;
}

/** Report and mark fixed in one go. */
export const reportHealed = (kind: ErrKind, err: unknown, how: string, data?: Record<string, unknown>) =>
  markHealed(report(kind, err, data, 'minor'), how);

/** heal.ts plugs in here: names what went wrong and, where it can, fixes it (sync or async). */
export type HealHook = (err: unknown, source: 'error' | 'rejection') => { kind: ErrKind; severity?: Severity; heal?: () => string | null | Promise<string | null> } | null;
let healHook: HealHook | null = null;
export function setHealHook(h: HealHook | null) { healHook = h; }
function capture(err: unknown, source: 'error' | 'rejection', fallback: ErrKind, data?: Record<string, unknown>) {
  let h: ReturnType<HealHook> = null;
  try { h = healHook?.(err, source) ?? null; } catch { /* classification is best effort */ }
  const r = report(h?.kind ?? fallback, err, data, h?.severity);
  if (!h?.heal) return;
  Promise.resolve().then(h.heal).then((how) => { if (how) markHealed(r, how); }).catch(() => { /* healing must never cause more reports */ });
}

/** Wraps fetch: times every call to our backend, reports slow and failing ones. Other hosts (search
 *  providers in Looksmax fail routinely and are handled there) are left alone. */
function watchFetch() {
  const orig = window.fetch.bind(window);
  rawFetch = orig;
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!url.includes(SB_HOST) || url.includes('/rest/v1/mz_errors')) return orig(input, init);
    const t0 = performance.now();
    const path = url.replace(SB_URL, '').split('?')[0];
    const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
    try {
      const res = await orig(input, init);
      const ms = Math.round(performance.now() - t0);
      if (ms > SLOW_MS && !document.hidden && t0 - wokeAt > 10000) report('latency', `${method} ${path} levou ${(ms / 1000).toFixed(1)} s`, { ms, status: res.status, path, method });
      if (res.status >= 500) report('network', `${method} ${path} respondeu ${res.status}`, { ms, status: res.status, path, method });
      return res;
    } catch (err) {
      const ms = Math.round(performance.now() - t0);
      if (navigator.onLine && (err as Error)?.name !== 'AbortError') report('network', err, { ms, path, method });
      throw err;
    }
  };
}

/** Long main-thread tasks (where supported) and a frame watchdog for engines without them. */
function watchFreezes() {
  let lastFreeze = 0;
  const freeze = (ms: number, how: string) => {
    // the first seconds parse and lay out lazy screens: only freezes after that are worth a report
    if (ms<3000 || resuming() || document.visibilityState !== 'visible' || performance.now() < 10_000 || Date.now() - lastFreeze < 60_000) return;
    lastFreeze = Date.now();
    report('freeze', `interface parada por ${ms} ms`, { ms, detectedBy: how }, 'minor');
  };
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (e.duration > FREEZE_MS) freeze(Math.round(e.duration), 'longtask');
    }).observe({ type: 'longtask', buffered: false });
  } catch {
    let last = performance.now();
    const tick = (t: number) => {
      if (t - last > FREEZE_MS * 1.5 && document.visibilityState === 'visible') freeze(Math.round(t - last), 'frame-gap');
      last = t;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    document.addEventListener('visibilitychange', () => { last = performance.now(); });
  }
}

let installed = false;
export function installErrorCapture() {
  if (installed) return;
  installed = true;
  window.addEventListener('error', (ev) => {
    if (!(ev instanceof ErrorEvent) || !ev.message) return; // resource load errors (img/video) are handled in place
    if (/ResizeObserver loop/.test(ev.message)) return; // benign browser noise
    capture(ev.error ?? ev.message, 'error', 'crash', { source: ev.filename, line: ev.lineno, col: ev.colno });
  });
  window.addEventListener('unhandledrejection', (ev) => {
    const r = ev.reason as { name?: string } | undefined;
    if (r?.name === 'AbortError') return;
    capture(ev.reason, 'rejection', 'promise');
  });
  watchFetch();
  watchFreezes();
  // anything queued while offline goes out when the network returns
  window.addEventListener('online', () => { if (outbox.length) sendTimer ??= setTimeout(ship, 800); });
}

/** JSON of one report or all of them, ready to save or share. */
export const reportJson = (r: ErrReport | ErrReport[]) => JSON.stringify(r, null, 2);
