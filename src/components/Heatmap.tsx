import { useMemo } from 'react';
import { addDays, startOfWeek, todayKey } from '../lib/date';

/** GitHub-style 18-week activity grid, Monday first. */
export function Heatmap({ counts, color = '#30D158', weeks = 18, onPick }: {
  counts: Map<string, number>; color?: string; weeks?: number; onPick?: (day: string) => void;
}) {
  const today = todayKey();
  const cols = useMemo(() => {
    const first = addDays(startOfWeek(today), -7 * (weeks - 1));
    return Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(first, w * 7 + d)));
  }, [today, weeks]);
  const months = cols.map((c, i) => {
    const m = Number(c[0].slice(5, 7));
    const prev = i > 0 ? Number(cols[i - 1][0].slice(5, 7)) : -1;
    return m !== prev ? new Date(2000, m - 1, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '') : '';
  });
  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${weeks}, 1fr)`, gap: 3, marginBottom: 4 }}>
        {months.map((m, i) => <span key={i} className="caption" style={{ fontSize: 10, whiteSpace: 'nowrap' }}>{m}</span>)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${weeks}, 1fr)`, gap: 3 }}>
        {cols.map((col, i) => (
          <div key={i} style={{ display: 'grid', gap: 3 }}>
            {col.map((d) => {
              const n = counts.get(d) ?? 0;
              const future = d > today;
              return (
                <button key={d} aria-label={`${d}: ${n} treino(s)`} disabled={future} onClick={() => onPick?.(d)}
                  style={{
                    aspectRatio: '1', borderRadius: 4,
                    background: future ? 'transparent' : n === 0 ? 'rgba(255,255,255,.07)' : color,
                    opacity: n === 0 ? 1 : Math.min(1, 0.45 + n * 0.3),
                    outline: d === today ? '1.5px solid rgba(255,255,255,.8)' : 'none', outlineOffset: 1,
                  }} />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
