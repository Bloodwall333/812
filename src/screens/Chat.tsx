import { Share } from '@capacitor/share';
import { AnimatePresence, motion } from 'motion/react';
import { WarningCircle } from '@phosphor-icons/react/WarningCircle';
import { ArrowUp } from '@phosphor-icons/react/ArrowUp';
import { Camera } from '@phosphor-icons/react/Camera';
import { Check } from '@phosphor-icons/react/Check';
import { Copy } from '@phosphor-icons/react/Copy';
import { HardDrive } from '@phosphor-icons/react/HardDrive';
import { ImageSquare } from '@phosphor-icons/react/ImageSquare';
import { Microphone } from '@phosphor-icons/react/Microphone';
import { Pause } from '@phosphor-icons/react/Pause';
import { Play } from '@phosphor-icons/react/Play';
import { Paperclip } from '@phosphor-icons/react/Paperclip';
import { Smiley } from '@phosphor-icons/react/Smiley';
import { PaperPlaneRight } from '@phosphor-icons/react/PaperPlaneRight';
import { ArrowClockwise } from '@phosphor-icons/react/ArrowClockwise';
import { CaretDown } from '@phosphor-icons/react/CaretDown';
import { Lock } from '@phosphor-icons/react/Lock';
import { ShareNetwork } from '@phosphor-icons/react/ShareNetwork';
import { Trash } from '@phosphor-icons/react/Trash';
import { Users } from '@phosphor-icons/react/Users';
import { VideoCamera } from '@phosphor-icons/react/VideoCamera';
import { X } from '@phosphor-icons/react/X';
import { createContext, memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import './conversation.css';
import logo from '../assets/logo.webp';
import { useFab } from '../components/Screen';
import { Glass } from '../glass/Glass';
import { Sheet, spring, useBackHandler, useConfirm, useToast } from '../glass/ui';
import {
  chatUsage, clearChat, LIMITS, loadChat, mediaShareUri, mediaUrl, previews, removeMsg, retry, sendMedia, sendText, useChat,
  type ChatMsg,
} from '../lib/chat';
import { fmtDur, time, todayKey } from '../lib/date';
import { Thumb } from '../components/Thumb';
import { Avatar } from '../components/Avatar';
import { useKeyboard } from '../lib/keyboard';
import { haptic, isNative, openUrl } from '../lib/native';
import { canRecord, startRecording, type Recorder } from '../lib/recorder';
import {
  connectChat, deletePublic, loadMe, loadOlder, markMentionsSeen, publicUrl, retryPublic, searchUsers, sendPublicMedia,
  sendPublicText, userColor, useSocial, type Profile, type PubMsg,
} from '../lib/social';
import { ProfileSheet } from './Profile';
import { LOC } from '../lib/i18n';

const PAGE = 60;
const GROUP_MS = 4 * 60_000;

export { dayLabel, useLongPress };

const fmtBytes = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e8 ? 0 : 1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);

function dayLabel(k: string) {
  const today = todayKey();
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (k === today) return 'Hoje';
  if (k === todayKey(y)) return 'Ontem';
  const d = new Date(k + 'T12:00:00');
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(LOC, { weekday: 'short', day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) }).replace(/\./g, '');
}

/* ───────── media url hook: stored file, or the in-memory preview while it is still saving ───────── */
/** how a media name becomes a URL: device file (private chat) or public storage (public chat) */
export const MediaCtx = createContext<(name: string) => Promise<string>>(mediaUrl);

function useMediaUrl(m: ChatMsg, which: 'thumb' | 'file') {
  const resolve = useContext(MediaCtx);
  const name = which === 'thumb' ? m.thumb ?? m.file : m.file;
  const pv = m.preview ?? previews.get(m.id) ?? null;
  const [url, setUrl] = useState<string | null>(pv);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    if (!name) { setUrl(pv); return; }
    let live = true;
    resolve(name).then((u) => { if (live) { setUrl(u); setBroken(false); } }).catch(() => { if (live && !pv) setBroken(true); });
    return () => { live = false; };
  }, [name, m.id, pv, resolve]);
  return { url, broken };
}

/** tapping an @mention (public chat) */
export const MentionCtx = createContext<((username: string) => void) | null>(null);

function linkify(text: string, onMention: ((u: string) => void) | null): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])|(^|[^\w.])(@[a-z0-9_.]{3,20})/gi;
  let last = 0, m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m[1]) {
      if (m.index > last) out.push(text.slice(last, m.index));
      const href = m[1];
      out.push(<a key={m.index} href={href} onClick={(e) => { e.preventDefault(); e.stopPropagation(); openUrl(href); }} className="chat-link">{href}</a>);
      last = m.index + href.length;
    } else if (onMention) {
      const at = m.index + m[2].length;
      if (at > last) out.push(text.slice(last, at));
      const tag = m[3];
      out.push(<span key={at} className="mention" onClick={(e) => { e.stopPropagation(); onMention(tag.slice(1).toLowerCase()); }}>{tag}</span>);
      last = at + tag.length;
    }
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
        {on ? <Pause size={18} weight="fill" /> : <Play size={18} weight="fill" style={{ marginLeft: 2 }} />}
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
  const ratio = m.w && m.h ? Math.min(2, Math.max(0.56, m.w / m.h)) : m.kind === 'video' ? 16 / 9 : 1;
  const showVideoEl = m.kind === 'video' && !m.thumb && url;
  return (
    <div className="media-box" style={{ aspectRatio: String(ratio) }}>
      {broken ? (
        <div className="media-missing"><WarningCircle size={20} /><span>arquivo indisponível</span></div>
      ) : showVideoEl ? (
        <video src={url!} muted playsInline preload="metadata" className="media-fill" />
      ) : url && m.kind === 'video' && m.thumb && m.file && url.startsWith('http') ? (
        <Thumb className="media-fill" src={url} video={url.replace(m.thumb, m.file)} />
      ) : url ? (
        <img src={url} alt="" loading="lazy" decoding="async" className="media-fill" draggable={false} />
      ) : null}
      {m.kind === 'video' && !broken && (
        <>
          <span className="media-play"><Play size={22} weight="fill" color="#fff" style={{ marginLeft: 3 }} /></span>
          {m.dur ? <span className="media-badge mono">{fmtDur(m.dur)}</span> : null}
        </>
      )}
    </div>
  );
}

export const Bubble = memo(function Bubble({ m, head, tail, progress, onActions, onOpen, mine = true, name, avatar, hot, fresh, onRetry = retry }: {
  m: ChatMsg; head?: boolean; tail: boolean; progress?: number; onActions: (m: ChatMsg) => void; onOpen: (m: ChatMsg) => void;
  mine?: boolean; name?: ReactNode; avatar?: ReactNode; hot?: boolean; onRetry?: (id: string) => void;
  /** only messages that arrive while the thread is open animate in; history renders instantly */
  fresh?: boolean;
}) {
  const lp = useLongPress(() => onActions(m));
  const onMention = useContext(MentionCtx);
  const isMedia = m.kind === 'image' || m.kind === 'video';
  const meta = (
    <span className="meta">
      {time(m.t)}
      {m.status === 'saving' ? <span className="spin meta-spin" /> : m.status === 'error' ? <WarningCircle size={12} color="#ff6961" /> : mine ? <Check size={13} weight="bold" /> : null}
    </span>
  );
  return (
    <motion.div
      className={'msg' + (head ? ' group-start' : '') + (tail ? ' tail' : '') + (mine ? '' : ' theirs')}
      initial={fresh ? { opacity: 0, y: 14, scale: 0.96 } : false} animate={{ opacity: 1, y: 0, scale: 1 }} transition={spring}
      style={{ transformOrigin: mine ? 'bottom right' : 'bottom left' }}
    >
      <div className="msg-line">
      {!mine && <span className="msg-av">{tail ? avatar : null}</span>}
      <div
        className={'bubble ' + m.kind + (isMedia ? ' media' : '') + (m.status === 'error' ? ' failed' : '') + (hot ? ' hot' : '')}
        {...lp}
        onClick={() => { if (lp.consumed()) return; if (isMedia && !m.status) onOpen(m); }}
      >
        {name && <div className="bubble-name" translate="no" onClick={(e) => e.stopPropagation()}>{name}</div>}
        {isMedia && <MediaBox m={m} />}
        {m.kind === 'audio' && <AudioBubble m={m} />}
        {m.text && <div className="bubble-text" translate="no">{linkify(m.text, onMention)}{!isMedia && m.kind === 'text' && <span className="meta-spacer" />}</div>}
        {isMedia && !m.text ? <span className="meta on-media">{time(m.t)}{m.status === 'saving' ? <span className="spin meta-spin" /> : m.status === 'error' ? <WarningCircle size={12} /> : mine ? <Check size={13} weight="bold" /> : null}</span> : meta}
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
      </div>
      {m.status === 'error' && (
        <button className="msg-retry" onClick={() => onRetry(m.id)}>
          <ArrowClockwise size={13} /> Não salvo{m.error ? ` · ${m.error}` : ''} · tentar de novo
        </button>
      )}
    </motion.div>
  );
});

/* ───────── fullscreen viewer ───────── */
export function Viewer({ m, onClose, onShare, onDelete }: { m: ChatMsg | null; onClose: () => void; onShare: (m: ChatMsg) => void; onDelete: (m: ChatMsg) => void }) {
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
        {broken ? <div className="media-missing" style={{ color: '#fff' }}><WarningCircle size={28} /><span>Arquivo indisponível</span></div>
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
        <button className="viewer-btn wide" onClick={() => onShare(m)}><ShareNetwork size={18} /> Compartilhar</button>
        <button className="viewer-btn wide danger" onClick={() => onDelete(m)}><Trash size={18} /> Apagar</button>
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
      <button className="comp-btn" aria-label="Descartar áudio" onClick={onCancel}><Trash size={20} color="#ff6961" /></button>
      <Glass float borderRadius="24px" className="rec-body">
        <span className="rec-dot" />
        <span className="mono rec-time">{fmtDur(t)}</span>
        <div className="rec-levels">{levels.map((v, i) => <span key={i} style={{ transform: `scaleY(${0.12 + v * 0.88})` }} />)}</div>
      </Glass>
      <motion.button whileTap={{ scale: 0.9 }} className="comp-btn send" aria-label="Enviar áudio" onClick={onSend}><ArrowUp size={22} weight="bold" /></motion.button>
    </motion.div>
  );
}

/* ───────── composer (shared by both threads) ───────── */
export interface ComposerApi { camera(): void; focus(): void; record(): void; mention(username: string): void }

function Composer({ active, bottom, onHeight, onText, onFiles, onAudio, suggest, api, limitNote }: {
  active: boolean; bottom: string; onHeight: (h: number) => void; onText: (t: string) => void;
  onFiles: (files: File[]) => void; onAudio: (r: { blob: Blob; dur: number; wave: string }) => Promise<void>;
  suggest?: (q: string) => Promise<Profile[]>; api?: React.MutableRefObject<ComposerApi | null>; limitNote: string;
}) {
  const toast = useToast();
  const [text, setText] = useState('');
  const [emoji, setEmoji] = useState(false);
  useBackHandler(emoji, () => setEmoji(false));
  useEffect(() => { if (!active) setEmoji(false); }, [active]);
  const [attach, setAttach] = useState(false);
  const [rec, setRec] = useState<Recorder | null>(null);
  const [sugg, setSugg] = useState<Profile[]>([]);
  const field = useRef<HTMLTextAreaElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const inPhoto = useRef<HTMLInputElement>(null);
  const inVideo = useRef<HTMLInputElement>(null);
  const inGallery = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => {
    const c = box.current;
    if (!c) return;
    const ro = new ResizeObserver(() => onHeight(c.offsetHeight));
    ro.observe(c);
    return () => ro.disconnect();
  }, [onHeight]);
  useLayoutEffect(() => {
    const f = field.current;
    if (!f) return;
    f.style.height = 'auto';
    f.style.height = Math.min(132, f.scrollHeight) + 'px';
  }, [text, rec]);

  // @mention suggestions for the word under the caret
  useEffect(() => {
    if (!suggest) return;
    const m = /(^|\s)@([a-z0-9_.]{1,20})$/i.exec(text.slice(0, field.current?.selectionStart ?? text.length));
    if (!m) { setSugg([]); return; }
    let live = true;
    const t = setTimeout(() => suggest(m[2]).then((r) => { if (live) setSugg(r); }).catch(() => {}), 160);
    return () => { live = false; clearTimeout(t); };
  }, [text, suggest]);
  const pick = (p: Profile) => {
    const caret = field.current?.selectionStart ?? text.length;
    const head = text.slice(0, caret).replace(/@([a-z0-9_.]{0,20})$/i, `@${p.username} `);
    setText(head + text.slice(caret));
    setSugg([]);
    haptic.select();
    requestAnimationFrame(() => { field.current?.focus(); field.current?.setSelectionRange(head.length, head.length); });
  };

  const send = () => {
    if (!text.trim()) return;
    haptic.light();
    onText(text);
    setText('');
    field.current?.focus();
  };
  const startRec = async () => {
    if (rec) return;
    if (!canRecord()) { toast('Gravação de áudio indisponível neste aparelho'); return; }
    try { haptic.medium(); setRec(await startRecording(15 * 60_000, () => toast('Limite de 15 minutos: toque em enviar'))); }
    catch (e) { toast((e as Error).message); }
  };
  const stopRec = useCallback(async (keep: boolean) => {
    const r = rec;
    if (!r) return;
    setRec(null);
    if (!keep) { r.cancel(); haptic.light(); return; }
    const out = await r.stop();
    if (!out) { toast('Áudio curto demais'); return; }
    haptic.success();
    try { await onAudio(out); } catch (e) { toast('Não enviei o áudio: ' + (e as Error).message); }
  }, [rec, toast, onAudio]);
  useBackHandler(!!rec, () => stopRec(false));
  // leaving the tab or the app mid-recording keeps the audio instead of losing it
  useEffect(() => { if (!active && rec) stopRec(true); }, [active, rec, stopRec]);
  useEffect(() => {
    const on = () => { if (document.hidden && rec) stopRec(true); };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [rec, stopRec]);
  if (api) api.current = {
    camera: () => inPhoto.current?.click(), focus: () => field.current?.focus(), record: startRec,
    mention: (u) => { setText((t) => `${t && !/\s$/.test(t) ? t + ' ' : t}@${u} `); requestAnimationFrame(() => field.current?.focus()); },
  };

  const files = (e: React.ChangeEvent<HTMLInputElement>) => { const f = Array.from(e.currentTarget.files ?? []); e.currentTarget.value = ''; if (f.length) onFiles(f); };

  return (
    <>
      <div ref={box} className="composer" style={{ bottom }}>
        <AnimatePresence>
          {sugg.length > 0 && !rec && (
            <motion.div className="mention-pop glass glass-float" initial={{ opacity: 0, y: 8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6 }} transition={spring}>
              {sugg.map((p) => (
                <button key={p.id} className="mention-row" onPointerDown={(e) => e.preventDefault()} onClick={() => pick(p)}>
                  <Avatar p={p} size={30} />
                  <span className="grow" translate="no"><b>{p.nickname}</b> <span className="caption">@{p.username}</span></span>
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
        {emoji && !rec && <div className="quick-emoji">
          {['👍','❤️','😂','🔥','🙏','👏','🙌','👀','🤣','🥲','🤝','🖤'].map(icon =>
            <button key={icon} onPointerDown={e => e.preventDefault()} onClick={() => {
              const f = field.current;
              if (!f || text.length - (f.selectionEnd - f.selectionStart) + icon.length > LIMITS.text) return;
              const pos = f.selectionStart + icon.length;
              setText(text.slice(0, f.selectionStart) + icon + text.slice(f.selectionEnd));
              setEmoji(false);
              requestAnimationFrame(() => { f.focus(); f.setSelectionRange(pos, pos); });
            }}>{icon}</button>)}
        </div>}
        <AnimatePresence mode="popLayout" initial={false}>
          {rec ? (
            <RecordBar key="rec" rec={rec} onCancel={() => stopRec(false)} onSend={() => stopRec(true)} />
          ) : (
            <motion.div key="type" className="comp-row" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
              <div className="comp-field">
                <button aria-label="Emoji" aria-expanded={emoji} onPointerDown={e => e.preventDefault()} onClick={() => setEmoji(!emoji)}><Smiley size={23} /></button>
                <textarea ref={field} rows={1} value={text} maxLength={LIMITS.text} placeholder="Mensagem"
                  onFocus={() => setEmoji(false)} onChange={(e) => { setEmoji(false); setText(e.target.value); }} aria-label="Mensagem" enterKeyHint="enter" />
                <button aria-label="Anexar" onClick={() => { setEmoji(false); haptic.light(); setAttach(true); }}><Paperclip size={21} /></button>
                {!text.trim() && <button aria-label="Tirar foto" onClick={() => { setEmoji(false); inPhoto.current?.click(); }}><Camera size={23} /></button>}
              </div>
              <AnimatePresence mode="popLayout" initial={false}>
                {text.trim() ? (
                  <motion.button key="send" whileTap={{ scale: 0.88 }} className="comp-btn send" aria-label="Enviar"
                    initial={{ scale: 0.4, opacity: 0, rotate: -40 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} exit={{ scale: 0.4, opacity: 0 }} transition={spring}
                    onPointerDown={(e) => e.preventDefault() /* keep the keyboard up */} onClick={() => { setEmoji(false); send(); }}>
                    <PaperPlaneRight size={22} weight="bold" />
                  </motion.button>
                ) : (
                  <motion.button key="mic" whileTap={{ scale: 0.88 }} className="comp-btn voice" aria-label="Gravar áudio"
                    initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }} transition={spring}
                    onClick={() => { setEmoji(false); startRec(); }}>
                    <Microphone size={21} />
                  </motion.button>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <input ref={inPhoto} type="file" accept="image/*" capture="environment" hidden onChange={files} />
      <input ref={inVideo} type="file" accept="video/*" capture="environment" hidden onChange={files} />
      <input ref={inGallery} type="file" accept="image/*,video/*" multiple hidden onChange={files} />

      <Sheet open={attach} onClose={() => setAttach(false)} title="Enviar">
        <div className="attach-grid">
          {[
            { label: 'Câmera', sub: 'tirar foto', Icon: Camera, c: '#0A84FF', run: () => inPhoto.current?.click() },
            { label: 'Vídeo', sub: 'gravar agora', Icon: VideoCamera, c: '#FF375F', run: () => inVideo.current?.click() },
            { label: 'Galeria', sub: 'fotos e vídeos', Icon: ImageSquare, c: '#BF5AF2', run: () => inGallery.current?.click() },
            { label: 'Áudio', sub: 'mensagem de voz', Icon: Microphone, c: '#FF9F0A', run: startRec },
          ].map(({ label, sub, Icon, c, run }, i) => (
            <motion.button key={label} whileTap={{ scale: 0.95 }} className="attach-tile"
              initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.03 * i }}
              onClick={() => { setAttach(false); setTimeout(run, 60); }}>
              <span className="attach-ico" style={{ background: c }}><Icon size={22} color="#fff" /></span>
              <span style={{ fontWeight: 600 }}>{label}</span>
              <span className="caption">{sub}</span>
            </motion.button>
          ))}
        </div>
        <p className="footnote" style={{ textAlign: 'center', marginTop: 14 }}>{limitNote}</p>
      </Sheet>
    </>
  );
}

/* ───────── scroll behaviour shared by both threads ───────── */
function useThread(count: number, canLoadMore: boolean, loadMore: () => void, deps: unknown[]) {
  const list = useRef<HTMLDivElement>(null);
  const nearBottom = useRef(true);
  const prepend = useRef<number | null>(null);
  const last = useRef(0);
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    if (prepend.current !== null) { el.scrollTop = el.scrollHeight - prepend.current; prepend.current = null; }
    else if (count !== last.current) {
      const first = last.current === 0;
      if (first || (count > last.current && nearBottom.current)) el.scrollTo({ top: el.scrollHeight, behavior: first ? 'auto' : 'smooth' });
    }
    last.current = count;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  const onScroll = () => {
    const el = list.current!;
    nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
    if (el.scrollTop < 240 && canLoadMore && prepend.current === null) { prepend.current = el.scrollHeight - el.scrollTop; loadMore(); }
  };
  const pin = () => { nearBottom.current = true; };
  const stick = () => { const el = list.current; if (el && nearBottom.current) el.scrollTop = el.scrollHeight; };
  return { list, onScroll, pin, stick };
}

function rowsOf<T>(items: T[], tOf: (x: T) => number, render: (x: T, tail: boolean, head: boolean) => ReactNode, sameAuthor: (a: T, b: T) => boolean = () => true) {
  const rows: ReactNode[] = [];
  let lastDay = '';
  items.forEach((m, i) => {
    const t = tOf(m), day = todayKey(new Date(t));
    const prev = items[i - 1], next = items[i + 1];
    if (day !== lastDay) { rows.push(<div key={'d' + day} className="day-sep"><span>{dayLabel(day)}</span></div>); lastDay = day; }
    const tail = !next || tOf(next) - t > GROUP_MS || todayKey(new Date(tOf(next))) !== day || !sameAuthor(m, next);
    const head = !prev || t - tOf(prev) > GROUP_MS || todayKey(new Date(tOf(prev))) !== day || !sameAuthor(m, prev);
    rows.push(render(m, tail, head));
  });
  return rows;
}

async function shareMedia(m: ChatMsg, uri: string | null, url: string | null, toast: (t: string) => void) {
  try {
    if (m.kind === 'text') {
      if (isNative) await Share.share({ text: m.text });
      else if (navigator.share) await navigator.share({ text: m.text });
      else { await navigator.clipboard.writeText(m.text ?? ''); toast('Copiado'); }
      return;
    }
    if (isNative && uri) await Share.share({ files: [uri], text: m.text, dialogTitle: 'Compartilhar' });
    else if (isNative && url) await Share.share({ url, dialogTitle: 'Compartilhar' });
    else if (url) { const a = document.createElement('a'); a.href = url; a.download = m.file ?? 'arquivo'; a.click(); }
  } catch (e) {
    const msg = (e as Error)?.message ?? '';
    if (!/cancel|abort/i.test(msg)) toast('Não consegui compartilhar' + (msg ? ': ' + msg : ''));
  }
}
async function copyText(m: ChatMsg, toast: (t: string) => void) {
  try { await navigator.clipboard.writeText(m.text ?? ''); }
  catch { const t = document.createElement('textarea'); t.value = m.text ?? ''; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); }
  haptic.light();
  toast('Texto copiado');
}

function ActionsSheet({ m, onClose, onCopy, onShare, onOpen, onDelete, extra }: {
  m: ChatMsg | null; onClose: () => void; onCopy: (m: ChatMsg) => void; onShare: (m: ChatMsg) => void; onOpen: (m: ChatMsg) => void;
  onDelete?: (m: ChatMsg) => void; extra?: ReactNode;
}) {
  return (
    <Sheet open={!!m} onClose={onClose}>
      {m && (
        <div className="group" style={{ marginTop: 4 }}>
          {extra}
          {m.text && <button className="row" onClick={() => { onCopy(m); onClose(); }}><Copy size={19} /><span className="grow title">Copiar texto</span></button>}
          {!m.status && <button className="row" onClick={() => { onClose(); onShare(m); }}><ShareNetwork size={19} /><span className="grow title">Compartilhar</span></button>}
          {(m.kind === 'image' || m.kind === 'video') && !m.status && <button className="row" onClick={() => { onClose(); onOpen(m); }}><ImageSquare size={19} /><span className="grow title">Abrir</span></button>}
          {onDelete && <button className="row" style={{ color: '#ff6961' }} onClick={() => onDelete(m)}><Trash size={19} /><span className="grow title">Apagar</span></button>}
        </div>
      )}
      {m && <div className="caption" style={{ textAlign: 'center', marginTop: 10 }}>{dayLabel(todayKey(new Date(m.t)))} às {time(m.t)}{m.size ? ` · ${fmtBytes(m.size)}` : ''}</div>}
    </Sheet>
  );
}

const kindName = (m: ChatMsg) => (m.kind === 'text' ? 'mensagem' : m.kind === 'image' ? 'foto' : m.kind === 'video' ? 'vídeo' : 'áudio');
const sendKind = (f: File) => (f.type.startsWith('video/') ? 'video' : f.type.startsWith('image/') ? 'image' : /\.(mp4|mov|mkv|webm|3gp)$/i.test(f.name) ? 'video' : 'image');

/* ───────── private thread (device only) ───────── */
function LocalThread({ active, bottom, api }: { active: boolean; bottom: string; api: React.MutableRefObject<ComposerApi | null> }) {
  const opened = useRef(Date.now());
  const ready = useChat((s) => s.ready);
  const msgs = useChat((s) => s.msgs);
  const progress = useChat((s) => s.progress);
  const saveError = useChat((s) => s.error);
  const toast = useToast();
  const confirm = useConfirm();
  const kb = useKeyboard();
  const [limit, setLimit] = useState(PAGE);
  const [actions, setActions] = useState<ChatMsg | null>(null);
  const [viewing, setViewing] = useState<ChatMsg | null>(null);
  const [compH, setCompH] = useState(56);
  useEffect(() => { loadChat(); }, []);
  useEffect(() => { if (saveError) toast(saveError); }, [saveError, toast]);
  const shown = useMemo(() => msgs.slice(-limit), [msgs, limit]);
  const th = useThread(msgs.length, limit < msgs.length, () => setLimit((l) => l + PAGE), [msgs, shown]);
  useLayoutEffect(th.stick, [kb.open, compH]);

  const share = async (m: ChatMsg) => shareMedia(m, m.file ? await mediaShareUri(m.file) : null, m.file ? await mediaUrl(m.file).catch(() => null) : null, toast);
  const del = async (m: ChatMsg) => {
    if (!(await confirm({ title: `Apagar ${kindName(m)}?`, message: 'Some deste aparelho para sempre.', confirm: 'Apagar', destructive: true }))) return;
    setViewing(null); setActions(null);
    await removeMsg(m.id);
    haptic.light();
  };
  const files = async (fs: File[]) => {
    for (const f of fs) {
      try { th.pin(); await sendMedia(sendKind(f), f); } catch (e) { toast(`Não enviei ${f.name || 'o arquivo'}: ${(e as Error).message}`); }
    }
  };

  return (
    <>
      <div ref={th.list} className="chat-list" onScroll={th.onScroll} style={{ paddingBottom: `calc(${bottom} + ${compH + 14}px)` }}>
        {limit < msgs.length && <div className="caption" style={{ textAlign: 'center', padding: 10 }}>carregando anteriores…</div>}
        {ready && msgs.length === 0 && (
          <div className="chat-empty">
            <img src={logo} alt="" />
            <div className="serif" style={{ fontSize: 22, fontWeight: 600 }}>Seu canto.</div>
            <p className="footnote">Fotos, vídeos, áudios e ideias. Tudo fica guardado só neste aparelho, sem conta e sem nuvem.</p>
            <div className="chat-empty-actions">
              <button className="pill" onClick={() => api.current?.camera()}><Camera size={16} /> Foto</button>
              <button className="pill" onClick={() => api.current?.record()}><Microphone size={16} /> Áudio</button>
              <button className="pill" onClick={() => api.current?.focus()}>Escrever</button>
            </div>
          </div>
        )}
        {rowsOf(shown, (m) => m.t, (m, tail, head) => <Bubble key={m.id} m={m} head={head} tail={tail} fresh={m.t > opened.current} progress={progress[m.id]} onActions={setActions} onOpen={setViewing} />)}
      </div>
      <Composer active={active} bottom={bottom} onHeight={setCompH} api={api}
        limitNote={`Fotos até ${LIMITS.image / 1e6} MB · vídeos até ${LIMITS.video / 1e6} MB`}
        onText={(t) => { th.pin(); sendText(t); }} onFiles={files}
        onAudio={async (r) => { th.pin(); await sendMedia('audio', r.blob, { dur: r.dur, wave: r.wave }); }} />
      <ActionsSheet m={actions} onClose={() => setActions(null)} onCopy={(m) => copyText(m, toast)} onShare={share} onOpen={setViewing} onDelete={del} />
      <Viewer m={viewing} onClose={() => setViewing(null)} onShare={share} onDelete={del} />
    </>
  );
}

/* ───────── public thread (everyone who installed the app) ───────── */
const toView = (m: PubMsg): ChatMsg => ({
  id: m.id, t: Date.parse(m.created_at), kind: m.kind, text: m.body ?? undefined, file: m.media_path ?? undefined, thumb: m.thumb_path ?? undefined,
  mime: m.mime ?? undefined, size: m.size ?? undefined, dur: m.dur ?? undefined, w: m.w ?? undefined, h: m.h ?? undefined, wave: m.wave ?? undefined,
  status: m.status === 'sending' ? 'saving' : m.status, error: m.error, preview: m.preview,
});
const resolvePublic = async (name: string) => publicUrl(name);

function PublicThread({ active, bottom, api, openProfile }: { active: boolean; bottom: string; api: React.MutableRefObject<ComposerApi | null>; openProfile: (id: string) => void }) {
  const opened = useRef(Date.now());
  const me = useSocial((s) => s.me);
  const meLoaded = useSocial((s) => s.meLoaded);
  const uid = useSocial((s) => s.uid);
  const msgs = useSocial((s) => s.msgs);
  const profiles = useSocial((s) => s.profiles);
  const live = useSocial((s) => s.live);
  const more = useSocial((s) => s.more);
  const toast = useToast();
  const confirm = useConfirm();
  const kb = useKeyboard();
  const [actions, setActions] = useState<ChatMsg | null>(null);
  const [viewing, setViewing] = useState<ChatMsg | null>(null);
  const [compH, setCompH] = useState(56);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let dead = false;
    loadMe().then((p) => { if (p && !dead) return connectChat(); }).catch((e) => { if (!dead) setErr((e as Error).message); });
    return () => { dead = true; };
  }, [me?.id]);
  useEffect(() => { if (active) markMentionsSeen(); }, [active, msgs.length]);

  const byId = useMemo(() => new Map(msgs.map((m) => [m.id, m])), [msgs]);
  const views = useMemo(() => msgs.map(toView), [msgs]);
  const viewById = useMemo(() => new Map(views.map((v) => [v.id, v])), [views]);
  const th = useThread(views.length, more && live === 'live', () => { loadOlder().catch(() => {}); }, [views]);
  useLayoutEffect(th.stick, [kb.open, compH]);

  const onMention = useCallback((u: string) => {
    const p = Object.values(profiles).find((x) => x.username === u);
    if (p) openProfile(p.id); else searchUsers(u).then((r) => { const hit = r.find((x) => x.username === u); if (hit) openProfile(hit.id); else toast(`@${u} não existe`); });
  }, [profiles, openProfile, toast]);

  if (!meLoaded && !me) {
    return <div className="chat-empty" style={{ marginTop: '40vh' }}>{err ? <><p className="footnote">Chat público fora do ar: {err}</p><button className="pill" onClick={() => { setErr(null); loadMe().catch((e) => setErr((e as Error).message)); }}><ArrowClockwise size={15} /> Tentar de novo</button></> : <span className="spin" style={{ width: 22, height: 22, borderRadius: 99, border: '2.5px solid rgba(255,255,255,.2)', borderTopColor: '#fff' }} />}</div>;
  }
  if (!me) {
    return (
      <div className="chat-empty join">
        <div className="join-orbit"><img src={logo} alt="" /></div>
        <div className="serif" style={{ fontSize: 24, fontWeight: 600 }}>Entre na conversa.</div>
        <p className="footnote">O chat público junta todo mundo que tem o Misanthropy. Crie um perfil com nome e foto para falar, marcar e ser marcado.</p>
        <button className="cta" style={{ flex: 'none', marginTop: 10 }} onClick={() => window.dispatchEvent(new CustomEvent('app:go', { detail: 'perfil' }))}>Criar meu perfil</button>
      </div>
    );
  }

  const share = async (m: ChatMsg) => shareMedia(m, null, m.file ? publicUrl(m.file) : null, toast);
  const del = async (m: ChatMsg) => {
    const pm = byId.get(m.id);
    if (!pm || !(await confirm({ title: `Apagar ${kindName(m)}?`, message: 'Some para todo mundo.', confirm: 'Apagar', destructive: true }))) return;
    setViewing(null); setActions(null);
    try { await deletePublic(pm); haptic.light(); } catch (e) { toast('Não apaguei: ' + (e as Error).message); }
  };
  const files = async (fs: File[]) => {
    for (const f of fs) {
      try { th.pin(); await sendPublicMedia(sendKind(f), f); } catch (e) { toast(`Não enviei: ${(e as Error).message}`); }
    }
  };
  const actor = actions ? byId.get(actions.id) : null;

  return (
    <MediaCtx.Provider value={resolvePublic}>
      <MentionCtx.Provider value={onMention}>
        <div ref={th.list} className="chat-list" onScroll={th.onScroll} style={{ paddingBottom: `calc(${bottom} + ${compH + 14}px)` }}>
          {more && live === 'live' && msgs.length >= 50 && <div className="caption" style={{ textAlign: 'center', padding: 10 }}>carregando anteriores…</div>}
          {live !== 'live' && <div className={'live-pill ' + live}>{live === 'offline' ? 'sem conexão · mostrando o que já estava salvo' : 'conectando…'}</div>}
          {msgs.length === 0 && live === 'live' && (
            <div className="chat-empty"><p className="footnote">Ninguém falou nada ainda. Seja o primeiro.</p></div>
          )}
          {rowsOf(msgs, (m) => Date.parse(m.created_at), (m, tail, head) => {
            const mine = m.user_id === uid;
            const p = profiles[m.user_id];
            const v = viewById.get(m.id)!;
            return (
              <Bubble key={m.id} m={v} head={head} tail={tail} mine={mine} fresh={v.t > opened.current} hot={!!uid && !mine && m.mentions?.includes(uid)}
                onActions={setActions} onOpen={setViewing} onRetry={(id) => retryPublic(id)}
                name={!mine && head ? <button className="msg-name" style={{ color: p ? userColor(p.id) : 'var(--label2)' }} onClick={() => openProfile(m.user_id)}>{p?.nickname ?? '…'}</button> : undefined}
                avatar={<button onClick={() => openProfile(m.user_id)} aria-label={`Perfil de ${p?.nickname ?? ''}`}><Avatar p={p} size={30} /></button>} />
            );
          }, (a, b) => a.user_id === b.user_id)}
        </div>
        <Composer active={active} bottom={bottom} onHeight={setCompH} api={api} suggest={searchUsers}
          limitNote="Fotos, vídeos e áudios até 50 MB · todo mundo no chat público vê"
          onText={(t) => { th.pin(); sendPublicText(t); }} onFiles={files}
          onAudio={async (r) => { th.pin(); await sendPublicMedia('audio', r.blob, { dur: r.dur, wave: r.wave }); }} />
        <ActionsSheet m={actions} onClose={() => setActions(null)} onCopy={(m) => copyText(m, toast)} onShare={share} onOpen={setViewing}
          onDelete={actor && actor.user_id === uid ? del : undefined}
          extra={actor && actor.user_id !== uid ? <button className="row" onClick={() => { setActions(null); openProfile(actor.user_id); }}><Avatar p={profiles[actor.user_id]} size={24} /><span className="grow title">Ver perfil de {profiles[actor.user_id]?.nickname ?? '…'}</span></button> : undefined} />
        <Viewer m={viewing} onClose={() => setViewing(null)} onShare={share} onDelete={(m) => (byId.get(m.id)?.user_id === uid ? del(m) : toast('Só quem enviou pode apagar'))} />
      </MentionCtx.Provider>
    </MediaCtx.Provider>
  );
}

/* ───────── screen ───────── */
type Mode = 'pub' | 'me';
export function Chat({ active }: { active: boolean }) {
  const kb = useKeyboard();
  const [mode, setMode] = useState<Mode>(() => (localStorage.getItem('misanthropy.chat.mode') === 'me' ? 'me' : 'pub'));
  const [info, setInfo] = useState(false);
  const [profileId, setProfileId] = useState<string | null>(null);
  const live = useSocial((s) => s.live);
  const me = useSocial((s) => s.me);
  const [menu, setMenu] = useState(false);
  const confirm = useConfirm();
  const toast = useToast();
  const api = useRef<ComposerApi | null>(null);
  const choose = (m: Mode) => { setMode(m); localStorage.setItem('misanthropy.chat.mode', m); };
  useFab('chat', () => api.current?.camera());
  const bottom = kb.open ? `${kb.inset + 8}px` : 'calc(var(--sab) + var(--chat-gap, 80px))';

  return (
    <div className="chat-screen">
      <header className="chat-head tg">
        <button className="head-circle lg" aria-label="Ir para as últimas mensagens"
          onClick={() => document.querySelector('.chat-pane .chat-list')?.scrollTo({ top: 1e9, behavior: 'smooth' })}>
          <img src={logo} alt="" />
        </button>
        <div className="head-center">
          <button className={'head-capsule lg' + (menu ? ' open' : '')} aria-haspopup="menu" aria-expanded={menu} onClick={() => { haptic.select(); setMenu((v) => !v); }}>
            <span className="head-title">{mode === 'pub' ? '6' : 'Só eu'}{mode !== 'pub' && <CaretDown size={14} className="head-chev" />}</span>
            <span className="chat-sub">{mode === 'pub'
              ? <><i className={'live-dot ' + live} />{live === 'live' ? 'online' : live === 'offline' ? 'offline' : 'conectando…'}</>
              : 'salvo neste aparelho'}</span>
          </button>
          <AnimatePresence>
            {menu && (
              <motion.div role="menu" className="head-menu lg" initial={{ opacity: 0, y: -8, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.96 }} transition={spring}>
                {([['pub', <Users size={17} />, 'Chat público', 'todo mundo do app'], ['me', <Lock size={16} />, 'Só eu', 'privado, no aparelho']] as const).map(([id, icon, t, sub]) => (
                  <button key={id} role="menuitemradio" aria-checked={mode === id} className={'head-opt' + (mode === id ? ' on' : '')} onClick={() => { haptic.select(); choose(id); setMenu(false); }}>
                    <span className="head-opt-ico">{icon}</span><span className="grow"><b>{t}</b><small>{sub}</small></span>{mode === id && <Check size={16} />}
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        {mode === 'pub'
          ? <button className="head-circle lg" aria-label="Meu perfil" onClick={() => window.dispatchEvent(new CustomEvent('app:go', { detail: 'perfil' }))}><Avatar p={me} size={44} /></button>
          : <button className="head-circle lg" aria-label="Armazenamento do chat" onClick={() => setInfo(true)}><HardDrive size={19} /></button>}
      </header>
      {menu && <div className="head-scrim" onClick={() => setMenu(false)} />}

      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div key={mode} className="chat-pane" initial={{ opacity: 0, x: mode === 'me' ? 24 : -24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: mode === 'me' ? -24 : 24 }} transition={{ duration: 0.22, ease: [0.25, 0.8, 0.25, 1] }}>
          {mode === 'pub'
            ? <PublicThread active={active} bottom={bottom} api={api} openProfile={setProfileId} />
            : <LocalThread active={active} bottom={bottom} api={api} />}
        </motion.div>
      </AnimatePresence>

      <ChatInfo open={info} onClose={() => setInfo(false)} onClear={async () => {
        if (await confirm({ title: 'Apagar todo o chat?', message: 'Mensagens, fotos, vídeos e áudios somem deste aparelho.', confirm: 'Apagar tudo', destructive: true })) {
          await clearChat(); setInfo(false); toast('Chat apagado');
        }
      }} />
      <ProfileSheet userId={profileId} onClose={() => setProfileId(null)}
        onMention={(u) => { setProfileId(null); if (mode !== 'pub') choose('pub'); setTimeout(() => api.current?.mention(u), 260); }} />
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
      <button className="pill big wide danger" onClick={onClear}><Trash size={18} /> Apagar todo o chat</button>
    </Sheet>
  );
}
