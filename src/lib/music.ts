import { registerPlugin } from '@capacitor/core';
import { useSyncExternalStore } from 'react';
import { http, isNative } from './native';

/**
 * Music on Audius (free, legal, full-length tracks with real artwork, no key). Playback is one <audio>
 * element; on Android a media foreground service keeps it alive with the screen off and puts the
 * controls on the lock screen. Taste is learned from what you finish, skip and like.
 */
export interface Track { id: string; title: string; artist: string; artistId: string; art?: string; artBig?: string; duration: number; genre?: string; mood?: string; plays?: number }
interface Play { id: string; at: number; listened: number }

const APP = 'Misanthropy';
const K = { hist: 'misanthropy.music.hist', likes: 'misanthropy.music.likes', tracks: 'misanthropy.music.tracks', mix: 'misanthropy.music.mix', host: 'misanthropy.music.host', q: 'misanthropy.music.recentq' };
const read = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* quota: history is a nicety */ } };

const Playback = registerPlugin<{
  update(o: { title: string; artist: string; art?: string; playing: boolean; position: number; duration: number }): Promise<void>;
  stop(): Promise<void>;
  addListener(e: 'button', f: (d: { action: string }) => void): Promise<{ remove: () => void }>;
}>('Playback');

/* ───────── API ───────── */
let hostP: Promise<string> | null = null;
const FALLBACK = ['https://discoveryprovider.audius.co', 'https://discoveryprovider2.audius.co', 'https://discoveryprovider3.audius.co'];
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
async function api(path: string, retry = true): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const h = await host();
  try {
    const r = await http(`${h}/v1${path}${path.includes('?') ? '&' : '?'}app_name=${APP}`, { json: true, timeout: 12000 });
    if (r.status >= 300) throw new Error('Música: servidor respondeu ' + r.status);
    return (r.data as { data: unknown }).data;
  } catch (e) {
    if (!retry) throw e;
    // a node went down: pick another and try once more
    localStorage.removeItem(K.host); hostP = null;
    return api(path, false);
  }
}
const toTrack = (t: any): Track => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
  id: t.id, title: t.title, artist: t.user?.name ?? '', artistId: t.user?.id ?? '', duration: t.duration ?? 0, genre: t.genre || undefined, mood: t.mood || undefined, plays: t.play_count,
  art: t.artwork?.['480x480'] ?? t.artwork?.['150x150'], artBig: t.artwork?.['1000x1000'] ?? t.artwork?.['480x480'],
});
const keep = (list: Track[]) => { const m = read<Record<string, Track>>(K.tracks, {}); for (const t of list) m[t.id] = t; const ids = Object.keys(m); if (ids.length > 1500) for (const id of ids.slice(0, ids.length - 1500)) delete m[id]; write(K.tracks, m); return list; };
const streamable = (l: any[]) => l.filter((t) => t && t.is_streamable !== false && !t.is_delete); // eslint-disable-line @typescript-eslint/no-explicit-any

export async function search(q: string): Promise<{ tracks: Track[]; artists: { id: string; name: string; art?: string; followers: number }[] }> {
  const term = q.trim();
  if (!term) return { tracks: [], artists: [] };
  write(K.q, [term, ...read<string[]>(K.q, []).filter((x) => x.toLowerCase() !== term.toLowerCase())].slice(0, 12));
  const [t, u] = await Promise.all([api('/tracks/search?query=' + encodeURIComponent(term)), api('/users/search?query=' + encodeURIComponent(term)).catch(() => [])]);
  return {
    tracks: keep(streamable(t ?? []).map(toTrack)),
    artists: (u ?? []).slice(0, 8).map((a: any) => ({ id: a.id, name: a.name, art: a.profile_picture?.['480x480'] ?? a.profile_picture?.['150x150'], followers: a.follower_count ?? 0 })), // eslint-disable-line @typescript-eslint/no-explicit-any
  };
}
export const recentQueries = () => read<string[]>(K.q, []);
export const trending = async (genre?: string) => keep(streamable(await api('/tracks/trending' + (genre ? '?genre=' + encodeURIComponent(genre) : ''))).map(toTrack));
export const artistTracks = async (id: string) => keep(streamable(await api(`/users/${id}/tracks?sort=plays&limit=30`)).map(toTrack));
export const GENRES = ['Electronic', 'Hip-Hop/Rap', 'Alternative', 'Rock', 'Pop', 'R&B/Soul', 'Lo-Fi', 'House', 'Techno', 'Ambient', 'Metal', 'Latin', 'Jazz', 'Dubstep', 'Drum & Bass', 'Trap'];

/* ───────── taste ───────── */
export const history = () => read<Play[]>(K.hist, []);
export const likes = () => read<string[]>(K.likes, []);
export const known = (id: string) => read<Record<string, Track>>(K.tracks, {})[id];
export function toggleLike(t: Track) {
  const l = likes();
  keep([t]);
  write(K.likes, l.includes(t.id) ? l.filter((x) => x !== t.id) : [t.id, ...l]);
  emit();
}
/** weights per artist, genre and mood: a finished play counts 1, a like 3, a skip in the first 30s −1 */
export function taste() {
  const m = read<Record<string, Track>>(K.tracks, {});
  const w = { artist: new Map<string, number>(), genre: new Map<string, number>(), mood: new Map<string, number>() };
  const add = (t: Track | undefined, v: number) => {
    if (!t) return;
    w.artist.set(t.artistId, (w.artist.get(t.artistId) ?? 0) + v);
    if (t.genre) w.genre.set(t.genre, (w.genre.get(t.genre) ?? 0) + v);
    if (t.mood) w.mood.set(t.mood, (w.mood.get(t.mood) ?? 0) + v);
  };
  const now = Date.now();
  for (const p of history()) {
    const t = m[p.id];
    if (!t) continue;
    const decay = Math.exp(-(now - p.at) / (21 * 86400e3)); // three weeks half-ish life
    add(t, (p.listened < 30 && p.listened < t.duration * 0.5 ? -1 : 1) * decay);
  }
  for (const id of likes()) add(m[id], 3);
  const top = (mp: Map<string, number>, n: number) => [...mp].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, n);
  return { w, topGenres: top(w.genre, 4).map(([g]) => g), topArtists: top(w.artist, 6).map(([a]) => a), topMoods: top(w.mood, 3).map(([x]) => x) };
}
function score(t: Track, tw: ReturnType<typeof taste>, recent: Set<string>) {
  const { w } = tw;
  return (w.artist.get(t.artistId) ?? 0) * 1.4 + (t.genre ? w.genre.get(t.genre) ?? 0 : 0) + (t.mood ? (w.mood.get(t.mood) ?? 0) * 0.6 : 0)
    + Math.log10((t.plays ?? 0) + 10) * 0.35 - (recent.has(t.id) ? 6 : 0);
}
/** at most `per` tracks per artist, best first */
const diversify = (l: Track[], per = 2, n = 40) => { const c = new Map<string, number>(); const out: Track[] = []; for (const t of l) { const k = c.get(t.artistId) ?? 0; if (k < per) { out.push(t); c.set(t.artistId, k + 1); } if (out.length >= n) break; } return out; };
const uniq = (l: Track[]) => [...new Map(l.map((t) => [t.id, t])).values()];

/** tracks that match a seed (or your taste when no seed): same artist, its genre and mood, ranked by taste */
export async function similar(seed?: Track, n = 30): Promise<Track[]> {
  const tw = taste();
  const recent = new Set(history().slice(0, 40).map((p) => p.id));
  const genres = seed?.genre ? [seed.genre] : tw.topGenres.length ? tw.topGenres : ['Electronic', 'Hip-Hop/Rap'];
  const jobs: Promise<Track[]>[] = genres.slice(0, 3).map((g) => trending(g).catch(() => []));
  if (seed) jobs.push(artistTracks(seed.artistId).catch(() => []));
  for (const a of tw.topArtists.slice(0, 3)) jobs.push(artistTracks(a).catch(() => []));
  if (seed?.mood) jobs.push(api('/tracks/search?query=' + encodeURIComponent(seed.mood)).then((l) => streamable(l ?? []).map(toTrack)).catch(() => []));
  const pool = uniq((await Promise.all(jobs)).flat()).filter((t) => t.id !== seed?.id);
  const boost = (t: Track) => score(t, tw, recent) + (seed && t.genre === seed.genre ? 1.2 : 0) + (seed && t.mood === seed.mood ? 0.8 : 0) + (seed && t.artistId === seed.artistId ? 0.6 : 0);
  return diversify(pool.sort((a, b) => boost(b) - boost(a)), 2, n);
}

/** one mix a day from your taste, stable for the day, shuffled by a date seed */
export async function dailyMix(force = false): Promise<{ day: string; tracks: Track[] }> {
  const day = new Date().toISOString().slice(0, 10);
  const c = read<{ day: string; tracks: Track[] } | null>(K.mix, null);
  if (!force && c?.day === day && c.tracks.length) return c;
  const base = await similar(undefined, 50);
  let seed = [...day].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  // keep the best 10 near the top, shuffle the rest for discovery
  const tracks = [...base.slice(0, 10).sort(() => rnd() - 0.5), ...base.slice(10).sort(() => rnd() - 0.5)].slice(0, 30);
  const mix = { day, tracks: keep(tracks) };
  write(K.mix, mix);
  return mix;
}

/* ───────── player ───────── */
interface PState { queue: Track[]; index: number; playing: boolean; loading: boolean; time: number; dur: number; shuffle: boolean; repeat: 'off' | 'all' | 'one'; error?: string; v: number }
let ps: PState = { queue: [], index: -1, playing: false, loading: false, time: 0, dur: 0, shuffle: false, repeat: 'off', v: 0 };
const subs = new Set<() => void>();
function emit() { ps = { ...ps, v: ps.v + 1 }; subs.forEach((f) => f()); }
const set = (p: Partial<PState>) => { ps = { ...ps, ...p }; emit(); };
export const usePlayer = <T,>(sel: (s: PState) => T) => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => sel(ps), () => sel(ps));
export const current = () => ps.queue[ps.index];

let audio: HTMLAudioElement | null = null;
let startedAt = 0;
let listened = 0;
let lastTick = 0;
function el() {
  if (audio) return audio;
  audio = new Audio();
  audio.preload = 'auto';
  audio.addEventListener('playing', () => { set({ playing: true, loading: false, error: undefined }); sync(); });
  audio.addEventListener('pause', () => { set({ playing: false }); sync(); });
  audio.addEventListener('waiting', () => set({ loading: true }));
  audio.addEventListener('loadedmetadata', () => set({ dur: audio!.duration || current()?.duration || 0 }));
  audio.addEventListener('timeupdate', () => {
    const t = audio!.currentTime;
    if (t > lastTick && t - lastTick < 2) listened += t - lastTick;
    lastTick = t;
    // a quarter-second store tick is plenty for the scrubber and keeps React work low
    if (Math.abs(t - ps.time) >= 0.25) set({ time: t });
  });
  audio.addEventListener('ended', () => { logPlay(); if (ps.repeat === 'one') { audio!.currentTime = 0; void audio!.play(); } else void next(true); });
  audio.addEventListener('error', () => { set({ loading: false, playing: false, error: 'Não deu para tocar esta faixa' }); setTimeout(() => void next(true), 1200); });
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
  return audio;
}
function sync() {
  const t = current();
  if (!t) return;
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist, artwork: t.art ? [{ src: t.art, sizes: '480x480' }, ...(t.artBig ? [{ src: t.artBig, sizes: '1000x1000' }] : [])] : [] });
    navigator.mediaSession.playbackState = ps.playing ? 'playing' : 'paused';
  }
  if (isNative) Playback.update({ title: t.title, artist: t.artist, art: t.art, playing: !!audio && !audio.paused, position: audio?.currentTime ?? 0, duration: t.duration }).catch(() => {});
}
function logPlay() {
  const t = current();
  if (!t || Date.now() - startedAt < 1500) return;
  write(K.hist, [{ id: t.id, at: Date.now(), listened: Math.round(listened) }, ...history()].slice(0, 600));
  listened = 0;
}

async function load(i: number) {
  const t = ps.queue[i];
  if (!t) return;
  logPlay();
  keep([t]);
  set({ index: i, loading: true, time: 0, dur: t.duration, error: undefined });
  const a = el();
  a.src = `${await host()}/v1/tracks/${t.id}/stream?app_name=${APP}`;
  startedAt = Date.now(); listened = 0; lastTick = 0;
  sync();
  try { await a.play(); } catch { set({ loading: false, playing: false }); }
  // queue running out: top it up with what matches the last track
  if (i >= ps.queue.length - 2) similar(t, 15).then((more) => { const have = new Set(ps.queue.map((x) => x.id)); set({ queue: [...ps.queue, ...more.filter((x) => !have.has(x.id))] }); }).catch(() => {});
}
export function playList(list: Track[], start = 0) {
  if (!list.length) return;
  set({ queue: [...list] });
  void load(start);
}
export const playNext = (t: Track) => { const q = [...ps.queue]; q.splice(ps.index + 1, 0, t); set({ queue: q }); if (ps.index < 0) void load(0); };
export async function resume() { const a = el(); if (!a.src && ps.index >= 0) return load(ps.index); try { await a.play(); } catch { /* user gesture missing */ } }
export function pause() { audio?.pause(); }
export const toggle = () => (ps.playing ? pause() : void resume());
export function seek(s: number) { if (audio) { audio.currentTime = Math.max(0, Math.min(s, audio.duration || s)); lastTick = audio.currentTime; set({ time: audio.currentTime }); sync(); } }
export async function next(auto = false) {
  if (!ps.queue.length) return;
  let i = ps.shuffle ? Math.floor(Math.random() * ps.queue.length) : ps.index + 1;
  if (i >= ps.queue.length) { if (ps.repeat === 'all' || !auto) i = 0; else { pause(); return; } }
  return load(i);
}
export async function prev() { if (audio && audio.currentTime > 4) return seek(0); return load(Math.max(0, ps.index - 1)); }
export const setShuffle = (v: boolean) => set({ shuffle: v });
export const cycleRepeat = () => set({ repeat: ps.repeat === 'off' ? 'all' : ps.repeat === 'all' ? 'one' : 'off' });
export function stopAll() { audio?.pause(); if (audio) audio.removeAttribute('src'); set({ queue: [], index: -1, playing: false }); if (isNative) Playback.stop().catch(() => {}); }
export const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
