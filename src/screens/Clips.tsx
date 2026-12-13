import { AnimatePresence, motion } from 'motion/react';
import { Bookmark, ClipboardPaste, ExternalLink, Link2, Loader2, MessageCircle, Play, Plus, RefreshCw, Send, Trash2, Volume2, VolumeX } from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { useFab } from '../components/Screen';
import { Sheet, spring, useConfirm, useToast } from '../glass/ui';
import {
  addComment, checkComment, commentCount, deleteClip, embedUrl, inspectLink, isSaved, loadComments, loadTopic, markSeen, markUsed,
  PLATFORM_NAME, postClip, redditMedia, removeComment, toggleSaved, TOPICS, useCountsVersion, useSaved, wantCounts,
  type Clip, type Comment, type TopicId,
} from '../lib/clips';
import { haptic, isNative, openUrl } from '../lib/native';
import { getSocial, loadMe, sendPublicText, useSocial } from '../lib/social';

const ago = (iso: string) => {
  const s = Math.max(1, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return 'agora';
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  return `${Math.floor(s / 86400)} d`;
};
/** hq720 has no letterbox bars but a few old videos lack it: fall back once */
const thumbFallback = (e: React.SyntheticEvent<HTMLImageElement>) => { const i = e.currentTarget; if (i.src.includes('/hq720.')) i.src = i.src.replace('/hq720.', '/hqdefault.'); };
const fmtN = (n?: number) => (n === undefined ? '' : n >= 1000 ? (n / 1000).toFixed(1).replace('.0', '') + ' mil' : String(n));

/* Sound is app-wide, like TikTok. In the Android app media may start with sound; on the web it starts muted. */
let soundOn = isNative;

export function Clips({ active }: { active: boolean }) {
  const [topic, setTopic] = useState<TopicId>('foryou');
  const [items, setItems] = useState<Clip[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [index, setIndex] = useState(0);
  const [muted, setMuted] = useState(!soundOn);
  const [comments, setComments] = useState<Clip | null>(null);
  const [submit, setSubmit] = useState(false);
  const [visible, setVisible] = useState(!document.hidden);
  const pager = useRef<HTMLDivElement>(null);
  const saved = useSaved();
  const toast = useToast();
  const confirm = useConfirm();
  const uid = useSocial((s) => s.uid);
  useCountsVersion();

  useFab('clips', () => setSubmit(true));
  useEffect(() => { loadMe().catch(() => {}); }, []);
  useEffect(() => {
    const on = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);

  // each load gets a number: a late answer for a topic you already left is dropped
  const gen = useRef(0);
  const load = useCallback((t: TopicId, force = false) => {
    const g = ++gen.current;
    if (!force) { setItems([]); setIndex(0); pager.current?.scrollTo({ top: 0 }); }
    setStatus((s) => (force ? s : 'loading'));
    const more = (list: Clip[]) => { if (g === gen.current) setItems(list); };
    loadTopic(t, force, more).then((list) => {
      if (g !== gen.current) return;
      setItems(list); setStatus('ready'); setError('');
    }).catch((e: Error) => { if (g === gen.current) { setError(e.message); setStatus('error'); } });
  }, []);
  // the feed loads only once the tab is opened (nothing on app start)
  const started = useRef(false);
  useEffect(() => { if (active && !started.current) { started.current = true; markUsed(); load('foryou'); } }, [active, load]);
  useEffect(() => { if (topic === 'salvos') setItems(saved); }, [saved, topic]);

  const pick = (t: TopicId) => { if (t === topic) { pager.current?.scrollTo({ top: 0, behavior: 'smooth' }); return; } haptic.select(); setTopic(t); load(t); };

  // active slide = the one snapped into view
  const raf = useRef(0);
  const onScroll = () => {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const el = pager.current;
      if (!el) return;
      const i = Math.round(el.scrollTop / Math.max(1, el.clientHeight));
      setIndex((p) => (p === i ? p : i));
    });
  };
  const cur = items[index];
  useEffect(() => { if (cur && active) markSeen(cur.key); }, [cur, active]);
  // counters for the slides around the viewer: one small RPC per window
  useEffect(() => { if (items.length && active) wantCounts(items.slice(Math.max(0, index - 2), index + 8).map((c) => c.key)); }, [index, items, active]);
  // warm the next posters so a swipe never shows an empty frame
  useEffect(() => {
    for (const c of items.slice(index + 1, index + 4)) if (c.thumb) { const im = new Image(); im.decoding = 'async'; im.src = c.thumb; }
  }, [index, items]);

  const toggleSound = () => { soundOn = !soundOn; setMuted(!soundOn); haptic.light(); };
  const shareToChat = (c: Clip) => {
    const s = getSocial();
    if (!s.me) { toast('Crie seu perfil na aba Chat para mandar vídeos lá'); return; }
    sendPublicText(`${c.title}\n${c.url}`);
    haptic.success(); toast('Enviado no Chat público');
  };
  const removeOwn = async (c: Clip) => {
    if (!(await confirm({ title: 'Remover da Comunidade?', message: 'Os comentários continuam guardados, mas o vídeo some do feed.', confirm: 'Remover', destructive: true }))) return;
    try { await deleteClip(c); setItems((l) => l.filter((x) => x.key !== c.key)); toast('Removido'); } catch (e) { toast((e as Error).message); }
  };

  return (
    <div className={'clips' + (comments ? ' cm-open' : '')}>
      <div className="clips-top">
        <div className="clips-topics" role="tablist" aria-label="Temas">
          {TOPICS.map((t) => (
            <button key={t.id} role="tab" aria-selected={topic === t.id} className={'clips-topic' + (topic === t.id ? ' on' : '')} onClick={() => pick(t.id)}>
              {t.label}{t.id === 'salvos' && saved.length ? <span className="clips-topic-n">{saved.length}</span> : null}
            </button>
          ))}
        </div>
      </div>

      <div ref={pager} className="clips-pager" onScroll={onScroll}>
        {items.map((c, i) => (
          <section key={c.key} className={'clip-slide' + (i === index ? ' cur' : '')} aria-label={c.title}>
            {Math.abs(i - index) <= 2 && (
              // opening comments or the post sheet never touches `play`: the player stays mounted and keeps its place
              <Slide c={c} on={i === index} play={active && visible && i === index} muted={muted}
                onSound={toggleSound} onComments={() => setComments(c)} onChat={() => shareToChat(c)}
                onDelete={c.by && c.by === uid ? () => removeOwn(c) : undefined} />
            )}
          </section>
        ))}
        {status === 'ready' && !items.length && (
          <section className="clip-slide clip-empty">
            {topic === 'salvos' ? <><Bookmark size={34} /><b>Nada salvo ainda</b><span>Toque duas vezes num vídeo ou no marcador para guardar aqui. Fica só no seu celular.</span></>
              : <><Link2 size={34} /><b>Nenhum vídeo aqui ainda</b><span>Toque em + e cole um link do YouTube, TikTok, Instagram ou Reddit para começar a Comunidade.</span></>}
          </section>
        )}
        {status === 'loading' && !items.length && <section className="clip-slide clip-empty"><Loader2 className="spin" size={28} /><span>Montando seu feed…</span></section>}
        {status === 'error' && !items.length && (
          <section className="clip-slide clip-empty">
            <b>Não deu para carregar</b><span>{error}</span>
            <button className="clip-retry" onClick={() => load(topic)}><RefreshCw size={16} /> Tentar de novo</button>
          </section>
        )}
        {status === 'ready' && items.length > 0 && topic !== 'salvos' && (
          <section className="clip-slide clip-empty">
            <b>Você chegou ao fim</b><span>Busque vídeos novos ou troque de tema.</span>
            <button className="clip-retry" onClick={() => load(topic, true)}><RefreshCw size={16} /> Buscar mais</button>
          </section>
        )}
      </div>

      <CommentsSheet clip={comments} onClose={() => setComments(null)} />
      <SubmitSheet open={submit} onClose={() => setSubmit(false)} onPosted={(c) => {
        setSubmit(false);
        setTopic('comunidade');
        loadTopic('comunidade', true).then((l) => { setItems([c, ...l.filter((x) => x.key !== c.key)]); setStatus('ready'); setIndex(0); pager.current?.scrollTo({ top: 0 }); }).catch(() => {});
      }} />
    </div>
  );
}

/* ───────── one slide ───────── */
const Slide = memo(function Slide({ c, on, play, muted, onSound, onComments, onChat, onDelete }: {
  c: Clip; on: boolean; play: boolean; muted: boolean; onSound: () => void; onComments: () => void; onChat: () => void; onDelete?: () => void;
}) {
  const [savedNow, setSavedNow] = useState(() => isSaved(c.key));
  const [burst, setBurst] = useState(0);
  const n = commentCount(c.key);
  const save = () => { const s = toggleSaved(c); setSavedNow(s); haptic.light(); if (s) setBurst((b) => b + 1); };
  // shape of the video: Shorts/TikTok/Reels fill the screen, wide videos sit centred over the blurred poster
  const ar = c.ar ?? 9 / 16;
  const wide = ar > 0.9;
  const lastTap = useRef(0);
  const player = useRef<PlayerApi>(null);
  const tapTimer = useRef(0);
  const onTap = () => {
    const now = Date.now();
    if (now - lastTap.current < 280) {
      clearTimeout(tapTimer.current);
      lastTap.current = 0;
      if (!isSaved(c.key)) save(); else { setBurst((b) => b + 1); haptic.light(); }
      return;
    }
    lastTap.current = now;
    tapTimer.current = window.setTimeout(() => {
      if (muted) onSound(); else player.current?.toggle();
    }, 260);
  };

  return (
    <div className={'clip' + (wide ? ' wide' : '')} style={{ '--ar': ar } as React.CSSProperties}>
      <div className="clip-stage">
        {c.thumb && <img className="clip-bg" src={c.thumb} alt="" aria-hidden decoding="async" onError={thumbFallback} />}
        {c.thumb ? <img className="clip-poster" src={c.thumb} alt="" decoding="async" draggable={false} onError={thumbFallback} /> : <div className="clip-poster ph">{PLATFORM_NAME[c.platform]}</div>}
        {on && <Player ref={player} c={c} play={play} muted={muted} />}
        <div className="clip-tap" onClick={onTap} />
      </div>
      <AnimatePresence>
        {burst > 0 && (
          <motion.span key={burst} className="clip-burst" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: [0.4, 1.15, 1], opacity: [0, 1, 0] }}
            transition={{ duration: 0.75, times: [0, 0.35, 1] }}>
            <Bookmark size={86} fill="#fff" strokeWidth={0} />
          </motion.span>
        )}
      </AnimatePresence>

      <div className="clip-shade" />
      <div className="clip-info">
        <div className="clip-src">
          <span className={'clip-badge ' + c.platform}>{PLATFORM_NAME[c.platform]}</span>
          {c.author && <span className="clip-author" translate="no">{c.author}</span>}
          {c.by && <span className="clip-by">· da comunidade</span>}
        </div>
        <p className="clip-title" translate="no">{c.title}</p>
        {c.meta && <span className="clip-meta">{c.meta}</span>}
      </div>

      <div className="clip-rail">
        <RailBtn label="Comentários" onClick={onComments}><MessageCircle size={25} /><small>{fmtN(n) || 'Comentar'}</small></RailBtn>
        <RailBtn label={savedNow ? 'Remover dos salvos' : 'Salvar'} onClick={save} on={savedNow}><Bookmark size={25} fill={savedNow ? '#fff' : 'none'} /><small>{savedNow ? 'Salvo' : 'Salvar'}</small></RailBtn>
        <RailBtn label="Mandar no Chat" onClick={onChat}><Send size={24} /><small>Chat</small></RailBtn>
        <RailBtn label={`Abrir no ${PLATFORM_NAME[c.platform]}`} onClick={() => openUrl(c.url)}><ExternalLink size={24} /><small>Abrir</small></RailBtn>
        {onDelete && <RailBtn label="Remover meu vídeo" onClick={onDelete}><Trash2 size={22} /><small>Remover</small></RailBtn>}
        <RailBtn label={muted ? 'Ativar som' : 'Silenciar'} onClick={onSound}>{muted ? <VolumeX size={24} /> : <Volume2 size={24} />}</RailBtn>
      </div>
    </div>
  );
});

function RailBtn({ label, onClick, children, on }: { label: string; onClick: () => void; children: React.ReactNode; on?: boolean }) {
  return (
    <motion.button whileTap={{ scale: 0.86 }} transition={spring} aria-label={label} className={'clip-rail-btn' + (on ? ' on' : '')}
      onClick={(e) => { e.stopPropagation(); onClick(); }}>
      {children}
    </motion.button>
  );
}

/* ───────── player: platform iframe driven by postMessage, our own chrome on top ───────── */
interface PlayerApi { toggle: () => void }
const Player = memo(function Player({ c, play, muted, ref }: { c: Clip; play: boolean; muted: boolean; ref: React.Ref<PlayerApi> }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [mounted, setMounted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  /** 0 = fine; YouTube codes 101/150/153 = embedding blocked by the author; anything else = playback error */
  const [failed, setFailed] = useState<number | false>(false);
  const [prog, setProg] = useState({ t: 0, d: 0 });
  const seeking = useRef(false);
  // the src is fixed at mount: mute/unmute go through the API so the video never reloads
  const src = useMemo(() => embedUrl(c, muted), [c]); // eslint-disable-line react-hooks/exhaustive-deps

  // a short dwell before mounting: flicking through the feed never spins up a player
  useEffect(() => {
    if (!play) { setMounted(false); setPlaying(false); setPaused(false); setFailed(false); return; }
    const t = setTimeout(() => setMounted(true), 160);
    return () => clearTimeout(t);
  }, [play]);

  const video = useRef<HTMLVideoElement>(null);
  const send = useCallback((cmd: 'play' | 'pause' | 'mute' | 'unMute' | 'seek', arg?: number) => {
    if (c.platform === 'rd') {
      const v = video.current;
      if (!v) return;
      if (cmd === 'play') v.play().catch(() => {});
      else if (cmd === 'pause') v.pause();
      else if (cmd === 'seek') v.currentTime = arg ?? 0;
      else v.muted = cmd === 'mute';
      return;
    }
    const w = frame.current?.contentWindow;
    if (!w) return;
    if (c.platform === 'yt') {
      const func = cmd === 'play' ? 'playVideo' : cmd === 'pause' ? 'pauseVideo' : cmd === 'seek' ? 'seekTo' : cmd;
      w.postMessage(JSON.stringify({ event: 'command', func, args: cmd === 'seek' ? [arg, true] : [] }), '*');
    } else if (c.platform === 'tt') {
      w.postMessage({ type: cmd === 'seek' ? 'seekTo' : cmd, value: arg, 'x-tiktok-player': true }, '*');
    }
  }, [c.platform]);

  // Reddit: our own <video>. HLS carries the sound; the MP4 fallback is silent but plays anywhere.
  useEffect(() => {
    if (!mounted || c.platform !== 'rd') return;
    let dead = false;
    let hls: { destroy: () => void } | null = null;
    (async () => {
      const m = c.hls || c.mp4 ? c : await redditMedia(c.vid);
      const v = video.current;
      if (dead || !v) return;
      if (!m?.hls && !m?.mp4) { setFailed(1); return; }
      const start = () => v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
      if (m.hls && v.canPlayType('application/vnd.apple.mpegurl')) v.src = m.hls;
      else if (m.hls) {
        try {
          const { default: Hls } = await import('hls.js/light');
          if (dead) return;
          if (Hls.isSupported()) {
            const h = new Hls({ maxBufferLength: 12, capLevelToPlayerSize: true });
            hls = h;
            h.on(Hls.Events.ERROR, (_: unknown, d: { fatal?: boolean }) => { if (d.fatal) { h.destroy(); hls = null; if (m.mp4) { v.src = m.mp4; start(); } else setFailed(1); } });
            h.loadSource(m.hls); h.attachMedia(v);
          } else if (m.mp4) v.src = m.mp4;
        } catch { if (m.mp4) v.src = m.mp4; }
      } else if (m.mp4) v.src = m.mp4;
      start();
    })();
    return () => { dead = true; hls?.destroy(); };
  }, [mounted, c]);
  const onVideoError = () => {
    const v = video.current;
    if (v && c.mp4 && !v.src.startsWith(c.mp4)) { v.src = c.mp4; v.play().catch(() => {}); } else setFailed(1);
  };

  useEffect(() => {
    if (!mounted) return;
    if (c.platform === 'rd') return;
    const onMsg = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      let d = e.data;
      if (typeof d === 'string') { try { d = JSON.parse(d); } catch { return; } }
      if (!d || typeof d !== 'object') return;
      if (c.platform === 'yt') {
        if (d.event === 'onError') setFailed(typeof d.info === 'number' ? d.info : 1);
        const info = d.info;
        if (d.event === 'onStateChange' && typeof info === 'number') { if (info === 1) { setPlaying(true); setPaused(false); } if (info === 2) setPaused(true); }
        if (info && typeof info === 'object') {
          if (info.playerState === 1) { setPlaying(true); setPaused(false); }
          if (info.playerState === 2) setPaused(true);
          if (typeof info.currentTime === 'number' && !seeking.current) setProg((p) => ({ t: info.currentTime, d: info.duration || p.d }));
          else if (typeof info.duration === 'number') setProg((p) => ({ ...p, d: info.duration }));
        }
      } else if (c.platform === 'tt' && d['x-tiktok-player']) {
        if (d.type === 'onStateChange') { if (d.value === 1) { setPlaying(true); setPaused(false); } if (d.value === 2) setPaused(true); }
        if (d.type === 'onCurrentTime' && d.value && !seeking.current) setProg({ t: d.value.currentTime, d: d.value.duration });
        if (d.type === 'onError') setFailed(1);
      }
    };
    window.addEventListener('message', onMsg);
    // no word from the player API after a while: show the platform's own player instead of a spinner forever
    const t = c.platform === 'ig' ? 0 : window.setTimeout(() => setPlaying(true), 6000);
    return () => { window.removeEventListener('message', onMsg); clearTimeout(t); };
  }, [mounted, c.platform]);

  const onLoad = () => {
    if (c.platform === 'yt') frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*');
    if (c.platform === 'ig') setPlaying(true);
  };
  useEffect(() => { if (playing || c.platform === 'rd') send(muted ? 'mute' : 'unMute'); }, [muted, playing, send, c.platform]);

  const toggle = () => { if (c.platform === 'ig') return; haptic.light(); if (paused) { send('play'); setPaused(false); } else { send('pause'); setPaused(true); } };
  if (ref && typeof ref === 'object') (ref as React.MutableRefObject<PlayerApi | null>).current = { toggle };

  const bar = useRef<HTMLDivElement>(null);
  const seekAt = (x: number, commit: boolean) => {
    const r = bar.current?.getBoundingClientRect();
    if (!r || !prog.d) return;
    const t = Math.min(1, Math.max(0, (x - r.left) / r.width)) * prog.d;
    setProg((p) => ({ ...p, t }));
    if (commit) { send('seek', t); seeking.current = false; }
  };

  return (
    <>
      {mounted && !failed && c.platform === 'rd' && (
        <video ref={video} className={'clip-video' + (playing ? ' on' : '') + ((c.ar ?? 1) < 0.7 ? ' fill' : '')} playsInline loop muted={muted} preload="auto"
          poster={c.thumb} onPlaying={() => { setPlaying(true); setPaused(false); }} onPause={() => setPaused(true)} onError={onVideoError}
          onTimeUpdate={(e) => { const v = e.currentTarget; if (!seeking.current && v.duration) setProg({ t: v.currentTime, d: v.duration }); }} />
      )}
      {mounted && !failed && c.platform !== 'rd' && (
        <iframe ref={frame} className={'clip-frame ' + c.platform + (playing ? ' on' : '')} src={src} onLoad={onLoad} title={c.title}
          allow="autoplay; encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" loading="eager" />
      )}
      {mounted && !playing && !failed && <span className="clip-loading"><Loader2 className="spin" size={26} /></span>}
      <AnimatePresence>
        {paused && !failed && (
          <motion.span className="clip-paused" initial={{ opacity: 0, scale: 1.4 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} transition={spring}>
            <Play size={34} fill="#fff" strokeWidth={0} style={{ marginLeft: 4 }} />
          </motion.span>
        )}
      </AnimatePresence>
      {failed && (
        <div className="clip-fail">
          <b>{failed === 101 || failed === 150 || failed === 153 ? `Este vídeo só toca no ${PLATFORM_NAME[c.platform]}` : 'Não deu para tocar aqui'}</b>
          <span>{failed === 101 || failed === 150 || failed === 153 ? 'O autor bloqueou a reprodução fora do app dele.' : 'Abra direto no app oficial para assistir.'}</span>
          <button onClick={() => openUrl(c.url)}><ExternalLink size={16} /> Abrir no {PLATFORM_NAME[c.platform]}</button>
        </div>
      )}
      {prog.d > 0 && (
        <div ref={bar} className="clip-progress"
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); seeking.current = true; seekAt(e.clientX, false); }}
          onPointerMove={(e) => { if (seeking.current) seekAt(e.clientX, false); }}
          onPointerUp={(e) => seekAt(e.clientX, true)}
          onPointerCancel={() => { seeking.current = false; }}>
          <span style={{ transform: `scaleX(${Math.min(1, prog.t / prog.d)})` }} />
        </div>
      )}
    </>
  );
});

/* ───────── comments ───────── */
function CommentsSheet({ clip, onClose }: { clip: Clip | null; onClose: () => void }) {
  const [list, setList] = useState<Comment[] | null>(null);
  const [err, setErr] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const me = useSocial((s) => s.me);
  const profiles = useSocial((s) => s.profiles);
  const uid = useSocial((s) => s.uid);
  const confirm = useConfirm();
  const toast = useToast();
  useCountsVersion();
  const key = clip?.key;

  useEffect(() => {
    if (!key) return;
    setList(null); setErr(''); setText('');
    loadComments(key).then(setList).catch((e: Error) => setErr(e.message));
  }, [key]);

  const send = async () => {
    if (!clip || busy) return;
    if (!me) { toast('Crie seu perfil na aba Chat para comentar'); return; }
    const bad = checkComment(text);
    if (bad) { toast(bad); return; }
    setBusy(true);
    try { const c = await addComment(clip.key, text); setList((l) => [c, ...(l ?? [])]); setText(''); haptic.success(); }
    catch (e) { toast((e as Error).message); }
    finally { setBusy(false); }
  };
  const del = async (c: Comment) => {
    if (c.user_id !== uid) return;
    if (!(await confirm({ title: 'Apagar comentário?', confirm: 'Apagar', destructive: true }))) return;
    try { await removeComment(c); setList((l) => (l ?? []).filter((x) => x.id !== c.id)); } catch (e) { toast((e as Error).message); }
  };
  const n = list?.length ?? (key ? commentCount(key) : 0) ?? 0;

  return (
    <Sheet open={!!clip} onClose={onClose} title={n ? `${n} comentário${n === 1 ? '' : 's'}` : 'Comentários'} height="68%" solid dim={0}>
      {clip && (
        <div className="cm-clip">
          {clip.thumb && <img src={clip.thumb} alt="" onError={thumbFallback} />}
          <div translate="no"><b>{clip.title}</b><span>{clip.author ?? PLATFORM_NAME[clip.platform]}</span></div>
        </div>
      )}
      <div className="cm-list">
        {err && <p className="cm-note">{err}</p>}
        {!list && !err && <p className="cm-note"><Loader2 className="spin" size={18} /></p>}
        {list && !list.length && <p className="cm-note">Seja o primeiro a comentar.<br /><small>Respeito acima de tudo: ofensas e incentivo a se machucar são bloqueados.</small></p>}
        {list?.map((c) => {
          const p = profiles[c.user_id];
          return (
            <motion.div key={c.id} className="cm-row" layout="position" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={spring}
              onContextMenu={(e) => { e.preventDefault(); del(c); }}>
              <Avatar p={p} size={34} />
              <div className="cm-body" translate="no">
                <div className="cm-head"><b>{p?.nickname ?? 'membro'}</b><span>{p ? '@' + p.username + ' · ' : ''}{ago(c.created_at)}</span></div>
                <p>{c.body}</p>
              </div>
              {c.user_id === uid && <button className="cm-del" aria-label="Apagar comentário" onClick={() => del(c)}><Trash2 size={15} /></button>}
            </motion.div>
          );
        })}
      </div>
      <div className="cm-compose">
        <Avatar p={me} size={32} />
        <input value={text} onChange={(e) => setText(e.target.value.slice(0, 500))} placeholder={me ? 'Adicione um comentário…' : 'Crie seu perfil no Chat para comentar'}
          onKeyDown={(e) => { if (e.key === 'Enter') send(); }} enterKeyHint="send" maxLength={500} aria-label="Comentário" />
        <motion.button whileTap={{ scale: 0.88 }} className="cm-send" aria-label="Enviar" disabled={!text.trim() || busy} onClick={send}>
          {busy ? <Loader2 className="spin" size={18} /> : <Send size={18} />}
        </motion.button>
      </div>
    </Sheet>
  );
}

/* ───────── post a link ───────── */
const TAGS = TOPICS.filter((t) => !['foryou', 'comunidade', 'salvos'].includes(t.id));
function SubmitSheet({ open, onClose, onPosted }: { open: boolean; onClose: () => void; onPosted: (c: Clip) => void }) {
  const [url, setUrl] = useState('');
  const [clip, setClip] = useState<Clip | null>(null);
  const [tag, setTag] = useState<string>('rosto');
  const [state, setState] = useState<'idle' | 'reading' | 'posting'>('idle');
  const [err, setErr] = useState('');
  const me = useSocial((s) => s.me);
  const toast = useToast();
  useEffect(() => { if (!open) { setUrl(''); setClip(null); setErr(''); setState('idle'); } }, [open]);

  const read = async (raw: string) => {
    setUrl(raw); setErr(''); setClip(null);
    if (!/https?:\/\//.test(raw)) return;
    setState('reading');
    try { setClip(await inspectLink(raw)); } catch (e) { setErr((e as Error).message); } finally { setState('idle'); }
  };
  const paste = async () => { try { const t = await navigator.clipboard.readText(); if (t) read(t); } catch { toast('Cole o link no campo'); } };
  const post = async () => {
    if (!clip) return;
    if (!me) { toast('Crie seu perfil na aba Chat para publicar'); return; }
    setState('posting');
    try { const c = await postClip(clip, tag); haptic.success(); toast('Publicado na Comunidade'); onPosted(c); }
    catch (e) { setErr((e as Error).message); setState('idle'); }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Compartilhar vídeo" solid>
      <p className="sb-hint">Cole o link de um vídeo do YouTube, TikTok, Instagram ou Reddit. Ele entra na aba Comunidade para todo mundo assistir e comentar.</p>
      <div className="sb-field">
        <Link2 size={18} />
        <input value={url} onChange={(e) => read(e.target.value)} placeholder="https://…" inputMode="url" autoCapitalize="off" autoCorrect="off" aria-label="Link do vídeo" />
        <button onClick={paste} aria-label="Colar"><ClipboardPaste size={17} /> Colar</button>
      </div>
      {state === 'reading' && <p className="cm-note"><Loader2 className="spin" size={18} /></p>}
      {err && <p className="sb-err">{err}</p>}
      {clip && (
        <motion.div className="sb-preview" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
          {clip.thumb ? <img src={clip.thumb} alt="" /> : <div className="sb-ph">{PLATFORM_NAME[clip.platform]}</div>}
          <div><span className={'clip-badge ' + clip.platform}>{PLATFORM_NAME[clip.platform]}</span><b>{clip.title}</b>{clip.author && <small>{clip.author}</small>}</div>
        </motion.div>
      )}
      {clip && (
        <>
          <p className="sb-label">Tema</p>
          <div className="sb-tags">
            {TAGS.map((t) => <button key={t.id} className={'clips-topic' + (tag === t.id ? ' on' : '')} onClick={() => setTag(t.id)}>{t.label}</button>)}
          </div>
          <motion.button whileTap={{ scale: 0.97 }} className="sb-post" disabled={state === 'posting'} onClick={post}>
            {state === 'posting' ? <Loader2 className="spin" size={18} /> : <Plus size={18} />} Publicar na Comunidade
          </motion.button>
        </>
      )}
    </Sheet>
  );
}

export default Clips;
