import { useSyncExternalStore } from 'react';
import { media, prepareImage, prepareVideo } from './chatMedia';
import { uid } from './store';

/**
 * Personal chat: a private thread with yourself (text, photo, video, voice). Lives on the phone only,
 * separate from the main state so a heavy chat never slows the rest of the app's saves.
 *
 * Save order is what keeps it consistent: media is written first (to a .part file, renamed when
 * complete), and only then does the message enter the persisted index. A crash mid-save leaves at
 * worst an orphan file, which the next start sweeps away; never a message pointing at nothing.
 */
export type ChatKind = 'text' | 'image' | 'video' | 'audio';
export interface ChatMsg {
  id: string;
  t: number;
  kind: ChatKind;
  text?: string;
  /** media file name inside chat/media */
  file?: string;
  thumb?: string;
  mime?: string;
  size?: number;
  /** ms (audio/video) */
  dur?: number;
  w?: number;
  h?: number;
  /** voice waveform, one digit 0-9 per bar */
  wave?: string;
  /** in memory only: not yet on disk */
  status?: 'saving' | 'error';
  error?: string;
  /** in memory only: object URL shown while uploading (public chat) */
  preview?: string;
}

export const LIMITS = { text: 8000, image: 40e6, video: 300e6, audio: 60e6 };

interface ChatState { ready: boolean; msgs: ChatMsg[]; progress: Record<string, number>; error: string | null }
let st: ChatState = { ready: false, msgs: [], progress: {}, error: null };
const subs = new Set<() => void>();
const emit = (next: Partial<ChatState>) => { st = { ...st, ...next }; subs.forEach((f) => f()); };
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const getChat = () => st;
export function useChat<T>(sel: (s: ChatState) => T): T {
  return useSyncExternalStore(subscribe, () => sel(st), () => sel(st));
}

/* ───────── index persistence (coalesced, never overlapping) ───────── */
let chain: Promise<void> = Promise.resolve();
let dirty = false;
function persist() {
  dirty = true;
  chain = chain.then(async () => {
    // never write before the saved thread is in memory: that would overwrite it with only the new messages
    if (!st.ready) await loadChat();
    if (!dirty) return;
    dirty = false;
    const saved = st.msgs.filter((m) => !m.status).map(({ status: _s, error: _e, ...m }) => m);
    try {
      await media.writeIndex(JSON.stringify({ v: 1, msgs: saved }));
      if (st.error) emit({ error: null });
    } catch (e) {
      emit({ error: 'Não consegui salvar o chat: ' + ((e as Error)?.message || 'armazenamento cheio') });
    }
  });
  return chain;
}
export const flushChat = () => chain;

function clean(raw: unknown): ChatMsg[] {
  const list = (raw as { msgs?: unknown })?.msgs;
  if (!Array.isArray(list)) return [];
  const kinds = new Set(['text', 'image', 'video', 'audio']);
  const out: ChatMsg[] = [];
  for (const m of list as Record<string, unknown>[]) {
    if (!m || typeof m.id !== 'string' || typeof m.t !== 'number' || !kinds.has(m.kind as string)) continue;
    if (m.kind === 'text' ? typeof m.text !== 'string' : typeof m.file !== 'string') continue;
    out.push(m as unknown as ChatMsg);
  }
  return out.sort((a, b) => a.t - b.t);
}

let loading: Promise<void> | null = null;
export function loadChat() {
  loading ??= (async () => {
    let msgs: ChatMsg[] = [];
    try { const s = await media.readIndex(); if (s) msgs = clean(JSON.parse(s)); } catch { /* fresh */ }
    // anything sent while the index was loading stays
    emit({ ready: true, msgs: [...msgs, ...st.msgs].sort((a, b) => a.t - b.t) });
    setTimeout(sweep, 4000);
  })();
  return loading;
}

/** delete files no saved message points at (crash mid-save, failed deletes) */
async function sweep() {
  const used = new Set<string>();
  st.msgs.forEach((m) => { if (m.file) used.add(m.file); if (m.thumb) used.add(m.thumb); });
  const files = await media.list();
  for (const f of files) if (!used.has(f.name)) await media.remove(f.name).catch(() => {});
}

export async function chatUsage() {
  const files = await media.list();
  const bytes = files.reduce((a, f) => a + f.size, 0) || st.msgs.reduce((a, m) => a + (m.size ?? 0), 0);
  return { bytes, count: st.msgs.length, media: st.msgs.filter((m) => m.file).length };
}

/* ───────── sending ───────── */
const pending = new Map<string, () => Promise<void>>();
/** object URLs of photos/videos being saved, so the bubble shows instantly */
export const previews = new Map<string, string>();

function add(m: ChatMsg) { emit({ msgs: [...st.msgs, m] }); }
function patch(id: string, p: Partial<ChatMsg>) { emit({ msgs: st.msgs.map((m) => (m.id === id ? { ...m, ...p } : m)) }); }
function setProgress(id: string, v: number | null) {
  const progress = { ...st.progress };
  if (v === null) delete progress[id]; else progress[id] = v;
  emit({ progress });
}

export function sendText(text: string) {
  const body = text.replace(/\s+$/, '').replace(/^\n+/, '').slice(0, LIMITS.text);
  if (!body.trim()) return null;
  const m: ChatMsg = { id: uid(), t: Date.now(), kind: 'text', text: body };
  add(m);
  persist();
  return m.id;
}

const mb = (n: number) => `${Math.round(n / 1e6)} MB`;

export interface MediaMeta { dur?: number; wave?: string }

/** Saves a photo / video / voice note. Resolves when it is on disk (or failed, with retry kept). */
export async function sendMedia(kind: Exclude<ChatKind, 'text'>, file: Blob, meta: MediaMeta = {}, caption?: string) {
  const limit = LIMITS[kind];
  if (file.size > limit) throw new Error(`arquivo grande demais (máx. ${mb(limit)})`);
  if (file.size === 0) throw new Error('arquivo vazio');
  const id = uid();
  const m: ChatMsg = {
    id, t: Date.now(), kind, mime: file.type || undefined, size: file.size, status: 'saving', ...meta,
    ...(caption?.trim() ? { text: caption.trim().slice(0, LIMITS.text) } : null),
  };
  if (kind !== 'audio') previews.set(id, URL.createObjectURL(file));
  add(m);
  const run = async () => {
    patch(id, { status: 'saving', error: undefined });
    setProgress(id, 0);
    try {
      const prep = kind === 'image' ? await prepareImage(file)
        : kind === 'video' ? await prepareVideo(file)
        : { main: file, ext: /mp4|aac|m4a/.test(file.type) ? 'm4a' : /ogg/.test(file.type) ? 'ogg' : 'webm' };
      const name = `${id}.${prep.ext}`;
      const thumbName = prep.thumb ? `${id}.t.jpg` : undefined;
      if (prep.thumb && thumbName) await media.put(thumbName, prep.thumb);
      await media.put(name, prep.main, (p) => setProgress(id, p));
      patch(id, {
        status: undefined, file: name, thumb: thumbName, size: prep.main.size, mime: prep.main.type || m.mime,
        w: 'w' in prep ? prep.w : undefined, h: 'h' in prep ? prep.h : undefined,
        dur: meta.dur ?? ('dur' in prep ? prep.dur : undefined),
      });
      pending.delete(id);
      await persist();
    } catch (e) {
      patch(id, { status: 'error', error: (e as Error)?.message || 'falha ao salvar' });
    } finally {
      setProgress(id, null);
    }
  };
  pending.set(id, run);
  await run();
  return id;
}

export function retry(id: string) { return pending.get(id)?.(); }

export async function removeMsg(id: string) {
  const m = st.msgs.find((x) => x.id === id);
  if (!m) return;
  pending.delete(id);
  const pv = previews.get(id);
  if (pv) { URL.revokeObjectURL(pv); previews.delete(id); }
  emit({ msgs: st.msgs.filter((x) => x.id !== id) });
  await persist();
  // files go after the index no longer points at them
  if (m.file) await media.remove(m.file).catch(() => {});
  if (m.thumb) await media.remove(m.thumb).catch(() => {});
}

export async function clearChat() {
  const all = st.msgs;
  pending.clear();
  emit({ msgs: [] });
  await persist();
  for (const m of all) {
    if (m.file) await media.remove(m.file).catch(() => {});
    if (m.thumb) await media.remove(m.thumb).catch(() => {});
  }
}

export const mediaUrl = (name: string) => media.url(name);
export const mediaShareUri = (name: string) => media.shareUri(name);
