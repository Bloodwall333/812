import { useSyncExternalStore } from 'react';
import { todayKey } from './date';

/* ───────────────────────── Types ───────────────────────── */

export type BeltColor =
  | 'branca' | 'cinza' | 'amarela' | 'laranja' | 'verde'
  | 'azul' | 'roxa' | 'marrom' | 'preta' | 'coral' | 'vermelha';

export interface WaterEntry { id: string; t: number; ml: number }
export interface Session {
  id: string; date: string; type: string; minutes: number;
  intensity: number; notes: string; createdAt: number;
}
export interface Counter {
  id: string; name: string; value: number; goal: number; step: number;
  color: string; createdAt: number; updatedAt: number;
}
export interface Task { id: string; text: string; done: boolean; createdAt: number; doneAt?: number }
export type Book = 'geral' | 'treino';
export interface Note {
  id: string; book: Book; title: string; body: string; pinned: boolean;
  createdAt: number; updatedAt: number;
}
export interface Checkin { id: string; date: string; rating: number; side: string; note: string }
export interface Protocol {
  id: string; name: string; area: string; dose: string; frequency: string;
  startDate: string; active: boolean; notes: string;
  doses: string[]; checkins: Checkin[]; createdAt: number;
  /** Daily reminder times, "HH:MM". */
  times: string[];
}
export interface Saved { id: string; title: string; url: string; image?: string; source: string; savedAt: number }

export interface Settings {
  name: string;
  waterGoal: number;
  cupSize: number;
  presets: number[];
  glass: 'max' | 'balanced';
  haptics: boolean;
  trainingGoalWeek: number;
  providers: string[];
  /** Bumped when a provider is added, so saved lists pick it up once. */
  providersV?: number;
  reminders: Reminders;
}

export interface Reminders {
  water: boolean; waterStart: string; waterEnd: string; waterEvery: number;
  training: boolean; trainingAt: string;
  protocols: boolean;
}

export interface State {
  v: 1;
  settings: Settings;
  water: WaterEntry[];
  belt: { color: BeltColor; degrees: number; since: string };
  sessions: Session[];
  counters: Counter[];
  tasks: Task[];
  notes: Note[];
  protocols: Protocol[];
  saved: Saved[];
  history: string[];
}

export const BELTS: { id: BeltColor; label: string; fill: string; bar: string }[] = [
  { id: 'branca', label: 'Branca', fill: '#F2F2F2', bar: '#111' },
  { id: 'cinza', label: 'Cinza', fill: '#8E8E93', bar: '#111' },
  { id: 'amarela', label: 'Amarela', fill: '#FFD60A', bar: '#111' },
  { id: 'laranja', label: 'Laranja', fill: '#FF9F0A', bar: '#111' },
  { id: 'verde', label: 'Verde', fill: '#30D158', bar: '#111' },
  { id: 'azul', label: 'Azul', fill: '#0A5BD8', bar: '#111' },
  { id: 'roxa', label: 'Roxa', fill: '#7B3FE4', bar: '#111' },
  { id: 'marrom', label: 'Marrom', fill: '#7A4A26', bar: '#111' },
  { id: 'preta', label: 'Preta', fill: '#141414', bar: '#D70015' },
  { id: 'coral', label: 'Coral', fill: '#D70015', bar: '#111' },
  { id: 'vermelha', label: 'Vermelha', fill: '#C2001A', bar: '#111' },
];

export const MODALITIES = [
  'Jiu-jitsu', 'No-gi', 'Musculação', 'Calistenia', 'Muay Thai',
  'Boxe', 'Wrestling', 'Judô', 'MMA', 'Corrida', 'Mobilidade', 'Outro',
];

export const ALL_PROVIDERS = ['reddit', 'forums', 'guides', 'studies', 'wiki', 'videos', 'web'];

/* ───────────────────── Defaults & validation ───────────────────── */

const defaults = (): State => ({
  v: 1,
  settings: {
    name: '',
    waterGoal: 3000,
    cupSize: 250,
    presets: [150, 250, 350, 500],
    glass: 'max',
    haptics: true,
    trainingGoalWeek: 4,
    providers: [...ALL_PROVIDERS],
    reminders: { water: false, waterStart: '08:00', waterEnd: '22:00', waterEvery: 90, training: false, trainingAt: '20:30', protocols: true },
  },
  water: [],
  belt: { color: 'branca', degrees: 0, since: todayKey() },
  sessions: [],
  counters: [],
  tasks: [],
  notes: [],
  protocols: [],
  saved: [],
  history: [],
});

const isObj = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);
const str = (x: unknown, d = '', max = 20000) =>
  typeof x === 'string' ? x.slice(0, max) : d;
const num = (x: unknown, d: number, min = -1e15, max = 1e15) =>
  typeof x === 'number' && Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : d;
const bool = (x: unknown, d: boolean) => (typeof x === 'boolean' ? x : d);
const dateKey = (x: unknown, d: string) =>
  typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : d;
const arr = <T>(x: unknown, map: (v: unknown) => T | null, max = 50000): T[] =>
  Array.isArray(x) ? (x.slice(-max).map(map).filter(Boolean) as T[]) : [];
const hhmm = (x: unknown, d: string) =>
  typeof x === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x) ? x : d;
const id = (x: unknown) => (typeof x === 'string' && x.length > 0 && x.length < 64 ? x : uid());

/** Every field is checked and clamped. Bad entries are dropped instead of crashing the UI. */
export function sanitize(raw: unknown): State {
  const d = defaults();
  if (!isObj(raw)) return d;
  const s = isObj(raw.settings) ? raw.settings : {};
  const belt = isObj(raw.belt) ? raw.belt : {};
  const beltColor = BELTS.some((b) => b.id === belt.color) ? (belt.color as BeltColor) : d.belt.color;
  const presets = arr(s.presets, (v) => (typeof v === 'number' && v >= 10 && v <= 3000 ? Math.round(v) : null), 8);
  const providers = arr(s.providers, (v) => (typeof v === 'string' && ALL_PROVIDERS.includes(v) ? v : null), 10);
  const rm = isObj(s.reminders) ? s.reminders : {};
  const dr = d.settings.reminders;
  return {
    v: 1,
    settings: {
      name: str(s.name, '', 40),
      waterGoal: Math.round(num(s.waterGoal, d.settings.waterGoal, 250, 10000)),
      cupSize: Math.round(num(s.cupSize, d.settings.cupSize, 10, 3000)),
      presets: presets.length ? presets : d.settings.presets,
      glass: s.glass === 'balanced' ? 'balanced' : 'max',
      haptics: bool(s.haptics, true),
      trainingGoalWeek: Math.round(num(s.trainingGoalWeek, 4, 1, 14)),
      providers: providers.length ? (s.providersV === 2 || providers.includes('guides') ? providers : [...providers, 'guides']) : d.settings.providers,
      providersV: 2,
      reminders: {
        water: bool(rm.water, dr.water), waterStart: hhmm(rm.waterStart, dr.waterStart), waterEnd: hhmm(rm.waterEnd, dr.waterEnd),
        waterEvery: Math.round(num(rm.waterEvery, dr.waterEvery, 30, 360)),
        training: bool(rm.training, dr.training), trainingAt: hhmm(rm.trainingAt, dr.trainingAt),
        protocols: bool(rm.protocols, dr.protocols),
      },
    },
    water: arr(raw.water, (v) =>
      isObj(v) && typeof v.t === 'number' && typeof v.ml === 'number' && v.ml > 0
        ? { id: id(v.id), t: num(v.t, Date.now(), 0), ml: Math.round(num(v.ml, 250, 1, 5000)) }
        : null),
    belt: {
      color: beltColor,
      degrees: Math.round(num(belt.degrees, 0, 0, 6)),
      since: dateKey(belt.since, d.belt.since),
    },
    sessions: arr(raw.sessions, (v) =>
      isObj(v) && typeof v.date === 'string'
        ? {
            id: id(v.id), date: dateKey(v.date, todayKey()), type: str(v.type, 'Jiu-jitsu', 40),
            minutes: Math.round(num(v.minutes, 60, 0, 1440)), intensity: Math.round(num(v.intensity, 3, 1, 5)),
            notes: str(v.notes, '', 5000), createdAt: num(v.createdAt, Date.now(), 0),
          }
        : null),
    counters: arr(raw.counters, (v) =>
      isObj(v) && typeof v.name === 'string'
        ? {
            id: id(v.id), name: str(v.name, 'Contador', 40), value: num(v.value, 0, -1e9, 1e9),
            goal: num(v.goal, 0, 0, 1e9), step: num(v.step, 1, 0.01, 1e6), color: str(v.color, '#0A84FF', 16),
            createdAt: num(v.createdAt, Date.now(), 0), updatedAt: num(v.updatedAt, Date.now(), 0),
          }
        : null, 200),
    tasks: arr(raw.tasks, (v) =>
      isObj(v) && typeof v.text === 'string'
        ? {
            id: id(v.id), text: str(v.text, '', 300), done: bool(v.done, false),
            createdAt: num(v.createdAt, Date.now(), 0), doneAt: typeof v.doneAt === 'number' ? v.doneAt : undefined,
          }
        : null, 2000),
    notes: arr(raw.notes, (v) =>
      isObj(v)
        ? {
            id: id(v.id), book: v.book === 'treino' ? 'treino' : 'geral', title: str(v.title, '', 200),
            body: str(v.body, '', 200000), pinned: bool(v.pinned, false),
            createdAt: num(v.createdAt, Date.now(), 0), updatedAt: num(v.updatedAt, Date.now(), 0),
          }
        : null, 5000),
    protocols: arr(raw.protocols, (v) =>
      isObj(v) && typeof v.name === 'string'
        ? {
            id: id(v.id), name: str(v.name, 'Protocolo', 60), area: str(v.area, '', 40), dose: str(v.dose, '', 80),
            frequency: str(v.frequency, '', 80), startDate: dateKey(v.startDate, todayKey()), active: bool(v.active, true),
            notes: str(v.notes, '', 5000),
            doses: Array.from(new Set(arr(v.doses, (x) => (typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : null), 5000))).sort(),
            checkins: arr(v.checkins, (c) =>
              isObj(c)
                ? {
                    id: id(c.id), date: dateKey(c.date, todayKey()), rating: Math.round(num(c.rating, 3, 1, 5)),
                    side: str(c.side, '', 500), note: str(c.note, '', 2000),
                  }
                : null, 2000),
            createdAt: num(v.createdAt, Date.now(), 0),
            times: Array.from(new Set(arr(v.times, (x) => (typeof x === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x) ? x : null), 6))).sort(),
          }
        : null, 200),
    saved: arr(raw.saved, (v) =>
      isObj(v) && typeof v.url === 'string' && /^https?:\/\//.test(v.url)
        ? {
            id: id(v.id), title: str(v.title, v.url as string, 300), url: str(v.url, '', 2000),
            image: typeof v.image === 'string' ? v.image.slice(0, 2000) : undefined,
            source: str(v.source, '', 60), savedAt: num(v.savedAt, Date.now(), 0),
          }
        : null, 2000),
    history: arr(raw.history, (v) => (typeof v === 'string' && v.trim() ? v.slice(0, 120) : null), 30),
  };
}

/* ───────────────────────── Persistence ───────────────────────── */

const KEY = '812.state.v1';
const BACKUP = '812.state.v1.bak';
const META = '812.state.savedAt';

/**
 * Durable copy (on device: a file in the app's private storage). localStorage is capped at a few
 * MB and can be wiped by the system; the file has neither problem. localStorage stays as the
 * synchronous first-paint copy; whichever copy is newer wins at startup (see hydrate).
 */
export interface Durable { write(json: string, savedAt: number): Promise<void> }
let durable: Durable | null = null;
export function setDurable(d: Durable) { durable = d; }
let savedAt = (() => { try { return Number(localStorage.getItem(META) || 0); } catch { return 0; } })();
export const lastSavedAt = () => savedAt;

/**
 * How the startup load went: null = clean (or first run); 'backup' = the main copy was unreadable and
 * the local backup was used; 'reset' = no readable copy at all (heal.ts then restores from the file
 * store / daily backups and tells the user).
 */
export type LoadIssue = null | 'backup' | 'reset';
let loadIssue: LoadIssue = null;
export const storeLoadIssue = () => loadIssue;
export const clearLoadIssue = () => { loadIssue = null; };

function load(): State {
  let corrupt = false;
  for (const key of [KEY, BACKUP]) {
    let raw = '';
    let parsed: State;
    try {
      raw = localStorage.getItem(key) ?? '';
      if (!raw) continue;
      const json: unknown = JSON.parse(raw);
      if (!isObj(json)) throw new Error('state is not an object');
      parsed = sanitize(json);
    } catch {
      corrupt = true;
      continue; // try the next copy
    }
    // A good main copy becomes the backup, so a later corrupted write can be recovered. A full
    // storage here must not make a perfectly good main copy look corrupt (it used to).
    try {
      if (key === KEY) localStorage.setItem(BACKUP, raw);
      else localStorage.setItem(KEY, raw);
    } catch { /* quota: the copy we read is still good */ }
    if (corrupt) loadIssue = 'backup';
    return parsed;
  }
  if (corrupt) {
    loadIssue = 'reset';
    // every durable copy (file store, daily backups) must now count as newer than these defaults
    savedAt = 0;
  }
  return defaults();
}

let state: State = load();
const listeners = new Set<() => void>();
let saveTimer = 0;
let lastSaveError: string | null = null;
const errorListeners = new Set<() => void>();

function setSaveError(e: string | null) {
  if (e === lastSaveError) return;
  lastSaveError = e;
  errorListeners.forEach((l) => l());
  // surfaced as a toast by the app shell: a silent failure here means data loss on the next restart
  if (e) window.dispatchEvent(new CustomEvent('store:save-error', { detail: e }));
}

function persistNow() {
  window.clearTimeout(saveTimer);
  saveTimer = 0;
  const json = JSON.stringify(state);
  const t = Date.now();
  savedAt = t;
  let localError: string | null = null;
  try {
    localStorage.setItem(KEY, json);
    localStorage.setItem(META, String(t));
  } catch (e) {
    localError = e instanceof Error ? e.message : 'Falha ao salvar';
  }
  if (!durable) { setSaveError(localError); return; }
  // saved if at least one copy made it; the file is the one that survives
  durable.write(json, t).then(
    () => setSaveError(null),
    (e: unknown) => setSaveError(localError ? (e instanceof Error ? e.message : localError) : null),
  );
}

/** Adopt the durable copy when it is newer than what localStorage had (e.g. the WebView data was wiped). */
export function hydrate(raw: unknown, t: number) {
  if (!(t > savedAt)) return false;
  state = sanitize(raw);
  savedAt = t;
  try { localStorage.setItem(KEY, JSON.stringify(state)); localStorage.setItem(META, String(t)); } catch { /* file has it */ }
  listeners.forEach((l) => l());
  return true;
}

/** Write right away (first launch with the file store, after a restore). */
export const persistAll = () => persistNow();

export function subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }

export function useSaveError() {
  return useSyncExternalStore(
    (cb) => { errorListeners.add(cb); return () => errorListeners.delete(cb); },
    () => lastSaveError,
  );
}
export const flush = () => { if (saveTimer) persistNow(); };

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
}

export function getState() { return state; }

export function update(fn: (draft: State) => State | void) {
  const copy = structuredClone(state);
  const next = fn(copy) ?? copy;
  state = next;
  listeners.forEach((l) => l());
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(persistNow, 250);
}

export function replaceState(raw: unknown) {
  const next = sanitize(raw);
  state = next;
  persistNow();
  listeners.forEach((l) => l());
}

export function useStore<T>(select: (s: State) => T): T {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    () => select(state),
  );
}

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}
