import { AnimatePresence, motion } from 'motion/react';
import {
  Music2, Clapperboard, FolderClosed, House, LayoutGrid, Layers, PenTool, Wrench, MessageCircle, MessagesSquare, NotebookText, Globe2, Plus, BookOpen, Dumbbell, UserRound, Users,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { spring } from '../glass/ui';
import { haptic } from '../lib/native';
import { resetDock, useDockCollapsed } from '../lib/dock';

export type TabId = 'home' | 'treino' | 'pesquisa' | 'notas' | 'music' | 'dash' | 'clips' | 'chat' | 'ux' | 'perfil' | 'kit' | 'files' | 'studio' | 'osint';
export type Space = 'casa' | 'social' | 'void';
export const TABS: { id: TabId; label: string; Icon: typeof House; space: Space; fab?: string; fill?: boolean }[] = [
  { id: 'home', label: 'Hoje', Icon: House, space: 'casa', fab: 'Registrar água', fill: true },
  { id: 'treino', label: 'Treino', Icon: Dumbbell, space: 'casa', fab: 'Registrar treino' },
  { id: 'pesquisa', label: 'Looksmax', Icon: BookOpen, space: 'casa', fab: 'Novo protocolo' },
  { id: 'notas', label: 'Notas', Icon: NotebookText, space: 'casa', fab: 'Nova nota' },
  { id: 'music', label: 'Música', Icon: Music2, space: 'casa' },
  { id: 'dash', label: 'Painel', Icon: LayoutGrid, space: 'social' },
  { id: 'clips', label: 'Clipes', Icon: Clapperboard, space: 'social', fab: 'Compartilhar vídeo' },
  { id: 'chat', label: 'Chat', Icon: MessageCircle, space: 'social', fab: 'Câmera', fill: true },
  { id: 'ux', label: 'Conexões UX', Icon: Users, space: 'social', fab: 'Nova publicação', fill: true },
  { id: 'perfil', label: 'Perfil', Icon: UserRound, space: 'social', fab: 'Novo post', fill: true },
  { id: 'kit', label: 'Ferramentas', Icon: Wrench, space: 'void' },
  { id: 'osint', label: 'OSINT', Icon: Globe2, space: 'void' },
  { id: 'files', label: 'Arquivos', Icon: FolderClosed, space: 'void', fill: true },
  { id: 'studio', label: 'Estúdio', Icon: PenTool, space: 'void' },
];
export const spaceOf = (t: TabId): Space => TABS.find((x) => x.id === t)?.space ?? 'casa';
export const SPACES: { id: Space; label: string; Icon: typeof House; root: TabId }[] = [
  { id: 'casa', label: 'Casa', Icon: House, root: 'home' },
  { id: 'social', label: 'Social', Icon: MessagesSquare, root: 'dash' },
  { id: 'void', label: 'Void', Icon: Layers, root: 'kit' },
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
  const scrolling = useDockCollapsed();
  const chat = tab === 'chat' && !launcher;
  const [expanded, expand] = useState(false);
  const [preview, previewTab] = useState<number | null>(null);
  const drag = useRef<{x:number; left:number; slot:number; pointer:number; index:number | null} | null>(null);
  const collapsed = chat ? !expanded : scrolling && !launcher;
  useEffect(() => {
    if (!chat) { expand(false); return; }
    if (!expanded) return;
    let timer: number;
    const reset = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => expand(false), 5000);
    };
    const events = ['pointerdown','pointerup','keydown','input','scroll'];
    reset();
    events.forEach(k => document.addEventListener(k, reset, true));
    return () => {
      clearTimeout(timer);
      events.forEach(k => document.removeEventListener(k, reset, true));
    };
  }, [chat, expanded]);
  const idx = Math.max(0, items.findIndex((t) => t.id === tab));


  const hold = useRef(0);
  const held = useRef(false);
  useLayoutEffect(() => {
    resetDock();
    drag.current = null;
    previewTab(null);
    return () => clearTimeout(hold.current);
  }, [tab, launcher]);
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

      {chat && collapsed && <button className="chat-reveal" aria-label="Mostrar dock" onClick={() => { haptic.light(); expand(true); }}>
        <MessageCircle size={22} fill="currentColor" />
      </button>}
      <div inert={launcher || collapsed} className={'tabbar' + (launcher ? ' away' : '')} aria-hidden={launcher || collapsed || undefined}>
        <motion.div className="dock xdock" initial={false}
          animate={{ y: collapsed ? 112 : 0, opacity: collapsed ? 0 : 1 }} transition={{ type: 'spring', stiffness: 380, damping: 36 }}
          onContextMenu={(e) => { e.preventDefault(); onLauncher(); }}>
          {!launcher && <motion.span key={space} aria-hidden className="xdock-lens" style={{ width: `calc((100% - 12px) / ${n})` }} initial={false}
            animate={{ x: `${(preview ?? idx) * 100}%` }} transition={{ type: 'spring', stiffness: 520, damping: 34, mass: 0.7 }} />}
          <div role="tablist" aria-label="Navegação" className="dock-row"
            onPointerDown={e => {
              if (!e.isPrimary) return;
              const {left,width} = e.currentTarget.getBoundingClientRect();
              drag.current = !width || (e.target as Element).closest('.swap') ? null
                : {x:e.clientX, left, slot:width/n, pointer:e.pointerId, index:null};
            }}
            onPointerMove={e => {
              const d = drag.current;
              if (!d || d.pointer !== e.pointerId || !e.isPrimary || (!e.buttons && e.pointerType === 'mouse')) return;
              if (d.index === null && Math.abs(e.clientX - d.x) < 8) return;
              const row = e.currentTarget;
              if (!row.hasPointerCapture(e.pointerId)) row.setPointerCapture(e.pointerId);
              const next = Math.max(0, Math.min(items.length - 1, Math.floor((e.clientX - d.left) / d.slot)));
              if (next !== d.index) { d.index = next; previewTab(next); }
            }}
            onPointerCancel={() => { drag.current = null; previewTab(null); }}
            onLostPointerCapture={e => {
              if (e.target === e.currentTarget && drag.current?.pointer === e.pointerId) {
                drag.current = null; previewTab(null);
              }
            }}
            onPointerUp={e => {
              if (drag.current?.pointer !== e.pointerId) return;
              const target = drag.current?.index;
              drag.current = null;
              previewTab(null);
              if (target != null && target !== idx) { haptic.select(); onChange(items[target].id); }
            }}>
            {items.map((t) => {
              const on = !launcher && t.id === tab;
              return (
                <button key={t.id} role="tab" aria-selected={on} aria-label={t.label} title={t.label} className={'dock-btn' + ((preview === null ? on : items[preview]?.id === t.id) ? ' on' : '')}
                  onClick={() => { if (!on) haptic.select(); onChange(t.id); }}>
                  <span className="dock-ico">
                    <t.Icon size={24} strokeWidth={2.2} absoluteStrokeWidth />
                  </span>
                  <span className="dock-label">{t.id === 'pesquisa' ? 'Guia' : t.id === 'kit' ? 'Kit' : t.id === 'ux' ? 'UX' : t.label}</span>
                </button>
              );
            })}
            <button className="dock-btn swap" aria-label={`Ir para ${other.label} (segure para o início)`} title={other.label}
              onPointerDown={() => { held.current = false; clearTimeout(hold.current); hold.current = window.setTimeout(() => { held.current = true; haptic.medium(); onLauncher(); }, 420); }}
              onPointerCancel={() => clearTimeout(hold.current)} onPointerUp={() => clearTimeout(hold.current)} onPointerLeave={() => clearTimeout(hold.current)}
              onClick={() => { if (held.current) return; haptic.light(); onSpace(other.id); }}>
              <span className="dock-ico"><other.Icon size={24} strokeWidth={2.2} absoluteStrokeWidth /></span><span className="dock-label">{other.label}</span>
            </button>
          </div>
        </motion.div>
      </div>
    </>
  );
}
