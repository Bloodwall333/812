import { describe, expect, it } from 'vitest';
import { sanitize } from '../../src/lib/store';

describe('sanitize', () => {
  it('returns defaults for garbage', () => {
    for (const bad of [null, 42, 'x', [], { settings: 'no' }]) {
      const s = sanitize(bad);
      expect(s.v).toBe(1);
      expect(s.settings.waterGoal).toBe(3000);
      expect(s.settings.reminders.water).toBe(false);
    }
  });
  it('clamps numbers and drops invalid entries', () => {
    const s = sanitize({
      settings: { waterGoal: 1e9, cupSize: -5, reminders: { waterEvery: 5, waterStart: '25:00', trainingAt: '07:15', water: true } },
      water: [{ t: 1, ml: 300 }, { t: 'x', ml: 1 }, { t: 2, ml: -1 }],
      belt: { color: 'neon', degrees: 99 },
      protocols: [{ name: 'Minoxidil', times: ['22:00', '08:00', '08:00', '9:00', 'x'], doses: ['2026-01-02', '2026-01-02', 'bad'] }],
    });
    expect(s.settings.waterGoal).toBe(10000);
    expect(s.settings.cupSize).toBe(10);
    expect(s.settings.reminders).toMatchObject({ water: true, waterEvery: 30, waterStart: '08:00', trainingAt: '07:15' });
    expect(s.water).toHaveLength(1);
    expect(s.belt).toMatchObject({ color: 'branca', degrees: 6 });
    expect(s.protocols[0].times).toEqual(['08:00', '22:00']);
    expect(s.protocols[0].doses).toEqual(['2026-01-02']);
  });
  it('accepts backups from older versions (no reminders, no times)', () => {
    const s = sanitize({ v: 1, settings: { name: 'X' }, protocols: [{ name: 'Creatina' }] });
    expect(s.settings.name).toBe('X');
    expect(s.protocols[0].times).toEqual([]);
    expect(s.settings.reminders.protocols).toBe(true);
  });
});
