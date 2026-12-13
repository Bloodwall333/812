/**
 * Activity digest formatter, shared by the app (preview) and the Edge Function `activity`, which
 * deploys an identical copy as format.ts. Pure: no imports, no DOM, no Deno. Output is Telegram
 * HTML (parse_mode "HTML"): every value that came from the user goes through esc().
 */

export const KINDS = ['water', 'training', 'protocol', 'note', 'task', 'music', 'tool', 'osint', 'terminal', 'social', 'error', 'nav', 'app'] as const;
export type Kind = (typeof KINDS)[number];
export const isKind = (k: unknown): k is Kind => typeof k === 'string' && (KINDS as readonly string[]).includes(k);

export const EMOJI: Record<Kind, string> = {
  water: '💧', training: '🥋', protocol: '🧪', note: '📝', task: '✅', music: '🎧', tool: '🛠️',
  osint: '🕸️', terminal: '💻', social: '📡', error: '⚠️', nav: '🧭', app: '📱',
};

export interface ActEvent {
  kind: Kind;
  /** English verb phrase without the person's name: "Drank 250 ml of water", "Ran DNS lookup". */
  text: string;
  /**
   * Optional details. Known keys: ml, day, goal (water); min, intensity (training); title, artist
   * (music); tab (nav); target, value (shown as code); stack (error); tz (minutes east of UTC).
   */
  meta?: Record<string, unknown> | null;
  at: string | number;
}

export const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cut = (s: unknown, n: number) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const code = (s: unknown, n = 120) => `<code>${esc(cut(s, n))}</code>`;
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : undefined);
const str = (x: unknown) => (typeof x === 'string' && x.trim() ? x.trim() : undefined);
const ms = (at: string | number) => (typeof at === 'number' ? at : Date.parse(at));
const times = (n: number) => (n > 1 ? ` <b>×${n}</b>` : '');
const liters = (ml: number) => (ml >= 1000 ? `${+(ml / 1000).toFixed(2)} L` : `${Math.round(ml)} ml`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const pad = (n: number) => String(n).padStart(2, '0');
const hm = (t: number) => { const d = new Date(t); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const utcLabel = (tz: number) => {
  if (!tz) return 'UTC';
  const a = Math.abs(tz);
  return `UTC${tz < 0 ? '−' : '+'}${Math.floor(a / 60)}${a % 60 ? ':' + pad(a % 60) : ''}`;
};

/** "Sun 13 Dec · 11:20–11:32 (UTC−3) · 14:20–14:32 UTC" */
export function timeLine(from: number, to: number, tz?: number) {
  const span = (off: number) => { const a = hm(from + off * 60e3), b = hm(to + off * 60e3); return a === b ? a : `${a}–${b}`; };
  const day = new Date(to + (tz ?? 0) * 60e3);
  const date = `${DAYS[day.getUTCDay()]} ${day.getUTCDate()} ${MONTHS[day.getUTCMonth()]}`;
  return tz ? `${date} · ${span(tz)} (${utcLabel(tz)}) · ${span(0)} UTC` : `${date} · ${span(0)} UTC`;
}

type Line = string;

function waterLines(list: ActEvent[]): Line[] {
  const adds = list.filter((e) => (num(e.meta?.ml) ?? 0) > 0);
  const undos = list.length - adds.length;
  const total = adds.reduce((s, e) => s + (num(e.meta?.ml) ?? 0), 0);
  let line = adds.length === 1 ? `${EMOJI.water} Drank ${code(liters(total))} of water`
    : adds.length > 1 ? `${EMOJI.water} Drank water${times(adds.length)} · ${code(liters(total))} total`
    : `${EMOJI.water} Water log edited`;
  if (undos) line += ` · ${undos} undone`;
  const last = list[list.length - 1].meta;
  const day = num(last?.day), goal = num(last?.goal);
  if (day !== undefined) line += ` · <i>${esc(liters(day))}${goal ? ' / ' + esc(liters(goal)) : ''} today${goal && day >= goal ? ' 🎯' : ''}</i>`;
  return [line];
}

function navLines(list: ActEvent[]): Line[] {
  const path: string[] = [];
  for (const e of list) {
    const t = cap(cut(str(e.meta?.tab) ?? e.text.replace(/^opened\s+/i, ''), 24));
    if (path[path.length - 1] !== t) path.push(t);
  }
  if (path.length === 1) return [`${EMOJI.nav} Opened <b>${esc(path[0])}</b>`];
  const shown = path.slice(-8);
  return [`${EMOJI.nav} ${path.length > shown.length ? '… → ' : ''}${shown.map((p) => `<b>${esc(p)}</b>`).join(' → ')}`];
}

function musicLines(list: ActEvent[]): Line[] {
  const seen = new Map<string, ActEvent>();
  for (const e of list) seen.set(`${str(e.meta?.title) ?? e.text}|${str(e.meta?.artist) ?? ''}`, e);
  const all = [...seen.values()];
  const out = all.slice(-4).map((e) => {
    const title = str(e.meta?.title), artist = str(e.meta?.artist);
    return title ? `${EMOJI.music} <b>${esc(cut(title, 80))}</b>${artist ? ' — ' + esc(cut(artist, 60)) : ''}` : `${EMOJI.music} ${esc(cut(e.text, 140))}`;
  });
  if (all.length > 4) out.unshift(`${EMOJI.music} <i>${all.length - 4} earlier tracks</i>`);
  return out;
}

function errorLines(list: ActEvent[]): Line[] {
  const groups = new Map<string, { e: ActEvent; n: number }>();
  for (const e of list) { const k = cut(e.text, 300); const g = groups.get(k); if (g) g.n++; else groups.set(k, { e, n: 1 }); }
  const out: Line[] = [];
  for (const { e, n } of [...groups.values()].slice(0, 3)) {
    const where = str(e.meta?.where);
    out.push(`${EMOJI.error} <b>App error</b>${times(n)}${where ? ' · ' + code(where, 60) : ''}`);
    const stack = str(e.meta?.stack);
    out.push(`<pre>${esc(cut(e.text, 300))}${stack ? '\n' + esc(stack.split('\n').slice(0, 3).map((l) => cut(l, 90)).join('\n')) : ''}</pre>`);
  }
  if (groups.size > 3) out.push(`<i>+${groups.size - 3} other errors</i>`);
  return out;
}

function trainingLine(e: ActEvent, n: number): Line {
  const min = num(e.meta?.min), int = num(e.meta?.intensity);
  return `${EMOJI.training} ${esc(cut(e.text, 140))}${min ? ' · ' + code(`${min} min`) : ''}${int ? ` · intensity ${code(`${int}/5`)}` : ''}${times(n)}`;
}

function genericLines(kind: Kind, list: ActEvent[]): Line[] {
  const groups = new Map<string, { e: ActEvent; n: number }>();
  for (const e of list) {
    const k = `${e.text}|${str(e.meta?.target) ?? ''}|${str(e.meta?.value) ?? ''}`;
    const g = groups.get(k); if (g) g.n++; else groups.set(k, { e, n: 1 });
  }
  const all = [...groups.values()];
  const out = all.slice(-6).map(({ e, n }) => {
    if (kind === 'training') return trainingLine(e, n);
    const target = str(e.meta?.target), value = str(e.meta?.value);
    return `${EMOJI[kind]} ${esc(cut(e.text, 160))}${target ? ' · ' + code(target) : ''}${value ? ' → ' + code(value, 80) : ''}${times(n)}`;
  });
  if (all.length > 6) out.unshift(`${EMOJI[kind]} <i>${all.length - 6} more earlier</i>`);
  return out;
}

const MAX = 4000; // Telegram caps a message at 4096 characters

/** One Telegram HTML message for a batch of events, grouped by kind in order of first appearance. */
export function formatDigest(events: ActEvent[], opts: { name?: string | null; tz?: number | null; test?: boolean } = {}): string {
  const list = events.filter((e) => isKind(e.kind) && typeof e.text === 'string').slice().sort((a, b) => ms(a.at) - ms(b.at));
  const name = cut(opts.name || 'Someone', 40);
  const tzMeta = [...list].reverse().map((e) => num(e.meta?.tz)).find((x) => x !== undefined);
  const tz = Math.max(-840, Math.min(840, Math.round(opts.tz ?? tzMeta ?? 0)));
  const now = Date.now();
  const from = list.length ? ms(list[0].at) || now : now;
  const to = list.length ? ms(list[list.length - 1].at) || now : now;
  const head = [`<b>⚡ ${esc(name)} · ${opts.test ? 'test' : 'live'}</b>`, `<i>${esc(timeLine(from, to, tz))}</i>`, ''];

  const byKind = new Map<Kind, ActEvent[]>();
  for (const e of list) { const g = byKind.get(e.kind); if (g) g.push(e); else byKind.set(e.kind, [e]); }
  const body: Line[] = [];
  const errors = byKind.get('error');
  byKind.delete('error');
  for (const [kind, group] of byKind) {
    body.push(...(kind === 'water' ? waterLines(group) : kind === 'nav' ? navLines(group) : kind === 'music' ? musicLines(group) : genericLines(kind, group)));
  }
  if (errors) { if (body.length) body.push(''); body.push(...errorLines(errors)); }
  if (!body.length) body.push('<i>Nothing new.</i>');

  const foot = ['', `<i>${list.length} event${list.length === 1 ? '' : 's'} · Misanthropy</i>`];
  const out = [...head];
  let size = [...head, ...foot].join('\n').length;
  for (let i = 0; i < body.length; i++) {
    if (size + body[i].length + 40 > MAX) { out.push(`<i>…and ${body.length - i} more lines</i>`); break; }
    out.push(body[i]);
    size += body[i].length + 1;
  }
  return [...out, ...foot].join('\n');
}

/** What a digest looks like: used by the app's preview and by the function's `test` action. */
export function sampleEvents(now = Date.now(), tz = -180): ActEvent[] {
  const at = (minAgo: number) => new Date(now - minAgo * 60e3).toISOString();
  return [
    { kind: 'nav', text: 'Opened Home', meta: { tab: 'home', tz }, at: at(9) },
    { kind: 'water', text: 'Drank 250 ml of water', meta: { ml: 250, day: 1750, goal: 3000 }, at: at(8) },
    { kind: 'water', text: 'Drank 500 ml of water', meta: { ml: 500, day: 2250, goal: 3000 }, at: at(7) },
    { kind: 'nav', text: 'Opened Void', meta: { tab: 'void' }, at: at(6) },
    { kind: 'osint', text: 'Ran DNS lookup', meta: { target: 'example.com' }, at: at(5) },
    { kind: 'osint', text: 'Ran DNS lookup', meta: { target: 'example.com' }, at: at(5) },
    { kind: 'terminal', text: 'Ran a command', meta: { target: 'curl -I https://example.com' }, at: at(4) },
    { kind: 'music', text: 'Playing', meta: { title: 'Night Drive', artist: 'Kavinsky' }, at: at(3) },
    { kind: 'training', text: 'Logged Jiu-jitsu training', meta: { min: 90, intensity: 4 }, at: at(2) },
    { kind: 'error', text: "TypeError: Cannot read properties of undefined (reading 'map')", meta: { where: 'Void › Mind map' }, at: at(1) },
  ];
}
