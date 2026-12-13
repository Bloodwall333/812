import { animate, AnimatePresence, motion, useMotionValue, useTransform, useVelocity } from 'motion/react';
import { Clapperboard, House, MessageCircle, NotebookPen, Plus, ScanFace, Swords, UserRound } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Glass } from '../glass/Glass';
import { spring } from '../glass/ui';
import { haptic } from '../lib/native';
import { setDock, useDockCollapsed } from '../lib/dock';

export type TabId = 'home' | 'treino' | 'chat' | 'clips' | 'pesquisa' | 'notas' | 'perfil';
export const TABS: { id: TabId; label: string; Icon: typeof House }[] = [
  { id: 'home', label: 'Hoje', Icon: House },
  { id: 'treino', label: 'Treino', Icon: Swords },
  { id: 'chat', label: 'Chat', Icon: MessageCircle },
  { id: 'clips', label: 'Clipes', Icon: Clapperboard },
  { id: 'pesquisa', label: 'Looksmax', Icon: ScanFace },
  { id: 'notas', label: 'Notas', Icon: NotebookPen },
  { id: 'perfil', label: 'Perfil', Icon: UserRound },
];

/** profile photo for the Perfil tab, without pulling the network client into the startup bundle */
function useFace() {
  const url = (me?: { avatar_path?: string | null } | null) =>
    me?.avatar_path ? `https://cugkqkzoohwwyrfooysh.supabase.co/storage/v1/object/public/misanthropy/${me.avatar_path}` : null;
  const [face, setFace] = useState(() => { try { return url(JSON.parse(localStorage.getItem('misanthropy.pub.v1') || 'null')?.me); } catch { return null; } });
  useEffect(() => {
    const on = (e: Event) => setFace(url((e as CustomEvent).detail));
    window.addEventListener('social:me', on);
    return () => window.removeEventListener('social:me', on);
  }, []);
  return face;
}

/* Monochrome: the selected tab is pure white with a soft glow, the rest sit back in grey. */
const ON = '#FFFFFF';
const OFF = 'rgba(235,235,245,.56)';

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
  const [peek, setPeek] = useState<number | null>(null);
  const hover = useRef(index);
  const press = useRef<{ x: number; id: number } | null>(null);
  const pad = 4;
  const grow = 4; // lens is a touch wider than its slot so long labels (Looksmax) breathe
  const slot = w ? (w - pad * 2) / TABS.length : 0;
  const collapsed = useDockCollapsed();
  const outer = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(0);
  const face = useFace();
  useLayoutEffect(() => {
    const el = outer.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setFull(Math.max(200, el.clientWidth - 24 - 66)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { setDock(false); }, [tab]);
  const Active = TABS[index]?.Icon ?? House;
  const narrow = slot > 0 && slot < 52;

  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    // border-box width: the grid columns live inside the padding, so the slot math must too
    const ro = new ResizeObserver(() => setW(el.getBoundingClientRect().width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const placed = useRef(false);
  useEffect(() => {
    if (!slot || dragging) return;
    // first layout (and rotations): put the lens in place instead of sliding in from the left edge
    if (!placed.current) { placed.current = true; x.set(pad + index * slot); return; }
    const c = animate(x, pad + index * slot, spring);
    return () => c.stop();
  }, [index, slot, dragging, x]);

  const pick = (clientX: number) => {
    const r = bar.current!.getBoundingClientRect();
    const rel = Math.min(Math.max(clientX - r.left - pad, 0), r.width - pad * 2 - 1);
    return { i: Math.min(TABS.length - 1, Math.floor(rel / slot)), pos: Math.min(Math.max(clientX - r.left - slot / 2, pad), r.width - pad - slot) };
  };

  return (
    <div ref={outer} className="tabbar" style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 50, padding: '0 12px calc(var(--sab) + 12px)', display: 'flex', gap: 8, alignItems: 'center', pointerEvents: 'none' }}>
      <motion.div initial={false} animate={{ width: collapsed ? 58 : full || '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 34, mass: 0.9 }}
        style={{ height: 58, pointerEvents: 'auto', flexShrink: 0 }}>
      <AnimatePresence>
        {peek !== null && slot > 0 && (
          <motion.span key="peek" className="dock-peek" initial={{ opacity: 0, y: 6, scale: 0.9, x: '-50%' }} animate={{ opacity: 1, y: 0, scale: 1, x: '-50%' }} exit={{ opacity: 0, y: 4, scale: 0.95, x: '-50%' }}
            transition={spring} style={{ left: 12 + pad + peek * slot + slot / 2 }}>
            {TABS[peek].label}
          </motion.span>
        )}
      </AnimatePresence>
      <Glass float borderRadius="999px" width="100%" height="58px" tint={sel === 'clips' ? 'rgba(12,12,14,.72)' : undefined} className="dock-glass">
        <motion.div initial={false} animate={{ opacity: collapsed ? 0 : 1, scale: collapsed ? 0.92 : 1, filter: collapsed ? 'blur(4px)' : 'blur(0px)' }}
          transition={{ duration: 0.22 }} style={{ width: full || '100%', height: '100%', pointerEvents: collapsed ? 'none' : 'auto', transformOrigin: `${((index + 0.5) / TABS.length) * 100}% 50%` }}>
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
            if (narrow) setPeek(i);
          }}
          onPointerUp={(e) => {
            const p = press.current;
            press.current = null;
            if (!p) return;
            const i = dragging ? hover.current : pick(e.clientX).i;
            setDragging(false);
            setPeek(null);
            const t = TABS[i];
            if (t && t.id !== sel) choose(t.id);
            else animate(x, pad + index * slot, spring);
          }}
          onPointerCancel={() => { press.current = null; setDragging(false); setPeek(null); }}
          style={{ position: 'relative', zIndex: 2, height: '100%', display: 'grid', gridTemplateColumns: `repeat(${TABS.length}, 1fr)`, padding: pad, touchAction: 'none' }}
        >
          {slot > 0 && (
            <motion.div aria-hidden
              animate={{ scale: dragging ? 1.06 : 1 }} transition={spring}
              style={{ position: 'absolute', top: pad, bottom: pad, left: -grow / 2, width: slot + grow, x }}>
              <motion.div style={{ width: '100%', height: '100%', scaleX, scaleY, borderRadius: 999,
                // a lens of glass: bright rim on top, darker foot, faint outline
                background: 'linear-gradient(180deg, rgba(255,255,255,.2) 0%, rgba(255,255,255,.075) 55%, rgba(255,255,255,.11) 100%)',
                opacity: dragging ? 1 : 0.9,
                boxShadow: 'inset 0 0 0 .5px rgba(255,255,255,.2), inset 0 1px 0 rgba(255,255,255,.34), inset 0 -1px 1px rgba(0,0,0,.28), 0 6px 18px rgba(0,0,0,.38)',
                transition: 'opacity .2s' }} />
            </motion.div>
          )}
          {TABS.map(({ id, label, Icon }) => {
            const on = id === sel;
            return (
              <button key={id} role="tab" aria-selected={on} aria-label={label}
                onClick={(e) => { if (e.detail === 0) choose(id); }}
                style={{ position: 'relative', display: 'grid', placeItems: 'center', alignContent: 'center', gap: 2,
                  color: on ? ON : OFF, transition: 'color .25s' }}>
                <motion.span animate={{ scale: on ? 1.06 : 1, y: on ? -0.5 : 0 }} transition={spring}
                  style={{ display: 'grid', placeItems: 'center', filter: on ? 'drop-shadow(0 0 7px rgba(255,255,255,.38))' : 'none', transition: 'filter .25s' }}>
                  {id === 'perfil' && face ? <img src={face} alt="" className={'tab-face' + (on ? ' on' : '')} /> : <Icon size={narrow ? 22 : 20} strokeWidth={on ? 2.1 : 1.7} absoluteStrokeWidth />}
                </motion.span>
                {!narrow && <span style={{ fontSize: 9.5, fontWeight: 600, letterSpacing: '-.01em', whiteSpace: 'nowrap', lineHeight: 1 }}>{label}</span>}
              </button>
            );
          })}
        </div>
        </motion.div>
        <AnimatePresence>
          {collapsed && (
            <motion.button key="mini" className="dock-mini" aria-label="Abrir navegação" onClick={() => { haptic.light(); setDock(false); }}
              initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} transition={spring}
              style={{ color: ON }}>
              {sel === 'perfil' && face ? <img src={face} alt="" className="tab-face" /> : <Active size={23} strokeWidth={2.2} />}
            </motion.button>
          )}
        </AnimatePresence>
      </Glass>
      </motion.div>
      <span style={{ flex: 1 }} />

      <motion.button whileTap={{ scale: 1.14 }} transition={spring} aria-label="Ação rápida"
        onClick={() => { haptic.medium(); onFab(); }}
        style={{ width: 58, height: 58, borderRadius: 999, flexShrink: 0, pointerEvents: 'auto' }}>
        <Glass float borderRadius="999px" width="100%" height="100%" tint={sel === 'clips' ? 'rgba(12,12,14,.72)' : undefined} style={{ display: 'grid', placeItems: 'center' }}>
          <motion.span key={sel} initial={{ rotate: -90, scale: 0.5, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }} transition={spring}
            style={{ position: 'relative', zIndex: 2, display: 'grid', placeItems: 'center', color: ON }}>
            <Plus size={25} strokeWidth={2.4} />
          </motion.span>
        </Glass>
      </motion.button>
    </div>
  );
}
