import { useSyncExternalStore } from 'react';
import { Browser } from '@capacitor/browser';
import { http, isNative, upload, type Media } from './native';
import { authorize, handleRedirect, REDIRECT, type Pending } from './oauth';

/**
 * Conexões UX: write once, publish on Bluesky, Mastodon and Reddit with your own accounts, and the
 * replies come back here as conversations. Discovery pulls live UX threads from Reddit, Mastodon,
 * Lemmy and Hacker News.
 * Accounts stay on this phone only (localStorage). Every network is called straight from the phone:
 * no server sees your passwords or tokens.
 */

/** networks you can post to: all free, no developer account needed */
export type Net = 'bsky' | 'masto' | 'lemmy' | 'misskey' | 'matrix' | 'tg' | 'discord';
export const NET_NAME: Record<Net | 'reddit' | 'hn', string> = { bsky: 'Bluesky', masto: 'Mastodon', lemmy: 'Lemmy', misskey: 'Misskey', matrix: 'Matrix', tg: 'Telegram', discord: 'Discord', reddit: 'Reddit', hn: 'Hacker News' };

/** What the network's own API says about the connected account (only fields the granted scopes allow). */
export interface Profile { name: string; handle: string; avatar?: string; bio?: string; followers?: number; url: string; at: number }
export interface Accounts {
  bsky?: { handle: string; password: string; did?: string; jwt?: string; profile?: Profile };
  masto?: { instance: string; token: string; acct?: string; clientId?: string; clientSecret?: string; profile?: Profile };
  lemmy?: { instance: string; username: string; password: string; jwt?: string; profile?: Profile };
  misskey?: { instance: string; token: string; profile?: Profile };
  matrix?: { hs: string; userId: string; token: string; rooms: string[]; profile?: Profile };
  tg?: { token: string; chats: string[]; offset?: number; profile?: Profile };
  discord?: { token: string; channels: string[]; profile?: Profile };
}
export interface Target { net: Net; ref: string; cid?: string; url: string; sub?: string; error?: string }
export interface Thread { id: string; at: number; title?: string; text: string; targets: Target[] }
export interface Reply {
  id: string; net: Net; thread: string; author: string; handle?: string; avatar?: string; text: string; at: number; url?: string;
  /** what a reply to this message must point at */
  ref: string; cid?: string; mine?: boolean; depth: number;
}
export interface Topic { id: string; src: Net | 'reddit' | 'hn'; title: string; text: string; author: string; at: number; url: string; where: string; replies?: number; ref?: string; cid?: string }

const K = { acc: 'misanthropy.ux.accounts', th: 'misanthropy.ux.threads', rp: 'misanthropy.ux.replies', seen: 'misanthropy.ux.seen' };
const read = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? '') ?? d; } catch { return d; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full */ } };

interface St { acc: Accounts; threads: Thread[]; replies: Reply[]; seen: string[]; syncing: boolean; lastSync: number }
// Reddit and X logins were dropped (Reddit blocks new apps, X charges per post): forget them
const loadAcc = (): Accounts => { const a = read<Accounts & { reddit?: unknown; x?: unknown }>(K.acc, {}); delete a.reddit; delete a.x; return a; };
let st: St = { acc: loadAcc(), threads: read(K.th, []), replies: read(K.rp, []), seen: read(K.seen, []), syncing: false, lastSync: 0 };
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
async function bskyLogin(handleIn: string, passwordIn: string) {
  // pasting adds a trailing space or newline, and keyboards capitalize: neither is part of the credentials
  const handle = handleIn.trim().replace(/^@/, '').toLowerCase();
  const password = passwordIn.replace(/\s+/g, '');
  const r = await http(BSKY + 'com.atproto.server.createSession', { method: 'POST', json: true, timeout: 15000,
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier: handle, password }) });
  if (r.status !== 200) throw new Error(r.status === 401 ? 'Bluesky: usuário ou senha de app incorretos (use a senha de app com hífens, não a senha da conta)' : `Bluesky ${r.status}`);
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
async function bskyBlob(m: Media, retry = true): Promise<unknown> {
  const a = st.acc.bsky!;
  if (!a.jwt) await bskyLogin(a.handle, a.password);
  const r = await upload(BSKY + 'com.atproto.repo.uploadBlob', { file: m, headers: { Authorization: 'Bearer ' + st.acc.bsky!.jwt } });
  if ((r.status === 400 || r.status === 401) && retry) { await bskyLogin(a.handle, a.password); return bskyBlob(m, false); }
  if (r.status >= 300) throw new Error(`Bluesky: mídia recusada (${asJson(r.data)?.message ?? r.status})`);
  return asJson(r.data).blob;
}
async function bskyPost(text: string, reply?: { root: { uri: string; cid: string }; parent: { uri: string; cid: string } }, media: Media[] = []): Promise<Target> {
  const t = [...text].length > 300 ? [...text].slice(0, 297).join('') + '…' : text;
  const imgs = media.filter((m) => m.type.startsWith('image/')).slice(0, 4);
  // shortcut: Bluesky videos need its separate transcoding service, so only photos go there; add it if videos are wanted
  if (media.length && !imgs.length) throw new Error('Bluesky: só fotos por aqui (vídeo não)');
  const embed = imgs.length ? { $type: 'app.bsky.embed.images', images: await Promise.all(imgs.map(async (m) => ({ alt: '', image: await bskyBlob(m) }))) } : undefined;
  const d = await bskyCall('com.atproto.repo.createRecord', { repo: st.acc.bsky!.did, collection: 'app.bsky.feed.post',
    record: { $type: 'app.bsky.feed.post', text: t, createdAt: new Date().toISOString(), langs: ['pt', 'en'], facets: facets(t), ...(reply ? { reply } : {}), ...(embed ? { embed } : {}) } });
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
async function mastoCall(path: string, body?: Record<string, unknown>): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const a = mInst();
  const r = await http(`https://${a.instance}${path}`, { method: body ? 'POST' : 'GET', json: true, timeout: 15000,
    headers: { Authorization: 'Bearer ' + a.token, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 401) throw new Error('Mastodon: token inválido ou sem permissão de escrita');
  if (r.status >= 300) throw new Error(`Mastodon ${r.status}`);
  return asJson(r.data);
}
async function mastoPost(text: string, replyTo?: string, media: Media[] = []): Promise<Target> {
  const a = mInst();
  const ids = await Promise.all(media.slice(0, 4).map(async (m) => {
    const r = await upload(`https://${a.instance}/api/v2/media`, { file: m, fileKey: 'file', headers: { Authorization: 'Bearer ' + a.token } });
    if (r.status >= 300) throw new Error(`Mastodon: mídia recusada (${r.status})`);
    return String(asJson(r.data).id);
  }));
  // videos are processed after upload (202): the status waits a little for them
  if (media.some((m) => m.type.startsWith('video/'))) await new Promise((r) => setTimeout(r, 4000));
  const d = await mastoCall('/api/v1/statuses', { status: text.slice(0, 500), visibility: 'public', language: 'pt', ...(ids.length ? { media_ids: ids } : {}), ...(replyTo ? { in_reply_to_id: replyTo } : {}) });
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

/* ───────── Lemmy (username + password on any instance, JWT) ───────── */
async function lemmyLogin() {
  const a = st.acc.lemmy!;
  const r = await http(`https://${a.instance}/api/v3/user/login`, { method: 'POST', json: true, timeout: 15000, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username_or_email: a.username, password: a.password }) });
  const d = asJson(r.data);
  if (r.status !== 200 || !d?.jwt) throw new Error(d?.error === 'incorrect_login' ? 'Lemmy: usuário ou senha incorretos' : d?.error === 'missing_totp_token' ? 'Lemmy: contas com 2FA não são suportadas' : `Lemmy: login recusado (${d?.error ?? r.status})`);
  set({ acc: { ...st.acc, lemmy: { ...a, jwt: d.jwt } } });
  return d.jwt as string;
}
async function lemmyCall(path: string, body?: unknown, retry = true): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const a = st.acc.lemmy;
  if (!a) throw new Error('Conecte o Lemmy');
  const jwt = a.jwt ?? (await lemmyLogin());
  const r = await http(`https://${a.instance}/api/v3${path}`, { method: body ? 'POST' : 'GET', json: true, timeout: 15000,
    headers: { Authorization: 'Bearer ' + jwt, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 401 && retry) { await lemmyLogin(); return lemmyCall(path, body, false); }
  const d = asJson(r.data);
  if (r.status >= 300) throw new Error(`Lemmy: ${d?.error ?? r.status}`);
  return d;
}
async function lemmyMedia(m: Media): Promise<string> {
  const a = st.acc.lemmy!;
  const jwt = a.jwt ?? (await lemmyLogin());
  const r = await upload(`https://${a.instance}/pictrs/image`, { file: m, fileKey: 'images[]', headers: { Authorization: 'Bearer ' + jwt, Cookie: 'jwt=' + jwt } });
  const d = asJson(r.data);
  if (r.status >= 300 || !d?.files?.[0]) throw new Error(`Lemmy: mídia recusada (${d?.msg ?? r.status})`);
  return `https://${a.instance}/pictrs/image/${d.files[0].file}`;
}
async function lemmyPost(community: string, title: string, text: string, media: Media[] = []): Promise<Target> {
  const c = await lemmyCall('/community?name=' + encodeURIComponent(community));
  const url = media[0] ? await lemmyMedia(media[0]) : undefined;
  const d = await lemmyCall('/post', { name: title.slice(0, 200), body: text, community_id: c.community_view.community.id, ...(url ? { url } : {}) });
  return { net: 'lemmy', ref: String(d.post_view.post.id), url: d.post_view.post.ap_id, sub: community };
}
async function lemmyReplies(t: Target, thread: string): Promise<Reply[]> {
  const d = await lemmyCall(`/comment/list?post_id=${t.ref}&max_depth=8&sort=Old&limit=200`);
  const me = st.acc.lemmy?.username.toLowerCase();
  return (d.comments ?? []).map((c: any): Reply => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
    id: 'lemmy:' + c.comment.id, net: 'lemmy', thread, author: c.creator.display_name || c.creator.name, handle: '@' + c.creator.name, avatar: c.creator.avatar,
    text: c.comment.content, at: Date.parse(c.comment.published), url: c.comment.ap_id, ref: `${t.ref}:${c.comment.id}`,
    mine: c.creator.name.toLowerCase() === me, depth: Math.max(0, c.comment.path.split('.').length - 2) }));
}
/** ref is "postId" or "postId:commentId" */
const lemmyReply = (ref: string, text: string) => {
  const [post, parent] = ref.split(':');
  return lemmyCall('/comment', { content: text, post_id: Number(post), ...(parent ? { parent_id: Number(parent) } : {}) });
};

/* ───────── Misskey / Sharkey (MiAuth: consent page, no app registration) ───────── */
async function miCall(path: string, body: Record<string, unknown> = {}): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const a = st.acc.misskey;
  if (!a) throw new Error('Conecte o Misskey');
  const r = await http(`https://${a.instance}/api/${path}`, { method: 'POST', json: true, timeout: 15000, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ i: a.token, ...body }) });
  const d = asJson(r.data);
  if (r.status >= 300) throw new Error(`Misskey: ${d?.error?.message ?? r.status}`);
  return d;
}
async function miPost(text: string, replyId?: string, media: Media[] = []): Promise<Target> {
  const a = st.acc.misskey!;
  const fileIds = await Promise.all(media.slice(0, 16).map(async (m) => {
    const r = await upload(`https://${a.instance}/api/drive/files/create`, { file: m, fileKey: 'file', fields: { i: a.token } });
    if (r.status >= 300) throw new Error(`Misskey: mídia recusada (${r.status})`);
    return asJson(r.data).id as string;
  }));
  const d = await miCall('notes/create', { text: text.slice(0, 3000) || null, visibility: 'public', ...(fileIds.length ? { fileIds } : {}), ...(replyId ? { replyId } : {}) });
  return { net: 'misskey', ref: d.createdNote.id, url: `https://${st.acc.misskey!.instance}/notes/${d.createdNote.id}` };
}
async function miReplies(t: Target, thread: string): Promise<Reply[]> {
  const out: Reply[] = [];
  const walk = async (id: string, depth: number) => {
    if (depth > 4) return;
    const list = await miCall('notes/replies', { noteId: id, limit: 100 });
    for (const n of list) {
      out.push({ id: 'misskey:' + n.id, net: 'misskey', thread, author: n.user.name || n.user.username, handle: '@' + n.user.username + (n.user.host ? '@' + n.user.host : ''),
        avatar: n.user.avatarUrl, text: n.text ?? '', at: Date.parse(n.createdAt), url: `https://${st.acc.misskey!.instance}/notes/${n.id}`, ref: n.id,
        mine: !n.user.host && n.user.username === st.acc.misskey?.profile?.handle.slice(1).split('@')[0], depth });
      if (n.repliesCount) await walk(n.id, depth + 1);
    }
  };
  await walk(t.ref, 0);
  return out;
}

/* ───────── Matrix (any homeserver, password login, rooms you choose) ───────── */
async function mxCall(path: string, method: 'GET' | 'POST' | 'PUT' = 'GET', body?: unknown): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const a = st.acc.matrix;
  if (!a) throw new Error('Conecte o Matrix');
  const r = await http(`https://${a.hs}/_matrix/client/v3${path}`, { method, json: true, timeout: 15000,
    headers: { Authorization: 'Bearer ' + a.token, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const d = asJson(r.data);
  if (r.status === 401) throw new Error('Matrix: sessão expirou, conecte de novo');
  if (r.status >= 300) throw new Error(`Matrix: ${d?.error ?? r.status}`);
  return d;
}
async function mxSend(room: string, text: string, replyTo?: string): Promise<Target> {
  const content = { msgtype: 'm.text', body: text, ...(replyTo ? { 'm.relates_to': { 'm.in_reply_to': { event_id: replyTo } } } : {}) };
  const d = await mxCall(`/rooms/${encodeURIComponent(room)}/send/m.room.message/${crypto.randomUUID()}`, 'PUT', content);
  return { net: 'matrix', ref: `${room}|${d.event_id}`, url: `https://matrix.to/#/${room}/${d.event_id}`, sub: room };
}
async function mxMedia(room: string, m: Media) {
  const a = st.acc.matrix!;
  const r = await upload(`https://${a.hs}/_matrix/media/v3/upload?filename=${encodeURIComponent(m.name)}`, { file: m, headers: { Authorization: 'Bearer ' + a.token } });
  if (r.status >= 300) throw new Error(`Matrix: mídia recusada (${r.status})`);
  const kind = m.type.startsWith('video/') ? 'm.video' : m.type.startsWith('image/') ? 'm.image' : 'm.file';
  await mxCall(`/rooms/${encodeURIComponent(room)}/send/m.room.message/${crypto.randomUUID()}`, 'PUT',
    { msgtype: kind, body: m.name, url: asJson(r.data).content_uri, info: { mimetype: m.type, size: m.blob.size } });
}
async function mxPost(alias: string, text: string, media: Media[] = []) {
  const j = await mxCall(`/join/${encodeURIComponent(alias)}`, 'POST', {});
  for (const m of media) await mxMedia(j.room_id, m);
  const t = await mxSend(j.room_id, text || '​');
  return { ...t, sub: alias };
}
/** a chat room has no threads: everything others said after your message is the conversation */
async function mxReplies(t: Target, thread: string): Promise<Reply[]> {
  const [room, ev] = t.ref.split('|');
  const d = await mxCall(`/rooms/${encodeURIComponent(room)}/messages?dir=b&limit=80`);
  const out: Reply[] = [];
  for (const e of d.chunk ?? []) {
    if (e.event_id === ev) break;
    if (e.type !== 'm.room.message' || !e.content?.body) continue;
    out.push({ id: 'matrix:' + e.event_id, net: 'matrix', thread, author: e.sender.slice(1).split(':')[0], handle: e.sender, text: e.content.body.replace(/^(> .*\n)+\n/, ''),
      at: e.origin_server_ts, url: `https://matrix.to/#/${room}/${e.event_id}`, ref: `${room}|${e.event_id}`, mine: e.sender === st.acc.matrix?.userId, depth: 0 });
  }
  return out.reverse();
}

/* ───────── Telegram (your bot, in the groups/channels you add it to) ───────── */
const TG_BUF = 'misanthropy.ux.tg';
interface TgMsg { chat: string; id: number; reply?: number; from: string; text: string; at: number }
async function tgCall(method: string, body?: Record<string, unknown>): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const a = st.acc.tg;
  if (!a) throw new Error('Conecte o Telegram');
  const r = await http(`https://api.telegram.org/bot${a.token}/${method}`, { method: 'POST', json: true, timeout: 15000, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) });
  const d = asJson(r.data);
  if (!d?.ok) throw new Error('Telegram: ' + (d?.description ?? r.status));
  return d.result;
}
async function tgPost(chat: string, text: string, replyTo?: number, media: Media[] = []): Promise<Target> {
  let m: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  // one photo or video carries the text as its caption when it fits (1024 chars); otherwise the text follows it
  for (const [i, f] of media.entries()) {
    const video = f.type.startsWith('video/');
    const cap = i === media.length - 1 && text.length <= 1024 ? text : '';
    const r = await upload(`https://api.telegram.org/bot${st.acc.tg!.token}/${video ? 'sendVideo' : 'sendPhoto'}`, { file: f, fileKey: video ? 'video' : 'photo', fields: { chat_id: chat, ...(cap ? { caption: cap } : {}) } });
    const d = asJson(r.data);
    if (!d?.ok) throw new Error('Telegram: ' + (d?.description ?? r.status));
    m = d.result;
    if (cap) text = '';
  }
  if (text || !m) m = await tgCall('sendMessage', { chat_id: chat, text: text.slice(0, 4096), ...(replyTo ? { reply_parameters: { message_id: replyTo } } : {}) });
  const c = String(m.chat.id);
  return { net: 'tg', ref: `${c}|${m.message_id}`, url: m.chat.username ? `https://t.me/${m.chat.username}/${m.message_id}` : 'https://t.me/', sub: chat };
}
/** the bot's inbox is one queue: drained once per sync into a local buffer the threads read from */
let tgPullP: Promise<TgMsg[]> | null = null;
const tgPull = () => (tgPullP ??= (async () => {
  const buf = read<TgMsg[]>(TG_BUF, []);
  const ups = await tgCall('getUpdates', { offset: st.acc.tg!.offset ?? 0, timeout: 0, allowed_updates: ['message', 'channel_post'] });
  for (const u of ups) {
    const m = u.message ?? u.channel_post;
    if (m?.text) buf.push({ chat: String(m.chat.id), id: m.message_id, reply: m.reply_to_message?.message_id, from: m.from ? [m.from.first_name, m.from.last_name].filter(Boolean).join(' ') : m.chat.title, text: m.text, at: m.date * 1000 });
  }
  if (ups.length) set({ acc: { ...st.acc, tg: { ...st.acc.tg!, offset: ups[ups.length - 1].update_id + 1 } } });
  write(TG_BUF, buf.slice(-600));
  return buf;
})().finally(() => setTimeout(() => { tgPullP = null; }, 5000)));
async function tgReplies(t: Target, thread: string): Promise<Reply[]> {
  const [chat, id] = t.ref.split('|');
  const buf = (await tgPull()).filter((m) => m.chat === chat);
  const known = new Map<number, number>([[Number(id), -1]]);
  const out: Reply[] = [];
  for (const m of buf) if (m.reply !== undefined && known.has(m.reply)) {
    const depth = known.get(m.reply)! + 1;
    known.set(m.id, depth);
    out.push({ id: `tg:${chat}:${m.id}`, net: 'tg', thread, author: m.from, text: m.text, at: m.at, url: 'https://t.me/', ref: `${chat}|${m.id}`, depth });
  }
  return out;
}

/* ───────── Discord (your bot, in the channels you choose) ───────── */
async function dcCall(path: string, body?: unknown): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const a = st.acc.discord;
  if (!a) throw new Error('Conecte o Discord');
  const r = await http('https://discord.com/api/v10' + path, { method: body ? 'POST' : 'GET', json: true, timeout: 15000,
    headers: { Authorization: 'Bot ' + a.token, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const d = asJson(r.data);
  if (r.status === 401) throw new Error('Discord: token do bot inválido');
  if (r.status === 403) throw new Error('Discord: o bot não tem permissão nesse canal');
  if (r.status >= 300) throw new Error(`Discord: ${d?.message ?? r.status}`);
  return d;
}
async function dcPost(channel: string, text: string, replyTo?: string, media: Media[] = []): Promise<Target> {
  const payload = { content: text.slice(0, 2000), ...(replyTo ? { message_reference: { message_id: replyTo } } : {}) };
  let m;
  if (media.length) {
    // shortcut: one attachment per message, the rest go as follow-up messages; batch them if albums matter
    for (const [i, f] of media.entries()) {
      const r = await upload(`https://discord.com/api/v10/channels/${channel}/messages`, { file: f, fileKey: 'files[0]', headers: { Authorization: 'Bot ' + st.acc.discord!.token },
        fields: { payload_json: JSON.stringify(i === 0 ? payload : {}) } });
      if (r.status >= 300) throw new Error(`Discord: mídia recusada (${asJson(r.data)?.message ?? r.status})`);
      m ??= asJson(r.data);
    }
  } else m = await dcCall(`/channels/${channel}/messages`, payload);
  return { net: 'discord', ref: `${channel}|${m.id}`, url: `https://discord.com/channels/${m.guild_id ?? '@me'}/${channel}/${m.id}`, sub: channel };
}
async function dcReplies(t: Target, thread: string): Promise<Reply[]> {
  const [ch, id] = t.ref.split('|');
  const list = ((await dcCall(`/channels/${ch}/messages?after=${id}&limit=100`)) as any[]).reverse(); // eslint-disable-line @typescript-eslint/no-explicit-any
  const known = new Map<string, number>([[id, -1]]);
  const out: Reply[] = [];
  for (const m of list) {
    const to = m.message_reference?.message_id;
    if (!to || !known.has(to)) continue;
    const depth = known.get(to)! + 1;
    known.set(m.id, depth);
    out.push({ id: 'discord:' + m.id, net: 'discord', thread, author: m.author.global_name || m.author.username, handle: '@' + m.author.username,
      avatar: m.author.avatar ? `https://cdn.discordapp.com/avatars/${m.author.id}/${m.author.avatar}.png?size=64` : undefined,
      text: m.content, at: Date.parse(m.timestamp), url: `https://discord.com/channels/${m.guild_id ?? '@me'}/${ch}/${m.id}`, ref: `${ch}|${m.id}`, mine: !!m.author.bot && m.author.id === st.acc.discord?.profile?.url.split('/').pop(), depth });
  }
  return out;
}

/* ───────── identity: the profile each network reports for the connected account ───────── */
async function fetchProfile(net: Net): Promise<Profile> {
  const at = Date.now();
  if (net === 'bsky') {
    const d = await bskyCall('app.bsky.actor.getProfile?actor=' + encodeURIComponent(st.acc.bsky!.did ?? st.acc.bsky!.handle));
    return { name: d.displayName || d.handle, handle: '@' + d.handle, avatar: d.avatar, bio: d.description, followers: d.followersCount, url: 'https://bsky.app/profile/' + d.handle, at };
  }
  if (net === 'masto') {
    const d = await mastoCall('/api/v1/accounts/verify_credentials');
    return { name: d.display_name || d.username, handle: `@${d.acct}@${st.acc.masto!.instance}`, avatar: d.avatar, bio: plain(d.note ?? ''), followers: d.followers_count, url: d.url, at };
  }
  if (net === 'misskey') {
    const d = await miCall('i');
    return { name: d.name || d.username, handle: `@${d.username}@${st.acc.misskey!.instance}`, avatar: d.avatarUrl, bio: d.description ?? undefined, followers: d.followersCount, url: `https://${st.acc.misskey!.instance}/@${d.username}`, at };
  }
  if (net === 'matrix') {
    const a = st.acc.matrix!;
    const d = await mxCall('/profile/' + encodeURIComponent(a.userId));
    return { name: d.displayname || a.userId.slice(1).split(':')[0], handle: a.userId, bio: `Salas: ${a.rooms.join(', ')}`, url: 'https://matrix.to/#/' + a.userId, at };
  }
  if (net === 'tg') {
    const d = await tgCall('getMe');
    return { name: d.first_name, handle: '@' + d.username, bio: `Envia para: ${st.acc.tg!.chats.join(', ')}`, url: 'https://t.me/' + d.username, at };
  }
  if (net === 'discord') {
    const d = await dcCall('/users/@me');
    return { name: d.global_name || d.username, handle: '@' + d.username, avatar: d.avatar ? `https://cdn.discordapp.com/avatars/${d.id}/${d.avatar}.png?size=256` : undefined,
      bio: `Canais: ${st.acc.discord!.channels.join(', ')}`, url: 'https://discord.com/users/' + d.id, at };
  }
  const d = (await lemmyCall('/site')).my_user.local_user_view;
  const a = st.acc.lemmy!;
  return { name: d.person.display_name || d.person.name, handle: `@${d.person.name}@${a.instance}`, avatar: d.person.avatar, bio: d.person.bio,
    url: d.person.actor_id, at };
}
/** Refreshes the identity cards that are older than six hours (or all, when forced). */
export async function refreshProfiles(force = false) {
  const nets = (Object.keys(st.acc) as Net[]).filter((n) => force || Date.now() - (st.acc[n]?.profile?.at ?? 0) > 6 * 3600e3);
  await Promise.allSettled(nets.map(async (n) => {
    const profile = await fetchProfile(n);
    if (st.acc[n]) set({ acc: { ...st.acc, [n]: { ...st.acc[n], profile } } });
  }));
}

/* ───────── accounts ───────── */
const form = (o: Record<string, string>) => new URLSearchParams(o).toString();
const drop = (net: Net) => { const acc = { ...st.acc }; delete acc[net]; set({ acc }); };
const cleanHost = (v: string) => v.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^@?[^@]*@/, '').toLowerCase();

/** Bluesky: handle + app password (its OAuth needs client metadata published on a web domain this app does not have). */
export async function connectBsky(handle: string, password: string) {
  await bskyLogin(handle, password);
  await refreshProfiles(true);
}

/** Mastodon: registers this app on the person's server, then the standard consent page (PKCE where the server supports it). */
export async function connectMasto(instanceIn: string) {
  const instance = cleanHost(instanceIn);
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(instance)) throw new Error('Informe o servidor, ex.: mastodon.social');
  const reg = await http(`https://${instance}/api/v1/apps`, { method: 'POST', json: true, timeout: 15000, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_name: 'Misanthropy', redirect_uris: REDIRECT, scopes: 'read write' }) });
  const app = asJson(reg.data);
  if (reg.status !== 200 || !app?.client_id) throw new Error(`Mastodon: ${instance} recusou o registro do app (${reg.status})`);
  const { code, pending } = await authorize('masto', (p) => `https://${instance}/oauth/authorize?` + form({
    response_type: 'code', client_id: app.client_id, redirect_uri: p.redirect, scope: 'read write', state: p.state, code_challenge: p.challenge, code_challenge_method: 'S256' }),
  { instance, clientId: app.client_id, clientSecret: app.client_secret });
  await finish(code, pending);
}

const list = (v: string) => v.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);

/** Misskey/Sharkey: MiAuth consent page; the app asks the server whether you approved. */
let miCheck: (() => void) | null = null;
export function miauthReturned() { if (isNative) Browser.close().catch(() => {}); miCheck?.(); }
export async function connectMisskey(instanceIn: string) {
  const instance = cleanHost(instanceIn);
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(instance)) throw new Error('Informe o servidor, ex.: misskey.io');
  const session = crypto.randomUUID();
  const url = `https://${instance}/miauth/${session}?` + form({ name: 'Misanthropy', permission: 'read:account,write:notes', callback: 'app812://miauth' });
  if (isNative) await Browser.open({ url, toolbarColor: '#000000' }); else window.open(url, '_blank', 'noopener');
  const until = Date.now() + 5 * 60e3;
  try {
    while (Date.now() < until) {
      await new Promise<void>((r) => { const t = setTimeout(r, 2500); miCheck = () => { clearTimeout(t); r(); }; });
      const r = await http(`https://${instance}/api/miauth/${session}/check`, { method: 'POST', json: true, timeout: 10000, headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => null);
      const d = r && asJson(r.data);
      if (d?.ok && d.token) {
        set({ acc: { ...st.acc, misskey: { instance, token: d.token } } });
        try { await refreshProfiles(true); } catch (e) { drop('misskey'); throw e; }
        return;
      }
    }
  } finally { miCheck = null; }
  throw new Error('Misskey: autorização não concluída');
}

/** Matrix: any homeserver; the rooms are joined (if needed) when you first post. */
export async function connectMatrix(hsIn: string, user: string, password: string, rooms: string) {
  const hs = cleanHost(hsIn);
  const r = await http(`https://${hs}/_matrix/client/v3/login`, { method: 'POST', json: true, timeout: 15000, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'm.login.password', identifier: { type: 'm.id.user', user: user.trim() }, password, initial_device_display_name: 'Misanthropy' }) });
  const d = asJson(r.data);
  if (r.status !== 200 || !d?.access_token) throw new Error(r.status === 403 ? 'Matrix: usuário ou senha incorretos' : `Matrix: ${d?.error ?? r.status}`);
  const rs = list(rooms).map((x) => (x.startsWith('#') || x.startsWith('!') ? x : '#' + x));
  set({ acc: { ...st.acc, matrix: { hs, userId: d.user_id, token: d.access_token, rooms: rs } } });
  try { await refreshProfiles(true); } catch (e) { drop('matrix'); throw e; }
}

/** Telegram: a bot from @BotFather, added to the groups or channels it should post in. */
export async function connectTelegram(token: string, chats: string) {
  set({ acc: { ...st.acc, tg: { token: token.trim(), chats: list(chats) } } });
  try { await refreshProfiles(true); if (!st.acc.tg?.profile) throw new Error('Telegram: token do bot inválido'); } catch (e) { drop('tg'); throw e; }
}

/** Discord: a bot of yours, invited to the server, posting in the channel IDs given. */
export async function connectDiscord(token: string, channels: string) {
  set({ acc: { ...st.acc, discord: { token: token.trim(), channels: list(channels) } } });
  try { await refreshProfiles(true); if (!st.acc.discord?.profile) throw new Error('Discord: token do bot inválido'); } catch (e) { drop('discord'); throw e; }
}

/** Lemmy: any instance, username and password (Lemmy has no OAuth). */
export async function connectLemmy(instanceIn: string, username: string, password: string) {
  const instance = cleanHost(instanceIn);
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(instance)) throw new Error('Informe a instância, ex.: lemmy.world');
  set({ acc: { ...st.acc, lemmy: { instance, username: username.trim().replace(/^@/, ''), password } } });
  try { await lemmyLogin(); await refreshProfiles(true); } catch (e) { drop('lemmy'); throw e; }
}

/** Redeems the authorization code, stores the session, reads the profile. Undone if anything fails. */
async function finish(code: string, p: Pending) {
  const net = p.net as Net;
  try {
    if (net === 'masto') {
      const r = await http(`https://${p.extra.instance}/oauth/token`, { method: 'POST', json: true, timeout: 15000, headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form({ grant_type: 'authorization_code', code, client_id: p.extra.clientId, client_secret: p.extra.clientSecret, redirect_uri: REDIRECT, code_verifier: p.verifier, scope: 'read write' }) });
      const d = asJson(r.data);
      if (r.status !== 200 || !d?.access_token) throw new Error('Mastodon: ' + (d?.error_description ?? 'token recusado'));
      set({ acc: { ...st.acc, masto: { instance: p.extra.instance, token: d.access_token, clientId: p.extra.clientId, clientSecret: p.extra.clientSecret } } });
    } else throw new Error('Rede desconhecida');
    await refreshProfiles(true);
    if (!st.acc[net]?.profile) throw new Error(`${NET_NAME[net]}: conectado, mas o perfil não pôde ser lido`);
    if (net === 'masto') set({ acc: { ...st.acc, masto: { ...st.acc.masto!, acct: st.acc.masto!.profile!.handle.slice(1).split('@')[0] } } });
  } catch (e) { drop(net); throw e; }
}

/** App.tsx forwards app812://oauth here. Finishes a flow the app was killed in the middle of. */
let lateDone: ((r: { net: Net; error?: string }) => void) | null = null;
export const onLateOAuth = (f: typeof lateDone) => { lateDone = f; };
export function completeOAuth(url: string) {
  const late = handleRedirect(url);
  if (late) finish(late.code, late.pending).then(() => lateDone?.({ net: late.pending.net as Net }), (e) => lateDone?.({ net: late.pending.net as Net, error: (e as Error).message }));
}

/** Revokes the token where the network offers it, then forgets the account on this phone. */
export async function disconnect(net: Net) {
  const a = st.acc;
  try {
    if (net === 'masto' && a.masto?.clientId) await http(`https://${a.masto.instance}/oauth/revoke`, { method: 'POST', timeout: 8000, headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form({ client_id: a.masto.clientId, client_secret: a.masto.clientSecret ?? '', token: a.masto.token }) });
    if (net === 'matrix' && a.matrix) await mxCall('/logout', 'POST', {});
  } catch { /* offline: the token still dies with the account removed here */ }
  drop(net);
}

/* ───────── publish, reply, sync ───────── */
export async function publish(o: { title: string; text: string; nets: Net[]; subs: string[]; media?: Media[] }): Promise<Thread> {
  const body = o.title ? `${o.title}\n\n${o.text}` : o.text;
  const md = o.media ?? [];
  const jobs: Promise<Target>[] = [];
  for (const n of o.nets) {
    if (n === 'bsky') jobs.push(bskyPost(body, undefined, md));
    if (n === 'masto') jobs.push(mastoPost(body, undefined, md));
    if (n === 'misskey') jobs.push(miPost(body, undefined, md));
    if (n === 'matrix') for (const r of st.acc.matrix?.rooms ?? []) jobs.push(mxPost(r, body, md));
    if (n === 'tg') for (const c of st.acc.tg?.chats ?? []) jobs.push(tgPost(c, body, undefined, md));
    if (n === 'discord') for (const c of st.acc.discord?.channels ?? []) jobs.push(dcPost(c, body, undefined, md));
    // Lemmy needs a title: without one, the first line of the message is used
    if (n === 'lemmy') for (const s of o.subs) jobs.push(lemmyPost(s, o.title || o.text.split('\n')[0].slice(0, 120) || 'Foto', o.text, md));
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
export async function reply(to: { net: Net; ref: string; cid?: string; thread: string }, text: string, md: Media[] = []) {
  const th = st.threads.find((t) => t.id === to.thread);
  if (to.net === 'bsky') {
    const root = th?.targets.find((t) => t.net === 'bsky');
    await bskyPost(text, { root: { uri: root?.ref ?? to.ref, cid: root?.cid ?? to.cid! }, parent: { uri: to.ref, cid: to.cid! } }, md);
  } else if (to.net === 'masto') await mastoPost(text, to.ref, md);
  else if (to.net === 'misskey') await miPost(text, to.ref, md);
  else if (to.net === 'matrix') { const [room, ev] = to.ref.split('|'); for (const m of md) await mxMedia(room, m); if (text) await mxSend(room, text, ev); }
  else if (to.net === 'tg') { const [chat, id] = to.ref.split('|'); await tgPost(chat, text, Number(id), md); }
  else if (to.net === 'discord') { const [ch, id] = to.ref.split('|'); await dcPost(ch, text, id, md); }
  // Lemmy comments are markdown: a photo or video goes in as its uploaded link
  else await lemmyReply(to.ref, [text, ...(await Promise.all(md.map(lemmyMedia))).map((u) => `![](${u})`)].filter(Boolean).join('\n\n'));
  await sync();
}

let syncP: Promise<number> | null = null;
/** Every target of every thread in parallel; returns how many new replies arrived. */
export function sync(): Promise<number> {
  syncP ??= (async () => {
    set({ syncing: true });
    const known = new Set(st.replies.map((r) => r.id));
    const jobs = st.threads.slice(0, 30).flatMap((th) => th.targets.filter((t) => st.acc[t.net]).map((t) =>
      (t.net === 'bsky' ? bskyReplies(t, th.id) : t.net === 'masto' ? mastoReplies(t, th.id)
        : t.net === 'misskey' ? miReplies(t, th.id) : t.net === 'matrix' ? mxReplies(t, th.id) : t.net === 'tg' ? tgReplies(t, th.id)
        : t.net === 'discord' ? dcReplies(t, th.id) : lemmyReplies(t, th.id))));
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
  if (t.src === 'lemmy' && st.acc.lemmy?.instance === 'lemmy.world') return lemmyReply(t.id.slice(6), text);
  if (t.src === 'masto') {
    // a status from another server must first be resolved on yours
    const s = await mastoCall(`/api/v2/search?resolve=true&type=statuses&limit=1&q=${encodeURIComponent(t.ref!)}`);
    const id = s.statuses?.[0]?.id;
    if (!id) throw new Error('Mastodon não achou esse post no seu servidor');
    return mastoPost(text, id);
  }
  throw new Error('Responda direto no site');
}
export const canReply = (t: Topic) => (t.src === 'bsky' && !!st.acc.bsky) || (t.src === 'lemmy' && st.acc.lemmy?.instance === 'lemmy.world') || (t.src === 'masto' && !!st.acc.masto);
