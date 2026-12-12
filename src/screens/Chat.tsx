import { Share } from '@capacitor/share';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle, ArrowUp, Camera, Check, Copy, HardDrive, Image as ImageIcon, Mic, Pause, Play, Plus, RotateCw,
  Share2, Trash2, Video, X,
} from 'lucide-react';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import logo from '../assets/logo.webp';
import { useFab } from '../components/Screen';
import { Glass } from '../glass/Glass';
import { Sheet, spring, useBackHandler, useConfirm, useToast } from '../glass/ui';
import {
  chatUsage, clearChat, LIMITS, loadChat, mediaShareUri, mediaUrl, previews, removeMsg, retry, sendMedia, sendText, useChat,
  type ChatMsg,
} from '../lib/chat';
import { time, todayKey } from '../lib/date';
import { useKeyboard } from '../lib/keyboard';
import { haptic, isNative, openUrl } from '../lib/native';
import { canRecord, startRecording, type Recorder } from '../lib/recorder';

const PAGE = 60;
const GROUP_MS = 4 * 60_000;

export const fmtDur = (ms = 0) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const fmtBytes = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e8 ? 0 : 1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);

function dayLabel(k: string) {
  const today = todayKey();
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (k === today) return 'Hoje';
  if (k === todayKey(y)) return 'Ontem';
  const d = new Date(k + 'T12:00:00');
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) }).replace(/\./g, '');
}

/* ───────── media url hook: stored file, or the in-memory preview while it is still saving ───────── */
function useMediaUrl(m: ChatMsg, which: 'thumb' | 'file') {
  const name = which === 'thumb' ? m.thumb ?? m.file : m.file;
  const [url, setUrl] = useState<string | null>(() => previews.get(m.id) ?? null);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    if (!name) { setUrl(previews.get(m.id) ?? null); return; }
    let live = true;
    mediaUrl(name).then((u) => { if (live) { setUrl(u); setBroken(false); } }).catch(() => { if (live && !previews.get(m.id)) setBroken(true); });
    return () => { live = false; };
  }, [name, m.id]);
  return { url, broken };
}

function linkify(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g;
  let last = 0, m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const href = m[1];
    out.push(<a key={m.index} href={href} onClick={(e) => { e.preventDefault(); e.stopPropagation(); openUrl(href); }} className="chat-link">{href}</a>);
    last = m.index + href.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/* ───────── long press ───────── */
function useLongPress(fn: () => void) {
  const timer = useRef(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);
  const clear = () => { clearTimeout(timer.current); start.current = null; };
  return {
    onPointerDown: (e: React.PointerEvent) => {
      fired.current = false;
      start.current = { x: e.clientX, y: e.clientY };
      timer.current = window.setTimeout(() => { fired.current = true; haptic.medium(); fn(); }, 430);
    },
    onPointerMove: (e: React.PointerEvent) => {
      const s = start.current;
      if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 9) clear();
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); if (!fired.current) { clear(); fn(); } },
    /** true if this tap was the end of a long press (so the click must not also open things) */
    consumed: () => { const f = fired.current; fired.current = false; return f; },
  };
}

/* ───────── one playing voice note at a time ───────── */
let playing: HTMLAudioElement | null = null;

const AudioBubble = memo(function AudioBubble({ m }: { m: ChatMsg }) {
  const { url } = useMediaUrl(m, 'file');
  const audio = useRef<HTMLAudioElement | null>(null);
  const [on, setOn] = useState(false);
  const [pos, setPos] = useState(0);
  const raf = useRef(0);
  const dur = m.dur ?? 0;
  const bars = (m.wave && m.wave.length ? m.wave : '3'.repeat(40)).split('').map(Number);
  useEffect(() => () => { cancelAnimationFrame(raf.current); audio.current?.pause(); }, []);
  const tick = () => {
    const a = audio.current;
    if (!a) return;
    const d = Number.isFinite(a.duration) && a.duration > 0 ? a.duration * 1000 : dur;
    setPos(d ? Math.min(1, (a.currentTime * 1000) / d) : 0);
    if (!a.paused) raf.current = requestAnimationFrame(tick);
  };
  const toggle = () => {
    if (!url || m.status) return;
    let a = audio.current;
    if (!a) {
      a = new Audio(url);
      a.preload = 'auto';
      a.onended = () => { setOn(false); setPos(0); };
      a.onpause = () => setOn(false);
      a.onplay = () => { setOn(true); raf.current = requestAnimationFrame(tick); };
      audio.current = a;
    }
    if (a.paused) {
      if (playing && playing !== a) playing.pause();
      playing = a;
      a.play().catch(() => setOn(false));
    } else a.pause();
  };
  const seek = (e: React.PointerEvent<HTMLDivElement>) => {
    const a = audio.current;
    if (!a || !Number.isFinite(a.duration)) return;
    const r = e.currentTarget.getBoundingClientRect();
    a.currentTime = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * a.duration;
    tick();
  };
  const shown = on || pos > 0 ? (pos * dur) : dur;
  return (
    <div className="audio-bubble">
      <button className="audio-play" aria-label={on ? 'Pausar áudio' : 'Tocar áudio'} onClick={(e) => { e.stopPropagation(); toggle(); }}>
        {on ? <Pause size={18} fill="currentColor" strokeWidth={0} /> : <Play size={18} fill="currentColor" strokeWidth={0} style={{ marginLeft: 2 }} />}
      </button>
      <div className="wave" onPointerDown={(e) => { e.stopPropagation(); seek(e); }}>
        {bars.map((v, i) => (
          <span key={i} style={{ height: 4 + v * 2.3, opacity: i / bars.length < pos ? 1 : 0.42 }} />
        ))}
      </div>
      <span className="audio-time mono">{fmtDur(shown)}</span>
    </div>
  );
});

function MediaBox({ m }: { m: ChatMsg }) {
  const { url, broken } = useMediaUrl(m, 'thumb');
  const ratio = m.w && m.h ? Math.min(1.6, Math.max(0.56, m.w / m.h)) : m.kind === 'video' ? 16 / 9 : 1;
  const showVideoEl = m.kind === 'video' && !m.thumb && url;
  return (
    <div className="media-box" style={{ aspectRatio: String(ratio) }}>
      {broken ? (
        <div className="media-missing"><AlertCircle size={20} /><span>arquivo indisponível</span></div>
      ) : showVideoEl ? (
        <video src={url!} muted playsInline preload="metadata" className="media-fill" />
      ) : url ? (
        <img src={url} alt="" loading="lazy" decoding="async" className="media-fill" draggable={false} />
      ) : null}
      {m.kind === 'video' && !broken && (
        <>
          <span className="media-play"><Play size={22} fill="#fff" strokeWidth={0} style={{ marginLeft: 3 }} /></span>
          {m.dur ? <span className="media-badge mono">{fmtDur(m.dur)}</span> : null}
        </>
      )}
    </div>
  );
}

const Bubble = memo(function Bubble({ m, tail, progress, onActions, onOpen }: {
  m: ChatMsg; tail: boolean; progress?: number; onActions: (m: ChatMsg) => void; onOpen: (m: ChatMsg) => void;
}) {
  const lp = useLongPress(() => onActions(m));
  const isMedia = m.kind === 'image' || m.kind === 'video';
  const meta = (
    <span className="meta">
      {time(m.t)}
      {m.status === 'saving' ? <span className="spin meta-spin" /> : m.status === 'error' ? <AlertCircle size={12} color="#ff6961" /> : <Check size={12} strokeWidth={2.6} />}
    </span>
  );
  return (
    <motion.div
      className={'msg' + (tail ? ' tail' : '')}
      initial={{ opacity: 0, y: 14, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={spring}
      style={{ transformOrigin: 'bottom right' }}
    >
      <div
        className={'bubble ' + m.kind + (isMedia ? ' media' : '') + (m.status === 'error' ? ' failed' : '')}
        {...lp}
        onClick={() => { if (lp.consumed()) return; if (isMedia && !m.status) onOpen(m); }}
      >
        {isMedia && <MediaBox m={m} />}
        {m.kind === 'audio' && <AudioBubble m={m} />}
        {m.text && <div className="bubble-text">{linkify(m.text)}{!isMedia && m.kind === 'text' && <span className="meta-spacer" />}</div>}
        {isMedia && !m.text ? <span className="meta on-media">{time(m.t)}{m.status === 'saving' ? <span className="spin meta-spin" /> : m.status === 'error' ? <AlertCircle size={12} /> : <Check size={12} strokeWidth={2.6} />}</span> : meta}
        {m.status === 'saving' && progress !== undefined && isMedia && (
          <div className="save-veil">
            <svg width="46" height="46" viewBox="0 0 46 46" style={{ transform: 'rotate(-90deg)' }}>
              <circle cx="23" cy="23" r="19" fill="none" stroke="rgba(255,255,255,.22)" strokeWidth="3.5" />
              <circle cx="23" cy="23" r="19" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round"
                strokeDasharray={119.4} strokeDashoffset={119.4 * (1 - Math.max(0.03, progress))} style={{ transition: 'stroke-dashoffset .2s' }} />
            </svg>
          </div>
        )}
      </div>
      {m.status === 'error' && (
        <button className="msg-retry" onClick={() => retry(m.id)}>
          <RotateCw size={13} /> Não salvo{m.error ? ` · ${m.error}` : ''} · tentar de novo
        </button>
      )}
    </motion.div>
  );
});

/* ───────── fullscreen viewer ───────── */
function Viewer({ m, onClose, onShare, onDelete }: { m: ChatMsg | null; onClose: () => void; onShare: (m: ChatMsg) => void; onDelete: (m: ChatMsg) => void }) {
  useBackHandler(!!m, onClose);
  return createPortal(
    <AnimatePresence>
      {m && <ViewerBody key={m.id} m={m} onClose={onClose} onShare={onShare} onDelete={onDelete} />}
    </AnimatePresence>,
    document.body,
  );
}
function ViewerBody({ m, onClose, onShare, onDelete }: { m: ChatMsg; onClose: () => void; onShare: (m: ChatMsg) => void; onDelete: (m: ChatMsg) => void }) {
  const { url, broken } = useMediaUrl(m, 'file');
  return (
    <motion.div className="viewer" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
      <motion.div className="viewer-stage" drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={0.7}
        onDragEnd={(_, i) => { if (Math.abs(i.offset.y) > 110 || Math.abs(i.velocity.y) > 700) onClose(); }}
        initial={{ scale: 0.92 }} animate={{ scale: 1 }} exit={{ scale: 0.94, opacity: 0 }} transition={spring}>
        {broken ? <div className="media-missing" style={{ color: '#fff' }}><AlertCircle size={28} /><span>Arquivo indisponível</span></div>
          : !url ? <span className="spin" style={{ width: 28, height: 28, borderRadius: 99, border: '3px solid rgba(255,255,255,.2)', borderTopColor: '#fff' }} />
          : m.kind === 'video' ? <video src={url} controls autoPlay playsInline className="viewer-media" />
          : <img src={url} alt="" className="viewer-media" draggable={false} />}
      </motion.div>
      <div className="viewer-bar top">
        <button className="viewer-btn" aria-label="Fechar" onClick={onClose}><X size={20} /></button>
        <span className="viewer-title">{dayLabel(todayKey(new Date(m.t)))} · {time(m.t)}</span>
        <span style={{ width: 44 }} />
      </div>
      <div className="viewer-bar bottom">
        <button className="viewer-btn wide" onClick={() => onShare(m)}><Share2 size={18} /> Compartilhar</button>
        <button className="viewer-btn wide danger" onClick={() => onDelete(m)}><Trash2 size={18} /> Apagar</button>
      </div>
    </motion.div>
  );
}

/* ───────── recording bar ───────── */
function RecordBar({ rec, onCancel, onSend }: { rec: Recorder; onCancel: () => void; onSend: () => void }) {
  const [t, setT] = useState(0);
  const [levels, setLevels] = useState<number[]>(() => Array(32).fill(0));
  useEffect(() => {
    let raf = 0, lastPush = 0;
    const loop = (now: number) => {
      setT(rec.elapsed());
      if (now - lastPush > 90) { lastPush = now; setLevels((l) => [...l.slice(1), rec.level()]); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [rec]);
  return (
    <motion.div className="rec-bar" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={spring}>
      <button className="comp-btn" aria-label="Descartar áudio" onClick={onCancel}><Trash2 size={20} color="#ff6961" /></button>
      <Glass float borderRadius="24px" className="rec-body">
        <span className="rec-dot" />
        <span className="mono rec-time">{fmtDur(t)}</span>
        <div className="rec-levels">{levels.map((v, i) => <span key={i} style={{ transform: `scaleY(${0.12 + v * 0.88})` }} />)}</div>
      </Glass>
      <motion.button whileTap={{ scale: 0.9 }} className="comp-btn send" aria-label="Enviar áudio" onClick={onSend}><ArrowUp size={22} strokeWidth={2.6} /></motion.button>
    </motion.div>
  );
}

/* ───────── screen ───────── */
export function Chat({ active }: { active: boolean }) {
  const ready = useChat((s) => s.ready);
  const msgs = useChat((s) => s.msgs);
  const progress = useChat((s) => s.progress);
  const saveError = useChat((s) => s.error);
  const toast = useToast();
  const confirm = useConfirm();
  const kb = useKeyboard();
  const [text, setText] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [attach, setAttach] = useState(false);
  const [info, setInfo] = useState(false);
  const [actions, setActions] = useState<ChatMsg | null>(null);
  const [viewing, setViewing] = useState<ChatMsg | null>(null);
  const [rec, setRec] = useState<Recorder | null>(null);
  const [compH, setCompH] = useState(56);
  const list = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const comp = useRef<HTMLDivElement>(null);
  const inPhoto = useRef<HTMLInputElement>(null);
  const inVideo = useRef<HTMLInputElement>(null);
  const inGallery = useRef<HTMLInputElement>(null);
  const nearBottom = useRef(true);
  const prepend = useRef<number | null>(null);
  const lastLen = useRef(0);

  useEffect(() => { loadChat(); }, []);
  useEffect(() => { if (saveError) toast(saveError); }, [saveError, toast]);

  const shown = useMemo(() => msgs.slice(-limit), [msgs, limit]);

  // keep the view pinned to the newest message; keep position when older ones load above
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    if (prepend.current !== null) {
      el.scrollTop = el.scrollHeight - prepend.current;
      prepend.current = null;
    } else if (msgs.length !== lastLen.current) {
      const grew = msgs.length > lastLen.current;
      const first = lastLen.current === 0;
      if (first || (grew && nearBottom.current) || (grew && msgs[msgs.length - 1]?.t > Date.now() - 2000)) {
        el.scrollTo({ top: el.scrollHeight, behavior: first ? 'auto' : 'smooth' });
      }
    }
    lastLen.current = msgs.length;
  }, [msgs, shown]);

  // keyboard/composer resize: stay at the bottom if we were there
  useLayoutEffect(() => {
    const el = list.current;
    if (el && nearBottom.current) el.scrollTop = el.scrollHeight;
  }, [kb.open, compH]);

  useLayoutEffect(() => {
    const c = comp.current;
    if (!c) return;
    const ro = new ResizeObserver(() => setCompH(c.offsetHeight));
    ro.observe(c);
    return () => ro.disconnect();
  }, []);

  const onScroll = () => {
    const el = list.current!;
    nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    if (el.scrollTop < 240 && limit < msgs.length && prepend.current === null) {
      prepend.current = el.scrollHeight - el.scrollTop;
      setLimit((l) => l + PAGE);
    }
  };

  const autosize = () => {
    const f = field.current;
    if (!f) return;
    f.style.height = 'auto';
    f.style.height = Math.min(132, f.scrollHeight) + 'px';
  };
  useLayoutEffect(autosize, [text]);

  const send = () => {
    if (!text.trim()) return;
    haptic.light();
    sendText(text);
    setText('');
    nearBottom.current = true;
    field.current?.focus();
  };

  const sendFiles = useCallback(async (files: FileList | File[] | null) => {
    const arr = files ? Array.from(files) : [];
    for (const f of arr) {
      const kind = f.type.startsWith('video/') ? 'video' : f.type.startsWith('image/') ? 'image' : /\.(mp4|mov|mkv|webm|3gp)$/i.test(f.name) ? 'video' : 'image';
      try { nearBottom.current = true; await sendMedia(kind, f); }
      catch (e) { toast(`Não enviei ${f.name || 'o arquivo'}: ${(e as Error).message}`); }
    }
  }, [toast]);

  const startRec = async () => {
    if (rec) return;
    if (!canRecord()) { toast('Gravação de áudio indisponível neste aparelho'); return; }
    try {
      haptic.medium();
      const r = await startRecording(15 * 60_000, () => toast('Limite de 15 minutos: toque em enviar'));
      setRec(r);
    } catch (e) { toast((e as Error).message); }
  };
  const stopRec = useCallback(async (keep: boolean) => {
    const r = rec;
    if (!r) return;
    setRec(null);
    if (!keep) { r.cancel(); haptic.light(); return; }
    const out = await r.stop();
    if (!out) { toast('Áudio curto demais'); return; }
    haptic.success();
    nearBottom.current = true;
    try { await sendMedia('audio', out.blob, { dur: out.dur, wave: out.wave }); } catch (e) { toast('Não salvei o áudio: ' + (e as Error).message); }
  }, [rec, toast]);
  useBackHandler(!!rec, () => stopRec(false));
  // leaving the tab mid-recording keeps the audio instead of losing it
  useEffect(() => { if (!active && rec) stopRec(true); }, [active, rec, stopRec]);
  useEffect(() => {
    const onPause = () => { if (rec) stopRec(true); };
    document.addEventListener('visibilitychange', onPause);
    return () => document.removeEventListener('visibilitychange', onPause);
  }, [rec, stopRec]);

  useFab('chat', () => inPhoto.current?.click());

  const share = async (m: ChatMsg) => {
    try {
      if (m.kind === 'text') {
        if (isNative) await Share.share({ text: m.text });
        else if (navigator.share) await navigator.share({ text: m.text });
        else { await navigator.clipboard.writeText(m.text ?? ''); toast('Copiado'); }
        return;
      }
      if (!m.file) return;
      if (isNative) {
        const uri = await mediaShareUri(m.file);
        if (!uri) throw new Error('arquivo indisponível');
        await Share.share({ files: [uri], text: m.text, dialogTitle: 'Compartilhar' });
      } else {
        const u = await mediaUrl(m.file);
        const a = document.createElement('a');
        a.href = u; a.download = m.file; a.click();
      }
    } catch (e) {
      const msg = (e as Error)?.message ?? '';
      if (!/cancel|abort/i.test(msg)) toast('Não consegui compartilhar' + (msg ? ': ' + msg : ''));
    }
  };
  const copy = async (m: ChatMsg) => {
    try { await navigator.clipboard.writeText(m.text ?? ''); }
    catch {
      const t = document.createElement('textarea');
      t.value = m.text ?? ''; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove();
    }
    haptic.light();
    toast('Texto copiado');
  };
  const del = async (m: ChatMsg) => {
    const what = m.kind === 'text' ? 'mensagem' : m.kind === 'image' ? 'foto' : m.kind === 'video' ? 'vídeo' : 'áudio';
    if (!(await confirm({ title: `Apagar ${what}?`, message: 'Some deste aparelho para sempre.', confirm: 'Apagar', destructive: true }))) return;
    setViewing(null); setActions(null);
    await removeMsg(m.id);
    haptic.light();
  };

  const bottom = kb.open ? `${kb.inset + 8}px` : 'calc(var(--sab) + var(--tabbar) + 14px)';

  // rows: day separators + bubbles, with grouping (tail on the last of a burst)
  const rows: ReactNode[] = [];
  let lastDay = '';
  shown.forEach((m, i) => {
    const day = todayKey(new Date(m.t));
    if (day !== lastDay) {
      rows.push(<div key={'d' + day} className="day-sep"><span>{dayLabel(day)}</span></div>);
      lastDay = day;
    }
    const next = shown[i + 1];
    const tail = !next || next.t - m.t > GROUP_MS || todayKey(new Date(next.t)) !== day;
    rows.push(<Bubble key={m.id} m={m} tail={tail} progress={progress[m.id]} onActions={setActions} onOpen={setViewing} />);
  });

  return (
    <div className="chat-screen">
      <header className="chat-head">
        <img src={logo} alt="" className="chat-avatar" />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="chat-title">Chat</div>
          <div className="chat-sub">Só você · salvo neste aparelho</div>
        </div>
        <button className="circle-btn" aria-label="Armazenamento do chat" onClick={() => setInfo(true)}><HardDrive size={18} /></button>
      </header>

      <div ref={list} className="chat-list" onScroll={onScroll} style={{ paddingBottom: `calc(${bottom} + ${compH + 14}px)` }}>
        {limit < msgs.length && <div className="caption" style={{ textAlign: 'center', padding: 10 }}>carregando anteriores…</div>}
        {ready && msgs.length === 0 && (
          <div className="chat-empty">
            <img src={logo} alt="" />
            <div className="serif" style={{ fontSize: 22, fontWeight: 600 }}>Seu canto.</div>
            <p className="footnote">Fotos, vídeos, áudios e ideias. Tudo fica guardado só neste aparelho, sem conta e sem nuvem.</p>
            <div className="chat-empty-actions">
              <button className="pill" onClick={() => inPhoto.current?.click()}><Camera size={16} /> Foto</button>
              <button className="pill" onClick={startRec}><Mic size={16} /> Áudio</button>
              <button className="pill" onClick={() => field.current?.focus()}>Escrever</button>
            </div>
          </div>
        )}
        {rows}
      </div>

      <div ref={comp} className="composer" style={{ bottom }}>
        <AnimatePresence mode="popLayout" initial={false}>
          {rec ? (
            <RecordBar key="rec" rec={rec} onCancel={() => stopRec(false)} onSend={() => stopRec(true)} />
          ) : (
            <motion.div key="type" className="comp-row" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
              <motion.button whileTap={{ scale: 0.9 }} className="comp-btn glass glass-float" aria-label="Anexar" onClick={() => { haptic.light(); setAttach(true); }}>
                <Plus size={22} />
              </motion.button>
              <Glass float borderRadius="24px" className="comp-field">
                <textarea ref={field} rows={1} value={text} maxLength={LIMITS.text} placeholder="Mensagem"
                  onChange={(e) => setText(e.target.value)} aria-label="Mensagem" enterKeyHint="enter" />
              </Glass>
              <AnimatePresence mode="popLayout" initial={false}>
                {text.trim() ? (
                  <motion.button key="send" whileTap={{ scale: 0.9 }} className="comp-btn send" aria-label="Enviar"
                    initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }} transition={spring}
                    onPointerDown={(e) => e.preventDefault() /* keep the keyboard up */} onClick={send}>
                    <ArrowUp size={22} strokeWidth={2.6} />
                  </motion.button>
                ) : (
                  <motion.button key="mic" whileTap={{ scale: 0.9 }} className="comp-btn glass glass-float" aria-label="Gravar áudio"
                    initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }} transition={spring}
                    onClick={startRec}>
                    <Mic size={21} />
                  </motion.button>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <input ref={inPhoto} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { sendFiles(e.currentTarget.files); e.currentTarget.value = ''; }} />
      <input ref={inVideo} type="file" accept="video/*" capture="environment" hidden onChange={(e) => { sendFiles(e.currentTarget.files); e.currentTarget.value = ''; }} />
      <input ref={inGallery} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => { sendFiles(e.currentTarget.files); e.currentTarget.value = ''; }} />

      <Sheet open={attach} onClose={() => setAttach(false)} title="Enviar">
        <div className="attach-grid">
          {[
            { label: 'Câmera', sub: 'tirar foto', Icon: Camera, c: '#0A84FF', run: () => inPhoto.current?.click() },
            { label: 'Vídeo', sub: 'gravar agora', Icon: Video, c: '#FF375F', run: () => inVideo.current?.click() },
            { label: 'Galeria', sub: 'fotos e vídeos', Icon: ImageIcon, c: '#BF5AF2', run: () => inGallery.current?.click() },
            { label: 'Áudio', sub: 'mensagem de voz', Icon: Mic, c: '#FF9F0A', run: startRec },
          ].map(({ label, sub, Icon, c, run }) => (
            <motion.button key={label} whileTap={{ scale: 0.95 }} className="attach-tile" onClick={() => { setAttach(false); setTimeout(run, 60); }}>
              <span className="attach-ico" style={{ background: c }}><Icon size={22} color="#fff" /></span>
              <span style={{ fontWeight: 600 }}>{label}</span>
              <span className="caption">{sub}</span>
            </motion.button>
          ))}
        </div>
        <p className="footnote" style={{ textAlign: 'center', marginTop: 14 }}>Fotos até {LIMITS.image / 1e6} MB · vídeos até {LIMITS.video / 1e6} MB</p>
      </Sheet>

      <Sheet open={!!actions} onClose={() => setActions(null)}>
        {actions && (
          <div className="group" style={{ marginTop: 4 }}>
            {actions.text && <button className="row" onClick={() => { copy(actions); setActions(null); }}><Copy size={19} /><span className="grow title">Copiar texto</span></button>}
            {!actions.status && <button className="row" onClick={() => { const m = actions; setActions(null); share(m); }}><Share2 size={19} /><span className="grow title">Compartilhar</span></button>}
            {(actions.kind === 'image' || actions.kind === 'video') && !actions.status && (
              <button className="row" onClick={() => { const m = actions; setActions(null); setViewing(m); }}><ImageIcon size={19} /><span className="grow title">Abrir</span></button>
            )}
            <button className="row" style={{ color: '#ff6961' }} onClick={() => del(actions)}><Trash2 size={19} /><span className="grow title">Apagar</span></button>
          </div>
        )}
        {actions && <div className="caption" style={{ textAlign: 'center', marginTop: 10 }}>{dayLabel(todayKey(new Date(actions.t)))} às {time(actions.t)}{actions.size ? ` · ${fmtBytes(actions.size)}` : ''}</div>}
      </Sheet>

      <ChatInfo open={info} onClose={() => setInfo(false)} onClear={async () => {
        if (await confirm({ title: 'Apagar todo o chat?', message: 'Mensagens, fotos, vídeos e áudios somem deste aparelho.', confirm: 'Apagar tudo', destructive: true })) {
          await clearChat(); setInfo(false); toast('Chat apagado');
        }
      }} />

      <Viewer m={viewing} onClose={() => setViewing(null)} onShare={share} onDelete={del} />
    </div>
  );
}

function ChatInfo({ open, onClose, onClear }: { open: boolean; onClose: () => void; onClear: () => void }) {
  const [u, setU] = useState<{ bytes: number; count: number; media: number } | null>(null);
  useEffect(() => { if (open) chatUsage().then(setU).catch(() => setU(null)); }, [open]);
  return (
    <Sheet open={open} onClose={onClose} title="Armazenamento">
      <div className="card" style={{ textAlign: 'center', padding: 20 }}>
        <div className="stat" style={{ fontSize: 34 }}>{u ? fmtBytes(u.bytes) : '…'}</div>
        <div className="footnote">{u ? `${u.count} mensagens · ${u.media} arquivos` : 'calculando'}</div>
      </div>
      <p className="footnote" style={{ margin: '14px 4px' }}>
        Tudo fica na memória interna privada do app, não no cache: o Android limpa o cache sozinho quando falta espaço, e isso apagaria suas fotos.
        Só some se você desinstalar o app ou apagar aqui.
      </p>
      <button className="pill big wide danger" onClick={onClear}><Trash2 size={18} /> Apagar todo o chat</button>
    </Sheet>
  );
}
