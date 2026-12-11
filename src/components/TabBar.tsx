import { animate, motion, useMotionValue, useTransform, useVelocity } from 'motion/react';
import { House, NotebookPen, Plus, ScanFace, Swords } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { LiquidGlass } from '../glass/LiquidGlass';
import { spring } from '../glass/ui';
import { haptic } from '../lib/native';

export type TabId = 'home' | 'treino' | 'pesquisa' | 'notas';
export const TABS: { id: TabId; label: string; Icon: typeof House }[] = [
  { id: 'home', label: 'Hoje', Icon: House },
  { id: 'treino', label: 'Treino', Icon: Swords },
  { id: 'pesquisa', label: 'Looksmax', Icon: ScanFace },
  { id: 'notas', label: 'Notas', Icon: NotebookPen },
];

const TAB_COLORS: Record<TabId, string> = { home: '#64D2FF', treino: '#30D158', pesquisa: '#BF5AF2', notas: '#FFFFFF' };

export function TabBar({ tab, onChange, onFab }: { tab: TabId; onChange: (t: TabId) => void; onFab: () => void }) {
  const bar = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  // optimistic selection: the lens and colors react on the touch frame, before the screen swap renders
  const [sel, setSel] = useState(tab);
  useEffect(() => setSel(tab), [tab]);
  const index = TABS.findIndex((t) => t.id === sel);
  const choose = (id: TabId) => { if (id === sel) return; haptic.light(); setSel(id); onChange(id); };
  const x = useMotionValue(0);
  const vx = useVelocity(x);
  // the lens stretches with its speed, like iOS 26
  const scaleX = useTransform(vx, [-3000, 0, 3000], [1.16, 1, 1.16], { clamp: true });
  const scaleY = useTransform(vx, [-3000, 0, 3000], [0.93, 1, 0.93], { clamp: true });
  const [dragging, setDragging] = useState(false);
  const hover = useRef(index);
  const press = useRef<{ x: number; id: number } | null>(null);
  const pad = 4;
  const grow = 6; // lens is a touch wider than its slot so long labels (Looksmax) breathe
  const slot = w ? (w - pad * 2) / TABS.length : 0;

  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    // border-box width: the grid columns live inside the padding, so the slot math must too
    const ro = new ResizeObserver(() => setW(el.getBoundingClientRect().width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (!slot || dragging) return;
    const c = animate(x, pad + index * slot, spring);
    return () => c.stop();
  }, [index, slot, dragging, x]);

  const pick = (clientX: number) => {
    const r = bar.current!.getBoundingClientRect();
    const rel = Math.min(Math.max(clientX - r.left - pad, 0), r.width - pad * 2 - 1);
    return { i: Math.min(TABS.length - 1, Math.floor(rel / slot)), pos: Math.min(Math.max(clientX - r.left - slot / 2, pad), r.width - pad - slot) };
  };

  return (
    <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 50, padding: '0 12px calc(var(--sab) + 12px)', display: 'flex', gap: 8, alignItems: 'center', pointerEvents: 'none' }}>
      <LiquidGlass borderRadius="999px" height="58px" bevel={0.3} refraction={1.2} frost={3} edgeHighlight={0.85}
        shadowIntensity="md" glowIntensity="lg" tint="rgba(30,30,32,.45)" style={{ flex: 1, pointerEvents: 'auto' }}>
        <div
          ref={bar}
          role="tablist"
          aria-label="Navegação"
          onPointerDown={(e) => {
            if (!slot) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            press.current = { x: e.clientX, id: e.pointerId };
            hover.current = pick(e.clientX).i;
          }}
          onPointerMove={(e) => {
            const p = press.current;
            if (!p || p.id !== e.pointerId) return;
            // a tap never moves the lens; only a real horizontal drag scrubs it
            if (!dragging && Math.abs(e.clientX - p.x) < 8) return;
            if (!dragging) setDragging(true);
            const { i, pos } = pick(e.clientX);
            x.set(pos);
            if (i !== hover.current) { hover.current = i; haptic.select(); }
          }}
          onPointerUp={(e) => {
            const p = press.current;
            press.current = null;
            if (!p) return;
            const i = dragging ? hover.current : pick(e.clientX).i;
            setDragging(false);
            const t = TABS[i];
            if (t && t.id !== sel) choose(t.id);
            else animate(x, pad + index * slot, spring);
          }}
          onPointerCancel={() => { press.current = null; setDragging(false); }}
          style={{ position: 'relative', zIndex: 2, height: '100%', display: 'grid', gridTemplateColumns: `repeat(${TABS.length}, 1fr)`, padding: pad, touchAction: 'none' }}
        >
          {slot > 0 && (
            <motion.div aria-hidden
              animate={{ scale: dragging ? 1.06 : 1 }} transition={spring}
              style={{ position: 'absolute', top: pad, bottom: pad, left: -grow / 2, width: slot + grow, x }}>
              <motion.div style={{ width: '100%', height: '100%', scaleX, scaleY, borderRadius: 999,
                background: 'radial-gradient(120% 90% at 50% 0%, rgba(255,255,255,.22), rgba(255,255,255,.08) 60%, rgba(255,255,255,.12))',
                opacity: dragging ? 1 : 0.85,
                boxShadow: 'inset 0 1px 1px rgba(255,255,255,.22), inset 0 -1px 2px rgba(0,0,0,.25), 0 4px 14px rgba(0,0,0,.35)',
                transition: 'opacity .2s' }} />
            </motion.div>
          )}
          {TABS.map(({ id, label, Icon }) => {
            const on = id === sel;
            return (
              <button key={id} role="tab" aria-selected={on} aria-label={label}
                onClick={(e) => { if (e.detail === 0) choose(id); }}
                style={{ position: 'relative', display: 'grid', placeItems: 'center', alignContent: 'center', gap: 2,
                  color: on ? TAB_COLORS[id] : 'rgba(255,255,255,.75)', transition: 'color .25s' }}>
                <motion.span animate={{ scale: on ? 1.06 : 1, y: on ? -1 : 0 }} transition={spring} style={{ display: 'grid', placeItems: 'center' }}>
                  <Icon size={21} strokeWidth={on ? 2.2 : 1.8} />
                </motion.span>
                <span style={{ fontSize: 10.5, fontWeight: 600, letterSpacing: '-.005em', whiteSpace: 'nowrap', lineHeight: 1 }}>{label}</span>
              </button>
            );
          })}
        </div>
      </LiquidGlass>

      <motion.button whileTap={{ scale: 1.14 }} transition={spring} aria-label="Ação rápida"
        onClick={() => { haptic.medium(); onFab(); }}
        style={{ width: 58, height: 58, borderRadius: 999, flexShrink: 0, pointerEvents: 'auto' }}>
        <LiquidGlass borderRadius="999px" width="100%" height="100%" bevel={0.3} refraction={1.3} frost={3} edgeHighlight={0.95}
          shadowIntensity="md" glowIntensity="lg" tint="rgba(30,30,32,.45)" style={{ display: 'grid', placeItems: 'center' }}>
          <motion.span key={sel} initial={{ rotate: -90, scale: 0.5, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }} transition={spring}
            style={{ position: 'relative', zIndex: 2, display: 'grid', placeItems: 'center', color: TAB_COLORS[sel] }}>
            <Plus size={25} strokeWidth={2.4} />
          </motion.span>
        </LiquidGlass>
      </motion.button>
    </div>
  );
}
