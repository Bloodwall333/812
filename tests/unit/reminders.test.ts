import { describe, expect, it } from 'vitest';
import { planReminders } from '../../src/lib/reminderPlan';
import { sanitize } from '../../src/lib/store';
import { todayKey } from '../../src/lib/date';

const at = (h: number, m = 0, dayOffset = 0) => { const d = new Date(2026, 11, 11 + dayOffset, h, m); return d.getTime(); };

describe('planReminders', () => {
  const base = { settings: { waterGoal: 2000, reminders: { water: true, waterStart: '08:00', waterEnd: '22:00', waterEvery: 120 } } };

  it('schedules water only in the waking window and in the future', () => {
    const plan = planReminders(sanitize(base), at(13, 5)).filter((p) => p.kind === 'water');
    const today = plan.filter((p) => p.date === todayKey(new Date(at(13, 5))));
    expect(today.map((p) => new Date(p.at).getHours())).toEqual([14, 16, 18, 20, 22]);
    expect(plan.every((p) => { const h = new Date(p.at).getHours(); return h >= 8 && h <= 22; })).toBe(true);
    expect(new Set(plan.map((p) => p.id)).size).toBe(plan.length);
  });

  it('waits a full interval after the last drink and stops at the goal', () => {
    const drank = sanitize({ ...base, water: [{ t: at(13, 0), ml: 500 }] });
    const next = planReminders(drank, at(13, 5)).find((p) => p.kind === 'water')!;
    expect(new Date(next.at).getHours()).toBe(15);
    const done = sanitize({ ...base, water: [{ t: at(12, 0), ml: 2000 }] });
    const plan = planReminders(done, at(13, 5));
    expect(plan.some((p) => p.kind === 'water' && p.date === todayKey(new Date(at(13))))).toBe(false);
    expect(plan.some((p) => p.kind === 'water')).toBe(true); // tomorrow still planned
  });

  it('skips protocol doses already taken and training days already logged', () => {
    const today = todayKey(new Date(at(9)));
    const s = sanitize({
      settings: { reminders: { protocols: true, training: true, trainingAt: '20:00' } },
      protocols: [{ id: 'p1', name: 'Minoxidil', active: true, startDate: '2026-01-01', times: ['21:00'], doses: [today] }],
      sessions: [{ date: today, type: 'Jiu-jitsu' }],
    });
    const plan = planReminders(s, at(9));
    expect(plan.some((p) => p.kind === 'protocol' && p.date === today)).toBe(false);
    expect(plan.some((p) => p.kind === 'protocol')).toBe(true);
    expect(plan.some((p) => p.kind === 'training' && p.date === today)).toBe(false);
    expect(plan.filter((p) => p.kind === 'training')).toHaveLength(6);
  });
});
