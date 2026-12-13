import type { State } from './store';
import { addDays, keyToDate, todayKey } from './date';
import { LOC } from './i18n';

/**
 * Pure planning of local reminders (no Capacitor here, so it is unit-tested).
 * Id ranges: water 1000–1999, protocols 2000–2999, training 3000–3099.
 */
export interface Planned {
  id: number;
  at: number;
  title: string;
  body: string;
  kind: 'water' | 'protocol' | 'training';
  ref?: string;
  date: string;
  actionTypeId?: string;
}

const DAYS_AHEAD = 3;
const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const atMin = (date: string, min: number) => { const d = keyToDate(date); d.setMinutes(min); return d.getTime(); };
const ml = (n: number) => n.toLocaleString(LOC);

export function planReminders(s: State, now = Date.now()): Planned[] {
  const out: Planned[] = [];
  const today = todayKey(new Date(now));
  const r = s.settings.reminders;

  if (r.water) {
    const start = toMin(r.waterStart), end = toMin(r.waterEnd), every = Math.max(30, r.waterEvery);
    const todayDrinks = s.water.filter((w) => todayKey(new Date(w.t)) === today);
    const drunk = todayDrinks.reduce((a, w) => a + w.ml, 0);
    const lastDrink = todayDrinks.reduce((a, w) => Math.max(a, w.t), 0);
    for (let d = 0; d < DAYS_AHEAD; d++) {
      const date = addDays(today, d);
      if (d === 0 && drunk >= s.settings.waterGoal) continue; // goal done: no more nagging today
      // after a drink, the next nudge waits a full interval
      let first = atMin(date, start);
      if (d === 0 && lastDrink) first = Math.max(first, lastDrink + every * 60e3);
      let i = 0;
      for (let t = first; t <= atMin(date, end) && i < 40; t += every * 60e3, i++) {
        if (t <= now + 30e3) continue;
        const left = s.settings.waterGoal - (d === 0 ? drunk : 0);
        out.push({
          id: 1000 + d * 100 + i, at: t, kind: 'water', date, actionTypeId: 'water',
          title: 'Hora da água',
          body: d === 0 && drunk > 0 ? `Faltam ${ml(Math.max(0, left))} ml para a meta de hoje.` : `Meta de hoje: ${ml(s.settings.waterGoal)} ml. Um copo agora.`,
        });
      }
    }
  }

  if (r.protocols) {
    s.protocols.filter((p) => p.active && p.times.length).slice(0, 40).forEach((p, pi) => {
      for (let d = 0; d < DAYS_AHEAD; d++) {
        const date = addDays(today, d);
        if (date < p.startDate || p.doses.includes(date)) continue;
        p.times.slice(0, 6).forEach((hhmm, ti) => {
          const at = atMin(date, toMin(hhmm));
          if (at <= now + 30e3) return;
          out.push({
            id: 2000 + pi * 24 + d * 6 + ti, at, kind: 'protocol', ref: p.id, date, actionTypeId: 'protocol',
            title: p.name, body: [p.dose, p.area].filter(Boolean).join(' · ') || 'Hora da aplicação',
          });
        });
      }
    });
  }

  if (r.training) {
    const days = new Set(s.sessions.map((x) => x.date));
    for (let d = 0; d < 7; d++) {
      const date = addDays(today, d);
      if (days.has(date)) continue;
      const at = atMin(date, toMin(r.trainingAt));
      if (at <= now + 30e3) continue;
      out.push({
        id: 3000 + d, at, kind: 'training', date,
        title: 'Treinou hoje?', body: 'Registre o treino para manter a sequência.',
      });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Next water reminder time, for the Home hint. */
export const nextOf = (plan: Planned[], kind: Planned['kind']) => plan.find((p) => p.kind === kind)?.at ?? null;
