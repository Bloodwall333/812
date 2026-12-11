import { describe, expect, it } from 'vitest';
import { addDays, bestStreak, daysBetween, startOfWeek, streak, todayKey } from '../../src/lib/date';

describe('date', () => {
  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(daysBetween('2026-01-01', '2026-12-31')).toBe(364);
  });
  it('weeks start on Monday', () => {
    expect(startOfWeek('2026-12-13')).toBe('2026-12-07'); // Sunday → Monday before
    expect(startOfWeek('2026-12-07')).toBe('2026-12-07');
  });
  it('streak tolerates a pending today and breaks on a gap', () => {
    const t = todayKey();
    expect(streak(new Set([addDays(t, -1), addDays(t, -2)]))).toBe(2);
    expect(streak(new Set([t, addDays(t, -1)]))).toBe(2);
    expect(streak(new Set([addDays(t, -2)]))).toBe(0);
    expect(bestStreak(new Set(['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-10']))).toBe(3);
  });
});
