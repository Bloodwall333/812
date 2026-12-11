import {
  AnimatePresence, motion, useDragControls, useMotionValue, useReducedMotion, useTransform, type PanInfo,
} from 'motion/react';
import {
  createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState,
  type ReactNode, type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { LiquidGlass } from './LiquidGlass';
import { haptic } from '../lib/native';

export const spring = { type: 'spring', stiffness: 420, damping: 34, mass: 0.9 } as const;
export const softSpring = { type: 'spring', stiffness: 260, damping: 30 } as const;

/* ───────── Android back button stack ───────── */
const backStack: (() => void)[] = [];
export function useBackHandler(active: boolean, fn: () => void) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!active) return;
    const h = () => ref.current();
    backStack.push(h);
    return () => { const i = backStack.lastIndexOf(h); if (i >= 0) backStack.splice(i, 1); };
  }, [active]);
}
/** Returns true when an overlay consumed the back press. */
export function handleBack() {
  const top = backStack[backStack.length - 1];
  if (top) { top(); return true; }
  return false;
}

/* ───────── Glass button ───────── */
export function GlassButton({
  children, onClick, size = 44, width, radius, label, tint, refraction = 1.1, className, disabled,
}: {
  children: ReactNode; onClick?: () => void; size?: number; width?: number; radius?: string; label: string;
  tint?: string; refraction?: number; className?: string; disabled?: boolean;
}) {
  return (
    <motion.button
      type="button"
      aria-label={label}
      disabled={disabled}
      className={className}
      onClick={() => { haptic.light(); onClick?.(); }}
      whileTap={{ scale: 1.1 }}
      transition={spring}
      style={{ width: width ?? size, height: size, borderRadius: radius ?? 999, flexShrink: 0, opacity: disabled ? 0.4 : 1 }}
    >
      <LiquidGlass
        width="100%" height="100%" borderRadius={radius ?? '999px'} bevel={0.22} refraction={refraction}
        frost={2} edgeHighlight={0.7} shadowIntensity="sm" glowIntensity="md"
        tint={tint ?? 'rgba(255,255,255,.1)'}
        style={{ display: 'grid', placeItems: 'center', color: '#fff' }}
      >
        <span style={{ position: 'relative', zIndex: 2, display: 'grid', placeItems: 'center', gap: 6, gridAutoFlow: 'column', fontWeight: 600 }}>
          {children}
        </span>
      </LiquidGlass>
    </motion.button>
  );
}

/* ───────── Sheet ───────── */
export function Sheet({
  open, onClose, children, title, height = 'auto', right,
}: {
  open: boolean; onClose: () => void; children: ReactNode; title?: string; height?: string; right?: ReactNode;
}) {
  useBackHandler(open, onClose);
  const controls = useDragControls();
  const y = useMotionValue(0);
  const scrim = useTransform(y, [0, 400], [1, 0]);
  const reduced = useReducedMotion();
  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 120 || info.velocity.y > 700) onClose();
  };
  return createPortal(
    <AnimatePresence>
      {open && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 100 }}>
          <motion.div
            onClick={onClose}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,.55)', opacity: scrim }}
          />
          <motion.div
            role="dialog" aria-modal="true" aria-label={title}
            initial={reduced ? { opacity: 0 } : { y: '100%' }}
            animate={reduced ? { opacity: 1 } : { y: 0 }}
            exit={reduced ? { opacity: 0 } : { y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 38 }}
            drag="y" dragControls={controls} dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0.04, bottom: 0.9 }}
            onDragEnd={onDragEnd}
            style={{
              y, position: 'absolute', left: 6, right: 6, bottom: 6,
              height: height === 'full' ? 'calc(100% - var(--sat) - 18px)' : height,
              maxHeight: 'calc(100% - var(--sat) - 18px)',
              borderRadius: 36, overflow: 'hidden', display: 'flex', flexDirection: 'column',
            }}
          >
            <LiquidGlass aria-hidden borderRadius="36px" bevel={0.05} refraction={1.1} frost={26} edgeHighlight={1}
              shadowIntensity="lg" glowIntensity="none" tint="rgba(22,22,24,.86)"
              style={{ position: 'absolute', inset: 0, zIndex: 0, pointerEvents: 'none' }} />
            <div
              onPointerDown={(e) => controls.start(e)}
              style={{ position: 'relative', zIndex: 1, touchAction: 'none', flexShrink: 0, padding: '8px 16px 6px', cursor: 'grab' }}
            >
              <div style={{ width: 38, height: 5, borderRadius: 3, background: 'rgba(255,255,255,.3)', margin: '0 auto 8px' }} />
              {title !== undefined && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44 }}>
                  <GlassButton label="Fechar" size={40} onClick={onClose}>
                    <svg width="14" height="14" viewBox="0 0 14 14"><path d="M2 2l10 10M12 2 2 12" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" /></svg>
                  </GlassButton>
                  <div style={{ flex: 1, textAlign: 'center', fontWeight: 600, fontSize: 17 }}>{title}</div>
                  <div style={{ minWidth: 40, display: 'flex', justifyContent: 'flex-end' }}>{right}</div>
                </div>
              )}
            </div>
            <div style={{ position: 'relative', zIndex: 1, overflowY: 'auto', padding: '4px 16px calc(var(--sab) + 20px)', flex: 1, overscrollBehavior: 'contain' }}>
              {children}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/* ───────── Alert (iOS style confirm) ───────── */
interface AlertOpts { title: string; message?: string; confirm?: string; destructive?: boolean; cancel?: string }
const AlertCtx = createContext<(o: AlertOpts) => Promise<boolean>>(async () => false);
export const useConfirm = () => useContext(AlertCtx);

/* ───────── Toast ───────── */
interface ToastItem { id: number; text: string; action?: { label: string; run: () => void } }
const ToastCtx = createContext<(text: string, action?: ToastItem['action']) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function OverlayProvider({ children }: { children: ReactNode }) {
  const [alert, setAlert] = useState<(AlertOpts & { resolve: (v: boolean) => void }) | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const confirm = useCallback((o: AlertOpts) => new Promise<boolean>((resolve) => { haptic.warn(); setAlert({ ...o, resolve }); }), []);
  const toast = useCallback((text: string, action?: ToastItem['action']) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, text, action }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), action ? 4200 : 2600);
  }, []);
  const close = (v: boolean) => { alert?.resolve(v); setAlert(null); };
  useBackHandler(!!alert, () => close(false));

  return (
    <AlertCtx.Provider value={confirm}>
      <ToastCtx.Provider value={toast}>
        {children}
        {createPortal(
          <>
            <div style={{ position: 'fixed', top: 'calc(var(--sat) + 8px)', left: 10, right: 10, zIndex: 300, display: 'grid', gap: 8, pointerEvents: 'none' }}>
              <AnimatePresence>
                {toasts.map((t) => (
                  <motion.div
                    key={t.id} layout
                    initial={{ y: -80, scale: 0.85, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }}
                    exit={{ y: -60, scale: 0.9, opacity: 0 }} transition={spring}
                    style={{ pointerEvents: 'auto', justifySelf: 'center', width: 'min(420px, 100%)' }}
                  >
                    <LiquidGlass
                      borderRadius="24px" bevel={0.3} refraction={0.9} frost={14} edgeHighlight={0.8}
                      tint="rgba(40,40,44,.72)" shadowIntensity="md" glowIntensity="lg"
                      style={{ minHeight: 56, display: 'flex', alignItems: 'center', gap: 12, padding: '10px 10px 10px 18px' }}
                    >
                      <span style={{ position: 'relative', zIndex: 2, flex: 1, fontSize: 15, fontWeight: 500 }}>{t.text}</span>
                      {t.action && (
                        <button className="pill" style={{ position: 'relative', zIndex: 2 }}
                          onClick={() => { t.action!.run(); setToasts((x) => x.filter((y) => y.id !== t.id)); }}>
                          {t.action.label}
                        </button>
                      )}
                    </LiquidGlass>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
            <AnimatePresence>
              {alert && (
                <div style={{ position: 'fixed', inset: 0, zIndex: 400, display: 'grid', placeItems: 'center', padding: 24 }}>
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                    onClick={() => close(false)} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,.6)' }} />
                  <motion.div
                    role="alertdialog" aria-label={alert.title}
                    initial={{ scale: 1.15, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.92, opacity: 0 }}
                    transition={spring}
                    style={{
                      position: 'relative', width: 'min(300px, 100%)', borderRadius: 34, padding: '22px 18px 16px',
                      background: 'rgba(36,36,38,.86)', backdropFilter: 'blur(40px) saturate(1.8)', textAlign: 'center',
                      boxShadow: 'inset 0 1px 0 rgba(255,255,255,.2), inset 0 0 0 1px rgba(255,255,255,.08), 0 20px 60px rgba(0,0,0,.8)',
                    }}
                  >
                    <div style={{ fontWeight: 600, fontSize: 17 }}>{alert.title}</div>
                    {alert.message && <div className="footnote" style={{ marginTop: 6, fontSize: 14 }}>{alert.message}</div>}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 18 }}>
                      <button className="pill big" onClick={() => close(false)}>{alert.cancel ?? 'Cancelar'}</button>
                      <button className={'pill big ' + (alert.destructive ? 'danger' : 'on')} onClick={() => { haptic.medium(); close(true); }}>
                        {alert.confirm ?? 'OK'}
                      </button>
                    </div>
                  </motion.div>
                </div>
              )}
            </AnimatePresence>
          </>,
          document.body,
        )}
      </ToastCtx.Provider>
    </AlertCtx.Provider>
  );
}

/* ───────── Segmented control with sliding glass lens ───────── */
export function Segmented<T extends string>({
  options, value, onChange, label,
}: { options: { id: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; label: string }) {
  const index = Math.max(0, options.findIndex((o) => o.id === value));
  const n = options.length;
  return (
    <div role="tablist" aria-label={label}
      style={{ position: 'relative', display: 'grid', gridTemplateColumns: `repeat(${n}, 1fr)`, padding: 4, borderRadius: 999,
        background: 'rgba(255,255,255,.08)', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.05)', height: 42 }}>
      <motion.div
        aria-hidden
        initial={false}
        animate={{ left: `calc(${(index / n) * 100}% + ${4 - (index / n) * 8}px)` }}
        transition={spring}
        style={{ position: 'absolute', top: 4, bottom: 4, width: `calc(${100 / n}% - ${8 / n}px)` }}
      >
        <LiquidGlass width="100%" height="100%" borderRadius="999px" bevel={0.3} refraction={1.2} frost={0}
          edgeHighlight={0.9} shadowIntensity="sm" glowIntensity="sm" tint="rgba(255,255,255,.16)" />
      </motion.div>
      {options.map((o) => (
        <button key={o.id} role="tab" aria-selected={o.id === value}
          onClick={() => { if (o.id !== value) { haptic.select(); onChange(o.id); } }}
          style={{ position: 'relative', zIndex: 2, fontSize: 14, fontWeight: 600, color: o.id === value ? '#fff' : 'var(--label2)',
            transition: 'color .2s', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ───────── Glass Switch & Slider (ported from ui-layouts liquid-glass-controls, MIT) ───────── */
function Track({ image, width, height, children }: { image: RefObject<HTMLImageElement | null>; width: number; height: number; children: string }) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${children}</svg>`;
  return (
    <img ref={image} src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)} alt="" draggable={false}
      style={{ pointerEvents: 'none', position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
  );
}

function Thumb({ image, left, pressed, follow = false, glide = false, width = 44, height = 26 }: {
  image: RefObject<HTMLImageElement | null>; left: string; pressed: boolean; follow?: boolean; glide?: boolean; width?: number; height?: number;
}) {
  const reduced = useReducedMotion();
  return (
    <LiquidGlass
      aria-hidden="true" backdropImage={image} borderRadius="999px" width={`${width}px`} height={`${height}px`}
      frost={0} edgeHighlight={0.32} bevel={0.23} refraction={1.15} initial={false}
      animate={{ left, scaleX: pressed ? (glide ? 1.28 : 1.25) : 1, scaleY: pressed ? (glide ? 1.54 : 1.24) : 1 }}
      transition={reduced ? { duration: 0 } : {
        type: 'spring', stiffness: 490, damping: 30,
        ...(glide && { scaleX: { duration: 0.12, ease: 'easeOut' }, scaleY: { duration: 0.12, ease: 'easeOut' } }),
        left: glide ? { type: 'tween', duration: 0.28, ease: 'easeInOut' } : follow ? { duration: 0 } : { type: 'spring', stiffness: 490, damping: 30 },
      }}
      style={{ position: 'absolute', top: '50%', x: '-50%', y: '-50%', pointerEvents: 'none', boxShadow: '0 2px 6px #0006' }}
    >
      <span style={{ position: 'absolute', inset: 0, borderRadius: 999, background: '#fff', transition: 'opacity .15s', opacity: pressed ? 0 : 1 }} />
    </LiquidGlass>
  );
}

export function GlassSwitch({ label, checked, onCheckedChange }: { label: string; checked: boolean; onCheckedChange: (v: boolean) => void }) {
  const image = useRef<HTMLImageElement>(null);
  const reduced = useReducedMotion();
  const last = useRef(checked);
  const [traveling, setTraveling] = useState(false);
  const W = 64, H = 40, thumbW = 38, inset = 2 + 2 + thumbW / 2;
  useLayoutEffect(() => {
    const changed = last.current !== checked;
    last.current = checked;
    if (reduced || !changed) { setTraveling(false); return; }
    setTraveling(true);
    const t = window.setTimeout(() => setTraveling(false), 280);
    return () => window.clearTimeout(t);
  }, [checked, reduced]);
  return (
    <button type="button" role="switch" aria-label={label} aria-checked={checked}
      onClick={() => { haptic.select(); onCheckedChange(!checked); }}
      style={{ width: W, height: H, position: 'relative', borderRadius: 999, flexShrink: 0 }}>
      <Track image={image} width={W} height={H}>
        {`<rect x="2" y="6" width="${W - 4}" height="28" rx="14" fill="${checked ? '#30D158' : '#39393D'}"/>`}
      </Track>
      <Thumb image={image} left={`${checked ? W - inset : inset}px`} pressed={traveling} width={thumbW} height={24} glide />
    </button>
  );
}

export function GlassSlider({ label, value, min = 0, max = 100, step = 1, onValueChange, accent = '#0A84FF' }: {
  label: string; value: number; min?: number; max?: number; step?: number; onValueChange: (v: number) => void; accent?: string;
}) {
  const image = useRef<HTMLImageElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(320);
  const [pressed, setPressed] = useState(false);
  const thumb = 52, H = 56;
  useEffect(() => {
    if (!track.current) return;
    const o = new ResizeObserver(([e]) => { if (e.contentRect.width > thumb) setWidth(e.contentRect.width); });
    o.observe(track.current);
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    if (!pressed) return;
    const up = () => setPressed(false);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => { window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
  }, [pressed]);
  const progress = Math.min(1, Math.max(0, (value - min) / (max - min)));
  const rail = width - thumb, filled = rail * progress, inset = thumb / 2;
  const lastStep = useRef(value);
  return (
    <div ref={track} style={{ position: 'relative', width: '100%', height: H }}>
      <Track image={image} width={width} height={H}>
        {`<rect x="${inset}" y="${H / 2 - 4}" width="${rail}" height="8" rx="4" fill="#3A3A3C"/><rect x="${inset}" y="${H / 2 - 4}" width="${filled}" height="8" rx="4" fill="${accent}"/>`}
      </Track>
      <Thumb image={image} left={`${((inset + filled) / width) * 100}%`} pressed={pressed} follow={pressed} width={thumb} height={30} />
      <input
        aria-label={label} type="range" min={min} max={max} step={step} value={value}
        onPointerDown={(e) => { if (e.isPrimary) setPressed(true); }}
        onChange={(e) => {
          const v = e.currentTarget.valueAsNumber;
          if (v !== lastStep.current) { lastStep.current = v; haptic.select(); }
          onValueChange(v);
        }}
        className="glass-range"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, margin: 0, cursor: 'ew-resize', touchAction: 'pan-y' }}
      />
    </div>
  );
}

/* ───────── small pieces ───────── */
export function Ring({ value, size = 120, stroke = 12, color = 'var(--cyan)', children }: {
  value: number; size?: number; stroke?: number; color?: string; children?: ReactNode;
}) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const v = Math.min(1, Math.max(0, value));
  return (
    <div style={{ position: 'relative', width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.1)" strokeWidth={stroke} />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} initial={false} animate={{ strokeDashoffset: c * (1 - v) }} transition={softSpring} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>{children}</div>
    </div>
  );
}

export function IconTile({ color, children }: { color: string; children: ReactNode }) {
  return <span className="icon-tile" style={{ background: color }}>{children}</span>;
}

export function Stepper({ value, onChange, min = 0, max = 99999, step = 1, suffix }: {
  value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; suffix?: string;
}) {
  const set = (v: number) => { haptic.select(); onChange(Math.min(max, Math.max(min, Math.round(v * 100) / 100))); };
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <button className="circle-btn" aria-label="Diminuir" onClick={() => set(value - step)} style={{ width: 38, height: 38 }}>
        <svg width="14" height="2"><rect width="14" height="2" rx="1" fill="#fff" /></svg>
      </button>
      <span className="mono" style={{ minWidth: 56, textAlign: 'center', fontWeight: 600 }}>{value}{suffix}</span>
      <button className="circle-btn" aria-label="Aumentar" onClick={() => set(value + step)} style={{ width: 38, height: 38 }}>
        <svg width="14" height="14"><rect y="6" width="14" height="2" rx="1" fill="#fff" /><rect x="6" width="2" height="14" rx="1" fill="#fff" /></svg>
      </button>
    </div>
  );
}
