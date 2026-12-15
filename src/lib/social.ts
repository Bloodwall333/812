import {metric} from './monitor';
import { report } from './errors';
import { createClient, type RealtimeChannel } from '@supabase/supabase-js';
import { useSyncExternalStore } from 'react';
import { prepareImage, prepareVideo } from './chatMedia';

/**
 * Public side of Misanthropy: profiles, posts and the shared chat.
 * Backend: Supabase (Postgres + Realtime + Storage). Identity is an anonymous account created on
 * first use and kept on the device; Row Level Security on the server decides what each one may
 * write (only their own rows, only their own media folder). The publishable key below is meant to
 * ship inside apps: it grants nothing that RLS does not allow.
 */
export const SB_URL = 'https://cugkqkzoohwwyrfooysh.supabase.co';
export const SB_KEY = 'sb_publishable_X_paTpaB79udk2sg47d9Sw_Lms7LC4V';
const BUCKET = 'misanthropy';
export const sb = createClient(SB_URL, SB_KEY, {
  auth: { flowType: 'pkce', detectSessionInUrl: false, persistSession: true, autoRefreshToken: true, storageKey: 'misanthropy.auth' },
  realtime: { params: { eventsPerSecond: 10 } },
});

export interface Profile { id: string; username: string; nickname: string; bio: string; avatar_path: string | null; created_at?: string }
export interface PubMsg {
  id: string; user_id: string; kind: 'text' | 'image' | 'video' | 'audio'; body: string | null;
  media_path: string | null; thumb_path: string | null; mime: string | null; size: number | null;
  dur: number | null; w: number | null; h: number | null; wave: string | null; mentions: string[]; created_at: string;
  /** client only */
  status?: 'sending' | 'error'; error?: string; preview?: string;
}
export interface Post {
  id: string; user_id: string; kind: 'text' | 'image' | 'video'; body: string | null; media_path: string | null;
  thumb_path: string | null; w: number | null; h: number | null; dur: number | null; created_at: string;
}

export const publicUrl = (path: string) => `${SB_URL}/storage/v1/object/public/${BUCKET}/${path}`;
export const avatarUrl = (p?: Profile | null) => (p?.avatar_path ? publicUrl(p.avatar_path) : null);
const errMsg = (e: unknown) => {
  const m = (e as { message?: string })?.message || String(e);
  if (/duplicate key.*username/i.test(m)) return 'esse @ já tem dono';
  if (/fetch|network|Failed to fetch|NetworkError/i.test(m)) return 'sem conexão';
  if (/captcha/i.test(m)) return 'o chat público ainda está sendo liberado no servidor. Tenta de novo daqui a pouco';
  if (/check constraint.*username/i.test(m)) return '@ inválido: 3 a 20 letras minúsculas, números, _ ou .';
  return m.replace(/^.*?:\s(?=devagar)/, '');
};

/* ───────── tiny store ───────── */
interface S {
  uid: string | null; me: Profile | null; meLoaded: boolean;
  profiles: Record<string, Profile>;
  msgs: PubMsg[]; live: 'off' | 'connecting' | 'live' | 'offline'; more: boolean; loaded: boolean;
  /** people with the public chat open right now (realtime presence) */
  online: number;
  onlineIds: string[];
}
const CACHE = 'misanthropy.pub.v1';
let st: S = (() => {
  const base: S = { uid: null, me: null, meLoaded: false, profiles: {}, msgs: [], live: 'off', more: true, loaded: false, online: 0, onlineIds: [] };
  try {
    const c = JSON.parse(localStorage.getItem(CACHE) || 'null');
    if (c && Array.isArray(c.msgs)) return { ...base, msgs: c.msgs, profiles: c.profiles ?? {}, me: c.me ?? null, uid: c.me?.id ?? null };
  } catch { /* fresh */ }
  return base;
})();
const subs = new Set<() => void>();
const set = (p: Partial<S>) => {
  const meChanged = 'me' in p && (p.me?.id !== st.me?.id || p.me?.avatar_path !== st.me?.avatar_path);
  st = { ...st, ...p };
  subs.forEach((f) => f());
  if (meChanged) window.dispatchEvent(new CustomEvent('social:me', { detail: st.me }));
};
export const getSocial = () => st;
export function useSocial<T>(sel: (s: S) => T): T {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => sel(st), () => sel(st));
}
let cacheT = 0;
function saveCache() {
  clearTimeout(cacheT);
  cacheT = window.setTimeout(() => {
    const msgs = st.msgs.filter((m) => !m.status).slice(-120).map(({ preview: _p, ...m }) => m);
    const ids = new Set(msgs.map((m) => m.user_id));
    if (st.me) ids.add(st.me.id);
    const profiles: Record<string, Profile> = {};
    ids.forEach((id) => { if (st.profiles[id]) profiles[id] = st.profiles[id]; });
    try { localStorage.setItem(CACHE, JSON.stringify({ msgs, profiles, me: st.me })); } catch { /* full */ }
  }, 400);
}

/* ───────── identity ───────── */
let sessionP: Promise<string> | null = null;
export function ensureSession(): Promise<string> {
  sessionP ??= (async () => {
    const { data } = await sb.auth.getSession();
    let uid = data.session?.user.id;
    if (!uid) {
      const r = await sb.auth.signInAnonymously({ options: { data: { app: 'misanthropy' } } });
      uid = r.data.user?.id;
      // The project's sign-up captcha can't be solved inside the app: fall back to the server-side
      // issuer (Edge Function mz-join), which stays disabled until the project owner turns it on.
      if (!uid && /captcha/i.test(r.error?.message ?? '')) uid = await joinViaServer();
      if (!uid) throw new Error(errMsg(r.error ?? 'falha ao entrar'));
    }
    set({ uid });
    return uid;
  })().catch((e) => { sessionP = null; throw e; });
  return sessionP;
}

async function joinViaServer(): Promise<string | undefined> {
  try {
    const res = await fetch(`${SB_URL}/functions/v1/mz-join`, { method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json' }, body: '{}' });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.token_hash) return undefined;
    const v = await sb.auth.verifyOtp({ type: 'magiclink', token_hash: j.token_hash });
    return v.data.user?.id;
  } catch { return undefined; }
}

export async function loadMe() {
  const uid = await ensureSession();
  const { data, error } = await sb.from('mz_profiles').select('*').eq('id', uid).maybeSingle();
  if (error) throw new Error(errMsg(error));
  set({ me: data, meLoaded: true, ...(data ? { profiles: { ...st.profiles, [uid]: data } } : null) });
  saveCache();
  return data as Profile | null;
}

export async function fetchProfiles(ids: string[]) {
  const need = [...new Set(ids)].filter((id) => !st.profiles[id]);
  if (!need.length) return;
  const { data } = await sb.from('mz_profiles').select('*').in('id', need);
  if (data?.length) set({ profiles: { ...st.profiles, ...Object.fromEntries(data.map((p) => [p.id, p])) } });
}
export async function getProfile(id: string, fresh = false) {
  if (!fresh && st.profiles[id]) return st.profiles[id];
  const { data } = await sb.from('mz_profiles').select('*').eq('id', id).maybeSingle();
  if (data) set({ profiles: { ...st.profiles, [id]: data } });
  return data as Profile | null;
}

export const normUser = (u: string) => u.trim().toLowerCase().replace(/^@/, '').replace(/[^a-z0-9_.]/g, '').slice(0, 20);
export async function usernameFree(u: string) {
  const name = normUser(u);
  if (name.length < 3) return false;
  const { data } = await sb.from('mz_profiles').select('id').eq('username', name).maybeSingle();
  return !data || data.id === st.uid;
}
export async function searchUsers(q: string) {
  const name = normUser(q);
  const { data } = await sb.from('mz_profiles').select('*').ilike('username', `${name}%`).order('username').limit(6);
  if (data?.length) set({ profiles: { ...st.profiles, ...Object.fromEntries(data.map((p) => [p.id, p])) } });
  return (data ?? []) as Profile[];
}

async function upload(path: string, blob: Blob) {
  const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type || undefined, cacheControl: '31536000', upsert: false });
  if (error) throw new Error(errMsg(error));
}
const rid = () => crypto.randomUUID();

export async function saveProfile(p: { username: string; nickname: string; bio: string; avatar?: Blob | null }) {
  const uid = await ensureSession();
  let avatar_path = st.me?.avatar_path ?? null;
  if (p.avatar) {
    const prep = await prepareImage(p.avatar);
    const path = `${uid}/avatar-${rid()}.jpg`;
    await upload(path, prep.thumb ?? prep.main);
    avatar_path = path;
  }
  const row = { id: uid, username: normUser(p.username), nickname: p.nickname.trim().slice(0, 32), bio: p.bio.trim().slice(0, 160), avatar_path };
  const { data, error } = await sb.from('mz_profiles').upsert(row).select().single();
  if (error) throw new Error(errMsg(error));
  set({ me: data, meLoaded: true, profiles: { ...st.profiles, [uid]: data } });
  saveCache();
  return data as Profile;
}

/* ───────── public chat ───────── */
let channel: RealtimeChannel | null = null;
let mentionHandler: ((m: PubMsg) => void) | undefined;
const PAGE = 50;

function merge(list: PubMsg[]) {
  const byId = new Map(st.msgs.map((m) => [m.id, m]));
  list.forEach((m) => byId.set(m.id, { ...byId.get(m.id), ...m, status: undefined, error: undefined }));
  return [...byId.values()].sort((a, b) => a.created_at.localeCompare(b.created_at));
}

let connectP: Promise<void> | null = null;
let dropTimer: number | undefined;
let incidentTimer: number | undefined;
let missedUpdates = false;
let recovering: Promise<void> | undefined;
let reconnectDelay = 20000;

function recoverChannel() {
  if (recovering) return recovering;
  recovering = (async () => {
    const previous = channel;
    if (previous) {
      channel = null;
      connectP = null;
      await sb.removeChannel(previous).catch(() => {});
    }
    await connectChat();
  })().finally(() => { recovering = undefined; });
  return recovering;
}

export function connectChat(onMention?: (m: PubMsg) => void) {
  if (onMention) mentionHandler = onMention;
  connectP ??= doConnect().catch((e) => { connectP = null; throw e; });
  return connectP;
}
async function doConnect() {
  const uid = await ensureSession();
  if (channel) return catchUp();
  set({ live: 'connecting' });
  // subscribe first and fetch in parallel: nothing sent in between is lost (merge dedupes by id)
  const ch = sb.channel('mz-chat', { config: { presence: { key: uid } } });
  channel = ch;
  ch.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'mz_messages' }, (p) => {
      const m = p.new as PubMsg;
      fetchProfiles([m.user_id]).catch(() => {});
      set({ msgs: merge([m]) });
      saveCache();
      if (st.uid && m.user_id !== st.uid && m.mentions?.includes(st.uid)) mentionHandler?.(m);
    })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'mz_messages' }, (p) => {
      const id = (p.old as { id?: string }).id;
      if (id) { set({ msgs: st.msgs.filter((m) => m.id !== id) }); saveCache(); }
    })
    .on('presence', { event: 'sync' }, () => { const ids = Object.keys(ch.presenceState()); set({ online: ids.length, onlineIds: ids }); })
    .subscribe((s) => {
      if (channel !== ch) return;
      if(s==='SUBSCRIBED'){
       clearTimeout(incidentTimer);incidentTimer=undefined;
       metric('socket',200);
      }else if(['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(s)&&incidentTimer===undefined){
       metric('socket_retry',0);
       incidentTimer=window.setTimeout(()=>{
        incidentTimer=undefined;
        if(channel===ch&&st.live!=='live'&&!document.hidden&&navigator.onLine){
         metric('socket',503);report('realtime','canal do chat: '+s,{status:s});
        }
       },10000);
      }
      set({ live: s === 'SUBSCRIBED' ? 'live' : s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED' ? 'offline' : 'connecting' });
      if (s === 'SUBSCRIBED') {
        ch.track({ at: Date.now() }).catch(() => {});
        clearTimeout(dropTimer);
        dropTimer = undefined;
        reconnectDelay = 20000;
        if (missedUpdates) {
          missedUpdates = false;
          catchUp().catch(() => { missedUpdates = true; });
        }
      } else if ((s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED') && dropTimer === undefined) {
        missedUpdates = true;
        dropTimer = window.setTimeout(() => {
          dropTimer = undefined;
          if (channel !== ch || st.live === 'live' || !navigator.onLine || document.hidden) return;
          reconnectDelay = Math.min(120000,reconnectDelay*2);

          recoverChannel().catch(() => {});
        }, reconnectDelay);
      }
    });
  const { data, error } = await sb.from('mz_messages').select('*').order('created_at', { ascending: false }).limit(PAGE);
  if (error) { missedUpdates = true; throw new Error(errMsg(error)); }
  const fresh = (data ?? []).reverse();
  // the cache may hold messages deleted since: keep only what the server still has in this window
  const oldest = fresh[0]?.created_at ?? '';
  const newest = fresh[fresh.length - 1]?.created_at ?? '';
  const keep = st.msgs.filter((m) => m.status || m.created_at < oldest || (newest && m.created_at > newest));
  st = { ...st, msgs: keep };
  set({ msgs: merge(fresh), loaded: true, more: fresh.length === PAGE });
  fetchProfiles(fresh.map((m) => m.user_id)).catch(() => {});
  saveCache();
}

/** after a long background the socket may have missed inserts: refetch the newest page */
let pendingCatchUp: Promise<void> | undefined;
export async function catchUp(): Promise<void> {
  if (!navigator.onLine) return;
  if (!channel) return connectChat();
  if (st.live==='offline' && !dropTimer && !recovering) return recoverChannel();
  return pendingCatchUp ??= syncMessages().finally(()=> { pendingCatchUp = undefined; });
}
async function syncMessages() {
  const { data,error } = await sb.from('mz_messages').select('*').order('created_at', { ascending: false }).limit(PAGE);
  if(error) throw new Error(errMsg(error));
  if (data) {
    set({ msgs: merge(data.reverse()), loaded:true, more:st.loaded ? st.more : data.length===PAGE });
    fetchProfiles(data.map(m => m.user_id)).catch(()=>{});
    saveCache();
  }
}

let pendingHistory: Promise<void> | undefined;
export function loadOlder() {
  return pendingHistory ??= fetchHistory().finally(() => { pendingHistory = undefined; });
}
async function fetchHistory() {
  const first = st.msgs.find((m) => !m.status);
  if (!first || !st.more) return;
  const { data } = await sb.from('mz_messages').select('*').lt('created_at', first.created_at).order('created_at', { ascending: false }).limit(PAGE);
  if (!data) return; // A failed page can be retried on the next scroll.
  const list = data.reverse();
  set({ msgs: merge(list), more: list.length === PAGE });
  fetchProfiles(list.map((m) => m.user_id)).catch(() => {});
}

/** @username tokens → profile ids (known or looked up) */
async function resolveMentions(text: string) {
  const names = [...new Set([...text.matchAll(/(^|[^\w.])@([a-z0-9_.]{3,20})/gi)].map((m) => m[2].toLowerCase()))].slice(0, 20);
  if (!names.length) return [];
  const known = Object.values(st.profiles).filter((p) => names.includes(p.username));
  const missing = names.filter((n) => !known.some((p) => p.username === n));
  if (missing.length) {
    const { data } = await sb.from('mz_profiles').select('*').in('username', missing);
    if (data?.length) { known.push(...data); set({ profiles: { ...st.profiles, ...Object.fromEntries(data.map((p) => [p.id, p])) } }); }
  }
  return known.map((p) => p.id).filter((id) => id !== st.uid);
}

const retries = new Map<string, () => Promise<void>>();
function local(id: string, p: Partial<PubMsg>) { set({ msgs: st.msgs.map((m) => (m.id === id ? { ...m, ...p } : m)) }); }

async function insert(id: string, row: Partial<PubMsg>) {
  const began=performance.now();
  const { data, error } = await sb.from('mz_messages').insert({ id, ...row }).select().single();
  metric('message',error?500:201,performance.now()-began);
  if (error) throw new Error(errMsg(error));
  set({ msgs: merge([data as PubMsg]) });
  saveCache();
}

export function sendPublicText(text: string) {
  const body = text.trim().slice(0, 4000);
  if (!body || !st.uid) return;
  const id = rid();
  set({ msgs: [...st.msgs, { id, user_id: st.uid, kind: 'text', body, media_path: null, thumb_path: null, mime: null, size: null, dur: null, w: null, h: null, wave: null, mentions: [], created_at: new Date().toISOString(), status: 'sending' }] });
  const run = async () => {
    local(id, { status: 'sending', error: undefined });
    try { await insert(id, { kind: 'text', body, mentions: await resolveMentions(body) }); retries.delete(id); }
    catch (e) { local(id, { status: 'error', error: errMsg(e) }); }
  };
  retries.set(id, run);
  run();
}

export const PUB_LIMIT = 50e6;

export async function sendPublicMedia(kind: 'image' | 'video' | 'audio', file: Blob, meta: { dur?: number; wave?: string } = {}) {
  if (!st.uid) throw new Error('crie seu perfil primeiro');
  if (file.size > PUB_LIMIT && kind !== 'image') throw new Error('arquivo grande demais (máx. 50 MB no chat público)');
  const id = rid();
  const preview = kind === 'audio' ? undefined : URL.createObjectURL(file);
  set({ msgs: [...st.msgs, { id, user_id: st.uid, kind, body: null, media_path: null, thumb_path: null, mime: file.type, size: file.size, dur: meta.dur ?? null, w: null, h: null, wave: meta.wave ?? null, mentions: [], created_at: new Date().toISOString(), status: 'sending', preview }] });
  const run = async () => {
    local(id, { status: 'sending', error: undefined });
    try {
      const prep = kind === 'image' ? await prepareImage(file) : kind === 'video' ? await prepareVideo(file)
        : { main: file, ext: /mp4|aac|m4a/.test(file.type) ? 'm4a' : /ogg/.test(file.type) ? 'ogg' : 'webm' } as { main: Blob; ext: string; thumb?: Blob; w?: number; h?: number; dur?: number };
      if (prep.main.size > PUB_LIMIT) throw new Error('arquivo grande demais (máx. 50 MB)');
      const base = `${st.uid}/${id}`;
      const media_path = `${base}.${prep.ext}`;
      const thumb_path = prep.thumb ? `${base}.t.jpg` : null;
      if (prep.thumb && thumb_path) await upload(thumb_path, prep.thumb);
      await upload(media_path, prep.main);
      await insert(id, { kind, media_path, thumb_path, mime: prep.main.type || file.type || null, size: prep.main.size, dur: meta.dur ?? prep.dur ?? null, w: prep.w ?? null, h: prep.h ?? null, wave: meta.wave ?? null });
      retries.delete(id);
    } catch (e) { local(id, { status: 'error', error: errMsg(e) }); }
  };
  retries.set(id, run);
  await run();
}
export const retryPublic = (id: string) => retries.get(id)?.();

export async function deletePublic(m: PubMsg) {
  retries.delete(m.id);
  set({ msgs: st.msgs.filter((x) => x.id !== m.id) });
  saveCache();
  if (m.status) return;
  const { error } = await sb.from('mz_messages').delete().eq('id', m.id);
  if (error) throw new Error(errMsg(error));
  const files = [m.media_path, m.thumb_path].filter(Boolean) as string[];
  if (files.length) await sb.storage.from(BUCKET).remove(files).catch(() => {});
}

/** mentions that arrived while the app was closed */
const SEEN = 'misanthropy.mentions.seen';
export async function missedMentions() {
  const uid = await ensureSession();
  const since = localStorage.getItem(SEEN) || new Date(Date.now() - 3 * 864e5).toISOString();
  const { data } = await sb.from('mz_messages').select('*').contains('mentions', [uid]).gt('created_at', since).order('created_at', { ascending: false }).limit(20);
  localStorage.setItem(SEEN, new Date().toISOString());
  if (data?.length) await fetchProfiles(data.map((m) => m.user_id));
  return (data ?? []) as PubMsg[];
}
export const markMentionsSeen = () => localStorage.setItem(SEEN, new Date().toISOString());

/* ───────── posts ───────── */
export async function listPosts(userId: string) {
  const { data, error } = await sb.from('mz_posts').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(90);
  if (error) throw new Error(errMsg(error));
  return (data ?? []) as Post[];
}

export async function countMessages(userId: string) {
  const { count, error } = await sb.from('mz_messages').select('id', { count: 'exact', head: true }).eq('user_id', userId);
  return error ? null : count ?? 0;
}

export async function createPost(p: { file?: Blob | null; body?: string }) {
  const uid = await ensureSession();
  const id = rid();
  let row: Partial<Post> = { kind: 'text', body: p.body?.trim().slice(0, 2000) || null };
  if (p.file) {
    const video = p.file.type.startsWith('video/');
    if (video && p.file.size > PUB_LIMIT) throw new Error('vídeo grande demais (máx. 50 MB)');
    const prep = video ? await prepareVideo(p.file) : await prepareImage(p.file);
    const base = `${uid}/p-${id}`;
    const media_path = `${base}.${prep.ext}`;
    const thumb_path = prep.thumb ? `${base}.t.jpg` : null;
    if (prep.thumb && thumb_path) await upload(thumb_path, prep.thumb);
    await upload(media_path, prep.main);
    row = { ...row, kind: video ? 'video' : 'image', media_path, thumb_path, w: prep.w ?? null, h: prep.h ?? null, dur: prep.dur ?? null };
  } else if (!row.body) throw new Error('escreva algo ou escolha uma foto');
  const began=performance.now();
  const { data, error } = await sb.from('mz_posts').insert({ id, ...row }).select().single();
  metric('post',error?500:201,performance.now()-began);
  if (error) throw new Error(errMsg(error));
  return data as Post;
}

export async function deletePost(p: Post) {
  const { error } = await sb.from('mz_posts').delete().eq('id', p.id);
  if (error) throw new Error(errMsg(error));
  const files = [p.media_path, p.thumb_path].filter(Boolean) as string[];
  if (files.length) await sb.storage.from(BUCKET).remove(files).catch(() => {});
}

/** stable per-user accent for names in the chat */
// Muted, readable on #232327; no pinks (they read as an alert on dark grey).
const HUES = ['#FF9F45', '#FFD34E', '#6EE07A', '#4FD1E8', '#7AA7FF', '#B58CFF', '#64D2FF', '#A2E7C1'];
export const userColor = (id: string) => { let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0; return HUES[h % HUES.length]; };

// A different account must never inherit the cached public identity.
export function resetIdentityCache() {
  clearTimeout(cacheT);
  sessionP = null;
  localStorage.removeItem(CACHE);
  localStorage.removeItem(SEEN);
}
