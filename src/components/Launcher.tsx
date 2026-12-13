import { motion } from 'motion/react';
import { House, MessagesSquare } from 'lucide-react';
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
const FRONT_KEY = 'misanthropy.launcher.front';
const POS = { front: { x: '9vw', scale: 1, rotateY: -6, zIndex: 3 }, back: { x: '-17vw', scale: 0.93, rotateY: 8, zIndex: 1 } };

/**
 * The app opens on the two spaces stacked like iOS's recent apps over true black.
 * Tap a card and it grows into the app.
 */
export function Launcher({ onOpen }: { onOpen: (s: Space) => void }) {
  const [leaving, setLeaving] = useState<Space | null>(null);
  const [front, setFront] = useState<Space>(() => (localStorage.getItem(FRONT_KEY) === 'casa' ? 'casa' : 'social'));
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
      setSwapping(true); setFront(s); localStorage.setItem(FRONT_KEY, s);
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
  const open = (s: Space) => { if (leaving) return; haptic.medium(); setLeaving(s); setTimeout(() => onOpen(s), 320); };
  const L = (ml / 1000).toFixed(2).replace('.', ',');
  const unread = unreadCount(ux);

  const card = (s: Space, i: number) => {
    const isFront = s === front;
    const going = leaving === s;
    const other = leaving && !going;
    return (
      <motion.div key={s} className={'ln-card ' + s}
        initial={{ y: 420, opacity: 0, rotateX: 18, scale: 0.9 }}
        animate={going ? { x: 0, y: 0, scale: 1.18, opacity: 0, rotateY: 0, borderRadius: 0 }
          : other ? { opacity: 0, scale: 0.86, x: isFront ? '24vw' : '-30vw' }
          : swapping ? (isFront
            ? { x: ['-17vw', '-46vw', '9vw'], scale: [0.93, 0.9, 1], rotateY: [8, 16, -6], zIndex: [1, 1, 4], y: 0, opacity: 1, rotateX: 0 }
            : { x: ['9vw', '24vw', '-17vw'], scale: [1, 0.96, 0.93], rotateY: [-6, -10, 8], zIndex: [3, 3, 1], y: 0, opacity: [1, 1, 0.92], rotateX: 0 })
          : { y: 0, opacity: 1, rotateX: 0, ...POS[isFront ? 'front' : 'back'] }}
        transition={going ? { duration: 0.34, ease: [0.4, 0, 0.2, 1] } : swapping ? { duration: 0.64, times: [0, 0.42, 1], ease: [0.32, 0.72, 0, 1] } : { ...fly, delay: leaving ? 0 : 0.08 + i * 0.09 }}
        style={{ transformPerspective: 1100 }}
        onPointerDown={() => press(s)} onPointerUp={() => clearTimeout(hold.current)} onPointerLeave={() => clearTimeout(hold.current)}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => { if (held.current) { held.current = false; return; } open(s); }}
        role="button" aria-label={s === 'casa' ? 'Abrir Casa' : 'Abrir Social'} tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter') open(s); }}>
        <div className="ln-head">{s === 'casa' ? <House size={16} /> : <MessagesSquare size={16} />}<span>{s === 'casa' ? 'Casa' : 'Social'}</span></div>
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
        Toque para abrir · segure o de trás para trazer à frente
      </motion.p>
      <div className="ln-stack">{card('casa', 0)}{card('social', 1)}</div>
    </motion.div>
  );
}
