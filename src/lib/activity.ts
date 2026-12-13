import { App as CapApp } from '@capacitor/app';
import { useSyncExternalStore } from 'react';
import { getState, subscribe, type State } from './store';
import type { Kind } from './activityFormat';

/**
 * Activity feed bot. The user's own Telegram bot posts, in English, what they do in the app. The
 * phone never talks to Telegram for this: events are queued here (memory + localStorage, so they
 * survive a restart) and sent in batches to the Edge Function `activity`, which formats one digest
 * and posts it (at most one Telegram message per 15 s per user).
 *
 * Costs nothing until linked: track() is a no-op and nothing touches the network while the cached
 * status says the bot is not linked or is turned off.
 */

const QK = 'misanthropy.activity.queue';
const SK = 'misanthropy.activity.status';
const UX_ACC = 'misanthropy.ux.accounts';
const UX_TG = 'misanthropy.ux.tg';
const FLUSH_MS = 20_000;
const FLUSH_AT = 15;
const BATCH = 50; // the function accepts at most 50 events per call
const QUEUE_MAX = 300;

export interface ActivityStatus {
  linked: boolean; has_token: boolean; enabled?: boolean; chat_id?: string | null; chat_name?: string | null;
  bot_username?: string | null; display_name?: string | null; last_sent_at?: string | null; last_error?: string | null;
  pending?: number; at?: number;
}
interface QEv { kind: Kind; text: string; meta?: Record<string, unknown>; at: number }

const read = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full: the queue is best-effort */ } };

/* ───────── status (cached on the device) ───────── */
let status: ActivityStatus | null = read<ActivityStatus | null>(SK, null);
const statusSubs = new Set<() => void>();
function setStatus(s: ActivityStatus | null) {
  status = s ? { ...s, at: Date.now() } : null;
  if (status) write(SK, status); else { try { localStorage.removeItem(SK); } catch { /* ignore */ } }
  if (!isActive()) { queue = []; write(QK, queue); }
  statusSubs.forEach((f) => f());
}
export const getActivityStatus = () => status;
export const useActivityStatus = () => useSyncExternalStore((f) => { statusSubs.add(f); return () => { statusSubs.delete(f); }; }, () => status);
const isActive = () => !!status?.linked && status.enabled !== false;

/* ───────── backend ───────── */
export class ActivityError extends Error {
  constructor(public code: string, public status = 0, public detail: Record<string, unknown> = {}) { super(code); }
}
const displayName = () => getState().settings.name.trim() || undefined;

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { sb, ensureSession } = await import('./social');
  await ensureSession();
  const { data, error } = await sb.functions.invoke('activity', { body: { ...body, name: displayName(), tz: -new Date().getTimezoneOffset() } });
  if (error) {
    const res = (error as { context?: unknown }).context;
    if (res instanceof Response) {
      const d = await res.json().catch(() => ({})) as Record<string, unknown>;
      throw new ActivityError(String(d.error ?? 'http_' + res.status), res.status, d);
    }
    throw new ActivityError('network');
  }
  return data as T;
}

/* ───────── queue ───────── */
let queue: QEv[] = read<QEv[]>(QK, []);
let flushing = false;
let fails = 0;
let nextTry = 0;
let serverPending = false; // the server holds events it could not send yet (15 s rate limit)
let retryTimer = 0;

/** Records one thing the user did. `text` is an English verb phrase without the name. */
export function track(kind: Kind, text: string, meta?: Record<string, unknown>) {
  if (!isActive() || !text.trim()) return;
  queue.push({ kind, text: text.trim().slice(0, 500), ...(meta ? { meta } : {}), at: Date.now() });
  if (queue.length > QUEUE_MAX) queue = queue.slice(-QUEUE_MAX);
  write(QK, queue);
  if (queue.length >= FLUSH_AT) void flushActivity();
}

interface IngestRes { stored: number; linked: boolean; enabled?: boolean; sent?: boolean; reason?: string; retry_in?: number; pending?: number }

/** Sends what is queued. `force` ignores the failure backoff (app going to background). */
export async function flushActivity(force = false): Promise<void> {
  if (flushing || !isActive()) return;
  if (!queue.length && !serverPending) return;
  if (!force && Date.now() < nextTry) return;
  flushing = true;
  const batch = queue.slice(0, BATCH);
  try {
    const r = await call<IngestRes>({ action: 'ingest', events: batch });
    queue.splice(0, batch.length);
    fails = 0; nextTry = 0;
    serverPending = r.reason === 'rate_limited' || r.reason === 'telegram';
    if (!r.linked) setStatus({ linked: false, has_token: false });
    else if (r.enabled === false) setStatus({ ...(status ?? { linked: true, has_token: true }), enabled: false });
    if (r.reason === 'rate_limited' && r.retry_in) {
      window.clearTimeout(retryTimer);
      retryTimer = window.setTimeout(() => void flushActivity(), (r.retry_in + 1) * 1000);
    }
  } catch (e) {
    const code = e instanceof ActivityError ? e.status : 0;
    if (code === 400) queue.splice(0, batch.length); // the server rejected the data itself: retrying cannot help
    else { fails++; nextTry = Date.now() + Math.min(5 * 60e3, FLUSH_MS * 2 ** fails); }
  } finally {
    flushing = false;
    write(QK, queue);
  }
  if (queue.length >= BATCH && !fails) void flushActivity();
}

/* ───────── linking ───────── */
/** Is the UX connections Telegram bot the same token? Then the app already polls it (tgPull in
 *  ux.ts), and the chat id comes from the app's own buffer instead of a second poller. */
export function uxTelegram(token: string): { same: boolean; chatId?: string } {
  const acc = read<{ tg?: { token?: string } }>(UX_ACC, {});
  const same = !!token.trim() && acc.tg?.token?.trim() === token.trim();
  if (!same) return { same };
  const buf = read<{ chat: string; text: string; at: number }[]>(UX_TG, []);
  const priv = buf.filter((m) => /^\d+$/.test(m.chat)).sort((a, b) => b.at - a.at); // private chats have positive ids
  const pick = priv.find((m) => /^\/start\b/.test(m.text)) ?? priv[0];
  return { same, chatId: pick?.chat };
}

export async function linkBot(token: string, manualChatId?: string): Promise<ActivityStatus> {
  const t = token.trim();
  const ux = uxTelegram(t);
  const chatId = manualChatId?.trim() || ux.chatId;
  const r = await call<ActivityStatus & { reason?: string }>({ action: 'link', token: t, appPolls: ux.same, ...(chatId ? { chatId } : {}) });
  setStatus(r);
  if (!r.linked) throw new ActivityError('no_chat', 200, r as unknown as Record<string, unknown>);
  return r;
}

export async function refreshActivityStatus(): Promise<ActivityStatus> {
  const r = await call<ActivityStatus>({ action: 'status' });
  setStatus(r.has_token ? r : null);
  return r;
}

export async function setActivityEnabled(enabled: boolean) {
  const r = await call<{ enabled: boolean }>({ action: 'set', enabled });
  setStatus({ ...(status ?? { linked: true, has_token: true }), enabled: r.enabled });
}

export const sendActivityTest = () => call<{ ok: boolean }>({ action: 'test' });

export async function unlinkBot() {
  await call({ action: 'unlink' });
  setStatus(null);
}

const ERR_PT: Record<string, string> = {
  invalid_token: 'Token inválido. Copie de novo o token que o BotFather mandou (formato 123456:ABC…).',
  no_chat: 'O bot ainda não recebeu mensagem sua. Abra o seu bot no Telegram, mande /start e toque em Vincular de novo.',
  chat_not_found: 'Esse chat não foi encontrado pelo bot. Mande /start para o seu bot e tente de novo.',
  bad_chat_id: 'ID de chat inválido.',
  bot_blocked: 'O bot não pode escrever para você: mande /start para ele no Telegram (ou desbloqueie) e tente de novo.',
  webhook_set: 'Esse bot usa webhook, então não dá para descobrir o chat sozinho. Informe o ID do chat manualmente.',
  telegram_unreachable: 'O servidor não conseguiu falar com o Telegram agora. Tente em instantes.',
  telegram: 'O Telegram recusou a mensagem. Tente de novo em instantes.',
  rate_limited: 'Calma: no máximo uma mensagem a cada 15 segundos.',
  not_linked: 'O bot não está vinculado.',
  network: 'Sem conexão com o servidor. Verifique a internet.',
  auth: 'Sessão expirada. Feche e abra o app.',
};
export function activityErrorText(e: unknown) {
  if (e instanceof ActivityError) {
    const extra = e.code === 'rate_limited' && e.detail.retry_in ? ` (${e.detail.retry_in}s)` : '';
    return (ERR_PT[e.code] ?? `Falhou (${e.code}).`) + extra;
  }
  return e instanceof Error ? e.message : 'Falhou.';
}

/* ───────── navigation ───────── */
let navTimer = 0;
let lastTab = '';
const TAB_EN: Record<string, string> = {
  home: 'Today', treino: 'Training', pesquisa: 'Looksmax', notas: 'Notes', dash: 'Dashboard', clips: 'Clips', chat: 'Chat',
  ux: 'UX connections', perfil: 'Profile', kit: 'Void tools', music: 'Music', term: 'Console', files: 'Files', studio: 'Studio',
  casa: 'Home', social: 'Social', void: 'the Void', settings: 'Settings', ajustes: 'Settings',
};
/** Called by the app shell on every tab change; reports only a tab the user stayed on (1.5 s). */
export function trackNav(tab: string) {
  if (!isActive()) return;
  window.clearTimeout(navTimer);
  navTimer = window.setTimeout(() => {
    if (tab === lastTab) return;
    lastTab = tab;
    const label = TAB_EN[tab.toLowerCase()] ?? tab.charAt(0).toUpperCase() + tab.slice(1);
    track('nav', `Opened ${label}`, { tab: label });
  }, 1500);
}

/* ───────── store diff: water, training, notes, tasks, protocols ───────── */
const BELT_EN: Record<string, string> = { branca: 'white', cinza: 'grey', amarela: 'yellow', laranja: 'orange', verde: 'green', azul: 'blue', roxa: 'purple', marrom: 'brown', preta: 'black', coral: 'coral', vermelha: 'red' };
const noteEdits = new Map<string, number>();
const NOTE_EDIT_MS = 10 * 60e3;
const short = (s: string, n = 60) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

function newItems<T extends { id: string }>(a: T[], b: T[]): T[] {
  if (a === b) return [];
  const old = new Set(a.map((x) => x.id));
  return b.filter((x) => !old.has(x.id));
}
function waterToday(s: State) {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  return s.water.reduce((n, w) => (w.t >= start.getTime() ? n + w.ml : n), 0);
}

/** Exported for tests: what changed between two states, as events. */
export function diffState(a: State, b: State): QEv[] {
  const out: QEv[] = [];
  const at = Date.now();
  const add = (kind: Kind, text: string, meta?: Record<string, unknown>) => out.push({ kind, text, ...(meta ? { meta } : {}), at });

  // water: cheap check first, the list can be long
  if (a.water.length !== b.water.length || a.water[a.water.length - 1]?.id !== b.water[b.water.length - 1]?.id) {
    const added = newItems(a.water, b.water);
    const removed = newItems(b.water, a.water);
    if (added.length > 5 || removed.length > 5) return [{ kind: 'app', text: 'Restored data from a backup', at }];
    const day = waterToday(b), goal = b.settings.waterGoal;
    for (const w of added) add('water', `Drank ${w.ml} ml of water`, { ml: w.ml, day, goal });
    for (const w of removed) add('water', `Undid ${w.ml} ml of water`, { ml: -w.ml, day, goal });
  }

  const sessions = newItems(a.sessions, b.sessions);
  if (sessions.length > 5) return [{ kind: 'app', text: 'Restored data from a backup', at }];
  for (const s of sessions) add('training', `Logged ${s.type} training`, { min: s.minutes, intensity: s.intensity });
  if (a.belt.color !== b.belt.color || a.belt.degrees !== b.belt.degrees) {
    add('training', `Belt set to ${BELT_EN[b.belt.color] ?? b.belt.color}`, b.belt.degrees ? { value: `${b.belt.degrees} degree${b.belt.degrees > 1 ? 's' : ''}` } : undefined);
  }

  if (a.notes !== b.notes) {
    const created = newItems(a.notes, b.notes);
    if (created.length > 5) return [{ kind: 'app', text: 'Restored data from a backup', at }];
    for (const n of created) { noteEdits.set(n.id, at); add('note', 'Wrote a new note', n.title.trim() ? { target: short(n.title.trim()) } : undefined); }
    const before = new Map(a.notes.map((n) => [n.id, n]));
    for (const n of b.notes) {
      const p = before.get(n.id);
      if (!p || (p.body === n.body && p.title === n.title)) continue;
      if (at - (noteEdits.get(n.id) ?? 0) < NOTE_EDIT_MS) continue; // typing: one event per note per 10 min
      noteEdits.set(n.id, at);
      add('note', 'Edited a note', n.title.trim() ? { target: short(n.title.trim()) } : undefined);
    }
    const gone = newItems(b.notes, a.notes);
    if (gone.length && gone.length <= 5) add('note', gone.length > 1 ? `Deleted ${gone.length} notes` : 'Deleted a note');
  }

  if (a.tasks !== b.tasks) {
    for (const t of newItems(a.tasks, b.tasks).slice(0, 5)) add('task', 'Added a task', { target: short(t.text) });
    const before = new Map(a.tasks.map((t) => [t.id, t]));
    for (const t of b.tasks) if (t.done && before.get(t.id)?.done === false) add('task', 'Completed a task', { target: short(t.text) });
  }

  if (a.protocols !== b.protocols) {
    const before = new Map(a.protocols.map((p) => [p.id, p]));
    for (const p of b.protocols) {
      const o = before.get(p.id);
      if (!o) { add('protocol', 'Started a protocol', { target: p.name }); continue; }
      if (p.doses.length > o.doses.length) add('protocol', 'Took a dose', { target: p.name, ...(p.dose ? { value: p.dose } : {}) });
      if (p.active !== o.active) add('protocol', p.active ? 'Resumed a protocol' : 'Paused a protocol', { target: p.name });
      for (const c of newItems(o.checkins, p.checkins)) add('protocol', 'Checked in', { target: p.name, value: `${c.rating}/5` });
    }
    for (const p of newItems(b.protocols, a.protocols)) add('protocol', 'Removed a protocol', { target: p.name });
  }
  return out.slice(0, 20);
}

/* ───────── global hooks ───────── */
let installed = false;
const recentErrors = new Map<string, number>();
function trackError(message: string, stack?: string) {
  const msg = message.trim().slice(0, 300);
  if (!msg || /ResizeObserver loop|Script error\.?$/i.test(msg)) return;
  const now = Date.now();
  if (now - (recentErrors.get(msg) ?? 0) < 60e3) return;
  recentErrors.set(msg, now);
  track('error', msg, { where: (location.hash || location.pathname).slice(0, 60), ...(stack ? { stack: stack.slice(0, 600) } : {}) });
}

/** Hooks window errors, the store, the music player and the app lifecycle. Call once at startup. */
export function installActivity() {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  window.addEventListener('error', (e) => trackError(e.message || String(e.error ?? ''), e.error instanceof Error ? e.error.stack : undefined));
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason;
    trackError(r instanceof Error ? `${r.name}: ${r.message}` : typeof r === 'string' ? r : JSON.stringify(r ?? 'unknown')?.slice(0, 300) ?? 'unknown', r instanceof Error ? r.stack : undefined);
  });

  let prev = getState();
  subscribe(() => {
    const next = getState();
    if (next === prev) return;
    if (isActive()) { try { for (const e of diffState(prev, next)) track(e.kind, e.text, e.meta); } catch { /* never break the store */ } }
    prev = next;
  });

  // music: no exported subscribe outside React, so look at the current track every 10 s
  let lastTrack = '';
  window.setInterval(() => {
    if (!isActive() || document.hidden) return;
    import('./music').then((m) => {
      const t = m.current();
      if (!t || t.id === lastTrack) return;
      // the first look is only a baseline: a queue restored at startup is not "playing"
      const first = !lastTrack;
      lastTrack = t.id;
      if (!first) track('music', `Playing ${t.title}`, { title: t.title, artist: t.artist });
    }).catch(() => {});
  }, 10_000);

  window.setInterval(() => void flushActivity(), FLUSH_MS);
  let pausedAt = 0;
  const onPause = () => { pausedAt = Date.now(); void flushActivity(true); };
  const onResume = () => {
    if (pausedAt && Date.now() - pausedAt > 5 * 60e3) track('app', 'Came back to the app');
    if (status?.has_token && Date.now() - (status.at ?? 0) > 3600e3) refreshActivityStatus().catch(() => {});
  };
  CapApp.addListener('pause', onPause).catch(() => {});
  CapApp.addListener('resume', onResume).catch(() => {});
  document.addEventListener('visibilitychange', () => { if (document.hidden) void flushActivity(true); });

  track('app', 'Opened the app');
  if (status?.has_token && Date.now() - (status.at ?? 0) > 3600e3) refreshActivityStatus().catch(() => {});
  if (queue.length) void flushActivity();
}
