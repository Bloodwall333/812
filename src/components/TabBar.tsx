import { AnimatePresence, motion } from 'motion/react';
import {
  Clapperboard, FolderClosed, House, LayoutGrid, Music2, Orbit, Shapes, SquareTerminal, Wrench, MessageCircle, MessagesSquare, NotebookPen, Radar, Plus, ScanFace, Swords, UserRound, Users,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import { spring } from '../glass/ui';
import { haptic } from '../lib/native';
import { setDock, useDockCollapsed } from '../lib/dock';

export type TabId = 'home' | 'treino' | 'pesquisa' | 'notas' | 'dash' | 'clips' | 'chat' | 'ux' | 'perfil' | 'kit' | 'music' | 'term' | 'files' | 'studio' | 'osint';
export type Space = 'casa' | 'social' | 'void';
export const TABS: { id: TabId; label: string; Icon: typeof House; space: Space; fab?: string; fill?: boolean }[] = [
  { id: 'home', label: 'Hoje', Icon: House, space: 'casa', fab: 'Registrar água', fill: true },
  { id: 'treino', label: 'Treino', Icon: Swords, space: 'casa', fab: 'Registrar treino' },
  { id: 'pesquisa', label: 'Looksmax', Icon: ScanFace, space: 'casa', fab: 'Novo protocolo' },
  { id: 'notas', label: 'Notas', Icon: NotebookPen, space: 'casa', fab: 'Nova nota' },
  { id: 'dash', label: 'Painel', Icon: LayoutGrid, space: 'social' },
  { id: 'clips', label: 'Clipes', Icon: Clapperboard, space: 'social', fab: 'Compartilhar vídeo' },
  { id: 'chat', label: 'Chat', Icon: MessageCircle, space: 'social', fab: 'Câmera', fill: true },
  { id: 'ux', label: 'Conexões UX', Icon: Users, space: 'social', fab: 'Nova publicação', fill: true },
  { id: 'perfil', label: 'Perfil', Icon: UserRound, space: 'social', fab: 'Novo post', fill: true },
  { id: 'kit', label: 'Ferramentas', Icon: Wrench, space: 'void' },
  { id: 'music', label: 'Música', Icon: Music2, space: 'void' },
  { id: 'term', label: 'Console', Icon: SquareTerminal, space: 'void' },
  { id: 'osint', label: 'OSINT', Icon: Radar, space: 'void' },
  { id: 'files', label: 'Arquivos', Icon: FolderClosed, space: 'void', fill: true },
  { id: 'studio', label: 'Estúdio', Icon: Shapes, space: 'void' },
];
/** X's active home: a solid house with the door cut out */
const HomeFilled = () => (
  <svg width={26} height={26} viewBox="0 0 24 24" aria-hidden><path fill="currentColor" fillRule="evenodd" d="M10.6 2.6a2.2 2.2 0 0 1 2.8 0l7.4 6.1c.5.4.8 1 .8 1.7v9.4c0 1.2-1 2.2-2.2 2.2h-3.6V15a1.4 1.4 0 0 0-1.4-1.4h-4.8A1.4 1.4 0 0 0 8.2 15v7H4.4c-1.2 0-2.2-1-2.2-2.2v-9.4c0-.7.3-1.3.8-1.7z" /></svg>
);
export const spaceOf = (t: TabId): Space => TABS.find((x) => x.id === t)?.space ?? 'casa';
export const SPACES: { id: Space; label: string; Icon: typeof House; root: TabId }[] = [
  { id: 'casa', label: 'Casa', Icon: House, root: 'home' },
  { id: 'social', label: 'Social', Icon: MessagesSquare, root: 'dash' },
  { id: 'void', label: 'Void', Icon: Orbit, root: 'kit' },
];


/**
 * Dock like X's: one wide liquid-glass pill, every tab of the space as an icon, the lens sliding to
 * the active one. The last button goes to the next space (hold it for the launcher); the create action floats
 * as its own round button above the dock, right side.
 */
export function TabBar({ tab, launcher, onChange, onSpace, onFab, onLauncher }: {
  tab: TabId; launcher: boolean; onChange: (t: TabId) => void; onSpace: (s: Space) => void; onFab: () => void; onLauncher: () => void;
}) {
  const space = spaceOf(tab);
  // the last button walks the spaces in order: Casa → Social → Void → Casa
  const other = SPACES[(SPACES.findIndex((s) => s.id === space) + 1) % SPACES.length];
  const items = TABS.filter((t) => t.space === space);
  const collapsed = useDockCollapsed() && !launcher;
  const idx = Math.max(0, items.findIndex((t) => t.id === tab));
  useEffect(() => { setDock(false); }, [tab, launcher]);

  const hold = useRef(0);
  const held = useRef(false);
  // chat has its own camera button and clips its action rail where the create button would sit
  const fab = tab === 'chat' || tab === 'clips' ? undefined : TABS.find((t) => t.id === tab)?.fab;
  const n = items.length + 1;

  return (
    <>
      <AnimatePresence>
        {fab && !launcher && (
          <motion.button key={tab} className="dock-fab" aria-label={fab}
            initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1, y: collapsed ? 78 : 0 }} exit={{ opacity: 0, scale: 0.5 }}
            transition={spring} whileTap={{ scale: 0.9 }} onClick={() => { haptic.medium(); onFab(); }}>
            <Plus size={26} strokeWidth={2.4} />
          </motion.button>
        )}
      </AnimatePresence>

      <div className={'tabbar' + (launcher ? ' away' : '')} aria-hidden={launcher || undefined}>
        <motion.div className="dock xdock" initial={false}
          animate={{ y: collapsed ? 'calc(100% + 40px)' : '0%', opacity: collapsed ? 0 : 1 }} transition={{ type: 'spring', stiffness: 380, damping: 36 }}
          onContextMenu={(e) => { e.preventDefault(); onLauncher(); }}>
          {!launcher && <motion.span aria-hidden className="xdock-lens" style={{ width: `calc((100% - 12px) / ${n})` }} initial={false}
            animate={{ x: `${idx * 100}%` }} transition={{ type: 'spring', stiffness: 520, damping: 34, mass: 0.7 }} />}
          <div role="tablist" aria-label="Navegação" className="dock-row">
            {items.map((t) => {
              const on = !launcher && t.id === tab;
              return (
                <button key={t.id} role="tab" aria-selected={on} aria-label={t.label} title={t.label} className={'dock-btn' + (on ? ' on' : '')}
                  onClick={() => { if (!on) { haptic.select(); onChange(t.id); } }}>
                  <motion.span animate={{ scale: on ? 1.06 : 1 }} transition={spring} className="dock-ico">
                    {on && t.id === 'home' ? <HomeFilled /> : <t.Icon size={26} strokeWidth={on ? 2.2 : 1.9} absoluteStrokeWidth fill={on && t.fill ? 'currentColor' : 'none'} />}
                  </motion.span>
                </button>
              );
            })}
            <button className="dock-btn swap" aria-label={`Ir para ${other.label} (segure para o início)`} title={other.label}
              onPointerDown={() => { held.current = false; clearTimeout(hold.current); hold.current = window.setTimeout(() => { held.current = true; haptic.medium(); onLauncher(); }, 420); }}
              onPointerUp={() => clearTimeout(hold.current)} onPointerLeave={() => clearTimeout(hold.current)}
              onClick={() => { if (held.current) return; haptic.light(); onSpace(other.id); }}>
              <span className="dock-ico"><other.Icon size={23} strokeWidth={1.8} absoluteStrokeWidth /></span>
            </button>
          </div>
        </motion.div>
      </div>
    </>
  );
}
