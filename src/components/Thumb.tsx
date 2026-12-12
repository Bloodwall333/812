import { useState } from 'react';

const dark = new Map<string, boolean>(); // per session: don't re-measure on every mount

function isDark(img: HTMLImageElement) {
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 12;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, 12, 12);
    const d = g.getImageData(0, 0, 12, 12).data;
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
    return s / (d.length / 4) < 6;
  } catch { return false; }
}

/**
 * Poster image for a media tile. For videos, a black poster (older uploads captured it before the
 * frame was painted) is swapped for the video's own first second, so nothing renders as a void.
 */
export function Thumb({ src, video, className }: { src: string; video?: string; className?: string }) {
  const [fallback, setFallback] = useState(() => !!video && dark.get(src) === true);
  if (fallback && video) return <video className={className} src={video + '#t=1'} muted playsInline preload="metadata" />;
  return (
    <img className={className} src={src} alt="" loading="lazy" decoding="async" crossOrigin="anonymous"
      onLoad={(e) => { if (!video || dark.has(src)) return; const d = isDark(e.currentTarget); dark.set(src, d); if (d) setFallback(true); }} />
  );
}
