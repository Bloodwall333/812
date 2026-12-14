import { useSyncExternalStore } from 'react';
import { http } from './native';
import { webSearch, ytSearch } from './search';
import { ensureSession, fetchProfiles, sb } from './social';

/**
 * Clips: a vertical feed of looksmax videos.
 * Sources, all straight from the phone (zero backend cost): YouTube Shorts (recent first), Reddit
 * videos from the looksmax subs, TikTok and Instagram found through the search engines, and links
 * the community posts. Lists stream in as each source answers. Everything is cached on the device;
 * Supabase only holds posted links and comments, read in small pages.
 */

export type Platform = 'yt' | 'tt' | 'ig' | 'rd' | 'pin' | 'x';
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
  /** width / height of the video; unknown → 9:16 */
  ar?: number;
  /** Reddit: HLS stream (with sound) and plain MP4 fallback */
  hls?: string;
  mp4?: string;
}
export interface Comment { id: string; clip_key: string; user_id: string; body: string; created_at: string; pending?: boolean }

/** Mixed feed, search and source filters. Community and saved live inside them. */
export const TOPICS = [
  { id: 'foryou', label: 'Para você' },
  { id: 'busca', label: 'Pesquisar' },
  { id: 'tiktok', label: 'TikTok' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'forum', label: 'Looksmax.org' },
] as const;
export type TopicId = typeof TOPICS[number]['id'] | 'comunidade' | 'salvos';
/** themes a member can file a posted link under */
export const TAGS = [
  { id: 'rosto', label: 'Rosto' }, { id: 'mewing', label: 'Mewing' }, { id: 'pele', label: 'Pele' }, { id: 'cabelo', label: 'Cabelo' },
  { id: 'corpo', label: 'Corpo' }, { id: 'edits', label: 'Edits' }, { id: 'estilo', label: 'Estilo' },
];

/*
 * Half Brazilian, half international, rotated on every refresh so the feed never repeats itself.
 * Edits (the looksmax/blackpill edits that circulate on TikTok) have their own share.
 */
const YT_PT = ['looksmax brasil #shorts', 'edit looksmax br #shorts', 'mewing antes e depois #shorts', 'looksmaxxing dicas #shorts',
  'skincare masculino rotina #shorts', 'como ficar mais bonito homem #shorts', 'blackpill edit br #shorts', 'mandíbula definida #shorts'];
const YT_EN = ['looksmaxxing #shorts', 'looksmax edit #shorts', 'mewing jawline #shorts', 'blackpill edit #shorts',
  'mogging edit #shorts', 'skincare routine men #shorts', 'lose face fat #shorts', 'hunter eyes edit #shorts'];
const SOC_PT = ['looksmax edit brasil', 'looksmaxxing brasil', 'mewing dicas'];
const SOC_EN = ['looksmax edit', 'looksmaxxing', 'blackpill edit', 'mog edit'];
const RD_SUBS = ['looksmaxing', 'Looksmaxxing', 'Mewing', 'malegrooming', 'tressless', 'SkincareAddiction'];
const SHORT = 'EgIYAQ%253D%253D'; // YouTube filter: Shorts
const RECENT = 'EgQIBBgB'; // this month + Shorts
let spin = Number(localStorage.getItem('misanthropy.clips.spin') || 0);
const pickN = <T,>(l: T[], n: number, off: number) => Array.from({ length: n }, (_, i) => l[(off + i) % l.length]);

/* ───────── device cache ───────── */
const CACHE = 'misanthropy.clips.v4';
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
  if (h === 'youtu.be' || (h === 'youtube.com' || h.endsWith('.youtube.com'))) {
    const id = h === 'youtu.be' ? u.pathname.slice(1, 12) : u.searchParams.get('v') ?? u.pathname.match(/\/(?:shorts|embed|live)\/([\w-]{11})/)?.[1];
    return id && /^[\w-]{11}$/.test(id) ? { platform: 'yt', vid: id, url: `https://www.youtube.com/shorts/${id}` } : null;
  }
  if ((h === 'tiktok.com' || h.endsWith('.tiktok.com'))) {
    const id = u.pathname.match(/\/video\/(\d{8,25})/)?.[1];
    return id ? { platform: 'tt', vid: id, url: `https://www.tiktok.com/@${u.pathname.match(/@([\w.]+)/)?.[1] ?? '_'}/video/${id}` } : null;
  }
  if ((h === 'reddit.com' || h.endsWith('.reddit.com')) || h === 'redd.it') {
    const id = h === 'redd.it' ? u.pathname.slice(1).match(/^\w{4,12}/)?.[0] : u.pathname.match(/\/comments\/(\w{4,12})/)?.[1];
    return id ? { platform: 'rd', vid: id, url: `https://www.reddit.com/comments/${id}/` } : null;
  }
  if ((h === 'instagram.com' || h.endsWith('.instagram.com'))) {
    const id = u.pathname.match(/\/(?:reel|reels|p|tv)\/([\w-]{5,40})/)?.[1];
    const kind = u.pathname.startsWith('/p/') ? 'p' : 'reel';
    return id ? { platform: 'ig', vid: id, url: `https://www.instagram.com/${kind}/${id}/` } : null;
  }
  if (/(^|\.)pinterest\.[a-z.]+$/.test(h) || h === 'pin.it') {
    const id = u.pathname.match(/\/pin\/(\d{6,25})/)?.[1];
    return id ? { platform: 'pin', vid: id, url: `https://www.pinterest.com/pin/${id}/` } : null;
  }
  if (h === 'x.com' || (h === 'twitter.com' || h.endsWith('.twitter.com'))) {
    const id = u.pathname.match(/\/status(?:es)?\/(\d{8,25})/)?.[1];
    return id ? { platform: 'x', vid: id, url: `https://x.com/i/status/${id}` } : null;
  }
  return null;
}

/** Resolves short share links (vm.tiktok.com, youtu.be…) and reads title/thumbnail via oEmbed. */
export async function inspectLink(raw: string): Promise<Clip> {
  const text = raw.trim().match(/https?:\/\/\S+/)?.[0] ?? raw.trim();
  let p = parseLink(text);
  if (!p && /tiktok\.com|instagram\.com|reddit\.com|pin\.it|pinterest/.test(text)) {
    try { const r = await http(text, { timeout: 9000 }); p = parseLink(r.url); } catch { /* keep null */ }
  }
  if (!p) throw new Error('Link não reconhecido. Use um link do YouTube, TikTok, Instagram, Reddit, Pinterest ou X.');
  const clip: Clip = { key: `${p.platform}:${p.vid}`, platform: p.platform, vid: p.vid, url: p.url, title: '' };
  try {
    if (p.platform === 'yt') {
      const r = await http(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + p.vid)}`, { json: true, timeout: 8000 });
      const d = r.data as { title?: string; author_name?: string; width?: number; height?: number };
      clip.title = d.title ?? ''; clip.author = d.author_name;
      clip.ar = d.width && d.height ? d.width / d.height : /\/shorts\//.test(text) ? 9 / 16 : 16 / 9;
      clip.thumb = `https://i.ytimg.com/vi/${p.vid}/${clip.ar < 1 ? 'oar2' : 'hq720'}.jpg`;
    } else if (p.platform === 'tt') {
      const r = await http(`https://www.tiktok.com/oembed?url=${encodeURIComponent(p.url)}`, { json: true, timeout: 8000 });
      const d = r.data as { title?: string; author_name?: string; author_unique_id?: string; thumbnail_url?: string };
      clip.title = d.title ?? ''; clip.author = d.author_unique_id ? '@' + d.author_unique_id : d.author_name; clip.thumb = d.thumbnail_url;
      if (d.author_unique_id) clip.url = `https://www.tiktok.com/@${d.author_unique_id}/video/${p.vid}`;
    } else if (p.platform === 'pin') {
      const r = await http(`https://www.pinterest.com/oembed.json?url=${encodeURIComponent(p.url)}`, { json: true, timeout: 8000 });
      const d = r.data as { title?: string; author_name?: string; thumbnail_url?: string };
      clip.title = d.title ?? ''; clip.author = d.author_name; clip.thumb = d.thumbnail_url; clip.ar = 9 / 16;
    } else if (p.platform === 'x') {
      const r = await http(`https://publish.twitter.com/oembed?omit_script=1&url=${encodeURIComponent(p.url)}`, { json: true, timeout: 8000 });
      const d = r.data as { html?: string; author_name?: string };
      clip.title = (d.html ?? '').replace(/<[^>]+>/g, ' ').replace(/&\w+;/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140); clip.author = d.author_name;
    } else if (p.platform === 'rd') {
      const m = await redditMedia(p.vid);
      if (!m) throw new Error('Esse post do Reddit não tem vídeo');
      Object.assign(clip, m);
    }
  } catch (e) { if (p.platform === 'rd') throw e; /* the link still works without metadata */ }
  if (!clip.title) clip.title = p.platform === 'ig' ? 'Reel do Instagram' : p.platform === 'tt' ? 'Vídeo do TikTok' : p.platform === 'rd' ? 'Vídeo do Reddit' : p.platform === 'pin' ? 'Pin do Pinterest' : p.platform === 'x' ? 'Post do X' : 'Vídeo do YouTube';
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
    thumb: r.thumb ?? (platform === 'yt' ? `https://i.ytimg.com/vi/${vid}/hq720.jpg` : undefined), tag: r.tag ?? undefined, rowId: r.id, by: r.user_id,
    // a saved YouTube poster tells the shape: oar2 is only used for Shorts
    ar: platform === 'yt' ? (r.thumb?.includes('/oar2.') || r.url.includes('/shorts/') && !r.thumb ? 9 / 16 : 16 / 9) : platform === 'rd' ? undefined : 9 / 16 };
}

/* ───────── discovery ───────── */
async function community(): Promise<Clip[]> {
  await ensureSession();
  const { data, error } = await sb.from('mz_clips').select('id,user_id,key,url,title,author,thumb,tag').order('created_at', { ascending: false }).limit(60);
  if (error) throw new Error('Comunidade indisponível');
  return (data as Row[]).map(fromRow);
}

const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const ytClip = (r: { url: string; title: string; site: string; meta?: string; vertical?: boolean }, topic: string): Clip | null => {
  const vid = r.url.match(/v=([\w-]{11})/)?.[1];
  if (!vid) return null;
  return { key: 'yt:' + vid, platform: 'yt', vid, url: r.vertical ? `https://www.youtube.com/shorts/${vid}` : `https://www.youtube.com/watch?v=${vid}`,
    title: r.title, author: r.site && r.site !== 'youtube.com' ? r.site : undefined, meta: r.meta, tag: topic,
    thumb: `https://i.ytimg.com/vi/${vid}/${r.vertical ? 'oar2' : 'hq720'}.jpg`, ar: r.vertical ? 9 / 16 : 16 / 9 };
};
/** YouTube Shorts only: horizontal videos look bad in a vertical feed. */
async function youtube(q: string, topic: string, recent: boolean): Promise<Clip[]> {
  const list = await ytSearch(q, [], recent ? RECENT : SHORT);
  return list.filter((r) => r.vertical).map((r) => ytClip(r, topic)).filter((c): c is Clip => !!c);
}

type RdPost = { id: string; title?: string; author?: string; subreddit?: string; over_18?: boolean; is_video?: boolean; permalink?: string; score?: number;
  created_utc?: number; secure_media?: { reddit_video?: RdVideo }; media?: { reddit_video?: RdVideo }; preview?: { images?: { source?: { url?: string } }[] } };
type RdVideo = { hls_url?: string; fallback_url?: string; width?: number; height?: number; duration?: number };
const rdVideo = (p: RdPost) => p.secure_media?.reddit_video ?? p.media?.reddit_video;
function rdClip(p: RdPost, topic?: string): Clip | null {
  const v = rdVideo(p);
  if (!p.is_video || !v || p.over_18 || !(v.hls_url || v.fallback_url)) return null;
  const ago = p.created_utc ? Math.round((Date.now() / 1000 - p.created_utc) / 86400) : 0;
  return { key: 'rd:' + p.id, platform: 'rd', vid: p.id, url: `https://www.reddit.com${p.permalink ?? '/comments/' + p.id}`, title: p.title ?? 'Vídeo do Reddit',
    author: 'r/' + p.subreddit, thumb: p.preview?.images?.[0]?.source?.url, tag: topic, hls: v.hls_url, mp4: v.fallback_url,
    ar: v.width && v.height ? v.width / v.height : undefined,
    meta: [p.score ? `${p.score} votos` : '', ago < 1 ? 'hoje' : `há ${ago} d`].filter(Boolean).join(' · ') };
}
async function reddit(subs: string[], topic: string): Promise<Clip[]> {
  const r = await http(`https://www.reddit.com/r/${subs.join('+')}/top.json?t=month&limit=60&raw_json=1`,
    { json: true, timeout: 9000, headers: { Accept: 'application/json', 'User-Agent': UA } });
  if (r.status !== 200) throw new Error('Reddit ' + r.status);
  const posts = ((r.data as { data?: { children?: { data: RdPost }[] } })?.data?.children ?? []).map((c) => c.data);
  return posts.map((p) => rdClip(p, topic)).filter((c): c is Clip => !!c);
}
/** Media of one Reddit post (for links posted by members, whose rows do not carry the stream). */
const rdMedia = new Map<string, Promise<Partial<Clip> | null>>();
export function redditMedia(id: string): Promise<Partial<Clip> | null> {
  let p = rdMedia.get(id);
  if (!p) {
    p = http(`https://www.reddit.com/comments/${id}.json?raw_json=1`, { json: true, timeout: 9000, headers: { Accept: 'application/json', 'User-Agent': UA } })
      .then((r) => {
        const post = (r.data as { data: { children: { data: RdPost }[] } }[])?.[0]?.data?.children?.[0]?.data;
        const c = post && rdClip(post);
        return c ? { title: c.title, author: c.author, thumb: c.thumb, hls: c.hls, mp4: c.mp4, ar: c.ar, url: c.url } : null;
      }).catch(() => { rdMedia.delete(id); return null; });
    rdMedia.set(id, p);
  }
  return p;
}

/** Resolve public post URLs once, without a burst of per-result requests. */
async function tiktok(q: string, topic: string): Promise<Clip[]> {
  const hits = await webSearch(`${q} site:tiktok.com`, (h) => /tiktok\.com\/@[\w.]+\/video\/\d+/.test(h.url), [q], true);
  // The player needs the post ID, not a separate oEmbed thumbnail request.
  return socialHits(hits,'tt',topic);
}
export function socialHits(hits: {url:string;title:string}[],platform:'tt'|'ig',topic:string) {
  const clips = new Map<string,Clip>();
  for (const hit of hits) {
    const link = parseLink(hit.url);
    if (!link || link.platform !== platform) continue;
    const key = link.platform + ':' + link.vid;
    clips.set(key,{...link,key,title:hit.title || PLATFORM_NAME[platform],tag:topic,ar:9/16});
    if (clips.size===10) break;
  }
  return [...clips.values()];
}
async function instagram(q:string,topic:string):Promise<Clip[]> {
  const hits = await webSearch(q+' site:instagram.com/reel/', h => parseLink(h.url)?.platform==='ig', [q], true);
  return socialHits(hits,'ig',topic);
}

async function pinterest(q: string, topic: string): Promise<Clip[]> {
  const hits = await webSearch(`${q} site:pinterest.com/pin`, (h) => /pinterest\.[a-z.]+\/pin\/\d{6,}/.test(h.url), [q], true);
  const ids = [...new Set(hits.map((h) => h.url.match(/\/pin\/(\d{6,25})/)?.[1]).filter(Boolean))].slice(0, 6) as string[];
  const got = await Promise.allSettled(ids.map(async (id) => {
    const url = `https://www.pinterest.com/pin/${id}/`;
    const r = await http(`https://www.pinterest.com/oembed.json?url=${encodeURIComponent(url)}`, { json: true, timeout: 7000 });
    const d = r.data as { title?: string; author_name?: string; thumbnail_url?: string };
    return { key: 'pin:' + id, platform: 'pin', vid: id, url, title: d?.title || hits.find((h) => h.url.includes(id))?.title || 'Pin do Pinterest',
      author: d?.author_name, thumb: d?.thumbnail_url, tag: topic, ar: 9 / 16 } as Clip;
  }));
  return got.flatMap((g) => (g.status === 'fulfilled' ? [g.value] : []));
}
async function twitter(q: string, topic: string): Promise<Clip[]> {
  const hits = await webSearch(`${q} site:x.com OR site:twitter.com`, (h) => /(x|twitter)\.com\/\w+\/status\/\d{8,}/.test(h.url), [q], true);
  return hits.slice(0, 5).map((h): Clip => {
    const id = h.url.match(/\/status\/(\d{8,25})/)![1];
    return { key: 'x:' + id, platform: 'x', vid: id, url: `https://x.com/i/status/${id}`, title: h.title.replace(/\s*(on|no) (X|Twitter).*$/i, '').slice(0, 160) || 'Post do X', author: h.url.match(/\.com\/(\w+)\//)?.[1] ? '@' + h.url.match(/\.com\/(\w+)\//)![1] : undefined, tag: topic };
  });
}

/** Unseen first (in source order), seen at the end. */
const freshFirst = (xs: Clip[]) => [...xs.filter((c) => !seen.has(c.key)), ...xs.filter((c) => seen.has(c.key))];
/** Round-robin across sources, so platforms and topics alternate. */
function interleave(lists: Clip[][]): Clip[] {
  const out: Clip[] = [];
  const keys = new Set<string>();
  const n = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < n; i++) for (const l of lists) { const c = l[i]; if (c && !keys.has(c.key)) { keys.add(c.key); out.push(c); } }
  return out;
}

type Src = () => Promise<Clip[]>;
export function forumClips(html: string, title: string): Clip[] {
  const clips = new Map<string,Clip>();
  for (const match of html.slice(0, 900000).matchAll(/\b(?:href|src|data-src)=["'](https:\/\/(?:www\.|m\.)?(?:youtube\.com|youtu\.be|tiktok\.com|instagram\.com)\/[^"'<>\s]+)["']/gi)) {
    const parsed = parseLink(match[1].replaceAll('&amp;', '&'));
    if (!parsed) continue;
    const key = parsed.platform + ':' + parsed.vid;
    clips.set(key, { ...parsed, key, title, meta: 'Looksmax.org', tag: 'forum',
      thumb: parsed.platform === 'yt' ? 'https://i.ytimg.com/vi/' + parsed.vid + '/hqdefault.jpg' : undefined });
    if (clips.size >= 12) break;
  }
  return [...clips.values()];
}

async function forum(q: string) {
  const threads = await webSearch(q + ' video site:looksmax.org/threads/', h =>
    /^https:\/\/(?:www\.)?looksmax\.org\/threads\/[\w.-]+\/?(?:[?#].*)?$/.test(h.url), [q], true);
  const results = await Promise.allSettled(threads.slice(0,3).map(async h => {
    const r = await http(h.url, {timeout:6500});
    return r.status === 200 && typeof r.data === 'string' ? forumClips(r.data,h.title) : [];
  }));
  return results.flatMap(r => r.status === 'fulfilled' ? r.value : []);
}

function sourcesFor(topic: TopicId): Src[] {
  if (topic === 'comunidade') return [community];
  const o = spin;
  const [p1, p2] = pickN(YT_PT, 3, o * 3);
  const [e1, e2] = pickN(YT_EN, 3, o * 3);
  const [sp, se] = [SOC_PT[o % SOC_PT.length], SOC_EN[o % SOC_EN.length]];
  // PT and EN alternate source by source, so both languages show up in the same proportion
  const [sp2, se2] = [SOC_PT[(o + 1) % SOC_PT.length], SOC_EN[(o + 1) % SOC_EN.length]];
  if (topic === 'tiktok') return [sp,se,sp2,se2].map(q => () => tiktok(q, topic));
  if (topic === 'instagram') return [sp,se,sp2,se2].map(q => () => instagram(q, topic));
  if (topic === 'forum') return [() => forum('looksmaxxing edits'), () => forum(se)];
  // TikTok leads: it opens the feed and has the most sources
  return [
    () => tiktok(sp, 'foryou'), () => tiktok(se, 'foryou'),
    () => youtube(p1, 'foryou', true), () => youtube(e1, 'foryou', true),
    () => instagram(sp, 'foryou'), () => instagram(se, 'foryou'),
    community, () => reddit(RD_SUBS, 'foryou'), () => forum('looksmaxxing edits'),
    () => youtube(p2, 'foryou', false), () => youtube(e2, 'foryou', false),
    () => pinterest(se, 'foryou'), () => twitter(se, 'foryou'),
  ];
}

/**
 * Feed of one topic. Resolves as soon as there is something to show (the device cache, or the
 * first sources to answer) and keeps calling `more` with the grown list while the rest arrive:
 * new items are only ever appended, so nothing jumps under the viewer's finger.
 * A stale cache is shown at once and refreshed behind it.
 */
const inflight = new Map<string, {ready:Promise<Clip[]>; current:()=>Clip[]; update?:(list:Clip[])=>void}>();
export function loadTopic(topic: TopicId, force = false, more?: (items: Clip[]) => void): Promise<Clip[]> {
  if (topic === 'salvos') return Promise.resolve(saved);
  const hit = cache[topic];
  const ttl = topic === 'comunidade' ? 10 * 60e3 : TTL;
  const fresh = hit && Date.now() - hit.t < ttl;
  if (!force && fresh) return Promise.resolve(freshFirst(hit.items));
  const running = inflight.get(topic);
  if (running) {
    if (more) running.update = more;
    return running.current().length ? Promise.resolve(running.current()) : running.ready;
  }

  if (force) { spin++; localStorage.setItem('misanthropy.clips.spin', String(spin)); }
  const filter = topic === 'tiktok' ? 'tt' : topic === 'instagram' ? 'ig' : '';
  const pooled = filter ? cache.foryou?.items.filter(c=>c.platform===filter) ?? [] : [];
  const base = force ? [] : freshFirst(hit?.items ?? pooled);
  let shown = base;
  const srcs = sourcesFor(topic);
  const lists: Clip[][] = srcs.map(() => []);
  let first: (v: Clip[]) => void = () => {};
  let fail: (e: Error) => void = () => {};
  const ready = new Promise<Clip[]>((res, rej) => { first = res; fail = rej; });
  const delivery = { ready, current: () => shown, update: more };
  if (base.length) first(base);
  let done = 0, failed = 0, told = !!base.length;
  const emit = () => {
    const have = new Set(shown.map((c) => c.key));
    const add = interleave(lists).filter((c) => !have.has(c.key));
    if (add.length) shown = [...shown, ...freshFirst(add)];
    if (!told && shown.length) { told = true; first(shown); }
    else if (told && add.length) delivery.update?.(shown);
  };
  let cursor=0;
  const run = async () => {
    while (cursor < srcs.length) {
      const i=cursor++;
      try { lists[i]=await srcs[i](); } catch { failed++; }
      done++;
      emit();
      if (done < srcs.length) continue;
      inflight.delete(topic);
      if (shown.length) {
        cache[topic] = { t: Date.now(), items: shown.slice(0, 150) };
        saveCache();
      } else if (hit?.items.length) first(freshFirst(hit.items));
      else fail(new Error(failed === srcs.length ? 'Fontes temporariamente indisponíveis.' : 'Nenhum vídeo público encontrado. Tente outra busca.'));
    }
  };
  inflight.set(topic, delivery);
  for(let i=0;i<Math.min(4,srcs.length);i++) void run();
  return ready;
}

/** Warm the main feed in the background (only for people who use the tab, only when stale). */
export function prefetchFeed() {
  if (!localStorage.getItem('misanthropy.clips.used')) return;
  const hit = cache.foryou;
  if (hit && Date.now() - hit.t < TTL) return;
  loadTopic('foryou').catch(() => {});
}
export const markUsed = () => localStorage.setItem('misanthropy.clips.used', '1');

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
export const PLATFORM_NAME: Record<Platform, string> = { yt: 'YouTube', tt: 'TikTok', ig: 'Instagram', rd: 'Reddit', pin: 'Pinterest', x: 'X' };
export function embedUrl(c: Clip, muted: boolean, interactive = false) {
  if (c.platform === 'yt') {
    const q = new URLSearchParams({ autoplay: '1', mute: muted ? '1' : '0', playsinline: '1', controls: interactive ? '1' : '0', loop: '1', playlist: c.vid,
      rel: '0', modestbranding: '1', iv_load_policy: '3', fs: '0', disablekb: '1', enablejsapi: '1', cc_load_policy: '0', origin: location.origin });
    return `https://www.youtube-nocookie.com/embed/${c.vid}?${q}`;
  }
  if (c.platform === 'tt') {
    const q = new URLSearchParams({ autoplay: interactive ? '0' : '1', loop: '1', controls: interactive ? '1' : '0', progress_bar: '0', play_button: interactive ? '1' : '0', volume_control: interactive ? '1' : '0',
      fullscreen_button: '0', timestamp: '0', music_info: '0', description: '0', rel: '0', native_context_menu: '0', closed_caption: '0', muted: muted ? '1' : '0' });
    return `https://www.tiktok.com/player/v1/${c.vid}?${q}`;
  }
  if (c.platform === 'pin') return `https://assets.pinterest.com/ext/embed.html?id=${c.vid}`;
  if (c.platform === 'x') return `https://platform.twitter.com/embed/Tweet.html?id=${c.vid}&theme=dark&dnt=true&hideThread=true&lang=pt`;
  return `https://www.instagram.com/${c.url.includes('/p/')?'p':'reel'}/${c.vid}/embed/`;
}

/* ───────── search: every catalogue at once ───────── */
export type Stage = 'db' | 'sources' | 'layout' | 'session' | 'done';
export interface SearchProgress { stage: Stage; counts: Partial<Record<Platform | 'comunidade', number>>; pending: number }
/** Community database first, then every platform in both languages; reports each step as it happens. */
export async function searchClips(q: string, onProgress: (p: SearchProgress) => void): Promise<Clip[]> {
  const counts: SearchProgress['counts'] = {};
  const term = q.trim();
  onProgress({ stage: 'db', counts, pending: 0 });
  const like = `%${term.replace(/[%_]/g, '')}%`;
  const db = await (async () => {
    try {
      await ensureSession();
      const { data } = await sb.from('mz_clips').select('id,user_id,key,url,title,author,thumb,tag').ilike('title', like).limit(30);
      return ((data ?? []) as Row[]).map(fromRow);
    } catch { return []; }
  })();
  // whatever the device already has that matches
  const words = term.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  const local = Object.values(cache).flatMap((c) => c.items).filter((c) => words.some((w) => c.title.toLowerCase().includes(w)));
  counts.comunidade = db.length;
  const en = /[ãõçáéíóúâê]|\b(como|para|rosto|cabelo|pele|dicas|antes|depois)\b/i.test(term) ? `${term} looksmax` : term;
  const srcs: [Platform, Src][] = [
    ['yt', () => youtube(`${term} #shorts`, 'busca', false)], ['yt', () => youtube(`${en} edit #shorts`, 'busca', false)],
    ['tt', () => tiktok(term, 'busca')], ['rd', () => redditSearch(term)], ['ig', () => instagram(term, 'busca')],
    ['pin', () => pinterest(term, 'busca')], ['x', () => twitter(term, 'busca')], ['yt', () => youtube(`${en} #shorts`, 'busca', true)],
  ];
  let pending = srcs.length;
  onProgress({ stage: 'sources', counts: { ...counts }, pending });
  const lists = await Promise.all(srcs.map(([pf, f]) => f().catch(() => [] as Clip[]).then((l) => {
    counts[pf] = (counts[pf] ?? 0) + l.length; pending--;
    onProgress({ stage: 'sources', counts: { ...counts }, pending });
    return l;
  })));
  onProgress({ stage: 'layout', counts, pending: 0 });
  const out = interleave([db, ...lists, local]);
  onProgress({ stage: 'session', counts, pending: 0 });
  return out;
}
async function redditSearch(q: string): Promise<Clip[]> {
  const r = await http(`https://www.reddit.com/search.json?q=${encodeURIComponent(q)}&sort=relevance&t=year&limit=60&raw_json=1`,
    { json: true, timeout: 9000, headers: { Accept: 'application/json', 'User-Agent': UA } });
  if (r.status !== 200) throw new Error('Reddit ' + r.status);
  return ((r.data as { data?: { children?: { data: RdPost }[] } })?.data?.children ?? []).map((c) => rdClip(c.data, 'busca')).filter((c): c is Clip => !!c);
}
