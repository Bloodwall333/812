import { LiquidGlass } from '../glass/LiquidGlass';
import { animate, AnimatePresence, motion, useMotionValue, useTransform, useVelocity } from 'motion/react';
import {
  Clapperboard, House, LayoutGrid, MessageCircle, MessagesSquare, NotebookPen, Plus, ScanFace, Swords, UserRound, Users,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { spring, useBackHandler } from '../glass/ui';
import { haptic } from '../lib/native';
import { setDock, useDockCollapsed } from '../lib/dock';

export type TabId = 'home' | 'treino' | 'pesquisa' | 'notas' | 'dash' | 'clips' | 'chat' | 'ux' | 'perfil';
export type Space = 'casa' | 'social';
export const TABS: { id: TabId; label: string; Icon: typeof House; space: Space; fab?: string }[] = [
  { id: 'home', label: 'Hoje', Icon: House, space: 'casa', fab: 'Registrar água' },
  { id: 'treino', label: 'Treino', Icon: Swords, space: 'casa', fab: 'Registrar treino' },
  { id: 'pesquisa', label: 'Looksmax', Icon: ScanFace, space: 'casa', fab: 'Novo protocolo' },
  { id: 'notas', label: 'Notas', Icon: NotebookPen, space: 'casa', fab: 'Nova nota' },
  { id: 'dash', label: 'Painel', Icon: LayoutGrid, space: 'social' },
  { id: 'clips', label: 'Clipes', Icon: Clapperboard, space: 'social', fab: 'Compartilhar vídeo' },
  { id: 'chat', label: 'Chat', Icon: MessageCircle, space: 'social', fab: 'Câmera' },
  { id: 'ux', label: 'Conexões UX', Icon: Users, space: 'social', fab: 'Nova publicação' },
  { id: 'perfil', label: 'Perfil', Icon: UserRound, space: 'social', fab: 'Novo post' },
];
export const spaceOf = (t: TabId): Space => TABS.find((x) => x.id === t)?.space ?? 'casa';
export const SPACES: { id: Space; label: string; Icon: typeof House; root: TabId }[] = [
  { id: 'casa', label: 'Casa', Icon: House, root: 'home' },
  { id: 'social', label: 'Social', Icon: MessagesSquare, root: 'dash' },
];

const BTN = 96; // one dock button
const PAD = 5;

/**
 * Two-button dock in liquid glass. Tap the other space to go there; tap the space you are in (or
 * hold either) and its categories bloom out of the button. The lens flows between the two buttons
 * like a drop: it stretches with its speed and settles with a wobble.
 */
export function TabBar({ tab, launcher, onChange, onSpace, onFab, onLauncher }: {
  tab: TabId; launcher: boolean; onChange: (t: TabId) => void; onSpace: (s: Space) => void; onFab: () => void; onLauncher: () => void;
}) {
  const space = spaceOf(tab);
  const [menu, setMenu] = useState<Space | null>(null);
  const collapsed = useDockCollapsed() && !menu && !launcher;
  const idx = SPACES.findIndex((s) => s.id === space);
  const x = useMotionValue(PAD + idx * BTN);
  const vx = useVelocity(x);
  const sx = useTransform(vx, [-1600, 0, 1600], [1.32, 1, 1.32], { clamp: true });
  const sy = useTransform(vx, [-1600, 0, 1600], [0.82, 1, 0.82], { clamp: true });
  const placed = useRef(false);
  useLayoutEffect(() => {
    if (!placed.current) { placed.current = true; x.set(PAD + idx * BTN); return; }
    const c = animate(x, PAD + idx * BTN, { type: 'spring', stiffness: 420, damping: 26, mass: 0.8 });
    return () => c.stop();
  }, [idx, x]);
  useEffect(() => { setDock(false); setMenu(null); }, [tab, launcher]);
  useBackHandler(!!menu, () => setMenu(null));

  const hold = useRef(0);
  const held = useRef(false);
  const down = (s: Space) => {
    held.current = false;
    clearTimeout(hold.current);
    hold.current = window.setTimeout(() => { held.current = true; haptic.medium(); setMenu(s); }, 380);
  };
  const up = (s: Space) => {
    clearTimeout(hold.current);
    if (held.current) return;
    if (launcher || s !== space) { haptic.light(); setMenu(null); onSpace(s); return; }
    haptic.light();
    setMenu((m) => (m ? null : s));
  };
  const items = menu ? TABS.filter((t) => t.space === menu) : [];
  const fabLabel = menu === space ? TABS.find((t) => t.id === tab)?.fab : undefined;
  const Active = SPACES[idx].Icon;

  return (
    <>
      <AnimatePresence>
        {menu && (
          <motion.div key="scrim" className="bloom-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }}
            onClick={() => setMenu(null)} />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {menu && (
          <motion.nav key={menu} className="bloom" aria-label={`Categorias de ${menu === 'casa' ? 'Casa' : 'Social'}`}
            style={{ left: `calc(50% - ${BTN + PAD}px + ${SPACES.findIndex((s) => s.id === menu) * BTN + BTN / 2 + PAD}px)` }}
            exit={{ opacity: 0, transition: { duration: 0.16 } }}>
            {[...items].reverse().map((t, i) => {
              const on = t.id === tab;
              return (
                <motion.button key={t.id} className={'bloom-item' + (on ? ' on' : '')} aria-current={on ? 'page' : undefined}
                  initial={{ opacity: 0, y: 26 + i * 10, scale: 0.6, filter: 'blur(8px)' }}
                  animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: 18, scale: 0.8, filter: 'blur(6px)' }}
                  transition={{ type: 'spring', stiffness: 520, damping: 30, delay: (items.length - 1 - i) * 0.035 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => { haptic.select(); setMenu(null); onChange(t.id); }}>
                  <t.Icon size={19} strokeWidth={on ? 2.2 : 1.8} />
                  <span>{t.label}</span>
                </motion.button>
              );
            })}
            {fabLabel && (
              <motion.button key="fab" className="bloom-item fab"
                initial={{ opacity: 0, y: 14, scale: 0.6 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: 0.8 }}
                transition={{ type: 'spring', stiffness: 520, damping: 30 }} whileTap={{ scale: 0.95 }}
                onClick={() => { haptic.medium(); setMenu(null); onFab(); }}>
                <Plus size={19} strokeWidth={2.4} /><span>{fabLabel}</span>
              </motion.button>
            )}
          </motion.nav>
        )}
      </AnimatePresence>

      {/* the launcher is its own navigation: the dock steps away until a space is open */}
      <div className={'tabbar' + (launcher ? ' away' : '')} aria-hidden={launcher || undefined}>
        <motion.div className="lg dock" initial={false}
          animate={{ width: collapsed ? 62 : BTN * 2 + PAD * 2 }}
          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          onContextMenu={(e) => { e.preventDefault(); onLauncher(); }}>
          <LiquidGlass bevel={0.24} refraction={1.15} frost={1.6} edgeHighlight={0.85} />
          {!launcher && (
            <motion.span aria-hidden className="lg-lens" style={{ x, scaleX: sx, scaleY: sy, width: BTN }}
              animate={{ opacity: collapsed ? 0 : 1 }} />
          )}
          <motion.div role="tablist" aria-label="Navegação" className="dock-row"
            animate={{ opacity: collapsed ? 0 : 1, filter: collapsed ? 'blur(6px)' : 'blur(0px)' }} transition={{ duration: 0.2 }}
            style={{ pointerEvents: collapsed ? 'none' : 'auto' }}>
            {SPACES.map((s) => {
              const on = !launcher && s.id === space;
              return (
                <button key={s.id} role="tab" aria-selected={on} aria-label={s.label} aria-haspopup="menu" className={'dock-btn' + (on ? ' on' : '')}
                  style={{ width: BTN }}
                  onPointerDown={() => down(s.id)} onPointerUp={() => up(s.id)} onPointerLeave={() => clearTimeout(hold.current)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); up(s.id); } }}>
                  <motion.span animate={{ scale: on ? 1 : 0.94, y: menu === s.id ? -2 : 0 }} transition={spring} className="dock-ico">
                    <s.Icon size={23} strokeWidth={on ? 2.1 : 1.7} absoluteStrokeWidth />
                  </motion.span>
                  <span className="dock-lbl">{s.label}</span>
                </button>
              );
            })}
          </motion.div>
          <AnimatePresence>
            {collapsed && (
              <motion.button key="mini" className="dock-mini" aria-label="Abrir navegação" onClick={() => { haptic.light(); setDock(false); }}
                initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} transition={spring}>
                <Active size={23} strokeWidth={2.1} />
              </motion.button>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
    </>
  );
}
