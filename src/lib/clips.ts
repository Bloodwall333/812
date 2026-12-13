import { useSyncExternalStore } from 'react';
import { http } from './native';
import { ytSearch } from './search';
import { ensureSession, fetchProfiles, sb } from './social';

/**
 * Clips: a vertical feed of looksmax videos.
 * Sources: YouTube short-form search per topic (straight from the phone, zero backend cost) and
 * links the community posts (YouTube, TikTok, Instagram). Everything is cached on the device;
 * Supabase only holds posted links and comments, read in small pages.
 */

export type Platform = 'yt' | 'tt' | 'ig';
export interface Clip {
  key: string; // "yt:ID"
  platform: Platform;
  vid: string;
  url: string;
  title: string;
  author?: string;
  thumb?: string;
  meta?: string;
  tag?: string;
  /** posted by a member (id of the row and of the poster) */
  rowId?: string;
  by?: string;
}
export interface Comment { id: string; clip_key: string; user_id: string; body: string; created_at: string; pending?: boolean }

export const TOPICS = [
  { id: 'foryou', label: 'Para você' },
  { id: 'comunidade', label: 'Comunidade' },
  { id: 'rosto', label: 'Rosto' },
  { id: 'mewing', label: 'Mewing' },
  { id: 'pele', label: 'Pele' },
  { id: 'cabelo', label: 'Cabelo' },
  { id: 'corpo', label: 'Corpo' },
  { id: 'blackpill', label: 'Blackpill' },
  { id: 'estilo', label: 'Estilo' },
  { id: 'salvos', label: 'Salvos' },
] as const;
export type TopicId = typeof TOPICS[number]['id'];

const QUERIES: Record<string, string[]> = {
  rosto: ['looksmaxxing face #shorts', 'lose face fat #shorts', 'looksmax antes e depois'],
  mewing: ['mewing jawline #shorts', 'mewing tutorial correct tongue posture', 'mandíbula definida mewing'],
  pele: ['skincare routine men #shorts', 'acne tretinoin results #shorts', 'skincare masculino rotina'],
  cabelo: ['hair loss finasteride minoxidil #shorts', 'men hairstyle looksmax #shorts', 'queda de cabelo minoxidil'],
  corpo: ['aesthetic physique fat loss #shorts', 'v taper shoulders workout #shorts', 'secar barriga treino'],
  blackpill: ['blackpill looksmaxxing #shorts', 'looksmaxxing explained #shorts', 'psl looksmax tier'],
  estilo: ['men style tips looksmax #shorts', 'men fragrance tips #shorts', 'estilo masculino dicas'],
};
const SHORT = 'EgIYAQ%253D%253D'; // YouTube filter: under 4 minutes

/* ───────── device cache ───────── */
const CACHE = 'misanthropy.clips.v2';
const SAVED = 'misanthropy.clips.saved';
const SEEN = 'misanthropy.clips.seen';
const TTL = 6 * 3600e3;
type CacheShape = Record<string, { t: number; items: Clip[] }>;
const readJson = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? '') ?? d; } catch { return d; } };
let cache: CacheShape = readJson(CACHE, {});
const saveCache = () => { try { localStorage.setItem(CACHE, JSON.stringify(cache)); } catch { cache = {}; localStorage.removeItem(CACHE); } };

const seen = new Set<string>(readJson<string[]>(SEEN, []));
let seenTimer = 0;
export function markSeen(key: string) {
  if (seen.has(key)) return;
  seen.add(key);
  clearTimeout(seenTimer);
  seenTimer = window.setTimeout(() => localStorage.setItem(SEEN, JSON.stringify([...seen].slice(-1500))), 1500);
}

/* ───────── saved (local only) ───────── */
let saved: Clip[] = readJson<Clip[]>(SAVED, []);
const savedSubs = new Set<() => void>();
export const useSaved = () => useSyncExternalStore((f) => { savedSubs.add(f); return () => { savedSubs.delete(f); }; }, () => saved);
export const isSaved = (key: string) => saved.some((c) => c.key === key);
export function toggleSaved(c: Clip) {
  saved = isSaved(c.key) ? saved.filter((x) => x.key !== c.key) : [{ ...c }, ...saved].slice(0, 300);
  localStorage.setItem(SAVED, JSON.stringify(saved));
  savedSubs.forEach((f) => f());
  return isSaved(c.key);
}

/* ───────── links ───────── */
export function parseLink(raw: string): { platform: Platform; vid: string; url: string } | null {
  let u: URL;
  try { u = new URL(raw.trim().match(/https?:\/\/\S+/)?.[0] ?? raw.trim()); } catch { return null; }
  const h = u.hostname.replace(/^(www|m|vm|vt)\./, '');
  if (h === 'youtu.be' || h.endsWith('youtube.com')) {
    const id = h === 'youtu.be' ? u.pathname.slice(1, 12) : u.searchParams.get('v') ?? u.pathname.match(/\/(?:shorts|embed|live)\/([\w-]{11})/)?.[1];
    return id && /^[\w-]{11}$/.test(id) ? { platform: 'yt', vid: id, url: `https://www.youtube.com/shorts/${id}` } : null;
  }
  if (h.endsWith('tiktok.com')) {
    const id = u.pathname.match(/\/video\/(\d{8,25})/)?.[1];
    return id ? { platform: 'tt', vid: id, url: `https://www.tiktok.com/@${u.pathname.match(/@([\w.]+)/)?.[1] ?? '_'}/video/${id}` } : null;
  }
  if (h.endsWith('instagram.com')) {
    const id = u.pathname.match(/\/(?:reel|reels|p|tv)\/([\w-]{5,40})/)?.[1];
    return id ? { platform: 'ig', vid: id, url: `https://www.instagram.com/reel/${id}/` } : null;
  }
  return null;
}

/** Resolves short share links (vm.tiktok.com, youtu.be…) and reads title/thumbnail via oEmbed. */
export async function inspectLink(raw: string): Promise<Clip> {
  const text = raw.trim().match(/https?:\/\/\S+/)?.[0] ?? raw.trim();
  let p = parseLink(text);
  if (!p && /tiktok\.com|instagram\.com/.test(text)) {
    try { const r = await http(text, { timeout: 9000 }); p = parseLink(r.url); } catch { /* keep null */ }
  }
  if (!p) throw new Error('Link não reconhecido. Use um link do YouTube, TikTok ou Instagram.');
  const clip: Clip = { key: `${p.platform}:${p.vid}`, platform: p.platform, vid: p.vid, url: p.url, title: '' };
  try {
    if (p.platform === 'yt') {
      const r = await http(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + p.vid)}`, { json: true, timeout: 8000 });
      const d = r.data as { title?: string; author_name?: string };
      clip.title = d.title ?? ''; clip.author = d.author_name;
      clip.thumb = `https://i.ytimg.com/vi/${p.vid}/hq720.jpg`;
    } else if (p.platform === 'tt') {
      const r = await http(`https://www.tiktok.com/oembed?url=${encodeURIComponent(p.url)}`, { json: true, timeout: 8000 });
      const d = r.data as { title?: string; author_name?: string; author_unique_id?: string; thumbnail_url?: string };
      clip.title = d.title ?? ''; clip.author = d.author_unique_id ? '@' + d.author_unique_id : d.author_name; clip.thumb = d.thumbnail_url;
      if (d.author_unique_id) clip.url = `https://www.tiktok.com/@${d.author_unique_id}/video/${p.vid}`;
    }
  } catch { /* the link still works without metadata */ }
  if (!clip.title) clip.title = p.platform === 'ig' ? 'Reel do Instagram' : p.platform === 'tt' ? 'Vídeo do TikTok' : 'Vídeo do YouTube';
  return clip;
}

export async function postClip(c: Clip, tag: string) {
  await ensureSession();
  const { data, error } = await sb.from('mz_clips').insert({
    key: c.key, url: c.url, title: c.title.slice(0, 200), author: c.author?.slice(0, 80) ?? null,
    thumb: c.thumb && /^https:\/\//.test(c.thumb) ? c.thumb.slice(0, 600) : null, tag,
  }).select().single();
  if (error) throw new Error(/duplicate|unique/i.test(error.message) ? 'Esse vídeo já está na Comunidade' : /devagar/.test(error.message) ? error.message : 'Não foi possível publicar');
  delete cache.comunidade; saveCache();
  return fromRow(data as Row);
}
export async function deleteClip(c: Clip) {
  if (!c.rowId) return;
  const { error } = await sb.from('mz_clips').delete().eq('id', c.rowId);
  if (error) throw new Error('Não foi possível remover');
  delete cache.comunidade; saveCache();
}

type Row = { id: string; user_id: string; key: string; url: string; title: string | null; author: string | null; thumb: string | null; tag: string | null };
function fromRow(r: Row): Clip {
  const [platform, vid] = r.key.split(':') as [Platform, string];
  return { key: r.key, platform, vid, url: r.url, title: r.title || 'Vídeo', author: r.author ?? undefined,
    thumb: r.thumb ?? (platform === 'yt' ? `https://i.ytimg.com/vi/${vid}/hq720.jpg` : undefined), tag: r.tag ?? undefined, rowId: r.id, by: r.user_id };
}

/* ───────── discovery ───────── */
async function community(): Promise<Clip[]> {
  await ensureSession();
  const { data, error } = await sb.from('mz_clips').select('id,user_id,key,url,title,author,thumb,tag').order('created_at', { ascending: false }).limit(60);
  if (error) throw new Error('Comunidade indisponível');
  return (data as Row[]).map(fromRow);
}

async function youtube(topic: string): Promise<Clip[]> {
  const qs = QUERIES[topic] ?? [];
  const lists = await Promise.allSettled(qs.map((q) => ytSearch(q, [], SHORT)));
  const out: Clip[] = [];
  const keys = new Set<string>();
  for (let i = 0; i < 30; i++) for (const l of lists) {
    const r = l.status === 'fulfilled' ? l.value[i] : undefined;
    const vid = r?.url.match(/v=([\w-]{11})/)?.[1];
    if (!r || !vid || keys.has(vid)) continue;
    keys.add(vid);
    out.push({ key: 'yt:' + vid, platform: 'yt', vid, url: `https://www.youtube.com/shorts/${vid}`, title: r.title, author: r.site, thumb: `https://i.ytimg.com/vi/${vid}/hq720.jpg`, meta: r.meta, tag: topic });
  }
  if (!out.length && lists.every((l) => l.status === 'rejected')) throw new Error('Sem conexão com o YouTube');
  return out;
}

/** Unseen first (in source order), seen at the end; stable within a session. */
const freshFirst = (xs: Clip[]) => [...xs.filter((c) => !seen.has(c.key)), ...xs.filter((c) => seen.has(c.key))];

const inflight = new Map<string, Promise<Clip[]>>();
export function loadTopic(topic: TopicId, force = false): Promise<Clip[]> {
  if (topic === 'salvos') return Promise.resolve(saved);
  const hit = cache[topic];
  const ttl = topic === 'comunidade' ? 10 * 60e3 : TTL;
  if (!force && hit && Date.now() - hit.t < ttl) return Promise.resolve(freshFirst(hit.items));
  const running = inflight.get(topic);
  if (running) return running;
  const p = (async () => {
    let items: Clip[];
    if (topic === 'comunidade') items = await community();
    else if (topic === 'foryou') {
      const parts = await Promise.allSettled([community(), ...['rosto', 'mewing', 'pele', 'cabelo', 'corpo', 'blackpill'].map((t) => loadTopic(t as TopicId))]);
      const lists = parts.map((x) => (x.status === 'fulfilled' ? x.value : []));
      items = [];
      const keys = new Set<string>();
      for (let i = 0; i < 40; i++) for (const l of lists) { const c = l[i]; if (c && !keys.has(c.key)) { keys.add(c.key); items.push(c); } }
      if (!items.length) throw new Error('Sem conexão agora. Puxe para tentar de novo.');
    } else items = await youtube(topic);
    cache[topic] = { t: Date.now(), items: items.slice(0, 120) };
    saveCache();
    return freshFirst(items);
  })().catch((e) => {
    // offline: anything cached beats an empty screen
    if (hit) return freshFirst(hit.items);
    throw e;
  }).finally(() => inflight.delete(topic));
  inflight.set(topic, p);
  return p;
}

/* ───────── comments ───────── */
const counts = new Map<string, { n: number; t: number }>();
const countSubs = new Set<() => void>();
let countVer = 0;
export const useCountsVersion = () => useSyncExternalStore((f) => { countSubs.add(f); return () => { countSubs.delete(f); }; }, () => countVer);
export const commentCount = (key: string) => counts.get(key)?.n;
const bumpCounts = () => { countVer++; countSubs.forEach((f) => f()); };

/** One RPC for a whole window of the feed; each key re-asked at most every 5 minutes. */
let countTimer = 0;
const wanted = new Set<string>();
export function wantCounts(keys: string[]) {
  const now = Date.now();
  keys.forEach((k) => { const c = counts.get(k); if (!c || now - c.t > 300e3) wanted.add(k); });
  if (!wanted.size) return;
  clearTimeout(countTimer);
  countTimer = window.setTimeout(async () => {
    const ask = [...wanted].slice(0, 40);
    ask.forEach((k) => wanted.delete(k));
    try {
      await ensureSession();
      const { data } = await sb.rpc('mz_clip_counts', { keys: ask });
      const t = Date.now();
      ask.forEach((k) => counts.set(k, { n: 0, t }));
      for (const r of (data ?? []) as { clip_key: string; n: number }[]) counts.set(r.clip_key, { n: r.n, t });
      bumpCounts();
    } catch { /* counters are decoration */ }
  }, 350);
}

const threads = new Map<string, { t: number; list: Comment[] }>();
export async function loadComments(key: string, force = false): Promise<Comment[]> {
  const hit = threads.get(key);
  if (!force && hit && Date.now() - hit.t < 45e3) return hit.list;
  await ensureSession();
  const { data, error } = await sb.from('mz_clip_comments').select('id,clip_key,user_id,body,created_at').eq('clip_key', key).order('created_at', { ascending: false }).limit(100);
  if (error) throw new Error('Não foi possível carregar os comentários');
  const list = data as Comment[];
  threads.set(key, { t: Date.now(), list });
  counts.set(key, { n: list.length, t: Date.now() });
  bumpCounts();
  fetchProfiles([...new Set(list.map((c) => c.user_id))]).catch(() => {});
  return list;
}

// Community rule enforced before anything leaves the phone: no slurs, no telling anyone to hurt themselves.
const BLOCK = /\b(kys|kill\s*yourself|go\s*rope|rope\s*yourself|se\s*mata|vai\s*se\s*matar|se\s*enforca|macaco|viad[oa]|traveco|retardad[oa])\b/i;
export function checkComment(body: string) {
  const b = body.trim();
  if (!b) return 'Escreva algo';
  if (b.length > 500) return 'Máximo de 500 caracteres';
  if (BLOCK.test(b)) return 'Esse comentário quebra as regras da comunidade';
  return null;
}

export async function addComment(key: string, body: string): Promise<Comment> {
  const bad = checkComment(body);
  if (bad) throw new Error(bad);
  await ensureSession();
  const { data, error } = await sb.from('mz_clip_comments').insert({ clip_key: key, body: body.trim() }).select().single();
  if (error) throw new Error(/devagar/.test(error.message) ? error.message : 'Comentário não enviado');
  const c = data as Comment;
  const th = threads.get(key);
  threads.set(key, { t: th?.t ?? Date.now(), list: [c, ...(th?.list ?? [])] });
  counts.set(key, { n: (counts.get(key)?.n ?? 0) + 1, t: Date.now() });
  bumpCounts();
  return c;
}
export async function removeComment(c: Comment) {
  const { error } = await sb.from('mz_clip_comments').delete().eq('id', c.id);
  if (error) throw new Error('Não foi possível apagar');
  const th = threads.get(c.clip_key);
  if (th) th.list = th.list.filter((x) => x.id !== c.id);
  const n = counts.get(c.clip_key);
  if (n) n.n = Math.max(0, n.n - 1);
  bumpCounts();
}

/* ───────── player urls ───────── */
export const PLATFORM_NAME: Record<Platform, string> = { yt: 'YouTube', tt: 'TikTok', ig: 'Instagram' };
export function embedUrl(c: Clip, muted: boolean) {
  if (c.platform === 'yt') {
    const q = new URLSearchParams({ autoplay: '1', mute: muted ? '1' : '0', playsinline: '1', controls: '0', loop: '1', playlist: c.vid,
      rel: '0', modestbranding: '1', iv_load_policy: '3', fs: '0', disablekb: '1', enablejsapi: '1', cc_load_policy: '0', origin: location.origin });
    return `https://www.youtube-nocookie.com/embed/${c.vid}?${q}`;
  }
  if (c.platform === 'tt') {
    const q = new URLSearchParams({ autoplay: '1', loop: '1', controls: '0', progress_bar: '0', play_button: '0', volume_control: '0',
      fullscreen_button: '0', timestamp: '0', music_info: '0', description: '0', rel: '0', native_context_menu: '0', closed_caption: '0', muted: muted ? '1' : '0' });
    return `https://www.tiktok.com/player/v1/${c.vid}?${q}`;
  }
  return `https://www.instagram.com/reel/${c.vid}/embed/`;
}
