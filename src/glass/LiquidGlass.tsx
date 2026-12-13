import { useReducedMotion } from 'motion/react';
import { Fragment, useEffect, useId, useRef, useState } from 'react';

/*
 * Liquid glass for a surface that floats over live content (video, iframes, lists).
 *
 * Ported from the reference LiquidGlass component: a rounded-rectangle signed distance field gives
 * the bevel normal, Snell's law with IOR 1.48 bends each ray, a Fresnel profile lights the rim.
 * Over a photo that component samples pixels in WebGL. Here the backdrop is the live page, and WebGL
 * cannot read the page, so the same displacement field goes into an SVG filter
 * (feDisplacementMap) run by `backdrop-filter`. That is the reference component's own live-DOM path.
 * Three passes at slightly different strengths split R, G and B for the chromatic spread at the rim,
 * and a press deepens the bend with a spring (the pressure well).
 *
 * Only Chromium runs SVG filters in backdrop-filter (Android's WebView is Chromium). Elsewhere, and on
 * the lite tier, nothing mounts and the host keeps its CSS glass.
 */

const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
const IOR = 1.48;

/** The displacement map (R = x, G = y, 128 = no shift) and the Fresnel rim, from the reference implementation. */
export function displacement(width: number, height: number, radius: number, bevel: number, refraction: number, edgeHighlight: number) {
  const factor = Math.min(1, 420 / Math.max(width, height));
  const w = Math.max(2, Math.round(width * factor)), h = Math.max(2, Math.round(height * factor));
  const map = document.createElement('canvas');
  map.width = w; map.height = h;
  const reflection = document.createElement('canvas');
  reflection.width = w; reflection.height = h;
  const ctx = map.getContext('2d')!, rctx = reflection.getContext('2d')!;
  const pixels = ctx.createImageData(w, h), highlights = rctx.createImageData(w, h);
  const r = clamp(radius, 1, Math.min(width, height) / 2);
  const rim = Math.max(1.5, Math.min(width, height) * bevel);
  const extent = Math.max(1, (rim * 2.4 + Math.max(width, height) * 0.025) * refraction);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const px = ((x + 0.5) / w) * width - width / 2, py = ((y + 0.5) / h) * height - height / 2;
      const qx = Math.abs(px) - width / 2 + r, qy = Math.abs(py) - height / 2 + r;
      const ax = Math.max(qx, 0), ay = Math.max(qy, 0), length = Math.hypot(ax, ay);
      const inside = -(length + Math.min(Math.max(qx, qy), 0) - r);
      const nx = Math.sign(px) * (length ? ax / length : Number(qx > qy));
      const ny = Math.sign(py) * (length ? ay / length : Number(qy >= qx));
      const curve = clamp(1 - inside / rim, 0, 1);
      const incident = Math.asin(clamp(curve, 0, 0.997));
      const bend = Math.tan(incident - Math.asin(Math.sin(incident) / IOR)) * rim * refraction;
      const i = y * w + x;
      const dx = -nx * bend - px * 0.04 * refraction, dy = -ny * bend - py * 0.04 * refraction;
      const nz = Math.sqrt(Math.max(0, 1 - curve * curve));
      const fresnel = 0.045 + 0.955 * (1 - nz) ** 5;
      highlights.data.set([244, 249, 255, 255 * curve * 0.65 * fresnel * edgeHighlight], 4 * i);
      pixels.data[4 * i] = clamp(128 + (127 * dx) / extent, 0, 255);
      pixels.data[4 * i + 1] = clamp(128 + (127 * dy) / extent, 0, 255);
      pixels.data[4 * i + 2] = 128;
      pixels.data[4 * i + 3] = 255;
    }
  ctx.putImageData(pixels, 0, 0);
  rctx.putImageData(highlights, 0, 0);
  const out = { map: map.toDataURL(), reflection: reflection.toDataURL(), scale: 2 * extent };
  map.width = map.height = reflection.width = reflection.height = 0; // let the bitmaps go now
  return out;
}

const chromium = typeof navigator !== 'undefined' && /Chrome\/\d+/.test(navigator.userAgent);
const allowed = () => {
  const d = document.documentElement.dataset;
  return chromium && d.tier !== 'lite' && d.blur !== 'off';
};

export function LiquidGlass({ bevel = 0.2, refraction = 1.1, frost = 0, edgeHighlight = 0.8 }: {
  bevel?: number; refraction?: number; frost?: number; edgeHighlight?: number;
}) {
  const id = 'lq' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const span = useRef<HTMLSpanElement>(null);
  const maps = useRef<(SVGFEDisplacementMapElement | null)[]>([]);
  const [on, setOn] = useState(allowed);
  const [field, setField] = useState<{ map: string; reflection: string; scale: number; w: number; h: number } | null>(null);
  const reduced = useReducedMotion();

  // the performance tier can drop to lite at any moment: follow it
  useEffect(() => {
    const mo = new MutationObserver(() => setOn(allowed()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tier', 'data-blur'] });
    return () => mo.disconnect();
  }, []);

  useEffect(() => {
    const host = span.current?.parentElement;
    if (!on || !host) return;
    host.classList.add('lq');
    let timer = 0, raf = 0, last = 0, pressure = 0, velocity = 0, target = 0, base = 0;
    const measure = () => {
      const box = host.getBoundingClientRect();
      if (box.width < 4 || box.height < 4) return;
      const cs = getComputedStyle(host).borderTopLeftRadius;
      const radius = cs.includes('%') ? (Math.min(box.width, box.height) * parseFloat(cs)) / 100 : parseFloat(cs) || 0;
      const f = displacement(box.width, box.height, radius, clamp(bevel, 0.01, 0.49), clamp(refraction, 0, 3), clamp(edgeHighlight, 0, 1));
      base = f.scale;
      setField({ ...f, w: box.width, h: box.height });
    };
    // the dock springs between sizes: build the field once it settles, the old one stretches meanwhile
    const ro = new ResizeObserver(() => { clearTimeout(timer); timer = window.setTimeout(measure, 110); });
    ro.observe(host);
    measure();
    // pressure well: a press pulls the glass deeper, released it springs back
    const paint = (now: number) => {
      raf = 0;
      const dt = Math.min((now - last) / 1000, 1 / 30); last = now;
      velocity += ((target - pressure) * 190 - velocity * 22) * dt;
      pressure += velocity * dt;
      maps.current.forEach((m, k) => m?.setAttribute('scale', String(base * (1 + 0.38 * pressure) * [1.07, 1, 0.93][k])));
      if (Math.abs(target - pressure) + Math.abs(velocity) > 0.002) raf = requestAnimationFrame(paint);
    };
    const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(paint); } };
    const down = (e: PointerEvent) => { if (e.isPrimary && !reduced) { target = 1; kick(); } };
    const up = () => { if (target) { target = 0; kick(); } };
    host.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('blur', up);
    return () => {
      ro.disconnect(); clearTimeout(timer); cancelAnimationFrame(raf);
      host.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('blur', up);
      host.classList.remove('lq');
    };
  }, [on, bevel, refraction, edgeHighlight, reduced]);

  if (!on) return <span ref={span} hidden />;
  const s = field?.scale ?? 0;
  const channel = (k: number) => {
    const m = ['1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0'][k];
    return (
      // filter primitives must be direct children of <filter>: a <g> here silently drops them
      <Fragment key={k}>
        <feDisplacementMap ref={(el) => { maps.current[k] = el; }} in="SourceGraphic" in2="map" scale={s * [1.07, 1, 0.93][k]} xChannelSelector="R" yChannelSelector="G" result={'d' + k} />
        <feColorMatrix in={'d' + k} type="matrix" values={m} result={'c' + k} />
      </Fragment>
    );
  };
  return (
    <span ref={span} className="lq-layer" aria-hidden>
      {field && (
        <>
          <svg className="lq-defs" width="0" height="0" aria-hidden focusable="false">
            <filter id={id} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
              <feImage href={field.map} x="0" y="0" width={field.w} height={field.h} preserveAspectRatio="none" result="map" />
              {[0, 1, 2].map(channel)}
              <feBlend in="c0" in2="c1" mode="screen" result="rg" />
              <feBlend in="rg" in2="c2" mode="screen" result="rgb" />
              <feGaussianBlur in="rgb" stdDeviation={frost} result="soft" />
              <feColorMatrix in="soft" type="saturate" values="1.35" />
            </filter>
          </svg>
          <span className="lq-optic" style={{ backdropFilter: `url(#${id})`, WebkitBackdropFilter: `url(#${id})` }} />
          <span className="lq-rim" style={{ backgroundImage: `url(${field.reflection})` }} />
        </>
      )}
    </span>
  );
}
