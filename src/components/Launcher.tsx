import { motion } from 'motion/react';
import { House, MessagesSquare, Music2, Orbit, SquareTerminal, Wrench } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { streak, todayKey } from '../lib/date';
import { haptic } from '../lib/native';
import { useStore } from '../lib/store';
import { unreadCount, useUx } from '../lib/ux';
import type { Space } from './TabBar';

/** what the caches already know about the social side: no network on launch */
export function socialPreview() {
  const read = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) || '') ?? d; } catch { return d; } };
  const pub = read<{ msgs?: { user_id: string; kind: string; body: string | null }[]; profiles?: Record<string, { nickname: string }> }>('misanthropy.pub.v1', {});
  const msgs = (pub.msgs ?? []).slice(-3).map((m) => ({ who: pub.profiles?.[m.user_id]?.nickname ?? 'membro', text: m.kind === 'text' ? m.body ?? '' : m.kind === 'image' ? 'Foto' : m.kind === 'video' ? 'Vídeo' : 'Áudio' }));
  const clips = read<Record<string, { items: { thumb?: string; title: string }[] }>>('misanthropy.clips.v3', {});
  const thumbs = (clips.foryou?.items ?? []).filter((c) => c.thumb).slice(0, 3).map((c) => c.thumb!);
  return { msgs, thumbs };
}

const fly = { type: 'spring', stiffness: 260, damping: 26, mass: 0.9 } as const;
const ORDER_KEY = 'misanthropy.launcher.order';
const ALL: Space[] = ['casa', 'social', 'void'];
// recents-style fan: index 0 is the front card
const POS = [
  { x: '12vw', y: 0, scale: 1, rotateY: -7, zIndex: 3, opacity: 1 },
  { x: '-3vw', y: -12, scale: 0.92, rotateY: 6, zIndex: 2, opacity: 0.96 },
  { x: '-15vw', y: -24, scale: 0.84, rotateY: 12, zIndex: 1, opacity: 0.9 },
];
const LABEL: Record<Space, string> = { casa: 'Casa', social: 'Social', void: 'Void' };
/** what the Void card shows without loading the Void */
function voidPreview() {
  const read = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) || '') ?? d; } catch { return d; } };
  const mix = read<{ tracks?: { art?: string; title: string; artist: string }[] }>('misanthropy.music.mix', {});
  const hist = read<{ id: string }[]>('misanthropy.music.hist', []);
  const tracks = read<Record<string, { title: string; artist: string; art?: string }>>('misanthropy.music.tracks', {});
  const last = hist[0] && tracks[hist[0].id];
  const recentTools = read<string[]>('misanthropy.void.recent', []);
  return { arts: (mix.tracks ?? []).filter((t) => t.art).slice(0, 4).map((t) => t.art!), last, recentTools };
}

/**
 * The app opens on the two spaces stacked like iOS's recent apps over true black.
 * Tap a card and it grows into the app.
 */
export function Launcher({ onOpen }: { onOpen: (s: Space) => void }) {
  const [leaving, setLeaving] = useState<Space | null>(null);
  const [order, setOrder] = useState<Space[]>(() => { try { const o = JSON.parse(localStorage.getItem(ORDER_KEY) || '[]') as Space[]; return o.length === 3 && ALL.every((x) => o.includes(x)) ? o : ['social', 'casa', 'void']; } catch { return ['social', 'casa', 'void']; } });
  const front = order[0];
  const [swapping, setSwapping] = useState(false);
  const hold = useRef(0);
  const held = useRef(false);
  // hold the back card: it slides out from behind and settles in front
  const press = (s: Space) => {
    held.current = false;
    clearTimeout(hold.current);
    if (s === front) return;
    hold.current = window.setTimeout(() => {
      held.current = true; haptic.medium();
      const o = [s, ...order.filter((x) => x !== s)];
      setSwapping(true); setOrder(o); localStorage.setItem(ORDER_KEY, JSON.stringify(o));
      setTimeout(() => setSwapping(false), 680);
    }, 420);
  };
  const water = useStore((s) => s.water);
  const goal = useStore((s) => s.settings.waterGoal);
  const sessions = useStore((s) => s.sessions);
  const protocols = useStore((s) => s.protocols);
  const ux = useUx((s) => s);
  const today = todayKey();
  const ml = useMemo(() => water.filter((w) => todayKey(new Date(w.t)) === today).reduce((a, w) => a + w.ml, 0), [water, today]);
  const days = useMemo(() => new Set(sessions.map((s) => s.date)), [sessions]);
  const soc = useMemo(socialPreview, []);
  const vd = useMemo(voidPreview, []);
  const open = (s: Space) => { if (leaving) return; haptic.medium(); setLeaving(s); setTimeout(() => onOpen(s), 320); };
  const L = (ml / 1000).toFixed(2).replace('.', ',');
  const unread = unreadCount(ux);

  const card = (s: Space, i: number) => {
    const at = order.indexOf(s);
    const going = leaving === s;
    const other = leaving && !going;
    const pos = POS[at];
    return (
      <motion.div key={s} className={'ln-card ' + s}
        initial={{ y: 520, opacity: 0, rotateX: 24, scale: 0.86 }}
        animate={going ? { x: 0, y: 0, scale: 1.2, opacity: 0, rotateY: 0, rotateX: 0, borderRadius: 0, filter: 'blur(6px)' }
          : other ? { opacity: 0, scale: 0.8, x: at === 0 ? '30vw' : '-36vw', filter: 'blur(8px)' }
          : swapping && at === 0 ? { x: ['-15vw', '-52vw', '12vw'], y: [-24, -36, 0], scale: [0.84, 0.82, 1], rotateY: [12, 22, -7], zIndex: [1, 1, 4], opacity: 1, rotateX: 0, filter: 'blur(0px)' }
          : { rotateX: 0, filter: 'blur(0px)', ...pos }}
        transition={going ? { duration: 0.36, ease: [0.4, 0, 0.2, 1] } : swapping && at === 0 ? { duration: 0.66, times: [0, 0.42, 1], ease: [0.32, 0.72, 0, 1] } : { ...fly, delay: leaving || swapping ? 0 : 0.06 + i * 0.08 }}
        whileTap={at === 0 ? { scale: 0.97 } : undefined}
        style={{ transformPerspective: 1100 }}
        onPointerDown={() => press(s)} onPointerUp={() => clearTimeout(hold.current)} onPointerLeave={() => clearTimeout(hold.current)}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => { if (held.current) { held.current = false; return; } open(s); }}
        role="button" aria-label={'Abrir ' + LABEL[s]} tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter') open(s); }}>
        <div className="ln-head">{s === 'casa' ? <House size={16} /> : s === 'social' ? <MessagesSquare size={16} /> : <Orbit size={16} />}<span>{LABEL[s]}</span></div>
        <div className="ln-body">
          {s === 'casa' ? (
            <>
              <span className="ln-k">Água hoje</span>
              <span className="ln-big">{L}<small> L</small></span>
              <div className="ln-bar"><i style={{ transform: `scaleX(${Math.min(1, ml / goal)})` }} /></div>
              <div className="ln-rows">
                <div><span>Treino hoje</span><b>{days.has(today) ? 'feito' : '—'}</b></div>
                <div><span>Sequência</span><b>{streak(days)} {streak(days) === 1 ? 'dia' : 'dias'}</b></div>
                <div><span>Protocolos</span><b>{protocols.filter((p) => p.active).length}</b></div>
              </div>
            </>
          ) : s === 'void' ? (
            <>
              <div className="ln-thumbs ln-void">{vd.arts.length ? vd.arts.map((t, j) => <img key={j} src={t} alt="" decoding="async" />) : <span><Music2 size={22} /></span>}</div>
              <div className="ln-chat" translate="no">
                <p><b>Tocando</b> {vd.last ? `${vd.last.title} · ${vd.last.artist}` : 'Mix do dia esperando'}</p>
              </div>
              <div className="ln-rows">
                <div><span><Wrench size={13} /> Ferramentas</span><b>35</b></div>
                <div><span><SquareTerminal size={13} /> Console</span><b>pronto</b></div>
              </div>
            </>
          ) : (
            <>
              <div className="ln-thumbs">{soc.thumbs.length ? soc.thumbs.map((t, j) => <img key={j} src={t} alt="" decoding="async" />) : <span>Clipes</span>}</div>
              <div className="ln-chat" translate="no">
                {soc.msgs.length ? soc.msgs.map((m, j) => <p key={j}><b>{m.who}</b> {m.text}</p>) : <p>Chat público</p>}
              </div>
              <div className="ln-rows">
                <div><span>Conexões UX</span><b>{unread ? `${unread} novas` : ux.threads.length ? `${ux.threads.length} conversas` : '—'}</b></div>
              </div>
            </>
          )}
        </div>
      </motion.div>
    );
  };

  return (
    <motion.div className="launcher" initial={{ opacity: 1 }} animate={{ opacity: leaving ? 0 : 1 }} transition={{ duration: 0.3, delay: leaving ? 0.12 : 0 }}>
      <motion.p className="ln-hint" initial={{ opacity: 0, y: -6 }} animate={{ opacity: leaving ? 0 : 1, y: 0 }} transition={{ delay: 0.35 }}>
        Toque para abrir · segure um card de trás para trazer à frente
      </motion.p>
      <div className="ln-stack">{ALL.map((s, i) => card(s, i))}</div>
    </motion.div>
  );
}
