import {createDock,DOCKS} from './perfect.js';
import './perfect.css';
import { AnimatePresence, motion } from 'motion/react';
import { MusicNotes as Music2 } from '@phosphor-icons/react/MusicNotes';
import { FilmSlate as Clapperboard } from '@phosphor-icons/react/FilmSlate';
import { FolderSimple as FolderClosed } from '@phosphor-icons/react/FolderSimple';
import { House } from '@phosphor-icons/react/House';
import { SquaresFour as LayoutGrid } from '@phosphor-icons/react/SquaresFour';
import { Stack as Layers } from '@phosphor-icons/react/Stack';
import { PenNib as PenTool } from '@phosphor-icons/react/PenNib';
import { Wrench } from '@phosphor-icons/react/Wrench';
import { ChatCircle as MessageCircle } from '@phosphor-icons/react/ChatCircle';
import { ChatsCircle as MessagesSquare } from '@phosphor-icons/react/ChatsCircle';
import { Notebook as NotebookText } from '@phosphor-icons/react/Notebook';
import { GlobeHemisphereWest as Globe2 } from '@phosphor-icons/react/GlobeHemisphereWest';
import { Plus } from '@phosphor-icons/react/Plus';
import { BookOpen } from '@phosphor-icons/react/BookOpen';
import { Barbell as Dumbbell } from '@phosphor-icons/react/Barbell';
import { User as UserRound } from '@phosphor-icons/react/User';
import { Users } from '@phosphor-icons/react/Users';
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

    return () => clearTimeout(hold.current);
  }, [tab, launcher]);
  // chat has its own camera button and clips its action rail where the create button would sit
  const fab = tab === 'chat' || tab === 'clips' ? undefined : TABS.find((t) => t.id === tab)?.fab;
  const host=useRef<HTMLDivElement>(null);
  const engine=useRef<ReturnType<typeof createDock>|null>(null);
  const choose=useRef((_i:number)=>{});
  choose.current=i=>{
    if (i<items.length) onChange(items[i].id);
    else if (!held.current) { engine.current?.select(idx); onSpace(other.id); }
  };
  useLayoutEffect(()=>{
    if(!host.current || launcher) return;
    const icons=DOCKS[{void:0,social:1,casa:2}[space]];
    const tabs=icons.map(([,icon],i)=>({icon,label:items[i]?.label ?? 'Ir para '+other.label}));
    const dock=createDock(host.current,tabs,{onChange:(_,i)=>choose.current(i)});
    engine.current=dock;
    const swap=dock.el.querySelectorAll('button')[items.length];
    swap.classList.add('swap');
    const stop=()=>clearTimeout(hold.current);
    dock.el.addEventListener('pointerdown',e=>{
      held.current=false;stop();
      if(swap.contains(e.target as Node)) hold.current=window.setTimeout(()=>{
        held.current=true;haptic.medium();onLauncher();
      },420);
    });
    for(const event of ['pointerup','pointercancel','lostpointercapture']) dock.el.addEventListener(event,stop);
    dock.el.addEventListener('pointermove',e=>{if(e.clientX<swap.getBoundingClientRect().left)stop()});
    return ()=>{stop();dock.destroy();engine.current=null};
  },[space,launcher]);
  useLayoutEffect(()=>{engine.current?.select(idx)},[space,idx,launcher]);

  return (
    <>
      <AnimatePresence>
        {fab && !launcher && (
          <motion.button key={tab} className="dock-fab" aria-label={fab}
            initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1, y: collapsed ? 78 : 0 }} exit={{ opacity: 0, scale: 0.5 }}
            transition={spring} whileTap={{ scale: 0.9 }} onClick={() => { haptic.medium(); onFab(); }}>
            <Plus size={26} weight="bold" aria-hidden />
          </motion.button>
        )}
      </AnimatePresence>

      {chat && collapsed && <button className="chat-reveal" aria-label="Mostrar dock" onClick={() => { haptic.light(); expand(true); }}>
        <MessageCircle size={22} weight="fill" aria-hidden />
      </button>}
      <div inert={launcher || collapsed} className={'tabbar' + (launcher ? ' away' : '')} aria-hidden={launcher || collapsed || undefined}>
        <motion.div className="perfect-host" ref={host} initial={false}
          animate={{y:collapsed?112:0,opacity:collapsed?0:1}} transition={{type:'spring',stiffness:380,damping:36}}
          onContextMenu={e=>e.preventDefault()} />
      </div>
    </>
  );
}
