import { BELTS, type BeltColor } from '../lib/store';
import { pl } from '../lib/text';

/** Rendered belt: woven fabric texture, rank bar (red on black belts) and white degree stripes. */
export function Belt({ color, degrees, height = 54 }: { color: BeltColor; degrees: number; height?: number }) {
  const b = BELTS.find((x) => x.id === color) ?? BELTS[0];
  const id = 'belt-' + color;
  const light = color === 'branca' || color === 'amarela';
  return (
    <svg viewBox="0 0 340 54" width="100%" height={height} role="img" aria-label={`Faixa ${b.label}, ${pl(degrees, 'grau', 'graus')}`}>
      <defs>
        <pattern id={id + '-weave'} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="6" height="6" fill="transparent" />
          <rect width="3" height="6" fill={light ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.05)'} />
        </pattern>
        <linearGradient id={id + '-shade'} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".28" />
          <stop offset=".35" stopColor="#fff" stopOpacity="0" />
          <stop offset=".8" stopColor="#000" stopOpacity=".12" />
          <stop offset="1" stopColor="#000" stopOpacity=".35" />
        </linearGradient>
      </defs>
      <rect x="2" y="7" width="336" height="40" rx="7" fill={b.fill} />
      <rect x="2" y="7" width="336" height="40" rx="7" fill={`url(#${id}-weave)`} />
      {/* stitching */}
      {[15, 21, 27, 33, 39].map((y) => (
        <line key={y} x1="8" x2="332" y1={y} y2={y} stroke={light ? 'rgba(0,0,0,.09)' : 'rgba(255,255,255,.08)'} strokeWidth="0.8" strokeDasharray="3 2" />
      ))}
      {/* rank bar */}
      <rect x="236" y="7" width="76" height="40" fill={b.bar} />
      {/* white bars for black belt edges */}
      {color === 'preta' && (<><rect x="234" y="7" width="3" height="40" fill="#fff" /><rect x="311" y="7" width="3" height="40" fill="#fff" /></>)}
      {/* degrees */}
      {Array.from({ length: Math.min(degrees, 6) }).map((_, i) => (
        <rect key={i} x={298 - i * 12} y="7" width="6" height="40" fill="#F5F5F5" />
      ))}
      <rect x="2" y="7" width="336" height="40" rx="7" fill={`url(#${id}-shade)`} />
      <rect x="2.5" y="7.5" width="335" height="39" rx="6.5" fill="none" stroke="rgba(255,255,255,.18)" />
    </svg>
  );
}
