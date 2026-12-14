import { forwardRef, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';

/**
 * Glassmorphism surface: translucent fill, a hairline rim, a specular sheen on the upper edge and,
 * for floating chrome only, a real backdrop blur.
 *
 * Why not refraction any more: the old Liquid Glass ran a WebGL shader plus an SVG displacement
 * filter per surface. That is the most expensive thing a WebView can paint and it re-ran on every
 * scroll frame. Here everything is plain CSS the compositor caches: cards cost nothing to scroll,
 * and only `float` surfaces (tab bar, sheets, toasts) pay for one blur each.
 */
export interface GlassProps extends HTMLAttributes<HTMLDivElement> {
  children?: ReactNode;
  width?: string;
  height?: string;
  borderRadius?: string;
  /** body colour or gradient */
  tint?: string;
  /** floating chrome: backdrop blur (turned off by the "Desfoque" setting and on lite devices) */
  float?: boolean;
  /** brighter sheen and rim, for buttons and selected states */
  strong?: boolean;
}

export const Glass = forwardRef<HTMLDivElement, GlassProps>(function Glass(
  { children, width, height, borderRadius = '28px', tint, float, strong, className, style, ...rest },
  ref,
) {
  const s = { width, height, borderRadius, ...(tint ? { '--g-tint': tint } : null), ...style } as CSSProperties;
  return (
    <div ref={ref} className={['glass', float && 'glass-float', strong && 'glass-strong', className].filter(Boolean).join(' ')} style={s} {...rest}>
      {children}
    </div>
  );
});

/** Shared surface for new WebView components, maintaining legacy callers. */
export const GlassSurface = Glass;
