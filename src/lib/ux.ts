import { useSyncExternalStore } from 'react';
import { http } from './native';

/**
 * Conexões UX: write once, publish on Bluesky, Mastodon and Reddit with your own accounts, and the
 * replies come back here as conversations. Discovery pulls live UX threads from Reddit, Mastodon,
 * Lemmy and Hacker News.
 * Accounts stay on this phone only (localStorage). Every network is called straight from the phone:
 * no server sees your passwords or tokens.
 */

export type Net = 'bsky' | 'masto' | 'reddit';
export const NET_NAME: Record<Net | 'lemmy' | 'hn', string> = { bsky: 'Bluesky', masto: 'Mastodon', reddit: 'Reddit', lemmy: 'Lemmy', hn: 'Hacker News' };

export interface Accounts {
  bsky?: { handle: string; password: string; did?: string; jwt?: string };
  masto?: { instance: string; token: string; acct?: string };
  reddit?: { clientId: string; secret: string; username: string; password: string; token?: string; exp?: number };
}
export interface Target { net: Net; ref: string; cid?: string; url: string; sub?: string; error?: string }
export interface Thread { id: string; at: number; title?: string; text: string; targets: Target[] }
export interface Reply {
  id: string; net: Net; thread: string; author: string; handle?: string; avatar?: string; text: string; at: number; url?: string;
  /** what a reply to this message must point at */
  ref: string; cid?: string; mine?: boolean; depth: number;
}
export interface Topic { id: string; src: Net | 'lemmy' | 'hn'; title: string; text: string; author: string; at: number; url: string; where: string; replies?: number; ref?: string; cid?: string }

const K = { acc: 'misanthropy.ux.accounts', th: 'misanthropy.ux.threads', rp: 'misanthropy.ux.replies', seen: 'misanthropy.ux.seen' };
const read = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? '') ?? d; } catch { return d; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full */ } };

interface St { acc: Accounts; threads: Thread[]; replies: Reply[]; seen: string[]; syncing: boolean; lastSync: number }
let st: St = { acc: read(K.acc, {}), threads: read(K.th, []), replies: read(K.rp, []), seen: read(K.seen, []), syncing: false, lastSync: 0 };
const subs = new Set<() => void>();
const set = (p: Partial<St>) => {
  st = { ...st, ...p };
  if (p.acc) write(K.acc, st.acc);
  if (p.threads) write(K.th, st.threads.slice(0, 80));
  if (p.replies) write(K.rp, st.replies.slice(-800));
  if (p.seen) write(K.seen, st.seen.slice(-2000));
  subs.forEach((f) => f());
};
export const useUx = <T,>(sel: (s: St) => T) => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => sel(st));
export const getUx = () => st;
export const unreadCount = (s = st) => { const seen = new Set(s.seen); return s.replies.filter((r) => !r.mine && !seen.has(r.id)).length; };
export function markRead(threadId: string) {
  const ids = st.replies.filter((r) => r.thread === threadId).map((r) => r.id);
  set({ seen: [...new Set([...st.seen, ...ids])] });
}

const plain = (html: string) => {
  const d = new DOMParser().parseFromString(html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>\s*<p>/gi, '\n\n'), 'text/html');
  return (d.body.textContent ?? '').trim();
};
const asJson = (d: unknown) => (typeof d === 'string' ? JSON.parse(d) : d) as any; // eslint-disable-line @typescript-eslint/no-explicit-any
const UA = 'android:app.misanthropy.ux:1.0 (personal app)';

/* ───────── Bluesky ───────── */
const BSKY = 'https://bsky.social/xrpc/';
async function bskyCall(path: string, body?: unknown, retry = true): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const a = st.acc.bsky;
  if (!a) throw new Error('Conecte o Bluesky');
  if (!a.jwt) await bskyLogin(a.handle, a.password);
  const r = await http(BSKY + path, { method: body ? 'POST' : 'GET', json: true, timeout: 15000,
    headers: { Authorization: 'Bearer ' + st.acc.bsky!.jwt, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if ((r.status === 400 || r.status === 401) && retry && /expired|token/i.test(JSON.stringify(r.data))) { await bskyLogin(a.handle, a.password); return bskyCall(path, body, false); }
  if (r.status >= 300) throw new Error(`Bluesky ${r.status}: ${asJson(r.data)?.message ?? ''}`);
  return asJson(r.data);
}
async function bskyLogin(handle: string, password: string) {
  const r = await http(BSKY + 'com.atproto.server.createSession', { method: 'POST', json: true, timeout: 15000,
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier: handle.replace(/^@/, ''), password }) });
  if (r.status !== 200) throw new Error(r.status === 401 ? 'Bluesky: usuário ou senha de app incorretos' : `Bluesky ${r.status}`);
  const d = asJson(r.data);
  set({ acc: { ...st.acc, bsky: { handle: d.handle, password, did: d.did, jwt: d.accessJwt } } });
}
/** #hashtags become real tags (facets point at UTF-8 byte offsets) */
function facets(text: string) {
  const enc = new TextEncoder();
  const out: unknown[] = [];
  for (const m of text.matchAll(/(^|\s)#([\p{L}\d_]{2,60})/gu)) {
    const start = enc.encode(text.slice(0, m.index! + m[1].length)).length;
    const end = start + enc.encode('#' + m[2]).length;
    out.push({ index: { byteStart: start, byteEnd: end }, features: [{ $type: 'app.bsky.richtext.facet#tag', tag: m[2] }] });
  }
  return out;
}
const bskyUrl = (uri: string, handle: string) => `https://bsky.app/profile/${handle}/post/${uri.split('/').pop()}`;
async function bskyPost(text: string, reply?: { root: { uri: string; cid: string }; parent: { uri: string; cid: string } }): Promise<Target> {
  const t = [...text].length > 300 ? [...text].slice(0, 297).join('') + '…' : text;
  const d = await bskyCall('com.atproto.repo.createRecord', { repo: st.acc.bsky!.did, collection: 'app.bsky.feed.post',
    record: { $type: 'app.bsky.feed.post', text: t, createdAt: new Date().toISOString(), langs: ['pt', 'en'], facets: facets(t), ...(reply ? { reply } : {}) } });
  return { net: 'bsky', ref: d.uri, cid: d.cid, url: bskyUrl(d.uri, st.acc.bsky!.handle) };
}
async function bskyReplies(t: Target, thread: string): Promise<Reply[]> {
  const d = await bskyCall('app.bsky.feed.getPostThread?depth=8&uri=' + encodeURIComponent(t.ref));
  const out: Reply[] = [];
  const walk = (n: any, depth: number) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    for (const c of n?.replies ?? []) {
      const p = c.post;
      if (!p) continue;
      out.push({ id: 'bsky:' + p.uri, net: 'bsky', thread, author: p.author.displayName || p.author.handle, handle: '@' + p.author.handle, avatar: p.author.avatar,
        text: p.record?.text ?? '', at: Date.parse(p.indexedAt), url: bskyUrl(p.uri, p.author.handle), ref: p.uri, cid: p.cid, mine: p.author.did === st.acc.bsky?.did, depth });
      walk(c, depth + 1);
    }
  };
  walk(d.thread, 0);
  return out;
}

/* ───────── Mastodon ───────── */
const mInst = () => { const a = st.acc.masto; if (!a) throw new Error('Conecte o Mastodon'); return a; };
async function mastoCall(path: string, body?: Record<string, string>): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const a = mInst();
  const r = await http(`https://${a.instance}${path}`, { method: body ? 'POST' : 'GET', json: true, timeout: 15000,
    headers: { Authorization: 'Bearer ' + a.token, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 401) throw new Error('Mastodon: token inválido ou sem permissão de escrita');
  if (r.status >= 300) throw new Error(`Mastodon ${r.status}`);
  return asJson(r.data);
}
async function mastoPost(text: string, replyTo?: string): Promise<Target> {
  const d = await mastoCall('/api/v1/statuses', { status: text.slice(0, 500), visibility: 'public', language: 'pt', ...(replyTo ? { in_reply_to_id: replyTo } : {}) });
  return { net: 'masto', ref: d.id, url: d.url };
}
async function mastoReplies(t: Target, thread: string): Promise<Reply[]> {
  const d = await mastoCall(`/api/v1/statuses/${t.ref}/context`);
  const depthOf = new Map<string, number>([[t.ref, -1]]);
  return (d.descendants ?? []).map((s: any): Reply => { // eslint-disable-line @typescript-eslint/no-explicit-any
    const depth = (depthOf.get(s.in_reply_to_id) ?? -1) + 1;
    depthOf.set(s.id, depth);
    return { id: 'masto:' + s.id, net: 'masto', thread, author: s.account.display_name || s.account.username, handle: '@' + s.account.acct, avatar: s.account.avatar,
      text: plain(s.content), at: Date.parse(s.created_at), url: s.url, ref: s.id, mine: s.account.acct === st.acc.masto?.acct, depth };
  });
}

/* ───────── Reddit (a "script" app of your own account) ───────── */
async function redditToken() {
  const a = st.acc.reddit;
  if (!a) throw new Error('Conecte o Reddit');
  if (a.token && (a.exp ?? 0) > Date.now() + 60e3) return a.token;
  const r = await http('https://www.reddit.com/api/v1/access_token', { method: 'POST', json: true, timeout: 15000,
    headers: { Authorization: 'Basic ' + btoa(`${a.clientId}:${a.secret}`), 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': UA },
    body: new URLSearchParams({ grant_type: 'password', username: a.username, password: a.password }).toString() });
  const d = asJson(r.data);
  if (r.status !== 200 || !d?.access_token) throw new Error('Reddit: login recusado (confira client id, secret, usuário e senha)');
  set({ acc: { ...st.acc, reddit: { ...a, token: d.access_token, exp: Date.now() + (d.expires_in ?? 3600) * 1000 } } });
  return d.access_token as string;
}
async function redditCall(path: string, form?: Record<string, string>): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const token = await redditToken();
  const r = await http('https://oauth.reddit.com' + path, { method: form ? 'POST' : 'GET', json: true, timeout: 15000,
    headers: { Authorization: 'Bearer ' + token, 'User-Agent': UA, ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
    body: form ? new URLSearchParams({ api_type: 'json', ...form }).toString() : undefined });
  if (r.status >= 300) throw new Error(`Reddit ${r.status}`);
  const d = asJson(r.data);
  const err = d?.json?.errors?.[0];
  if (err) throw new Error('Reddit: ' + (err[1] ?? err[0]));
  return d;
}
async function redditPost(sub: string, title: string, text: string): Promise<Target> {
  const d = await redditCall('/api/submit', { sr: sub, kind: 'self', title: title.slice(0, 300), text });
  const name: string = d.json.data.name;
  return { net: 'reddit', ref: name, url: d.json.data.url, sub };
}
async function redditReplies(t: Target, thread: string): Promise<Reply[]> {
  const d = await redditCall(`/comments/${t.ref.replace(/^t3_/, '')}?depth=6&limit=200&raw_json=1`);
  const out: Reply[] = [];
  const me = st.acc.reddit?.username.toLowerCase();
  const walk = (list: any, depth: number) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    for (const c of list?.data?.children ?? []) {
      if (c.kind !== 't1') continue;
      const p = c.data;
      out.push({ id: 'reddit:' + p.name, net: 'reddit', thread, author: 'u/' + p.author, text: p.body ?? '', at: p.created_utc * 1000,
        url: 'https://www.reddit.com' + p.permalink, ref: p.name, mine: p.author?.toLowerCase() === me, depth });
      if (p.replies) walk(p.replies, depth + 1);
    }
  };
  walk(d?.[1], 0);
  return out;
}

/* ───────── accounts ───────── */
export async function connect(net: Net, a: Accounts[Net]) {
  if (net === 'bsky') { const b = a as NonNullable<Accounts['bsky']>; await bskyLogin(b.handle, b.password); }
  else if (net === 'masto') {
    const m = a as NonNullable<Accounts['masto']>;
    const instance = m.instance.replace(/^https?:\/\//, '').replace(/\/.*$/, '').trim();
    set({ acc: { ...st.acc, masto: { instance, token: m.token.trim() } } });
    try { const me = await mastoCall('/api/v1/accounts/verify_credentials'); set({ acc: { ...st.acc, masto: { instance, token: m.token.trim(), acct: me.acct } } }); }
    catch (e) { const { masto: _, ...rest } = st.acc; set({ acc: rest }); throw e; }
  } else {
    const r = a as NonNullable<Accounts['reddit']>;
    set({ acc: { ...st.acc, reddit: { ...r, token: undefined } } });
    try { await redditToken(); } catch (e) { const { reddit: _, ...rest } = st.acc; set({ acc: rest }); throw e; }
  }
}
export function disconnect(net: Net) { const acc = { ...st.acc }; delete acc[net]; set({ acc }); }

/* ───────── publish, reply, sync ───────── */
export async function publish(o: { title: string; text: string; nets: Net[]; subs: string[] }): Promise<Thread> {
  const body = o.title ? `${o.title}\n\n${o.text}` : o.text;
  const jobs: Promise<Target>[] = [];
  for (const n of o.nets) {
    if (n === 'bsky') jobs.push(bskyPost(body));
    if (n === 'masto') jobs.push(mastoPost(body));
    if (n === 'reddit') for (const s of o.subs) jobs.push(redditPost(s, o.title || o.text.slice(0, 80), o.text));
  }
  const res = await Promise.allSettled(jobs);
  const targets = res.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  if (!targets.length) throw new Error((res.find((r) => r.status === 'rejected') as PromiseRejectedResult)?.reason?.message ?? 'Nada publicado');
  const th: Thread = { id: crypto.randomUUID(), at: Date.now(), title: o.title || undefined, text: o.text, targets };
  set({ threads: [th, ...st.threads] });
  const failed = res.filter((r) => r.status === 'rejected').length;
  if (failed) throw Object.assign(new Error(`${failed} destino(s) falharam: ${(res.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason?.message}`), { partial: th });
  return th;
}

/** Answer a reply (or the thread's own post on one network) on the same network. */
export async function reply(to: { net: Net; ref: string; cid?: string; thread: string }, text: string) {
  const th = st.threads.find((t) => t.id === to.thread);
  if (to.net === 'bsky') {
    const root = th?.targets.find((t) => t.net === 'bsky');
    await bskyPost(text, { root: { uri: root?.ref ?? to.ref, cid: root?.cid ?? to.cid! }, parent: { uri: to.ref, cid: to.cid! } });
  } else if (to.net === 'masto') await mastoPost(text, to.ref);
  else await redditCall('/api/comment', { thing_id: to.ref, text });
  await sync();
}

let syncP: Promise<number> | null = null;
/** Every target of every thread in parallel; returns how many new replies arrived. */
export function sync(): Promise<number> {
  syncP ??= (async () => {
    set({ syncing: true });
    const known = new Set(st.replies.map((r) => r.id));
    const jobs = st.threads.slice(0, 30).flatMap((th) => th.targets.filter((t) => st.acc[t.net]).map((t) =>
      (t.net === 'bsky' ? bskyReplies(t, th.id) : t.net === 'masto' ? mastoReplies(t, th.id) : redditReplies(t, th.id))));
    const res = await Promise.allSettled(jobs);
    const fresh = res.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
    const byId = new Map(st.replies.map((r) => [r.id, r]));
    fresh.forEach((r) => byId.set(r.id, r));
    const added = fresh.filter((r) => !known.has(r.id) && !r.mine).length;
    set({ replies: [...byId.values()].sort((a, b) => a.at - b.at), syncing: false, lastSync: Date.now() });
    return added;
  })().finally(() => { syncP = null; set({ syncing: false }); });
  return syncP;
}

/** Background worker while the app is open: checks replies every 3 minutes and on resume. */
let worker = 0;
export function startUxWorker(onNew: (n: number) => void) {
  if (worker || !st.threads.length) return;
  const tick = () => { if (!document.hidden && st.threads.length) sync().then((n) => { if (n) onNew(n); }).catch(() => {}); };
  worker = window.setInterval(tick, 180e3);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - st.lastSync > 60e3) tick(); });
  setTimeout(tick, 4000);
}

/* ───────── discovery: live UX conversations ───────── */
const ago = (s: string | number) => (typeof s === 'number' ? s : Date.parse(s));
async function redditTopics(): Promise<Topic[]> {
  const r = await http('https://www.reddit.com/r/UXDesign+userexperience+UI_Design+UXResearch/new.json?limit=40&raw_json=1', { json: true, timeout: 10000, headers: { 'User-Agent': UA } });
  if (r.status !== 200) throw new Error('Reddit ' + r.status);
  return (asJson(r.data)?.data?.children ?? []).map((c: any): Topic => { const p = c.data; return { // eslint-disable-line @typescript-eslint/no-explicit-any
    id: 'reddit:' + p.name, src: 'reddit', title: p.title, text: (p.selftext ?? '').slice(0, 400), author: 'u/' + p.author, at: p.created_utc * 1000,
    url: 'https://www.reddit.com' + p.permalink, where: 'r/' + p.subreddit, replies: p.num_comments, ref: p.name }; });
}
async function mastoTopics(): Promise<Topic[]> {
  const inst = st.acc.masto?.instance ?? 'mastodon.social';
  const tags = ['uxdesign', 'ux', 'uxbrasil', 'productdesign'];
  const res = await Promise.allSettled(tags.map((t) => http(`https://${inst}/api/v1/timelines/tag/${t}?limit=15`, { json: true, timeout: 10000 })));
  return res.flatMap((r) => (r.status === 'fulfilled' && r.value.status === 200 ? asJson(r.value.data) : [])).map((s: any): Topic => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
    id: 'masto:' + s.uri, src: 'masto', title: '', text: plain(s.content).slice(0, 500), author: s.account.display_name || s.account.acct, at: ago(s.created_at),
    url: s.url ?? s.uri, where: '@' + s.account.acct, replies: s.replies_count, ref: s.url ?? s.uri }));
}
async function hnTopics(): Promise<Topic[]> {
  const r = await http('https://hn.algolia.com/api/v1/search_by_date?query=UX%20design&tags=story&hitsPerPage=20', { json: true, timeout: 10000 });
  return (asJson(r.data)?.hits ?? []).map((h: any): Topic => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
    id: 'hn:' + h.objectID, src: 'hn', title: h.title, text: '', author: h.author, at: h.created_at_i * 1000,
    url: `https://news.ycombinator.com/item?id=${h.objectID}`, where: 'Hacker News', replies: h.num_comments }));
}
async function lemmyTopics(): Promise<Topic[]> {
  const r = await http('https://lemmy.world/api/v3/post/list?community_name=uxdesign&sort=New&limit=15', { json: true, timeout: 10000 });
  return (asJson(r.data)?.posts ?? []).map((p: any): Topic => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
    id: 'lemmy:' + p.post.id, src: 'lemmy', title: p.post.name, text: (p.post.body ?? '').slice(0, 400), author: p.creator.name, at: ago(p.post.published),
    url: p.post.ap_id, where: 'c/uxdesign', replies: p.counts.comments }));
}
async function bskyTopics(): Promise<Topic[]> {
  if (!st.acc.bsky) return [];
  const d = await bskyCall('app.bsky.feed.searchPosts?sort=latest&limit=25&q=' + encodeURIComponent('ux design'));
  return (d.posts ?? []).map((p: any): Topic => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
    id: 'bsky:' + p.uri, src: 'bsky', title: '', text: p.record?.text ?? '', author: p.author.displayName || p.author.handle, at: Date.parse(p.indexedAt),
    url: bskyUrl(p.uri, p.author.handle), where: '@' + p.author.handle, replies: p.replyCount, ref: p.uri, cid: p.cid }));
}
/** All sources in parallel; calls `each` as every one answers so the feed fills progressively. */
export async function discover(each: (list: Topic[]) => void) {
  const all: Topic[] = [];
  const srcs = [redditTopics, mastoTopics, bskyTopics, lemmyTopics, hnTopics];
  let ok = 0;
  await Promise.all(srcs.map((f) => f().then((l) => { ok++; all.push(...l); all.sort((a, b) => b.at - a.at); each([...all]); }).catch(() => {})));
  if (!ok) throw new Error('Nenhuma fonte respondeu agora');
}
/** Reply to a discovered conversation with your account on that network. */
export async function replyTopic(t: Topic, text: string) {
  if (t.src === 'bsky') return bskyPost(text, { root: { uri: t.ref!, cid: t.cid! }, parent: { uri: t.ref!, cid: t.cid! } });
  if (t.src === 'reddit') return redditCall('/api/comment', { thing_id: t.ref!, text });
  if (t.src === 'masto') {
    // a status from another server must first be resolved on yours
    const s = await mastoCall(`/api/v2/search?resolve=true&type=statuses&limit=1&q=${encodeURIComponent(t.ref!)}`);
    const id = s.statuses?.[0]?.id;
    if (!id) throw new Error('Mastodon não achou esse post no seu servidor');
    return mastoPost(text, id);
  }
  throw new Error('Responda direto no site');
}
export const canReply = (t: Topic) => (t.src === 'bsky' && !!st.acc.bsky) || (t.src === 'reddit' && !!st.acc.reddit) || (t.src === 'masto' && !!st.acc.masto);
