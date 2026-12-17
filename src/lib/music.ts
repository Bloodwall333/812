import { registerPlugin } from '@capacitor/core';
import { useSyncExternalStore } from 'react';
import { http, httpBin, isNative } from './native';

/**
 * Music on Audius (free, legal, full-length tracks with real artwork, no key), plus your own files and
 * offline copies. Playback runs on two <audio> "decks" so one track can dissolve into the next; on
 * Android a media foreground service keeps them alive with the screen off and puts the controls on the
 * lock screen. Effects (EQ, bass, room, loudness) run through Web Audio only when switched on, and only
 * on sources the browser lets us read (CORS) — anything else plays untouched rather than silent.
 * Taste is learned from what you finish, skip and like.
 */
export interface Track { id: string; title: string; artist: string; artistId: string; art?: string; artBig?: string; duration: number; genre?: string; mood?: string; plays?: number; local?: boolean; provider?: 'audius' | 'soundcloud' }
interface Play { id: string; at: number; listened: number }

const APP = 'Misanthropy';
const SOUNDCLOUD_CLIENT_ID = 'EsIST4DWFy7hEa8mvPoVwdjZ4NTZqmei';
const soundCloudJson = async (url: string) => { const r = await http(url, { json: true, timeout: 12000 }); if (r.status >= 300) throw new Error('SoundCloud respondeu ' + r.status); return r.data as any; }; // eslint-disable-line @typescript-eslint/no-explicit-any
async function soundCloudStream(id: string): Promise<string> {
  const track = await soundCloudJson(`https://api-v2.soundcloud.com/tracks/${encodeURIComponent(id)}?client_id=${SOUNDCLOUD_CLIENT_ID}`);
  const transcodings = track?.media?.transcodings ?? [];
  const item = transcodings.find((x: any) => x?.format?.protocol === 'progressive' && /^audio\//.test(x?.format?.mime_type ?? '')) ?? transcodings.find((x: any) => x?.format?.protocol === 'progressive'); // eslint-disable-line @typescript-eslint/no-explicit-any
  if (!item?.url) throw new Error('SoundCloud não disponibilizou reprodução para esta faixa');
  const resolved = await soundCloudJson(item.url + (item.url.includes('?') ? '&' : '?') + 'client_id=' + SOUNDCLOUD_CLIENT_ID);
  if (typeof resolved?.url !== 'string' || !/^https:\/\//.test(resolved.url)) throw new Error('URL de reprodução SoundCloud inválida');
  return resolved.url;
}
const K = { hist: 'misanthropy.music.hist', likes: 'misanthropy.music.likes', tracks: 'misanthropy.music.tracks', mix: 'misanthropy.music.mix', host: 'misanthropy.music.host', q: 'misanthropy.music.recentq', pl: 'misanthropy.music.playlists', fx: 'misanthropy.music.fx' };
const read = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* quota: history is a nicety */ } };
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

const Playback = registerPlugin<{
  update(o: { title: string; artist: string; art?: string; playing: boolean; position: number; duration: number }): Promise<void>;
  stop(): Promise<void>;
  addListener(e: 'button', f: (d: { action: string }) => void): Promise<{ remove: () => void }>;
}>('Playback');

/* ───────── API ───────── */
let hostP: Promise<string> | null = null;
const FALLBACK = ['https://api.audius.co', 'https://discoveryprovider.audius.co', 'https://discoveryprovider2.audius.co', 'https://discoveryprovider3.audius.co'];
function host(): Promise<string> {
  return (hostP ??= (async () => {
    const cached = read<{ h: string; at: number } | null>(K.host, null);
    if (cached && Date.now() - cached.at < 6 * 3600e3) return cached.h;
    try {
      const r = await http('https://api.audius.co', { json: true, timeout: 8000 });
      const list = (r.data as { data?: string[] }).data ?? [];
      const h = list[Math.floor(Math.random() * Math.min(list.length, 5))] ?? FALLBACK[0];
      write(K.host, { h, at: Date.now() });
      return h;
    } catch { return FALLBACK[0]; }
  })());
}
/** a node misbehaved: forget it and settle on another one than `bad` */
function rotateHost(bad: string): string {
  const h = FALLBACK.find((x) => x !== bad) ?? FALLBACK[0];
  write(K.host, { h, at: Date.now() });
  hostP = Promise.resolve(h);
  return h;
}
async function api(path: string, retry = true): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const h = await host();
  try {
    const r = await http(`${h}/v1${path}${path.includes('?') ? '&' : '?'}app_name=${APP}`, { json: true, timeout: 12000 });
    if (r.status >= 300) throw new Error('Música: servidor respondeu ' + r.status);
    return (r.data as { data: unknown }).data;
  } catch (e) {
    if (!retry) throw e;
    // a node went down: pick another and try once more
    rotateHost(h);
    return api(path, false);
  }
}
const streamUrl = (h: string, id: string) => `${h}/v1/tracks/${id}/stream?app_name=${APP}`;
const toTrack = (t: any): Track => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
  id: t.id, title: t.title, artist: t.user?.name ?? '', artistId: t.user?.id ?? '', duration: t.duration ?? 0, genre: t.genre || undefined, mood: t.mood || undefined, plays: t.play_count,
  art: t.artwork?.['480x480'] ?? t.artwork?.['150x150'], artBig: t.artwork?.['1000x1000'] ?? t.artwork?.['480x480'],
});
let catalog: Record<string, Track> | undefined;
const trackIndex = () => catalog ??= read<Record<string, Track>>(K.tracks, {});
let saveTracks: ReturnType<typeof setTimeout> | undefined;
function flushTracks() {
  if (!saveTracks) return;
  clearTimeout(saveTracks);
  saveTracks = undefined;
  write(K.tracks, catalog);
}
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushTracks);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushTracks(); });
}
const keep = (list: Track[]) => {
  const m = trackIndex();
  // your own files live in IndexedDB with their covers; their object URLs die with the page
  for (const t of list) if (!t.local) m[t.id] = t;
  const ids = Object.keys(m); if (ids.length > 1500) for (const id of ids.slice(0, ids.length - 1500)) delete m[id];
  if (list.some(t => !t.local)) {
    clearTimeout(saveTracks);
    saveTracks = setTimeout(flushTracks, 500);
  }
  return list;
};
const streamable = (l: any[]) => l.filter((t) => t && t.is_streamable !== false && !t.is_delete); // eslint-disable-line @typescript-eslint/no-explicit-any

/* ───────── tiny IndexedDB helper (no deps) ───────── */
const DB = 'misanthropy-music';
let dbP: Promise<IDBDatabase> | null = null;
const hasIdb = () => typeof indexedDB !== 'undefined';
function db(): Promise<IDBDatabase> {
  return (dbP ??= new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { const d = r.result; for (const s of ['meta', 'audio', 'art']) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => { dbP = null; rej(r.error); };
  }));
}
const req = <T,>(r: IDBRequest<T>) => new Promise<T>((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
export const idb = {
  async get<T>(store: string, key: string): Promise<T | undefined> { return req((await db()).transaction(store).objectStore(store).get(key)) as Promise<T | undefined>; },
  async put(store: string, key: string, v: unknown) { const tx = (await db()).transaction(store, 'readwrite'); tx.objectStore(store).put(v, key); await new Promise<void>((res, rej) => { tx.oncomplete = () => res(); tx.onerror = tx.onabort = () => rej(tx.error ?? new Error('IndexedDB')); }); },
  async del(store: string, key: string) { const tx = (await db()).transaction(store, 'readwrite'); tx.objectStore(store).delete(key); await new Promise<void>((res) => { tx.oncomplete = tx.onerror = tx.onabort = () => res(); }); },
  async all<T>(store: string): Promise<T[]> { return req((await db()).transaction(store).objectStore(store).getAll()) as Promise<T[]>; },
};

/* ───────── ID3v2 (title, artist, album, genre, cover) ───────── */
export interface Tags { title?: string; artist?: string; album?: string; genre?: string; pic?: { mime: string; data: Uint8Array } }
/** total bytes of the ID3v2 tag at the start of `b` (header included), 0 when there is none */
export const id3Size = (b: Uint8Array) => (b.length >= 10 && b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33 ? 10 + ((b[6] & 0x7f) << 21 | (b[7] & 0x7f) << 14 | (b[8] & 0x7f) << 7 | (b[9] & 0x7f)) + (b[5] & 0x10 ? 10 : 0) : 0);
function decodeText(enc: number, b: Uint8Array): string {
  const label = enc === 1 ? 'utf-16' : enc === 2 ? 'utf-16be' : enc === 3 ? 'utf-8' : 'latin1';
  let s: string;
  try { s = new TextDecoder(label).decode(b); } catch { s = String.fromCharCode(...b); }
  // several values are separated by NUL (v2.4); the first is the one to show
  return s.replace(/^﻿/, '').split('\u0000').find((x) => x.trim())?.trim() ?? '';
}
/** where a NUL terminator ends, for encodings with 1- or 2-byte units */
function nulEnd(b: Uint8Array, from: number, wide: boolean): number {
  if (!wide) { const i = b.indexOf(0, from); return i < 0 ? b.length : i; }
  for (let i = from; i + 1 < b.length; i += 2) if (b[i] === 0 && b[i + 1] === 0) return i;
  return b.length;
}
export function parseID3(input: Uint8Array): Tags {
  const out: Tags = {};
  const size = id3Size(input);
  if (!size) return out;
  const ver = input[3], flags = input[5];
  let b = input.subarray(10, Math.min(size, input.length));
  // whole-tag unsynchronisation (v2.2/2.3): FF 00 → FF
  if (flags & 0x80 && ver < 4) { const u: number[] = []; for (let i = 0; i < b.length; i++) { u.push(b[i]); if (b[i] === 0xff && b[i + 1] === 0) i++; } b = Uint8Array.from(u); }
  let p = 0;
  if (flags & 0x40 && ver >= 3) p += ver === 4 ? ((b[0] & 0x7f) << 21 | (b[1] & 0x7f) << 14 | (b[2] & 0x7f) << 7 | (b[3] & 0x7f)) : 4 + ((b[0] << 24 | b[1] << 16 | b[2] << 8 | b[3]) >>> 0);
  const idLen = ver === 2 ? 3 : 4, hdr = ver === 2 ? 6 : 10;
  while (p + hdr <= b.length) {
    const id = String.fromCharCode(...b.subarray(p, p + idLen));
    if (!/^[A-Z0-9]+$/.test(id)) break; // padding
    const len = ver === 2 ? (b[p + 3] << 16 | b[p + 4] << 8 | b[p + 5])
      : ver === 4 ? ((b[p + 4] & 0x7f) << 21 | (b[p + 5] & 0x7f) << 14 | (b[p + 6] & 0x7f) << 7 | (b[p + 7] & 0x7f))
        : ((b[p + 4] << 24 | b[p + 5] << 16 | b[p + 6] << 8 | b[p + 7]) >>> 0);
    const body = b.subarray(p + hdr, p + hdr + len);
    p += hdr + len;
    if (!len || !body.length) continue;
    const enc = body[0];
    const text = () => decodeText(enc, body.subarray(1));
    switch (id) {
      case 'TIT2': case 'TT2': out.title = text(); break;
      case 'TPE1': case 'TP1': out.artist = text(); break;
      case 'TALB': case 'TAL': out.album = text(); break;
      case 'TCON': case 'TCO': out.genre = text().replace(/^\(\d+\)/, '').trim() || undefined; break;
      case 'APIC': case 'PIC': {
        if (out.pic) break;
        let q = 1, mime: string;
        if (id === 'PIC') { const f = String.fromCharCode(...body.subarray(1, 4)).toLowerCase(); mime = f === 'png' ? 'image/png' : 'image/jpeg'; q = 4; }
        else { const e = nulEnd(body, 1, false); mime = String.fromCharCode(...body.subarray(1, e)) || 'image/jpeg'; q = e + 1; }
        q += 1; // picture type
        const wide = enc === 1 || enc === 2;
        q = nulEnd(body, q, wide) + (wide ? 2 : 1); // description
        if (!mime.includes('/')) mime = 'image/' + (mime.toLowerCase() === 'png' ? 'png' : 'jpeg');
        out.pic = { mime, data: body.slice(q) };
        break;
      }
    }
  }
  return out;
}
/** "01 - Artist - Song.mp3" → artist and title */
export function fromFilename(name: string): { title: string; artist?: string } {
  const base = name.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/_/g, ' ').replace(/^\s*\d{1,3}\s*[-.)]?\s+/, '').trim();
  const m = /^(.+?)\s+[-–—]\s+(.+)$/.exec(base);
  return m ? { artist: m[1].trim(), title: m[2].trim() } : { title: base || name };
}

/* ───────── library store: offline copies, downloads, playlists, likes, effects ───────── */
export interface OfflineItem { id: string; kind: 'local' | 'download'; track: Track; size: number; at: number; art: boolean; type: string }
export interface Playlist { id: string; name: string; ids: string[]; at: number }
export interface Fx { on: boolean; eq: number[]; preset: string; bass: number; room: number; speed: number; keepPitch: boolean; norm: boolean; xfade: number }
export const EQ_FREQS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
export const EQ_PRESETS: { id: string; name: string; gains: number[] }[] = [
  { id: 'flat', name: 'Plano', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { id: 'bass', name: 'Graves', gains: [6, 5, 4, 2, 0.5, 0, 0, 0, 0, 0] },
  { id: 'vocal', name: 'Vocal', gains: [-2, -2, -1, 1, 3, 4, 3.5, 1.5, 0, -1] },
  { id: 'rock', name: 'Rock', gains: [4.5, 3.5, 2, 0.5, -1, -1, 0.5, 2, 3, 4] },
  { id: 'electronic', name: 'Eletrônica', gains: [4.5, 4, 1.5, 0, -2, 1.5, 0.5, 1, 3.5, 4.5] },
  { id: 'lofi', name: 'Lo-fi', gains: [-3, 0, 2.5, 2.5, 1, 0, -1.5, -5, -9, -12] },
];
/** Square's speed presets: these edits move pitch with tempo, that is what makes them sound like themselves */
export const SPEED_PRESETS = [
  { id: 'normal', name: 'Original', speed: 1, keepPitch: true, room: 0 },
  { id: 'slowed', name: 'Slowed + Reverb', speed: 0.85, keepPitch: false, room: 0.55 },
  { id: 'sped', name: 'Sped Up', speed: 1.25, keepPitch: false, room: 0 },
];
const FX0: Fx = { on: false, eq: EQ_PRESETS[0].gains, preset: 'flat', bass: 0, room: 0, speed: 1, keepPitch: true, norm: false, xfade: 6 };
// speed is not restored: an app that reopens pitched down looks broken, and the cause is not obvious
const fxLoad = (): Fx => ({ ...FX0, ...read<Partial<Fx>>(K.fx, {}), speed: 1 });

interface LState { offline: Record<string, OfflineItem>; dl: Record<string, number>; playlists: Playlist[]; likes: string[]; fx: Fx; online: boolean; fxNote: string; ready: boolean; v: number }
let ls: LState = { offline: {}, dl: {}, playlists: read<Playlist[]>(K.pl, []), likes: read<string[]>(K.likes, []), fx: fxLoad(), online: typeof navigator === 'undefined' || navigator.onLine !== false, fxNote: '', ready: false, v: 0 };
const lsubs = new Set<() => void>();
const lset = (p: Partial<LState>) => { ls = { ...ls, ...p, v: ls.v + 1 }; lsubs.forEach((f) => f()); };
export const useLib = <T,>(sel: (s: LState) => T) => useSyncExternalStore((f) => { lsubs.add(f); return () => { lsubs.delete(f); }; }, () => sel(ls), () => sel(ls));
export const lib = () => ls;

const artUrls = new Map<string, string>();
const offTracks = new Map<string, Track>();
/** the playable Track for an offline item, its cover as an object URL (stable identity for memo) */
function offTrack(it: OfflineItem): Track {
  const had = offTracks.get(it.id);
  if (had) return had;
  const url = artUrls.get(it.id);
  const t: Track = url ? { ...it.track, art: url, artBig: url } : it.track;
  offTracks.set(it.id, t);
  return t;
}
export const offlineTracks = (kind?: 'local' | 'download') => Object.values(ls.offline).filter((x) => !kind || x.kind === kind).sort((a, b) => b.at - a.at).map(offTrack);
export const isOffline = (id: string) => !!ls.offline[id];
export const playableOffline = (t: Track) => !!ls.offline[t.id];

let readyP: Promise<void> | null = null;
export function initLibrary(): Promise<void> {
  return (readyP ??= (async () => {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => lset({ online: true }));
      window.addEventListener('offline', () => lset({ online: false }));
    }
    if (!hasIdb()) { lset({ ready: true }); return; }
    try {
      const metas = await idb.all<OfflineItem>('meta');
      const offline: Record<string, OfflineItem> = {};
      for (let i=0; i<metas.length; i+=8) await Promise.all(metas.slice(i,i+8).map(async (m) => {
        offline[m.id] = m;
        if (m.art) { const b = await idb.get<Blob>('art', m.id).catch(() => undefined); if (b) artUrls.set(m.id, URL.createObjectURL(b)); }
      }));
      offTracks.clear();
      lset({ offline, ready: true });
      // ask the browser not to evict what was saved for offline
      navigator.storage?.persist?.().catch(() => {});
    } catch { lset({ ready: true }); }
  })());
}
if (typeof window !== 'undefined') void initLibrary();

async function saveOffline(it: OfflineItem, audio: Blob, art?: Blob | null) {
  await idb.put('audio', it.id, audio);
  if (art) { await idb.put('art', it.id, art); artUrls.set(it.id, URL.createObjectURL(art)); }
  await idb.put('meta', it.id, it);
  offTracks.delete(it.id);
  lset({ offline: { ...ls.offline, [it.id]: it } });
}
export async function removeOffline(id: string) {
  await Promise.all(['audio', 'art', 'meta'].map((s) => idb.del(s, id)));
  const u = artUrls.get(id); if (u) URL.revokeObjectURL(u);
  artUrls.delete(id); offTracks.delete(id);
  const { [id]: _gone, ...rest } = ls.offline; void _gone;
  lset({ offline: rest });
}
export async function storageUsage(): Promise<{ used: number; quota: number; mine: number }> {
  const mine = Object.values(ls.offline).reduce((a, x) => a + x.size, 0);
  try { const e = await navigator.storage.estimate(); return { used: e.usage ?? mine, quota: e.quota ?? 0, mine }; } catch { return { used: mine, quota: 0, mine }; }
}
export const fmtBytes = (n: number) => (n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.round(n / 1e3) + ' KB');

const b64ToBlob = (b64: string, type: string) => { const s = atob(b64); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Blob([u], { type }); };
/** a GET with progress: fetch streams it (Audius answers with CORS headers on every hop); httpBin when fetch is refused */
async function fetchBlob(url: string, onP?: (p: number) => void, fallbackType = 'application/octet-stream'): Promise<Blob> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(300000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const total = Number(r.headers.get('content-length') ?? 0);
    const type = (r.headers.get('content-type') ?? fallbackType).split(';')[0];
    if (!r.body || !total || !onP) return await r.blob();
    const reader = r.body.getReader();
    const parts: Uint8Array[] = [];
    let got = 0, last = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value); got += value.length;
      const p = got / total;
      if (p - last >= 0.01) { last = p; onP(Math.min(0.99, p)); }
    }
    return new Blob(parts as BlobPart[], { type });
  } catch (e) {
    if ((e as Error).name === 'TimeoutError') throw e;
    const r = await httpBin(url, 300000);
    if (r.status >= 300 || !r.b64) throw new Error('Download falhou (' + r.status + ')');
    return b64ToBlob(r.b64, r.type || fallbackType);
  }
}
/** save an Audius track for offline play (audio + cover) */
export async function download(t: Track): Promise<void> {
  if (t.local || ls.offline[t.id] || ls.dl[t.id] !== undefined) return;
  lset({ dl: { ...ls.dl, [t.id]: 0 } });
  try {
    const audio = await fetchBlob(streamUrl(await host(), t.id), (p) => lset({ dl: { ...ls.dl, [t.id]: p } }), 'audio/mpeg');
    if (audio.size < 50_000) throw new Error('Arquivo incompleto');
    const art = t.artBig || t.art ? await fetchBlob((t.artBig || t.art)!, undefined, 'image/jpeg').catch(() => null) : null;
    keep([t]);
    await saveOffline({ id: t.id, kind: 'download', track: { ...t }, size: audio.size, at: Date.now(), art: !!art, type: audio.type || 'audio/mpeg' }, audio, art);
  } finally {
    const { [t.id]: _d, ...rest } = ls.dl; void _d;
    lset({ dl: rest });
  }
}
const AUDIO_EXT = /\.(mp3|m4a|aac|ogg|oga|opus|flac|wav|webm|weba)$/i;
function probeDuration(f: Blob): Promise<number> {
  return new Promise((res) => {
    const a = new Audio(); const u = URL.createObjectURL(f);
    const done = (d: number) => { clearTimeout(to); URL.revokeObjectURL(u); a.removeAttribute('src'); res(Number.isFinite(d) ? d : 0); };
    const to = setTimeout(() => done(0), 8000);
    a.preload = 'metadata';
    a.onloadedmetadata = () => done(a.duration);
    a.onerror = () => done(0);
    a.src = u;
  });
}
const hashStr = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
/** "Importar do celular": files land in IndexedDB with their ID3 tags and cover; they join search, mixes and taste */
export async function importFiles(files: Iterable<File>, onEach?: (done: number) => void): Promise<{ added: number; failed: number }> {
  let added = 0, failed = 0, n = 0;
  for (const f of files) {
    try {
      if (!f.type.startsWith('audio/') && !AUDIO_EXT.test(f.name)) { failed++; continue; }
      const head = new Uint8Array(await f.slice(0, 10).arrayBuffer());
      const tagLen = id3Size(head);
      const tags: Tags = tagLen ? parseID3(new Uint8Array(await f.slice(0, Math.min(tagLen, 16 << 20)).arrayBuffer())) : {};
      if (!tagLen && /\.(m4a|flac|ogg|opus|mp4|wav)$/i.test(f.name)) {
        try {
          const {parseBlob} = await import('music-metadata');
          const {common} = await parseBlob(f,{skipPostHeaders:true});
          const pic = common.picture?.[0];
          tags.artist=common.artist; tags.title=common.title; tags.genre=common.genres?.[0];
          if(pic && pic.data.length < 8*1024*1024 && /^image\/(png|jpeg|webp)$/i.test(pic.format))
            tags.pic={mime:pic.format,data:pic.data};
        } catch { /* use filename for damaged tags */ }
      }
      const fn = fromFilename(f.name);
      const title = tags.title || fn.title;
      const artist = tags.artist || fn.artist || 'Do celular';
      const id = 'local:' + hashStr(`${f.name}|${f.size}|${f.lastModified}`);
      const duration = await probeDuration(f);
      const art = tags.pic?.data.length ? new Blob([tags.pic.data as BlobPart], { type: tags.pic.mime }) : null;
      const track: Track = { id, title, artist, artistId: 'local:' + fold(artist), duration, genre: tags.genre, local: true };
      await saveOffline({ id, kind: 'local', track, size: f.size, at: Date.now(), art: !!art, type: f.type || 'audio/mpeg' }, f, art);
      added++;
    } catch { failed++; }
    onEach?.(++n);
  }
  return { added, failed };
}

/* ───────── catalog ───────── */
export const searchOffline = (q: string) => {
  const w = fold(q.trim()).split(/\s+/).filter(Boolean);
  if (!w.length) return [];
  return offlineTracks().filter((t) => { const hay = fold(`${t.title} ${t.artist} ${t.genre ?? ''}`); return w.every((x) => hay.includes(x)); });
};
export async function search(q: string): Promise<{ tracks: Track[]; artists: { id: string; name: string; art?: string; followers: number }[]; local: Track[] }> {
  const term = q.trim();
  if (!term) return { tracks: [], artists: [], local: [] };
  if (!preferences().privateSearch) write(K.q, [term, ...read<string[]>(K.q, []).filter((x) => x.toLowerCase() !== term.toLowerCase())].slice(0, 12));
  const local = searchOffline(term);
  if (!ls.online) return { tracks: [], artists: [], local };
  const [audiusResult, artistResult, soundCloudResult] = await Promise.allSettled([
    api('/tracks/search?query=' + encodeURIComponent(term)),
    api('/users/search?query=' + encodeURIComponent(term)),
    soundCloudJson('https://api-v2.soundcloud.com/search/tracks?q=' + encodeURIComponent(term) + '&client_id=' + SOUNDCLOUD_CLIENT_ID + '&limit=12&offset=0'),
  ]);
  const audius = audiusResult.status === 'fulfilled' ? streamable(audiusResult.value ?? []).map((t: any) => ({ ...toTrack(t), provider: 'audius' as const })) : []; // eslint-disable-line @typescript-eslint/no-explicit-any
  const sc = soundCloudResult.status === 'fulfilled' ? ((soundCloudResult.value?.collection ?? []) as any[]).filter((t) => t?.id && t?.title && t?.policy !== 'BLOCK' && t?.streamable !== false).map((t) => ({
    id: 'sc:' + String(t.id), title: String(t.title), artist: t.publisher_metadata?.artist || t.user?.username || 'SoundCloud',
    artistId: 'soundcloud:' + String(t.user?.id ?? t.id), duration: Math.max(0, Math.round((t.duration ?? 0) / 1000)),
    art: t.artwork_url?.replace('-large', '-t500x500') || t.user?.avatar_url || undefined,
    artBig: t.artwork_url?.replace('-large', '-t500x500') || undefined, provider: 'soundcloud' as const,
  })) : [];
  const u = artistResult.status === 'fulfilled' ? artistResult.value : [];
  return {
    tracks: keep([...audius, ...sc].sort((x, y) => Number(fold(x.title + ' ' + x.artist).includes(fold(term))) - Number(fold(y.title + ' ' + y.artist).includes(fold(term)))).reverse()),
    artists: (u ?? []).slice(0, 8).map((a: any) => ({ id: a.id, name: a.name, art: a.profile_picture?.['480x480'] ?? a.profile_picture?.['150x150'], followers: a.follower_count ?? 0 })), // eslint-disable-line @typescript-eslint/no-explicit-any
    local,
  };
}
export const recentQueries = () => read<string[]>(K.q, []);
export const trending = async (genre?: string) => keep(streamable(await api('/tracks/trending' + (genre ? '?genre=' + encodeURIComponent(genre) : ''))).map(toTrack));
export const artistTracks = async (id: string) => (id.startsWith('local:') ? offlineTracks().filter((t) => t.artistId === id) : keep(streamable(await api(`/users/${id}/tracks?sort=plays&limit=30`)).map(toTrack)));
export const GENRES = ['Electronic', 'Hip-Hop/Rap', 'Alternative', 'Rock', 'Pop', 'R&B/Soul', 'Lo-Fi', 'House', 'Techno', 'Ambient', 'Metal', 'Latin', 'Jazz', 'Dubstep', 'Drum & Bass', 'Trap'];

/* ───────── taste ───────── */
export const history = () => read<Play[]>(K.hist, []);
export const likes = () => ls.likes;
export const known = (id: string): Track | undefined => (ls.offline[id] ? offTrack(ls.offline[id]) : trackIndex()[id]);
export function toggleLike(t: Track) {
  const l = ls.likes;
  keep([t]);
  const next = l.includes(t.id) ? l.filter((x) => x !== t.id) : [t.id, ...l];
  write(K.likes, next);
  lset({ likes: next });
  emit();
}
/** weights per artist, genre and mood: a finished play counts 1, a like 3, a skip in the first 30s −1 */
export function taste() {
  const m = trackIndex();
  const get = (id: string) => (ls.offline[id] ? ls.offline[id].track : m[id]);
  const w = { artist: new Map<string, number>(), genre: new Map<string, number>(), mood: new Map<string, number>() };
  const add = (t: Track | undefined, v: number) => {
    if (!t) return;
    w.artist.set(t.artistId, (w.artist.get(t.artistId) ?? 0) + v);
    if (t.genre) w.genre.set(t.genre, (w.genre.get(t.genre) ?? 0) + v);
    if (t.mood) w.mood.set(t.mood, (w.mood.get(t.mood) ?? 0) + v);
  };
  const now = Date.now();
  for (const p of history()) {
    const t = get(p.id);
    if (!t) continue;
    const decay = Math.exp(-(now - p.at) / (21 * 86400e3)); // three weeks half-ish life
    add(t, (p.listened < 30 && p.listened < t.duration * 0.5 ? -1 : 1) * decay);
  }
  for (const id of ls.likes) add(get(id), 3);
  const top = (mp: Map<string, number>, n: number) => [...mp].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, n);
  return { w, topGenres: top(w.genre, 4).map(([g]) => g), topArtists: top(w.artist, 6).map(([a]) => a).filter((a) => !a.startsWith('local:')), topMoods: top(w.mood, 3).map(([x]) => x) };
}
function score(t: Track, tw: ReturnType<typeof taste>, recent: Set<string>) {
  const { w } = tw;
  return (w.artist.get(t.artistId) ?? 0) * 1.4 + (t.genre ? w.genre.get(t.genre) ?? 0 : 0) + (t.mood ? (w.mood.get(t.mood) ?? 0) * 0.6 : 0)
    + Math.log10((t.plays ?? 0) + 10) * 0.35 - (recent.has(t.id) ? 6 : 0);
}
/** at most `per` tracks per artist, best first */
const diversify = (l: Track[], per = 2, n = 40) => { const c = new Map<string, number>(); const out: Track[] = []; for (const t of l) { const k = c.get(t.artistId) ?? 0; if (k < per) { out.push(t); c.set(t.artistId, k + 1); } if (out.length >= n) break; } return out; };
const uniq = (l: Track[]) => [...new Map(l.map((t) => [t.id, t])).values()];

/** tracks that match a seed (or your taste when no seed): same artist, its genre and mood, ranked by taste — your own files included */
export async function similar(seed?: Track, n = 30): Promise<Track[]> {
  const tw = taste();
  const recent = new Set(history().slice(0, 40).map((p) => p.id));
  const mine = offlineTracks();
  const boost = (t: Track) => score(t, tw, recent) + (seed && t.genre && t.genre === seed.genre ? 1.2 : 0) + (seed && t.mood && t.mood === seed.mood ? 0.8 : 0) + (seed && t.artistId === seed.artistId ? 0.6 : 0);
  if (!ls.online) return diversify(mine.filter((t) => t.id !== seed?.id).sort((a, b) => boost(b) - boost(a)), 3, n);
  const genres = seed?.genre ? [seed.genre] : tw.topGenres.length ? tw.topGenres : ['Electronic', 'Hip-Hop/Rap'];
  const jobs: Promise<Track[]>[] = genres.slice(0, 3).map((g) => trending(g).catch(() => []));
  if (seed && !seed.local) jobs.push(artistTracks(seed.artistId).catch(() => []));
  for (const a of tw.topArtists.slice(0, 3)) jobs.push(artistTracks(a).catch(() => []));
  if (seed?.mood) jobs.push(api('/tracks/search?query=' + encodeURIComponent(seed.mood)).then((l) => streamable(l ?? []).map(toTrack)).catch(() => []));
  // your own files that fit: same artist or genre as the seed, or liked enough by your taste
  const fits = mine.filter((t) => (seed ? t.artistId === seed.artistId || (!!t.genre && t.genre === seed.genre) : score(t, tw, recent) > 1));
  const pool = uniq([...(await Promise.all(jobs)).flat(), ...fits]).filter((t) => t.id !== seed?.id);
  return diversify(pool.sort((a, b) => boost(b) - boost(a)), 2, n);
}

/** one mix a day from your taste, stable for the day, shuffled by a date seed */
export async function dailyMix(force = false): Promise<{ day: string; tracks: Track[] }> {
  const day = new Date().toISOString().slice(0, 10);
  const c = read<{ day: string; tracks: Track[] } | null>(K.mix, null);
  if (!force && c?.day === day && c.tracks.length) return { day, tracks: c.tracks.map((t) => known(t.id) ?? t).filter((t) => !t.local || ls.offline[t.id]) };
  const base = await similar(undefined, 50);
  let seed = [...day].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  // keep the best 10 near the top, shuffle the rest for discovery
  const tracks = [...base.slice(0, 10).sort(() => rnd() - 0.5), ...base.slice(10).sort(() => rnd() - 0.5)].slice(0, 30);
  const mix = { day, tracks: keep(tracks) };
  write(K.mix, { day, tracks: tracks.map((t) => (t.local ? { ...t, art: undefined, artBig: undefined } : t)) });
  return mix;
}

/* ───────── playlists ───────── */
const savePl = (playlists: Playlist[]) => { write(K.pl, playlists); lset({ playlists }); };
export function createPlaylist(name: string, first?: Track): Playlist {
  const p: Playlist = { id: 'pl' + Date.now().toString(36), name: name.trim() || 'Nova playlist', ids: first ? [first.id] : [], at: Date.now() };
  if (first) keep([first]);
  savePl([p, ...ls.playlists]);
  return p;
}
export const renamePlaylist = (id: string, name: string) => savePl(ls.playlists.map((p) => (p.id === id ? { ...p, name: name.trim() || p.name } : p)));
export const deletePlaylist = (id: string) => savePl(ls.playlists.filter((p) => p.id !== id));
export function addToPlaylist(id: string, t: Track) { keep([t]); savePl(ls.playlists.map((p) => (p.id === id && !p.ids.includes(t.id) ? { ...p, ids: [...p.ids, t.id], at: Date.now() } : p))); }
export const removeFromPlaylist = (id: string, tid: string) => savePl(ls.playlists.map((p) => (p.id === id ? { ...p, ids: p.ids.filter((x) => x !== tid) } : p)));
export const reorderPlaylist = (id: string, ids: string[]) => savePl(ls.playlists.map((p) => (p.id === id ? { ...p, ids } : p)));
export const playlistTracks = (p: Playlist) => p.ids.map(known).filter(Boolean) as Track[];

/* ───────── crossfade math (pure, tested) ───────── */
/**
 * When the outgoing track starts to dissolve and over how much of its own time. `len` is wall-clock
 * seconds; at speed `rate` that is len×rate seconds of the track. A track too short for the fade gets
 * at most a third of itself.
 */
export function crossfadePlan(dur: number, len: number, rate = 1): { start: number; span: number } | null {
  if (!(len > 0) || !Number.isFinite(dur) || dur <= 0) return null;
  const span = Math.min(len * rate, dur / 3);
  if (span < 0.5) return null;
  return { start: dur - span, span };
}
/** equal-power curve: loudness stays level through the middle of the fade */
export const fadeGains = (p: number) => { const x = clamp(p); return { out: Math.cos((x * Math.PI) / 2), in: Math.sin((x * Math.PI) / 2) }; };
export const fadeProgress = (t: number, plan: { start: number; span: number }) => clamp((t - plan.start) / plan.span);

/* ───────── effects (Web Audio) ───────── */
interface Chain { input: GainNode; eq: BiquadFilterNode[]; bass: BiquadFilterNode; comp: DynamicsCompressorNode; dry: GainNode; wet: GainNode; conv: ConvolverNode; out: GainNode; an: AnalyserNode }
let ctx: AudioContext | null = null;
let chain: Chain | null = null;
const dbLin = (db: number) => 10 ** (db / 20);
/** a stereo room: decaying noise with a little pre-delay, different on each side so it is wide */
function impulse(c: AudioContext, secs = 2.6, decay = 3.2) {
  const rate = c.sampleRate, n = Math.floor(rate * secs), pre = Math.floor(rate * 0.018);
  const buf = c.createBuffer(2, n, rate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = pre; i < n; i++) {
      const x = (Math.random() * 2 - 1) * (1 - (i - pre) / (n - pre)) ** decay;
      lp += (x - lp) * (0.25 + 0.6 * (1 - i / n)); // darker as it dies away, like a real room
      d[i] = lp;
    }
  }
  return buf;
}
function graph(): Chain | null {
  if (chain) return chain;
  const AC = (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
  if (!AC) return null;
  try {
    ctx = new AC({ latencyHint: 'playback' });
    const c = ctx;
    const input = c.createGain();
    const eq = EQ_FREQS.map((f, i) => { const b = c.createBiquadFilter(); b.type = i === 0 ? 'lowshelf' : i === EQ_FREQS.length - 1 ? 'highshelf' : 'peaking'; b.frequency.value = f; b.Q.value = 1.1; b.gain.value = 0; return b; });
    const bass = c.createBiquadFilter(); bass.type = 'lowshelf'; bass.frequency.value = 95;
    const comp = c.createDynamicsCompressor();
    const dry = c.createGain(), wet = c.createGain(), out = c.createGain();
    const conv = c.createConvolver(); conv.buffer = impulse(c);
    const an = c.createAnalyser(); an.fftSize = 2048;
    let node: AudioNode = input;
    for (const b of eq) { node.connect(b); node = b; }
    node.connect(bass); bass.connect(comp);
    comp.connect(dry); dry.connect(out);
    comp.connect(conv); conv.connect(wet); wet.connect(out);
    out.connect(an); an.connect(c.destination);
    chain = { input, eq, bass, comp, dry, wet, conv, out, an };
    // a context that stops while music plays (another app took audio, the OS paused it) is resumed; if it
    // will not run, the playing deck moves to a plain element instead of going silent
    c.addEventListener('statechange', () => {
      if (c.state === 'running' || !ps.playing) return;
      void c.resume().catch(() => {});
      setTimeout(() => { const d = decks[cur]; if (c.state !== 'running' && ps.playing && d?.node) rescue(d); }, 1500);
    });
    applyFx();
    return chain;
  } catch { ctx = null; chain = null; return null; }
}
function applyFx() {
  const f = ls.fx;
  for (const d of decks) { d.el.defaultPlaybackRate = f.speed; d.el.playbackRate = f.speed; d.el.preservesPitch = f.keepPitch; }
  if (!chain || !ctx) return;
  const on = f.on, now = ctx.currentTime, k = 0.04;
  const gains = on ? f.eq : f.eq.map(() => 0);
  chain.eq.forEach((b, i) => b.gain.setTargetAtTime(gains[i] ?? 0, now, k));
  chain.bass.gain.setTargetAtTime(on ? f.bass : 0, now, k);
  // headroom: lower the input by most of the boost so loud masters do not clip
  const peak = Math.max(0, ...gains) + (on ? f.bass * 0.8 : 0);
  chain.input.gain.setTargetAtTime(dbLin(-peak * 0.7), now, k);
  const norm = on && f.norm;
  chain.comp.threshold.setTargetAtTime(norm ? -26 : 0, now, k);
  chain.comp.ratio.setTargetAtTime(norm ? 4 : 1, now, k);
  chain.comp.knee.setTargetAtTime(norm ? 24 : 0, now, k);
  chain.comp.attack.setTargetAtTime(0.004, now, k);
  chain.comp.release.setTargetAtTime(0.25, now, k);
  const room = on ? f.room : 0;
  chain.wet.gain.setTargetAtTime(room * 0.9, now, k);
  chain.dry.gain.setTargetAtTime(1 - room * 0.35, now, k);
}
export function setFx(p: Partial<Fx>) {
  const fx = { ...ls.fx, ...p };
  write(K.fx, fx);
  lset({ fx });
  // the graph is built on the first switch-on (a tap, so the AudioContext may start)
  if (fx.on && (p.on || p.eq || p.bass !== undefined || p.room !== undefined || p.norm !== undefined)) enableGraph();
  applyFx();
}
export const setPreset = (id: string) => { const p = EQ_PRESETS.find((x) => x.id === id); if (p) setFx({ eq: [...p.gains], preset: id, on: true }); };
export const setBand = (i: number, db: number) => { const eq = [...ls.fx.eq]; eq[i] = db; setFx({ eq, preset: 'custom', on: true }); };
/** effects are only heard when the context runs; a wired element on a stopped context would be silent */
const fxLive = () => !!ctx && ctx.state === 'running';
function enableGraph() {
  if (!graph() || !ctx) return;
  const c = ctx;
  void c.resume().then(() => { for (const d of decks) wire(d); applyFx(); }).catch(() => {});
}

/* ───────── player ───────── */
const prefKey = 'misanthropy.music.options';
const defaults = { compact:false, privateSearch:false, libraryFirst:false, localOnly:false, autoplay:true, largeLyrics:false };
export function preferences() { return {...defaults, ...read<Partial<typeof defaults>>(prefKey,{})}; }
export function changePreference(key: keyof typeof defaults, value:boolean) {
  write(prefKey, {...preferences(),[key]:value});
  if (key === 'autoplay') set({autoplay:value});
}
export function forgetSearch(term?:string) {
  write(K.q,term ? recentQueries().filter(q=>q!==term) : []);
}
export function clearHistory() { write(K.hist, []); }
interface PState { autoplay:boolean; sleep:number; queue: Track[]; index: number; playing: boolean; loading: boolean; time: number; dur: number; shuffle: boolean; repeat: 'off' | 'all' | 'one'; error?: string; v: number }
let ps: PState = { autoplay:preferences().autoplay, sleep:0, queue: [], index: -1, playing: false, loading: false, time: 0, dur: 0, shuffle: false, repeat: 'off', v: 0 };
const subs = new Set<() => void>();
function emit() { ps = { ...ps, v: ps.v + 1 }; subs.forEach((f) => f()); }
const set = (p: Partial<PState>) => { ps = { ...ps, ...p }; emit(); };
export const usePlayer = <T,>(sel: (s: PState) => T) => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => sel(ps), () => sel(ps));
export const current = () => ps.queue[ps.index];
export const playerState = () => ps;
/** the playhead, read straight from the element: for rAF loops (lyrics, scrubber), never React state */
export const position = () => decks[cur]?.el.currentTime ?? 0;
export const duration = () => { const d = decks[cur]?.el.duration; return Number.isFinite(d) && d! > 0 ? d! : current()?.duration ?? 0; };
const timeSubs = new Set<(t: number) => void>();
/** ~4 Hz playhead ticks (timeupdate) for cheap UI like the mini player's bar */
export const onTime = (f: (t: number) => void) => { timeSubs.add(f); return () => { timeSubs.delete(f); }; };

interface Deck { el: HTMLAudioElement; node: MediaElementAudioSourceNode | null; gain: GainNode | null; obj: string | null; id: string | null; plain: boolean }
const decks: Deck[] = [];
let cur = 0;
let fade: { from: Deck; to: Deck; plan?: { start: number; span: number }; t0: number; len: number; timer: ReturnType<typeof setInterval> } | null = null;
let prepared: { ready: boolean; deck: Deck; index: number; id: string } | null = null;
let token = 0;
let attempt = 0;
let failures = 0;
let startedAt = 0;
let listened = 0;
let lastTick = 0;
let watchdog: ReturnType<typeof setInterval> | null = null;

function mkEl(cors: boolean) {
  const a = new Audio();
  a.preload = 'auto';
  if (cors) a.crossOrigin = 'anonymous';
  a.defaultPlaybackRate = ls.fx.speed; a.playbackRate = ls.fx.speed; a.preservesPitch = ls.fx.keepPitch;
  bind(a);
  return a;
}
function deck(i: number): Deck {
  while (decks.length <= i) decks.push({ el: mkEl(true), node: null, gain: null, obj: null, id: null, plain: false });
  return decks[i];
}
/** route a deck through the effects; only CORS-clean elements, only on a running context */
function wire(d: Deck) {
  if (d.node || d.plain || !chain || !ctx || !fxLive()) return;
  try {
    d.node = ctx.createMediaElementSource(d.el);
    d.gain = ctx.createGain();
    d.gain.gain.value = d.el.volume; d.el.volume = 1;
    d.node.connect(d.gain); d.gain.connect(chain.input);
  } catch { d.node = null; d.gain = null; }
}
/** swap a deck's element for a fresh one: `plain` = no CORS and never wired (for servers without CORS headers) */
function freshEl(d: Deck, plain: boolean) {
  const old = d.el;
  old.pause(); old.removeAttribute('src'); try { old.load(); } catch { /* detached */ }
  try { d.node?.disconnect(); d.gain?.disconnect(); } catch { /* already */ }
  d.node = null; d.gain = null;
  d.el = mkEl(!plain);
  d.plain = plain;
}
function vol(d: Deck, v: number) {
  v = clamp(v);
  if (d.gain && ctx) { d.gain.gain.setTargetAtTime(v, ctx.currentTime, 0.06); d.el.volume = 1; } else d.el.volume = v;
}
const deckOf = (a: HTMLAudioElement) => decks.find((d) => d.el === a);

function bind(a: HTMLAudioElement) {
  const active = () => decks[cur]?.el === a;
  a.addEventListener('playing', () => {
    if (!active()) return;
    failures = 0;
    set({ playing: true, loading: false, error: undefined }); sync();
    if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => {});
    startWatchdog();
  });
  a.addEventListener('play', () => { if (active() && ctx && ctx.state !== 'running') void ctx.resume().catch(() => {}); });
  a.addEventListener('pause', () => { if (active() && !a.ended) { set({ playing: false }); sync(); } });
  a.addEventListener('waiting', () => { if (active()) set({ loading: true }); });
  a.addEventListener('loadedmetadata', () => { if (active()) set({ dur: a.duration || current()?.duration || 0 }); });
  a.addEventListener('timeupdate', () => {
    if (fade && (fade.from.el === a || fade.to.el === a)) stepFade();
    if (!active()) return;
    const t = a.currentTime;
    if (t > lastTick && t - lastTick < 2) listened += t - lastTick;
    lastTick = t;
    ps.time = t; // read by position(); no re-render per tick
    timeSubs.forEach((f) => f(t));
    nearEnd(a);
  });
  a.addEventListener('ended', () => {
    const d = deckOf(a);
    if (fade && d === fade.from) { endFade(); return; }
    if (!active()) return;
    if (ps.sleep === -1) { setSleep(0); pause(); set({playing:false}); return; }
    if (ps.repeat === 'one') { logPlay(); a.currentTime = 0; void a.play(); return; }
    void next(true);
  });
  a.addEventListener('error', () => {
    const d = deckOf(a);
    if (prepared && prepared.deck === d) { prepared = null; return; } // a preload failed: the real load will retry
    if (!active() || !a.getAttribute('src')) return;
    void recover();
  });
}

/** a stream failed: once more on another node without CORS (some nodes send no CORS headers), then skip */
async function recover() {
  const t = current(), d = decks[cur];
  if (!t || !d) return;
  const my = token;
  if (t.provider !== 'soundcloud' && attempt === 0 && !ls.offline[t.id] && ls.online) {
    attempt = 1;
    const at = d.el.currentTime;
    const h = rotateHost(await host());
    if (my !== token) return;
    freshEl(d, true);
    if (ls.fx.on) lset({ fxNote: 'Efeitos pausados nesta faixa: o servidor reserva não libera o áudio para processamento.' });
    d.el.src = streamUrl(h, t.id);
    if (at > 1) d.el.addEventListener('loadedmetadata', () => { d.el.currentTime = at; }, { once: true });
    vol(d, 1);
    void d.el.play().catch(() => {});
    return;
  }
  failures++;
  set({ loading: false, playing: false, error: ls.online ? 'Não deu para tocar esta faixa — pulando' : 'Sem conexão — esta faixa não está salva no aparelho' });
  if (failures >= 5) { set({ error: 'Várias faixas falharam seguidas. Confira a conexão.' }); failures = 0; return; }
  setTimeout(() => { if (my === token) void next(true); }, 1200);
}

/** Wired decks that output pure zeros are CORS-tainted (or on a stalled context): move them to a plain element so music never goes mute */
function startWatchdog() {
  if (watchdog) clearInterval(watchdog);
  const d = decks[cur];
  if (!d?.node || !chain) return;
  const buf = new Float32Array(chain.an.fftSize);
  let silent = 0, checks = 0;
  const t0 = d.el.currentTime;
  watchdog = setInterval(() => {
    if (decks[cur] !== d || !d.node || d.el.paused || fade || !chain) { if (++checks > 40) clearInterval(watchdog!); return; }
    chain.an.getFloatTimeDomainData(buf);
    let peak = 0;
    for (let i = 0; i < buf.length; i += 4) peak = Math.max(peak, Math.abs(buf[i]));
    silent = peak === 0 || !fxLive() ? silent + 1 : 0;
    if (silent >= 8 && d.el.currentTime - t0 > 3) { clearInterval(watchdog!); watchdog = null; rescue(d); return; }
    if (++checks > 24) { clearInterval(watchdog!); watchdog = null; }
  }, 500);
}
function rescue(d: Deck) {
  const src = d.el.currentSrc || d.el.src, at = d.el.currentTime, playing = !d.el.paused;
  freshEl(d, true);
  lset({ fxNote: 'Efeitos desligados nesta faixa: o navegador não liberou o áudio para processamento. A música continua normal.' });
  d.el.src = src;
  d.el.addEventListener('loadedmetadata', () => { d.el.currentTime = at; }, { once: true });
  if (playing) void d.el.play().catch(() => {});
}

function stepFade() {
  if (!fade) return;
  const p = fade.plan ? fadeProgress(fade.from.el.currentTime, fade.plan) : clamp((performance.now() - fade.t0) / 1000 / fade.len);
  const g = fadeGains(p);
  vol(fade.from, g.out);
  if (fade.plan) vol(fade.to, g.in);
  if (p >= 1 || fade.from.el.paused) endFade();
}
function endFade() {
  if (!fade) return;
  const f = fade; fade = null;
  clearInterval(f.timer);
  f.from.el.pause();
  vol(f.from, 1);
  vol(f.to, 1);
}
function startFade(from: Deck, to: Deck, len: number, auto: boolean) {
  endFade();
  const plan = auto ? crossfadePlan(from.el.duration, ls.fx.xfade, from.el.playbackRate || 1) ?? undefined : undefined;
  // timeupdate drives it in the background; the interval just smooths it while the screen is on
  fade = { from, to, plan, t0: performance.now(), len, timer: setInterval(stepFade, 80) };
  stepFade();
}

/** where the queue goes after the current track; shuffle picks once and remembers, so preloading agrees with playing */
let shuffleNext: number | null = null;
function peekNext(auto: boolean): number | null {
  if (!ps.queue.length) return null;
  if (ps.repeat === 'one' && auto) return ps.index;
  if (ps.shuffle) {
    if (shuffleNext === null || shuffleNext >= ps.queue.length || shuffleNext === ps.index) shuffleNext = ps.queue.length > 1 ? (ps.index + 1 + Math.floor(Math.random() * (ps.queue.length - 1))) % ps.queue.length : 0;
    return shuffleNext;
  }
  const i = ps.index + 1;
  if (i < ps.queue.length) return i;
  return ps.repeat === 'all' || !auto ? 0 : null;
}
/** offline: the first index from `i` on that can play without the network */
function playableFrom(i: number): number | null {
  if (ls.online) return i;
  for (let k = 0; k < ps.queue.length; k++) { const j = (i + k) % ps.queue.length; if (ls.offline[ps.queue[j].id]) return j; }
  return null;
}

async function srcFor(t: Track): Promise<{ url: string; obj: boolean }> {
  if (ls.offline[t.id]) {
    const b = await idb.get<Blob>('audio', t.id).catch(() => undefined);
    if (b) return { url: URL.createObjectURL(b), obj: true };
  }
  if (t.provider === 'soundcloud' && t.id.startsWith('sc:')) return { url: await soundCloudStream(t.id.slice(3)), obj: false };
  return { url: streamUrl(await host(), t.id), obj: false };
}
async function setSrc(d: Deck, t: Track, valid: () => boolean) {
  const s = await srcFor(t);
  if (!valid()) {
    if (s.obj) URL.revokeObjectURL(s.url);
    return;
  }
  if (d.obj) URL.revokeObjectURL(d.obj);
  // a deck that fell back to a plain element gets a CORS one again for the next track
  if (d.plain) freshEl(d, false);
  if (ls.fx.on) wire(d);
  d.obj = s.obj ? s.url : null;
  d.id = t.id;
  d.el.src = s.url;
}
/** load the next track on the idle deck a little before the end, so the switch is (almost) gapless */
function nearEnd(a: HTMLAudioElement) {
  if (ps.sleep === -1) return;
  const dur = a.duration;
  if (!Number.isFinite(dur) || dur <= 0 || fade) return;
  const left = (dur - a.currentTime) / (a.playbackRate || 1);
  const xf = ls.fx.xfade;
  if (left < xf + 25 && !prepared && ps.repeat !== 'one') {
    const i = peekNext(true);
    const t = i === null ? undefined : ps.queue[i];
    if (t && i !== null && (ls.online || ls.offline[t.id])) {
      const d = deck(1 - cur);
      const request = { deck: d, index: i, id: t.id, ready: false };
      prepared = request;
      void setSrc(d, t, () => prepared === request).then(() => {
        if (prepared !== request) return;
        request.ready = true;
        d.el.preload = 'auto';
        d.el.load();
      }).catch(() => { if (prepared === request) prepared = null; });
    }
  }
  if (xf > 0 && !a.paused && ps.repeat !== 'one') {
    const plan = crossfadePlan(dur, xf, a.playbackRate || 1);
    if (plan && a.currentTime >= plan.start) { const i = peekNext(true); if (i !== null) void go(i, 'auto'); }
  }
}

function sync() {
  const t = current();
  if (!t) return;
  const a = decks[cur]?.el;
  const remoteArt = t.local ? undefined : ls.offline[t.id]?.track.art ?? t.art;
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist, artwork: t.art ? [{ src: t.art, sizes: '480x480' }, ...(t.artBig && t.artBig !== t.art ? [{ src: t.artBig, sizes: '1000x1000' }] : [])] : [] });
    navigator.mediaSession.playbackState = ps.playing ? 'playing' : 'paused';
  }
  if (isNative) Playback.update({ title: t.title, artist: t.artist, art: remoteArt && /^https?:/.test(remoteArt) ? remoteArt : undefined, playing: !!a && !a.paused, position: a?.currentTime ?? 0, duration: t.duration }).catch(() => {});
}
function logPlay() {
  const t = current();
  if (!t || !startedAt || Date.now() - startedAt < 1500) return;
  write(K.hist, [{ id: t.id, at: Date.now(), listened: Math.round(listened) }, ...history()].slice(0, 600));
  listened = 0;
}

let handlers = false;
function setupHandlers() {
  if (handlers) return;
  handlers = true;
  if ('mediaSession' in navigator) {
    const ms = navigator.mediaSession;
    ms.setActionHandler('play', () => void resume());
    ms.setActionHandler('pause', () => pause());
    ms.setActionHandler('nexttrack', () => void next());
    ms.setActionHandler('previoustrack', () => void prev());
    ms.setActionHandler('seekto', (d) => { if (d.seekTime !== undefined) seek(d.seekTime); });
  }
  if (isNative) Playback.addListener('button', ({ action }) => {
    if (action === 'play') void resume(); else if (action === 'pause') pause(); else if (action === 'next') void next(); else if (action === 'prev') void prev();
    else if (action.startsWith('seek:')) seek(Number(action.slice(5)) / 1000);
  }).catch(() => {});
}

/**
 * Play queue index `i`. `how`: 'auto' = the track ran out (crossfade over the setting), 'skip' = you
 * changed track (a short dip), 'direct' = cut.
 */
async function go(i: number, how: 'auto' | 'skip' | 'direct' = 'skip') {
  setupHandlers();
  // effects left on last time: the graph starts on this tap (an AudioContext needs one)
  if (ls.fx.on && !chain) enableGraph();
  const j = playableFrom(i);
  if (j === null) { set({ error: 'Sem conexão — nenhuma faixa da fila está salva no aparelho', loading: false }); return; }
  const t = ps.queue[j];
  if (!t) return;
  const my = ++token;
  logPlay();
  keep([t]);
  attempt = 0;
  shuffleNext = null;
  if (ls.fxNote) lset({ fxNote: '' });
  const old = decks[cur];
  const oldPlaying = !!old && !old.el.paused && !!old.el.getAttribute('src');
  const usePrepared = prepared?.ready && prepared.index === j && prepared.id === t.id ? prepared.deck : null;
  prepared = null;
  endFade();
  const d = usePrepared ?? deck(old && oldPlaying ? 1 - cur : cur);
  if (d !== old && old && !oldPlaying) { old.el.pause(); }
  cur = decks.indexOf(d);
  set({ index: j, loading: true, time: 0, dur: t.duration, error: undefined });
  ps.time = 0; startedAt = Date.now(); listened = 0; lastTick = 0;
  if (!usePrepared) {
    try { await setSrc(d, t, () => my === token); } catch { if (my === token) void recover(); return; }
    if (my !== token) return;
  } else if (ls.fx.on) wire(d);
  d.el.playbackRate = ls.fx.speed; d.el.preservesPitch = ls.fx.keepPitch;
  if (old && old !== d && oldPlaying) {
    const len = how === 'auto' ? ls.fx.xfade : how === 'skip' && ls.fx.xfade > 0 ? 0.45 : 0;
    if (len > 0) { vol(d, how === 'auto' ? 0 : 1); startFade(old, d, len, how === 'auto'); } else { old.el.pause(); vol(d, 1); }
  } else vol(d, 1);
  sync();
  if (ctx && ls.fx.on && ctx.state !== 'running') void ctx.resume().catch(() => {});
  try { await d.el.play(); } catch (e) { if (my === token && (e as Error).name !== 'AbortError') set({ loading: false, playing: false }); }
  // queue running out: top it up with what matches the last track
  const queue = ps.queue;
  if (my === token && ps.autoplay && j >= queue.length - 2 && ls.online) {
    void similar(t, 15).then(more => {
      if (my !== token || queue !== ps.queue || !ps.autoplay) return;
      set({ queue: dedupe([...queue, ...more]) });
    }).catch(() => {});
  }
}

const dedupe = (l: Track[]) => uniq(l);
export function playList(list: Track[], start = 0) {
  if (!list.length) return;
  const q = dedupe(list);
  const id = list[start]?.id;
  prepared = null;
  logPlay(); startedAt = 0;
  set({ queue: q });
  void go(Math.max(0, q.findIndex((x) => x.id === id)), 'skip');
}
/** insert right after the current track (moving it if it was already queued) */
export const playNext = (t: Track) => {
  const curId = current()?.id;
  const q = ps.queue.filter((x) => x.id !== t.id || x.id === curId);
  const at = Math.max(0, q.findIndex((x) => x.id === curId)) + 1;
  if (t.id !== curId) q.splice(q.length ? at : 0, 0, t);
  prepared = null;
  set({ queue: q, index: q.findIndex((x) => x.id === curId) });
  if (ps.index < 0) void go(0);
};
export const addToQueue = (t: Track) => { if (ps.queue.some((x) => x.id === t.id)) return; set({ queue: [...ps.queue, t] }); if (ps.index < 0) void go(0); };
/** reorder what comes after the current track (ids as shown in "A seguir") */
export function reorderUpcoming(ids: string[]) {
  const head = ps.queue.slice(0, ps.index + 1);
  const map = new Map(ps.queue.map((t) => [t.id, t]));
  const rest = ids.map((id) => map.get(id)).filter(Boolean) as Track[];
  const tail = ps.queue.slice(ps.index + 1).filter((t) => !ids.includes(t.id));
  prepared = null;
  set({ queue: [...head, ...rest, ...tail] });
}
export function removeFromQueue(id: string) {
  const i = ps.queue.findIndex((t) => t.id === id);
  if (i < 0 || i === ps.index) return;
  prepared = null;
  const q = ps.queue.filter((t) => t.id !== id);
  set({ queue: q, index: i < ps.index ? ps.index - 1 : ps.index });
}
export async function resume() {
  const d = decks[cur];
  if (!d?.el.getAttribute('src') || d.id !== current()?.id) { if (ps.index >= 0) return go(ps.index, 'direct'); return; }
  if (ctx && ctx.state !== 'running') await ctx.resume().catch(() => {});
  try { await d.el.play(); } catch { /* user gesture missing */ }
}
export function pause() {
  token++;
  endFade();
  for (const d of decks) d.el.pause();
  set({playing:false, loading:false});
  sync();
}
export const toggle = () => (ps.playing ? pause() : void resume());
export function seek(s: number) {
  const a = decks[cur]?.el;
  if (!a) return;
  if (fade) endFade();
  a.currentTime = Math.max(0, Math.min(s, a.duration || s));
  lastTick = a.currentTime; ps.time = a.currentTime;
  if (prepared && a.duration - a.currentTime > ls.fx.xfade + 30) prepared = null;
  timeSubs.forEach((f) => f(a.currentTime));
  sync();
}
export async function next(auto = false) {
  if (!ps.queue.length) return;
  const i = peekNext(auto);
  if (i === null) { pause(); return; }
  if (auto && i === ps.index) { seek(0); void resume(); return; }
  return go(i, auto ? 'auto' : 'skip');
}
export async function prev() { const a = decks[cur]?.el; if (a && a.currentTime > 4) return seek(0); return go(Math.max(0, ps.index - 1), 'skip'); }
export const setShuffle = (v: boolean) => { shuffleNext = null; prepared = null; set({ shuffle: v }); };
export const cycleRepeat = () => set({ repeat: ps.repeat === 'off' ? 'all' : ps.repeat === 'all' ? 'one' : 'off' });
export function stopAll() {
  setSleep(0);
  clearInterval(watchdog ?? undefined); watchdog = null;
  endFade(); prepared = null; token++;
  for (const d of decks) { d.el.pause(); d.el.removeAttribute('src'); if (d.obj) { URL.revokeObjectURL(d.obj); d.obj = null; } }
  set({ queue: [], index: -1, playing: false, loading: false, error: undefined });
  if ('mediaSession' in navigator) { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; }
  if (isNative) Playback.stop().catch(() => {});
}
export const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

let sleepTimer: ReturnType<typeof setTimeout> | undefined;
export function setSleep(minutes:number) {
  clearTimeout(sleepTimer);
  if (minutes > 0) sleepTimer = setTimeout(() => { pause(); set({sleep:0}); }, minutes*60000);
  set({sleep:minutes});
}
export function clearUpcoming() {
  prepared = null;
  shuffleNext = null;
  set({queue:ps.queue.slice(0,ps.index+1)});
}
export function mixUpcoming() {
  const tail = ps.queue.slice(ps.index+1);
  for(let i=tail.length-1;i>0;i--) {
    const j = Math.floor(Math.random()*(i+1));
    [tail[i],tail[j]] = [tail[j],tail[i]];
  }
  prepared = null;
  shuffleNext = null;
  set({queue:ps.queue.slice(0,ps.index+1).concat(tail), shuffle:false});
}
export function saveQueue(name:string) {
  if (!ps.queue.length || !name.trim()) return;
  keep(ps.queue);
  const playlist = createPlaylist(name);
  reorderPlaylist(playlist.id, ps.queue.map(t=>t.id));
}
export function bookmark(id:string, seconds?:number) {
  const key = 'misanthropy.music.mark.' + id;
  if (seconds !== undefined) write(key,seconds);
  return read<number | null>(key,null);
}
