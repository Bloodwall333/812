import { animate, motion, useMotionValue, useReducedMotion, useTransform, type AnimationPlaybackControls, type MotionValue } from 'motion/react';
import { Terminal, CirclePlay, Search, Download, House, MessagesSquare, Orbit, FolderClosed, Wrench } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { streak, todayKey } from '../lib/date';
import { haptic } from '../lib/native';
import { useStore } from '../lib/store';
import { unreadCount, useUx } from '../lib/ux';
import type { Space as AppSpace } from './TabBar';
import { square } from '../lib/monitor';
import { isNative } from '../lib/native';
type Space = AppSpace | 'videos' | 'termux';
import './launcher.css';

/** what the caches already know about the social side: no network on launch */
export function socialPreview() {
  const read = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) || '') ?? d; } catch { return d; } };
  const pub = read<{ msgs?: { user_id: string; kind: string; body: string | null }[]; profiles?: Record<string, { nickname: string }> }>('misanthropy.pub.v1', {});
  const msgs = (pub.msgs ?? []).slice(-3).map((m) => ({ who: pub.profiles?.[m.user_id]?.nickname ?? 'membro', text: m.kind === 'text' ? m.body ?? '' : m.kind === 'image' ? 'Foto' : m.kind === 'video' ? 'Vídeo' : 'Áudio' }));
  const thumbs: string[] = [];
  return { msgs, thumbs };
}

const ORDER_KEY = 'misanthropy.launcher.order';
const ALL: Space[] = ['casa', 'social', 'videos', 'void', 'termux'];
const LABEL: Record<Space, string> = { casa: 'Casa', social: 'Social', void: 'Void', videos: 'Vídeos', termux:'Termux' };

/* ───────── deck geometry ─────────
 * Every card sits on one closed path, parametrised by t ∈ [0, 5): 0 front, 1 and 2 middle, 3 back, and
 * (4, 5) the "pull" lane between back and front. The whole deck is driven by ONE motion value `p`
 * (deck position, in cards): card t = (slot − p) mod 5. Dragging right raises p: the front card
 * follows the finger out to the right and tucks behind; dragging left lowers it: the back card
 * slides out to the left and swings in on top. Nothing here touches React state per frame. */
type G = { x: number; y: number; s: number; ry: number; rz: number; sh: number };
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const mix = (a: G, b: G, k: number): G => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), s: lerp(a.s, b.s, k), ry: lerp(a.ry, b.ry, k), rz: lerp(a.rz, b.rz, k), sh: lerp(a.sh, b.sh, k) });
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const wrap = (v: number) => ((v % 5) + 5) % 5;
/** finger travel (px) for one card step: the pulled card tracks the finger 1:1 */
const stepOf = (W: number) => 1.8 * W;

function keys(W: number, H: number) {
  // back cards fan up-left: each shows a 0.25W × 0.15H L-shaped strip (≈ 57 × 68 px on a phone)
  const ox = 0.12 * W, oy = 0.08 * H;
  const front: G = { x: 0.13 * W + ox, y: 0.07 * H + oy, s: 1, ry: 3, rz: 0, sh: 0 };
  const mid: G = { x: -0.17 * W + ox, y: -0.13 * H + oy, s: 0.9, ry: 6, rz: 0, sh: 0.34 };
  const back: G = { x: -0.47 * W + ox, y: -0.33 * H + oy, s: 0.8, ry: 9, rz: 0, sh: 0.56 };
  const rear: G = {x:back.x - W*.17, y:back.y - H*.11, s:.71, ry:10,rz:0,sh:.68};
  const outR: G = { x: front.x + 0.9 * W, y: front.y - 0.08 * H, s: 0.92, ry: -34, rz: 6, sh: 0.08 };
  const outL: G = { x: back.x - 0.86 * W, y: back.y + 0.16 * H, s: 0.9, ry: 38, rz: -6, sh: 0.2 };
  return { front, mid, back, rear, outR, outL };
}
type Keys = ReturnType<typeof keys>;
function geo(t: number, dir: number, k: Keys): G {
  if (t < 1) return mix(k.front, k.mid, t);
  if (t < 2) return mix(k.mid, k.back, t - 1);
  if (t < 3) return mix(k.back, k.rear, t - 2);
  const far = {...k.rear,x:k.rear.x*1.16,y:k.rear.y*1.17,s:.64,sh:.77};
  if(t<4)return mix(k.rear,far,t-3);
  const out = dir >= 0 ? k.outR : k.outL;
  return t < 4.5 ? mix(far, out, (t - 4) / 0.5) : mix(out, k.front, (t - 4.5) / 0.5);
}

type Deck = { p: MotionValue<number>; rest: MotionValue<number>; zoom: MotionValue<number> };
type Dims = { W: number; H: number; zx: number; zy: number; zs: number; vh: number };

function useCardMotion(slot: number, deck: Deck, dims: Dims, going: boolean, other: boolean, entry: number, reduced: boolean) {
  const x = useMotionValue(0), y = useMotionValue(0), scale = useMotionValue(1), rotateY = useMotionValue(0), rotate = useMotionValue(0);
  const rotateX = useMotionValue(0), opacity = useMotionValue(reduced ? 1 : 0), zIndex = useMotionValue(1), shade = useMotionValue(0);
  const e = useMotionValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) { e.set(1); return; }
    const c = animate(e, 1, { type: 'spring', stiffness: 170, damping: 19, mass: 1, delay: entry });
    return () => c.stop();
  }, [e, entry, reduced]);
  useEffect(() => {
    const k = keys(dims.W, dims.H);
    const upd = () => {
      const p = deck.p.get(), d = p - deck.rest.get(), dir = d >= 0 ? 1 : -1;
      const t = wrap(slot - p);
      const g = geo(t, dir, k);
      // the deck fans out in 3D while it is between two rests
      const u = Math.abs(d) % 1, fan = 4 * u * (1 - u);
      g.ry += -dir * 10 * fan; g.s *= 1 - 0.035 * fan;
      const z = deck.zoom.get(), en = e.get();
      let op = clamp01(en * 2.2), zi = t >= 4.5 ? 20 : 10 - Math.floor(t);
      if (going) {
        const f = mix(g, { x: dims.zx, y: dims.zy, s: dims.zs, ry: 0, rz: 0, sh: 0 }, z);
        Object.assign(g, f); zi = 30;
      } else if (other) { g.s *= 1 - 0.1 * z; op *= clamp01(1 - z * 1.8); }
      x.set(g.x); y.set(g.y + (1 - en) * 0.8 * dims.vh); scale.set(g.s * (0.86 + 0.14 * en));
      rotateY.set(g.ry); rotate.set(g.rz); rotateX.set((1 - en) * 26); opacity.set(op); zIndex.set(zi); shade.set(g.sh);
    };
    upd();
    const subs = [deck.p.on('change', upd), deck.rest.on('change', upd), deck.zoom.on('change', upd), e.on('change', upd)];
    return () => subs.forEach((u) => u());
  }, [slot, deck, dims, going, other, e, x, y, scale, rotateY, rotate, rotateX, opacity, zIndex, shade]);
  return { style: { x, y, scale, rotateY, rotate, rotateX, opacity, zIndex, transformPerspective: 1100 }, shade };
}

function Pill({ s, slot, p, onPick, on }: { s: Space; slot: number; p: MotionValue<number>; onPick: () => void; on: boolean }) {
  // brightness follows the drag continuously: 1 when this card is in front
  const a = useTransform(p, (v) => { const t = wrap(slot - v); return clamp01(1 - Math.min(t, 5 - t)); });
  return (
    <button type="button" className="ln-pill" aria-label={'Mostrar ' + LABEL[s]} aria-pressed={on} onClick={onPick}>
      <span className="ln-pill-t">{LABEL[s]}</span>
      <motion.span className="ln-pill-on" aria-hidden style={{ opacity: a }}>{LABEL[s]}</motion.span>
    </button>
  );
}

/**
 * The app opens on the five spaces stacked like iOS's recent apps over true black.
 * Pull the deck sideways (or tap a back card) to bring a space to the front; tap the front card and it
 * zooms into the app.
 */
export function Launcher({ onOpen }: { onOpen: (s: AppSpace) => void }) {
  const reduced = !!useReducedMotion();
  const [leaving, setLeaving] = useState<Space | null>(null);
  // slots are fixed for the life of the launcher; only the deck position moves
  const [base] = useState<Space[]>(() => {
    try {
      const o = JSON.parse(localStorage.getItem(ORDER_KEY) || '[]');
      if (Array.isArray(o) && o.length === 3 && !o.includes('videos')) o.push('videos');
      if(Array.isArray(o) && o.length===4 && !o.includes('termux'))o.push('termux');
      if (Array.isArray(o) && o.length === 5 && ALL.every(x => o.includes(x))) return o;
    } catch { /* use default order */ }
    return ['social','casa','void','termux','videos'];
  });
  const [videoError, setVideoError] = useState(false);
  const p = useMotionValue(0), rest = useMotionValue(0), zoom = useMotionValue(0);
  const deck = useMemo<Deck>(() => ({ p, rest, zoom }), [p, rest, zoom]);
  const [front, setFront] = useState<Space>(base[0]);
  const goal = useRef(0);
  const anim = useRef<AnimationPlaybackControls | null>(null);
  const leavingRef = useRef(false);
  const stackRef = useRef<HTMLDivElement>(null);
  const [dims, setDims] = useState<Dims>({ W: 0, H: 0, zx: 0, zy: 0, zs: 1, vh: 800 });
  useLayoutEffect(() => {
    const measure = () => {
      const el = stackRef.current; if (!el) return;
      const r = el.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight;
      setDims({ W: r.width, H: r.height, zx: vw / 2 - (r.left + r.width / 2), zy: vh / 2 - (r.top + r.height / 2), zs: Math.max(vw / r.width, vh / r.height), vh });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const tOf = (s: Space, at = goal.current) => Math.round(wrap(base.indexOf(s) - at)) % 5;
  const settle = useCallback((target: number) => {
    rest.set(target);
    const order = [...ALL].sort((a, b) => wrap(base.indexOf(a) - target) - wrap(base.indexOf(b) - target));
    setFront(order[0]);
    try { localStorage.setItem(ORDER_KEY, JSON.stringify(order)); } catch { /* full storage: order just isn't kept */ }
  }, [base, rest]);
  /** move the deck by `delta` cards (+1: next card to the front, −1: previous) */
  const step = useCallback((delta: number, velocity = 0) => {
    const target = goal.current + delta;
    goal.current = target;
    anim.current?.stop();
    if (delta) haptic.light();
    if (reduced) { p.set(target); settle(target); return; }
    anim.current = animate(p, target, { type: 'spring', stiffness: 290, damping: 30, mass: 0.9, velocity, restDelta: 0.0005, onComplete: () => { if (goal.current === target) { p.set(target); settle(target); } } });
  }, [p, reduced, settle]);

  const open = useCallback((s: Space) => {
    if (leavingRef.current) return;
    if (s === 'videos' || s === 'termux') {
      haptic.medium();
      if (!isNative) { setVideoError(true); return; }
      leavingRef.current = true;
      setVideoError(false);
      void (s==='termux'?square.console():square.videos({})).catch(() => setVideoError(true)).finally(() => { leavingRef.current = false; });
      return;
    }
    leavingRef.current = true;
    haptic.medium(); setLeaving(s);
    if (reduced) { setTimeout(() => onOpen(s), 60); return; }
    // iOS app-switcher zoom: the card grows from wherever it is to cover the screen, the rest sinks away
    animate(zoom, 1, { duration: 0.34, ease: [0.32, 0.72, 0, 1] });
    setTimeout(() => onOpen(s), 330);
  }, [onOpen, reduced, zoom]);
  /** a tap on a card: the front one opens; a back one comes forward, then opens */
  const activate = (s: Space) => {
    if (leavingRef.current) return;
    const t = tOf(s);
    if (t === 0) { open(s); return; }
    step(t > 2 ? t - 5 : t);
    leavingRef.current = true;
    setTimeout(() => { leavingRef.current = false; open(s); }, reduced ? 0 : 260);
  };
  const jump = (s: Space) => { if (leavingRef.current) return; const t = tOf(s); if (t) step(t > 2 ? t - 5 : t); };

  // ── drag: the whole deck follows the finger, 1:1, rubber-band past one card ──
  const drag = useRef<{ id: number; x0: number; y0: number; p0: number; on: boolean; xs: { x: number; t: number }[]; armed: boolean } | null>(null);
  const swallow = useRef(false);
  const onDown = (e: React.PointerEvent) => {
    swallow.current = false;
    if (leavingRef.current || (e.pointerType === 'mouse' && e.button !== 0) || !dims.W) return;
    if (anim.current) {
      anim.current.stop(); anim.current = null;
      // grab mid-flight: re-anchor only when the deck is (almost) at a rest, so no card jumps lanes
      const r = Math.round(p.get());
      goal.current = r;
      if (Math.abs(p.get() - r) < 0.04) rest.set(r);
    }
    drag.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, p0: p.get(), on: false, xs: [{ x: e.clientX, t: e.timeStamp }], armed: false };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    if (!d.on) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) { if (Math.abs(dy) > 14) drag.current = null; return; }
      d.on = true;
      try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    }
    const g = goal.current;
    let off = d.p0 + dx / stepOf(dims.W) - g;
    if (Math.abs(off) > 1) { const ex = Math.abs(off) - 1; off = Math.sign(off) * (1 + ex / (1 + ex * 4)); }
    p.set(g + off);
    const armed = Math.abs(off) > 0.22;
    if (armed !== d.armed) { d.armed = armed; haptic.select(); }
    d.xs.push({ x: e.clientX, t: e.timeStamp });
    if (d.xs.length > 8) d.xs.shift();
  };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.on) return;
    swallow.current = true;
    const xs = d.xs.filter((s) => e.timeStamp - s.t < 110);
    const v = xs.length > 1 ? ((xs[xs.length - 1].x - xs[0].x) / Math.max(1, xs[xs.length - 1].t - xs[0].t)) * 1000 : 0;
    const S = stepOf(dims.W), vs = v / S, off = p.get() - goal.current;
    const proj = off + vs * 0.18;
    const delta = Math.abs(v) > 420 ? Math.sign(v) : proj > 0.22 ? 1 : proj < -0.22 ? -1 : 0;
    step(delta, vs);
  };

  // keyboard: arrows cycle, Enter opens the front card
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyRef.current = (e: KeyboardEvent) => {
    if (leavingRef.current) return;
    const tgt = e.target as HTMLElement | null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); step(-1); }
    else if ((e.key === 'Enter' || e.key === ' ') && !tgt?.closest?.('.ln-card, button, input, textarea')) { e.preventDefault(); open(ALL.find((s) => tOf(s) === 0)!); }
  };
  useEffect(() => { const h = (e: KeyboardEvent) => keyRef.current(e); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, []);

  const water = useStore((s) => s.water);
  const goalMl = useStore((s) => s.settings.waterGoal);
  const sessions = useStore((s) => s.sessions);
  const protocols = useStore((s) => s.protocols);
  const ux = useUx((s) => s);
  const today = todayKey();
  const ml = useMemo(() => water.filter((w) => todayKey(new Date(w.t)) === today).reduce((a, w) => a + w.ml, 0), [water, today]);
  const days = useMemo(() => new Set(sessions.map((s) => s.date)), [sessions]);
  const soc = useMemo(socialPreview, []);
  const L = (ml / 1000).toFixed(2).replace('.', ',');
  const unread = unreadCount(ux);
  const chrome = useTransform(zoom, [0, 0.35], [1, 0]);
  const fade = useTransform(zoom, [0.78, 1], [1, 0]);

  const body = (s: Space) => (
    <>
      <div className="ln-head">{s === 'casa' ? <House size={16} /> : s === 'social' ? <MessagesSquare size={16} /> : s === 'videos' ? <CirclePlay size={16}/> : s==='termux'? <Terminal size={16}/> : <Orbit size={16} />}<span>{LABEL[s]}</span></div>
      <div className="ln-body">
        {s === 'casa' ? (
          <>
            <span className="ln-k">Água hoje</span>
            <span className="ln-big">{L}<small> L</small></span>
            <div className="ln-bar"><i style={{ transform: `scaleX(${Math.min(1, ml / goalMl)})` }} /></div>
            <div className="ln-rows">
              <div><span>Treino hoje</span><b>{days.has(today) ? 'feito' : '—'}</b></div>
              <div><span>Sequência</span><b>{streak(days)} {streak(days) === 1 ? 'dia' : 'dias'}</b></div>
              <div><span>Protocolos</span><b>{protocols.filter((x) => x.active).length}</b></div>
            </div>
          </>
        ) : s === 'termux' ? (
          <>
            <div className="video-art"><Terminal size={46}/></div>
            <div className="ln-chat"><b>Console local</b><p>Android sh</p></div>
            <div className="ln-rows"><div>Wallpaper personalizado</div></div>
          </>
        ) : s === 'videos' ? (
          <>
            <div className="video-art"><CirclePlay size={48} strokeWidth={1.65}/></div>
            <div className="ln-chat"><b>Explorar</b><p>Cinema e biblioteca</p></div>
            <div className="ln-rows">
              <div><span><Search size={14}/> Pesquisar</span></div>
              <div><span><Download size={14}/> Offline</span></div>
            </div>
          </>
        ) : s === 'void' ? (
          <>
            <div className="ln-thumbs ln-void"><span><Wrench size={22} /></span></div>
            <div className="ln-chat" translate="no">
              <p><b>Void</b> ferramentas, OSINT e arquivos</p>
            </div>
            <div className="ln-rows">
              <div><span><Wrench size={13} /> Ferramentas</span><b>35</b></div>
              <div><span><FolderClosed size={13} /> Arquivos</span><b>pronto</b></div>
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
    </>
  );

  return (
    <motion.div className={'launcher' + (reduced ? ' ln-still' : '')} style={{ opacity: fade }}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
      onClickCapture={(e) => { if (swallow.current) { swallow.current = false; e.stopPropagation(); e.preventDefault(); } }}>
      <motion.p className="ln-hint" style={{ opacity: chrome }}>{videoError ? 'Esta função requer o aplicativo Android atualizado.' : 'Arraste para trocar · toque para abrir'}</motion.p>
      <div className="ln-stack" ref={stackRef}>
        {dims.W > 0 && ALL.map((s) => (
          <Card key={s} s={s} slot={base.indexOf(s)} deck={deck} dims={dims} reduced={reduced}
            going={leaving === s} other={!!leaving && leaving !== s}
            // back card lands first, the front one last and on top
            entry={0.025 + (4 - base.indexOf(s)) * 0.045}
            onActivate={() => activate(s)}>
            {body(s)}
          </Card>
        ))}
      </div>
      <motion.div className="ln-pills" style={{ opacity: chrome }} role="group" aria-label="Espaços">
        {ALL.map((s) => <Pill key={s} s={s} slot={base.indexOf(s)} p={p} on={front === s} onPick={() => jump(s)} />)}
      </motion.div>
    </motion.div>
  );
}

function Card({ s, slot, deck, dims, going, other, entry, reduced, onActivate, children }: {
  s: Space; slot: number; deck: Deck; dims: Dims; going: boolean; other: boolean; entry: number; reduced: boolean; onActivate: () => void; children: React.ReactNode;
}) {
  const { style, shade } = useCardMotion(slot, deck, dims, going, other, entry, reduced);
  return (
    <motion.div className={'ln-card ' + s + (reduced ? '' : ' ln-in')} style={{ ...style, animationDelay: `${Math.round(entry * 1000)}ms` }}
      onClick={onActivate} onContextMenu={(e) => e.preventDefault()}
      role="button" aria-label={'Abrir ' + LABEL[s]} tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onActivate(); } }}>
      {children}
      <motion.i className="ln-shade" aria-hidden style={{ opacity: shade }} />
    </motion.div>
  );
}
