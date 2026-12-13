import { describe, expect, it } from 'vitest';
import { esc, formatDigest, sampleEvents, timeLine, type ActEvent } from '../../src/lib/activityFormat';

const T = Date.UTC(2026, 11, 13, 14, 32); // Sun 13 Dec 2026 14:32 UTC
const ev = (kind: ActEvent['kind'], text: string, meta?: ActEvent['meta'], min = 0): ActEvent => ({ kind, text, meta, at: T - min * 60e3 });

/** Telegram HTML accepts only these tags; anything else (or an unbalanced one) is rejected. */
function telegramSafe(html: string) {
  const stack: string[] = [];
  for (const m of html.matchAll(/<(\/?)([a-z]+)[^>]*>/g)) {
    expect(['b', 'i', 'code', 'pre']).toContain(m[2]);
    if (m[1]) expect(stack.pop()).toBe(m[2]); else stack.push(m[2]);
  }
  expect(stack).toEqual([]);
  expect(html.replace(/<\/?(b|i|code|pre)>/g, '')).not.toMatch(/[<>]/);
}

describe('activity digest', () => {
  it('escapes user text', () => {
    expect(esc('<b>&"x"</b>')).toBe('&lt;b&gt;&amp;&quot;x&quot;&lt;/b&gt;');
    const html = formatDigest([ev('tool', 'Ran <script>', { target: 'a&b<c>' })], { name: '<Chacal>' });
    expect(html).toContain('&lt;Chacal&gt;');
    expect(html).toContain('<code>a&amp;b&lt;c&gt;</code>');
    telegramSafe(html);
  });

  it('collapses water into one line with a total and the daily progress', () => {
    const html = formatDigest([
      ev('water', 'Drank 250 ml of water', { ml: 250, day: 2000, goal: 3000 }, 3),
      ev('water', 'Drank 250 ml of water', { ml: 250, day: 2250, goal: 3000 }, 2),
      ev('water', 'Drank 500 ml of water', { ml: 500, day: 2750, goal: 3000 }, 1),
    ], { name: 'Chacal' });
    expect(html).toContain('💧 Drank water <b>×3</b> · <code>1 L</code> total');
    expect(html).toContain('2.75 L / 3 L today');
    expect(html.match(/💧/g)).toHaveLength(1);
  });

  it('header shows name, live, UTC and local time', () => {
    const html = formatDigest([ev('app', 'Opened the app', { tz: -180 })], { name: 'Chacal' });
    expect(html.split('\n')[0]).toBe('<b>⚡ Chacal · live</b>');
    expect(html).toContain('Sun 13 Dec · 11:32 (UTC−3) · 14:32 UTC');
    expect(timeLine(T - 12 * 60e3, T, 330)).toBe('Sun 13 Dec · 19:50–20:02 (UTC+5:30) · 14:20–14:32 UTC');
  });

  it('groups repeats, builds a nav path and puts errors last in <pre>', () => {
    const html = formatDigest([
      ev('nav', 'Opened Home', { tab: 'home' }, 5), ev('error', 'TypeError: x is undefined', { where: 'Void' }, 4),
      ev('nav', 'Opened Void', { tab: 'void' }, 4), ev('nav', 'Opened Void', { tab: 'void' }, 3),
      ev('osint', 'Ran DNS lookup', { target: 'example.com' }, 2), ev('osint', 'Ran DNS lookup', { target: 'example.com' }, 1),
      ev('error', 'TypeError: x is undefined', {}, 0),
    ]);
    expect(html).toContain('🧭 <b>Home</b> → <b>Void</b>');
    expect(html).toContain('🕸️ Ran DNS lookup · <code>example.com</code> <b>×2</b>');
    expect(html).toContain('⚠️ <b>App error</b> <b>×2</b>');
    expect(html).toContain('<pre>TypeError: x is undefined</pre>');
    expect(html.indexOf('⚠️')).toBeGreaterThan(html.indexOf('🕸️'));
    expect(html).toContain('Someone · live');
    telegramSafe(html);
  });

  it('stays under the Telegram limit', () => {
    const many = Array.from({ length: 200 }, (_, i) => ev('terminal', 'x'.repeat(400) + i, { target: 'y'.repeat(100) + i }));
    const html = formatDigest(many);
    expect(html.length).toBeLessThanOrEqual(4096);
    expect(html).toMatch(/more (lines|earlier)/);
    telegramSafe(html);
  });

  it('the sample digest is valid Telegram HTML', () => {
    const html = formatDigest(sampleEvents(T), { name: 'Chacal', test: true });
    expect(html).toContain('Chacal · test');
    expect(html).toContain('🎧 <b>Night Drive</b> — Kavinsky');
    telegramSafe(html);
  });
});

/* ───────── client queue (src/lib/activity.ts) ───────── */
import { beforeEach, vi } from 'vitest';
import { sanitize } from '../../src/lib/store';

const invoke = vi.fn();
vi.mock('../../src/lib/social', () => ({ sb: { functions: { invoke: (...a: unknown[]) => invoke(...a) } }, ensureSession: async () => 'uid' }));

async function fresh(linked: boolean) {
  vi.resetModules();
  localStorage.clear();
  if (linked) localStorage.setItem('misanthropy.activity.status', JSON.stringify({ linked: true, has_token: true, enabled: true }));
  return import('../../src/lib/activity');
}
const queued = () => JSON.parse(localStorage.getItem('misanthropy.activity.queue') ?? '[]') as { kind: string; text: string }[];

describe('activity client', () => {
  beforeEach(() => { invoke.mockReset(); });

  it('does nothing while not linked', async () => {
    const a = await fresh(false);
    a.track('water', 'Drank 250 ml of water');
    await a.flushActivity(true);
    expect(queued()).toEqual([]);
    expect(invoke).not.toHaveBeenCalled();
  });

  it('queues to localStorage, sends one batch with name and tz, then empties', async () => {
    const a = await fresh(true);
    invoke.mockResolvedValue({ data: { stored: 2, linked: true, enabled: true, sent: true }, error: null });
    a.track('water', 'Drank 250 ml of water', { ml: 250 });
    a.track('osint', 'Ran DNS lookup', { target: 'example.com' });
    expect(queued()).toHaveLength(2);
    await a.flushActivity();
    expect(invoke).toHaveBeenCalledTimes(1);
    const [fn, { body }] = invoke.mock.calls[0];
    expect(fn).toBe('activity');
    expect(body).toMatchObject({ action: 'ingest', tz: -new Date().getTimezoneOffset() });
    expect(body.events.map((e: { kind: string }) => e.kind)).toEqual(['water', 'osint']);
    expect(queued()).toEqual([]);
  });

  it('flushes by itself at 15 events', async () => {
    const a = await fresh(true);
    invoke.mockResolvedValue({ data: { stored: 15, linked: true, enabled: true }, error: null });
    for (let i = 0; i < 15; i++) a.track('tool', 'Ran tool ' + i);
    await vi.waitFor(() => expect(invoke).toHaveBeenCalledTimes(1));
    expect(invoke.mock.calls[0][1].body.events).toHaveLength(15);
  });

  it('keeps events and backs off on network failure; drops a batch the server rejects', async () => {
    const a = await fresh(true);
    invoke.mockResolvedValue({ data: null, error: new Error('offline') });
    a.track('note', 'Wrote a new note');
    await a.flushActivity();
    expect(queued()).toHaveLength(1);
    await a.flushActivity(); // inside the backoff window: no second call
    expect(invoke).toHaveBeenCalledTimes(1);
    invoke.mockResolvedValue({ data: null, error: { context: new Response(JSON.stringify({ error: 'bad_kind' }), { status: 400 }) } });
    await a.flushActivity(true);
    expect(queued()).toEqual([]);
  });

  it('stops tracking when the server says the bot is off', async () => {
    const a = await fresh(true);
    invoke.mockResolvedValue({ data: { stored: 0, linked: true, enabled: false }, error: null });
    a.track('app', 'Opened the app');
    await a.flushActivity();
    a.track('app', 'Opened the app');
    expect(queued()).toEqual([]);
    expect(a.getActivityStatus()?.enabled).toBe(false);
  });

  it('maps errors to pt-BR text', async () => {
    const a = await fresh(true);
    expect(a.activityErrorText(new a.ActivityError('invalid_token', 400))).toMatch(/Token inválido/);
    expect(a.activityErrorText(new a.ActivityError('rate_limited', 429, { retry_in: 9 }))).toMatch(/\(9s\)$/);
  });

  it('reuses the UX bot chat (private chat, /start preferred) instead of polling twice', async () => {
    const a = await fresh(true);
    localStorage.setItem('misanthropy.ux.accounts', JSON.stringify({ tg: { token: '111:abc', chats: [] } }));
    localStorage.setItem('misanthropy.ux.tg', JSON.stringify([
      { chat: '-100200', id: 1, from: 'g', text: 'hi', at: 5 },
      { chat: '42', id: 2, from: 'me', text: '/start', at: 1 },
      { chat: '43', id: 3, from: 'me', text: 'yo', at: 3 },
    ]));
    expect(a.uxTelegram(' 111:abc ')).toEqual({ same: true, chatId: '42' });
    expect(a.uxTelegram('222:def')).toEqual({ same: false });
    invoke.mockResolvedValue({ data: { linked: true, has_token: true, enabled: true, bot_username: 'b' }, error: null });
    await a.linkBot('111:abc');
    expect(invoke.mock.calls[0][1].body).toMatchObject({ action: 'link', token: '111:abc', appPolls: true, chatId: '42' });
  });

  it('trackNav reports only tabs the user stayed on, once each', async () => {
    const a = await fresh(true);
    vi.useFakeTimers();
    a.trackNav('home'); vi.advanceTimersByTime(300);
    a.trackNav('kit'); vi.advanceTimersByTime(2000);
    a.trackNav('kit'); vi.advanceTimersByTime(2000);
    vi.useRealTimers();
    expect(queued().map((e) => e.text)).toEqual(['Opened Void tools']);
  });

  it('diffState turns store changes into events', async () => {
    const a = await fresh(true);
    const s0 = sanitize({ settings: { waterGoal: 3000 }, notes: [{ id: 'n1', title: 'Plan', body: 'a' }], protocols: [{ id: 'p1', name: 'Creatine', dose: '5 g' }] });
    const s1 = structuredClone(s0);
    s1.water.push({ id: 'w1', t: Date.now(), ml: 250 });
    s1.sessions.push({ id: 's1', date: '2026-12-13', type: 'Jiu-jitsu', minutes: 90, intensity: 4, notes: '', createdAt: 1 });
    s1.notes[0].body = 'ab';
    s1.protocols[0].doses.push('2026-12-13');
    const ev = a.diffState(s0, s1);
    expect(ev.map((e) => e.text)).toEqual(['Drank 250 ml of water', 'Logged Jiu-jitsu training', 'Edited a note', 'Took a dose']);
    expect(ev[0].meta).toMatchObject({ ml: 250, day: 250, goal: 3000 });
    // typing in the same note again right away is not a new event
    const s2 = structuredClone(s1); s2.notes[0].body = 'abc';
    expect(a.diffState(s1, s2)).toEqual([]);
    // a restore (many new entries at once) is one event, not a flood
    const s3 = structuredClone(s2);
    for (let i = 0; i < 20; i++) s3.water.push({ id: 'r' + i, t: 1, ml: 100 });
    expect(a.diffState(s2, s3).map((e) => e.text)).toEqual(['Restored data from a backup']);
  });
});
