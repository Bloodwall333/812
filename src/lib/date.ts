const pad = (n: number) => String(n).padStart(2, '0');
import { LOC } from './i18n';

export function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function keyToDate(k: string) {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(k: string, n: number) {
  const d = keyToDate(k);
  d.setDate(d.getDate() + n);
  return todayKey(d);
}
export function daysBetween(a: string, b: string) {
  return Math.round((keyToDate(b).getTime() - keyToDate(a).getTime()) / 86400000);
}
export function startOfWeek(k: string) {
  const d = keyToDate(k);
  const dow = (d.getDay() + 6) % 7; // Monday first
  d.setDate(d.getDate() - dow);
  return todayKey(d);
}
export const time = (t: number) =>
  new Date(t).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export function longDate(d = new Date()) {
  const s = d.toLocaleDateString(LOC, { weekday: 'long', day: 'numeric', month: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
export function shortDate(k: string) {
  const today = todayKey();
  if (k === today) return 'Hoje';
  if (k === addDays(today, -1)) return 'Ontem';
  return keyToDate(k).toLocaleDateString(LOC, { day: '2-digit', month: 'short' }).replace('.', '');
}
export function relTime(t: number) {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'agora';
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  const d = Math.floor(s / 86400);
  if (d < 30) return `${d} d`;
  if (d < 365) return `${Math.floor(d / 30)} m`;
  return `${Math.floor(d / 365)} a`;
}

/** Current streak of consecutive days (today may still be pending without breaking it). */
export function streak(days: Set<string>) {
  let k = todayKey();
  if (!days.has(k)) k = addDays(k, -1);
  let n = 0;
  while (days.has(k)) { n++; k = addDays(k, -1); }
  return n;
}
export function bestStreak(days: Set<string>) {
  const sorted = [...days].sort();
  let best = 0, cur = 0, prev = '';
  for (const k of sorted) {
    cur = prev && addDays(prev, 1) === k ? cur + 1 : 1;
    best = Math.max(best, cur);
    prev = k;
  }
  return best;
}

/** 83_000 → "1:23" */
export const fmtDur = (ms = 0) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export function fullDate(k:string){return keyToDate(k).toLocaleDateString(LOC,{day:'2-digit',month:'2-digit',year:'numeric'});}
