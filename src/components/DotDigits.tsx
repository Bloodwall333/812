import { memo } from 'react';

/** 5×7 dot-matrix font (rows top→bottom, 5 bits each); narrow glyphs are 2 wide */
const GLYPHS: Record<string, string[]> = {
  '0': ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  '%': ['11001', '11001', '00010', '00100', '01000', '10011', '10011'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '/': ['00001', '00001', '00010', '00100', '01000', '10000', '10000'],
  ',': ['00', '00', '00', '00', '00', '11', '01'],
  '.': ['00', '00', '00', '00', '00', '11', '11'],
  ':': ['00', '11', '11', '00', '11', '11', '00'],
  ' ': ['00', '00', '00', '00', '00', '00', '00'],
};

/**
 * Numbers drawn as dot matrix, the instrument-panel look of the reference. One SVG of circles,
 * memoised: it only re-renders when the text changes.
 */
export const DotDigits = memo(function DotDigits({ value, dot = 4, gap, color = '#fff', ghost = 0, label }: {
  value: string; dot?: number; gap?: number; color?: string; ghost?: number; label?: string;
}) {
  const pitch = dot + (gap ?? Math.max(1.5, dot * 0.55));
  const chars = value.split('').filter((c) => GLYPHS[c]);
  let x = 0;
  const lit: [number, number][] = [];
  const off: [number, number][] = [];
  chars.forEach((c, i) => {
    const g = GLYPHS[c];
    const w = g[0].length;
    g.forEach((row, r) => row.split('').forEach((b, k) => (b === '1' ? lit : off).push([x + k * pitch, r * pitch])));
    x += w * pitch + (i < chars.length - 1 ? pitch : 0);
  });
  const W = Math.max(pitch, x - pitch + dot), H = 6 * pitch + dot, rad = dot / 2;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label ?? value} style={{ display: 'block', overflow: 'visible' }}>
      {ghost > 0 && <g fill={color} opacity={ghost}>{off.map(([cx, cy], i) => <circle key={i} cx={cx + rad} cy={cy + rad} r={rad * 0.7} />)}</g>}
      <g fill={color}>{lit.map(([cx, cy], i) => <circle key={i} cx={cx + rad} cy={cy + rad} r={rad} />)}</g>
    </svg>
  );
});
