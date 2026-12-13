// Misanthropy activity bot: the app reports what its user does; this function stores it and posts a
// formatted digest to the user's own Telegram bot. The bot token lives only here and in the table
// (no client can read it back). One Telegram message per user per 15 s at most: calls in between
// only store, and the next call sends everything unsent as one grouped digest.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { esc, formatDigest, isKind, sampleEvents, type ActEvent } from './format.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const fail = (error: string, status = 400, extra: Record<string, unknown> = {}) => json({ error, ...extra }, status);

const RATE_MS = 15_000;
const MAX_EVENTS = 50;
const TOKEN_RE = /^\d{5,15}:[A-Za-z0-9_-]{30,60}$/;
const CHAT_RE = /^-?\d{1,20}$/;
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });

interface TgRes { ok: boolean; result?: any; error_code?: number; description?: string } // eslint-disable-line @typescript-eslint/no-explicit-any
async function tg(token: string, method: string, body: Record<string, unknown> = {}): Promise<TgRes> {
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000),
    });
    return (await r.json().catch(() => null)) ?? { ok: false, error_code: r.status, description: `HTTP ${r.status}` };
  } catch (e) {
    return { ok: false, error_code: 0, description: e instanceof Error ? e.message : 'network' };
  }
}
const send = (token: string, chat: string, html: string, silent = true) =>
  tg(token, 'sendMessage', { chat_id: chat, text: html, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, disable_notification: silent });

const cleanName = (x: unknown) => (typeof x === 'string' && x.trim() ? x.trim().slice(0, 40) : undefined);
const cleanTz = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(-840, Math.min(840, Math.round(x))) : undefined);

interface Bot { bot_token: string; bot_username: string | null; chat_id: string | null; display_name: string | null; enabled: boolean; last_sent_at: string | null; last_error: string | null }
const getBot = async (uid: string) =>
  (await admin.from('mz_activity_bots').select('bot_token, bot_username, chat_id, display_name, enabled, last_sent_at, last_error').eq('user_id', uid).maybeSingle()).data as Bot | null;

/** Takes the 15 s send slot atomically; null when it is taken (returns seconds to wait instead). */
async function claim(uid: string, bot: Bot): Promise<number | null> {
  const now = Date.now();
  const cutoff = new Date(now - RATE_MS).toISOString();
  const { data } = await admin.from('mz_activity_bots').update({ last_sent_at: new Date(now).toISOString() })
    .eq('user_id', uid).or(`last_sent_at.is.null,last_sent_at.lt.${cutoff}`).select('user_id');
  if (data?.length) return null;
  const last = bot.last_sent_at ? Date.parse(bot.last_sent_at) : now;
  return Math.max(1, Math.ceil((last + RATE_MS - now) / 1000));
}

/** Sends every unsent event of the last 2 days as one digest (if the slot is free). */
async function flush(uid: string, bot: Bot, tz?: number) {
  if (!bot.enabled || !bot.chat_id) return { sent: false, reason: bot.chat_id ? 'disabled' : 'no_chat' };
  const since = new Date(Date.now() - 2 * 86400e3).toISOString();
  const { data: rows } = await admin.from('mz_activity_events').select('id, kind, text, meta, at')
    .eq('user_id', uid).eq('sent', false).gt('at', since).order('at', { ascending: true }).limit(200);
  if (!rows?.length) return { sent: false, reason: 'nothing' };
  const wait = await claim(uid, bot);
  if (wait !== null) return { sent: false, reason: 'rate_limited', retry_in: wait, pending: rows.length };
  const html = formatDigest(rows as ActEvent[], { name: bot.display_name, tz });
  const loud = rows.some((r) => r.kind === 'error');
  let res = await send(bot.bot_token, bot.chat_id, html, !loud);
  // never lose a digest to a formatting slip: retry as plain text
  if (!res.ok && res.error_code === 400 && /parse entities/i.test(res.description ?? '')) {
    res = await tg(bot.bot_token, 'sendMessage', { chat_id: bot.chat_id, text: html.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&'), disable_notification: !loud });
  }
  if (!res.ok) {
    // 401 = token revoked, 403 = the user blocked the bot: nothing will get through until they act,
    // so pause the feed (the app stops sending and shows last_error) instead of piling up events
    const dead = res.error_code === 401 || res.error_code === 403;
    await admin.from('mz_activity_bots').update({ last_error: `${res.error_code}: ${res.description}`.slice(0, 300), ...(dead ? { enabled: false } : {}) }).eq('user_id', uid);
    return { sent: false, reason: 'telegram', telegram_error: res.description, code: res.error_code, pending: rows.length, ...(dead ? { enabled: false } : {}) };
  }
  await admin.from('mz_activity_events').update({ sent: true }).in('id', rows.map((r) => r.id));
  if (bot.last_error) await admin.from('mz_activity_bots').update({ last_error: null }).eq('user_id', uid);
  return { sent: true, count: rows.length };
}

function validEvents(raw: unknown): { events?: Record<string, unknown>[]; error?: string; index?: number } {
  if (raw === undefined) return { events: [] };
  if (!Array.isArray(raw)) return { error: 'events_not_array' };
  if (raw.length > MAX_EVENTS) return { error: 'too_many_events', index: MAX_EVENTS };
  const now = Date.now();
  const out: Record<string, unknown>[] = [];
  for (const [i, e] of raw.entries()) {
    if (!e || typeof e !== 'object') return { error: 'bad_event', index: i };
    const { kind, text, meta, at } = e as Record<string, unknown>;
    if (!isKind(kind)) return { error: 'bad_kind', index: i };
    if (typeof text !== 'string' || !text.trim()) return { error: 'empty_text', index: i };
    if (text.length > 500) return { error: 'text_too_long', index: i };
    let m: unknown = null;
    if (meta !== undefined && meta !== null) {
      if (typeof meta !== 'object' || Array.isArray(meta)) return { error: 'bad_meta', index: i };
      if (JSON.stringify(meta).length > 2000) return { error: 'meta_too_big', index: i };
      m = meta;
    }
    const t = typeof at === 'number' ? at : typeof at === 'string' ? Date.parse(at) : NaN;
    const when = Number.isFinite(t) && t > now - 7 * 86400e3 && t < now + 60e3 ? t : now;
    out.push({ kind, text: text.trim(), meta: m, at: new Date(when).toISOString() });
  }
  return { events: out };
}

/** The private chat that most recently wrote to the bot. getUpdates WITHOUT an offset confirms
 *  nothing, so an app polling the same bot (UX connections) still receives every update. */
async function findChat(token: string): Promise<{ id?: string; name?: string; error?: string }> {
  const r = await tg(token, 'getUpdates', { timeout: 0, limit: 100, allowed_updates: ['message'] });
  if (!r.ok) return { error: r.error_code === 409 ? 'webhook_set' : 'telegram', name: r.description };
  for (const u of [...(r.result ?? [])].reverse()) {
    const c = u.message?.chat;
    if (c?.type === 'private') return { id: String(c.id), name: c.first_name ?? c.username };
  }
  return {};
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail('method', 405);
  if (Number(req.headers.get('content-length') ?? 0) > 64_000) return fail('too_large', 413);
  const jwt = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: auth } = await admin.auth.getUser(jwt);
  const uid = auth?.user?.id;
  if (!uid) return fail('auth', 401);
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return fail('bad_json'); }
  if (!body || typeof body !== 'object') return fail('bad_json');
  const action = typeof body.action === 'string' ? body.action : 'ingest';
  const name = cleanName(body.name);
  const tz = cleanTz(body.tz);

  if (action === 'ingest') {
    const v = validEvents(body.events);
    if (v.error) return fail(v.error, 400, { index: v.index });
    const bot = await getBot(uid);
    if (!bot) return json({ stored: 0, linked: false });
    if (!bot.enabled) return json({ stored: 0, linked: true, enabled: false });
    if (v.events!.length) {
      const { error } = await admin.from('mz_activity_events').insert(v.events!.map((e) => ({ ...e, user_id: uid })));
      if (error) return fail('store_failed', 500);
    }
    // keep the table small: a week of history per user (pruned on about one call in ten)
    if (Math.random() < 0.1) await admin.from('mz_activity_events').delete().eq('user_id', uid).lt('at', new Date(Date.now() - 7 * 86400e3).toISOString());
    if (name && name !== bot.display_name) {
      await admin.from('mz_activity_bots').update({ display_name: name, updated_at: new Date().toISOString() }).eq('user_id', uid);
      bot.display_name = name;
    }
    return json({ stored: v.events!.length, linked: true, enabled: true, ...(await flush(uid, bot, tz)) });
  }

  if (action === 'status') {
    const bot = await getBot(uid);
    if (!bot) return json({ linked: false, has_token: false });
    const { count } = await admin.from('mz_activity_events').select('id', { count: 'exact', head: true }).eq('user_id', uid).eq('sent', false);
    return json({ linked: !!bot.chat_id, has_token: true, enabled: bot.enabled, chat_id: bot.chat_id, bot_username: bot.bot_username, display_name: bot.display_name, last_sent_at: bot.last_sent_at, last_error: bot.last_error, pending: count ?? 0 });
  }

  if (action === 'link') {
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    if (!TOKEN_RE.test(token)) return fail('invalid_token');
    const me = await tg(token, 'getMe');
    if (!me.ok || !me.result?.is_bot) return fail(me.error_code === 0 ? 'telegram_unreachable' : 'invalid_token', 400, { telegram_error: me.description });
    const username = String(me.result.username ?? '');
    let chat: { id?: string; name?: string; error?: string } = {};
    const given = typeof body.chatId === 'string' || typeof body.chatId === 'number' ? String(body.chatId) : '';
    if (given) {
      if (!CHAT_RE.test(given)) return fail('bad_chat_id');
      const c = await tg(token, 'getChat', { chat_id: given });
      if (!c.ok) return fail('chat_not_found', 400, { telegram_error: c.description, bot_username: username });
      chat = { id: String(c.result.id), name: c.result.first_name ?? c.result.title };
    } else {
      // the app sends chatId when it already polls this bot itself (appPolls); the lookup below
      // reads without confirming anything either way, so it can never steal the app's updates
      chat = await findChat(token);
      if (chat.error) return fail(chat.error, 400, { telegram_error: chat.name, bot_username: username });
    }
    const row = { user_id: uid, bot_token: token, bot_username: username, chat_id: chat.id ?? null, display_name: name ?? null, enabled: true, last_error: null, updated_at: new Date().toISOString() };
    const { error } = await admin.from('mz_activity_bots').upsert(row, { onConflict: 'user_id' });
    if (error) return fail('store_failed', 500);
    if (!chat.id) return json({ linked: false, has_token: true, bot_username: username, reason: 'no_chat' });
    const who = esc(name ?? 'you');
    const hello = await send(token, chat.id, `<b>⚡ Void link established ✓</b>\n\nFrom now on this bot posts what <b>${who}</b> does in Misanthropy: water, training, protocols, tools, music and errors, as short live digests.\n\n<i>Turn it off anytime in the app: Settings → Activity bot.</i>`, false);
    if (!hello.ok) {
      await admin.from('mz_activity_bots').update({ last_error: `${hello.error_code}: ${hello.description}`.slice(0, 300) }).eq('user_id', uid);
      return fail(hello.error_code === 403 ? 'bot_blocked' : 'telegram', 400, { telegram_error: hello.description, bot_username: username });
    }
    return json({ linked: true, has_token: true, enabled: true, bot_username: username, chat_id: chat.id, chat_name: chat.name ?? null });
  }

  if (action === 'set') {
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (typeof body.enabled === 'boolean') patch.enabled = body.enabled;
    if (name) patch.display_name = name;
    const { data } = await admin.from('mz_activity_bots').update(patch).eq('user_id', uid).select('enabled');
    if (!data?.length) return fail('not_linked', 404);
    return json({ ok: true, enabled: data[0].enabled });
  }

  if (action === 'test') {
    const bot = await getBot(uid);
    if (!bot?.chat_id) return fail('not_linked', 404);
    const wait = await claim(uid, bot);
    if (wait !== null) return fail('rate_limited', 429, { retry_in: wait });
    const res = await send(bot.bot_token, bot.chat_id, formatDigest(sampleEvents(Date.now(), tz ?? 0), { name: name ?? bot.display_name, tz, test: true }));
    if (!res.ok) return fail(res.error_code === 403 ? 'bot_blocked' : 'telegram', 400, { telegram_error: res.description });
    return json({ ok: true });
  }

  if (action === 'unlink') {
    const bot = await getBot(uid);
    if (bot?.chat_id) await send(bot.bot_token, bot.chat_id, '<b>🔌 Void link closed.</b>\n<i>This bot will stay quiet now.</i>');
    await admin.from('mz_activity_events').delete().eq('user_id', uid);
    await admin.from('mz_activity_bots').delete().eq('user_id', uid);
    return json({ ok: true, linked: false });
  }

  return fail('unknown_action');
});
