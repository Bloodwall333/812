import { AnimatePresence, motion } from 'motion/react';
import { At } from '@phosphor-icons/react/At';
import { Camera } from '@phosphor-icons/react/Camera';
import { Copy } from '@phosphor-icons/react/Copy';
import { Check } from '@phosphor-icons/react/Check';
import { ImageSquare } from '@phosphor-icons/react/ImageSquare';
import { Pen } from '@phosphor-icons/react/Pen';
import { Play } from '@phosphor-icons/react/Play';
import { Plus } from '@phosphor-icons/react/Plus';
import { ArrowClockwise } from '@phosphor-icons/react/ArrowClockwise';
import { Trash } from '@phosphor-icons/react/Trash';
import { TextT } from '@phosphor-icons/react/TextT';
import { User } from '@phosphor-icons/react/User';
import { X } from '@phosphor-icons/react/X';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import logo from '../assets/logo.webp';
import { useFab } from '../components/Screen';
import { Sheet, spring, useBackHandler, useConfirm, useToast } from '../glass/ui';
import { haptic } from '../lib/native';
import { askNotifications } from '../lib/reminders';
import {
  countMessages, createPost, deletePost, getProfile, listPosts, loadMe, normUser, publicUrl, saveProfile, usernameFree, useSocial, type Post, type Profile as P,
} from '../lib/social';
import { Thumb } from '../components/Thumb';
import { Avatar } from '../components/Avatar';
import { fmtDur } from '../lib/date';
import { LOC } from '../lib/i18n';

const since = (iso?: string) => (iso ? new Date(iso).toLocaleDateString(LOC, { month: 'short', year: 'numeric' }).replace('.', '') : '');

/* ───────── editor: create or edit ───────── */
function ProfileForm({ initial, onDone, submitLabel }: { initial: P | null; onDone: (p: P) => void; submitLabel: string }) {
  const toast = useToast();
  const [nick, setNick] = useState(initial?.nickname ?? '');
  const [user, setUser] = useState(initial?.username ?? '');
  const [bio, setBio] = useState(initial?.bio ?? '');
  const [avatar, setAvatar] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [free, setFree] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  const name = normUser(user);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => {
    if (name.length < 3 || name === initial?.username) { setFree(name === initial?.username ? true : null); return; }
    setFree(null);
    const t = setTimeout(() => usernameFree(name).then(setFree).catch(() => setFree(null)), 350);
    return () => clearTimeout(t);
  }, [name, initial?.username]);

  // suggest an @ from the nickname until the user types their own
  const touched = useRef(!!initial);
  const onNick = (v: string) => { setNick(v); if (!touched.current) setUser(normUser(v.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '_'))); };

  const ok = nick.trim().length > 0 && name.length >= 3 && free !== false && !busy;
  const submit = async () => {
    if (!ok) return;
    setBusy(true);
    try {
      const p = await saveProfile({ username: name, nickname: nick, bio, avatar });
      haptic.success();
      if (!initial) askNotifications().catch(() => {});
      onDone(p);
    } catch (e) { toast((e as Error).message); haptic.warn(); }
    finally { setBusy(false); }
  };

  return (
    <div className="pf-form">
      <button className="pf-avatar-pick" onClick={() => pick.current?.click()} aria-label="Escolher foto de perfil">
        {preview ? <span className="avatar ring" style={{ width: 104, height: 104 }}><img src={preview} alt="" /></span> : !initial && !nick && !name ? <span className="avatar ring pf-avatar-empty" style={{ width: 104, height: 104 }}><User size={40} strokeWidth={1.6} /></span> : <Avatar p={initial ? { ...initial, nickname: nick || initial.nickname } : { id: 'new', username: name, nickname: nick, bio: '', avatar_path: null }} size={104} ring />}
        <span className="pf-avatar-badge"><Camera size={16} /></span>
      </button>
      <input ref={pick} type="file" accept="image/*" hidden onChange={(e) => {
        const f = e.currentTarget.files?.[0]; e.currentTarget.value = '';
        if (f) { setAvatar(f); setPreview(URL.createObjectURL(f)); }
      }} />
      <label className="lbl">Nickname</label>
      <input className="field" value={nick} onChange={(e) => onNick(e.target.value)} placeholder="Como você aparece no chat" maxLength={32} />
      <label className="lbl">Username</label>
      <div className="field pf-user">
        <At size={16} color="var(--label3)" />
        <input value={user} onChange={(e) => { touched.current = true; setUser(normUser(e.target.value)); }} placeholder="seu_nome" maxLength={20}
          autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-label="Username" />
        <span className={'pf-free ' + (free === true ? 'yes' : free === false ? 'no' : '')}>
          {name.length < 3 ? '3+ letras' : free === null ? '…' : free ? <><Check size={13} /> livre</> : 'ocupado'}
        </span>
      </div>
      <label className="lbl">Bio</label>
      <textarea className="field" value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Uma linha sobre você" maxLength={160} style={{ minHeight: 76 }} />
      <div className="caption" style={{ textAlign: 'right', marginTop: 4 }}>{bio.length}/160</div>
      <button className="cta pf-submit" disabled={!ok} onClick={submit}>
        {busy ? <span className="spin" style={{ width: 16, height: 16, borderRadius: 99, border: '2px solid rgba(255,255,255,.3)', borderTopColor: '#fff' }} /> : <Check size={18} />} {submitLabel}
      </button>
    </div>
  );
}

/* ───────── new post ───────── */
function PostComposer({ open, onClose, onPosted }: { open: boolean; onClose: () => void; onPosted: (p: Post) => void }) {
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  const cam = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!open) { setFile(null); setUrl(null); setBody(''); } }, [open]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const choose = (f?: File) => { if (f) { setFile(f); setUrl(URL.createObjectURL(f)); } };
  const publish = async () => {
    setBusy(true);
    try { const p = await createPost({ file, body }); haptic.success(); onPosted(p); onClose(); }
    catch (e) { toast((e as Error).message); }
    finally { setBusy(false); }
  };
  const video = file?.type.startsWith('video/');
  return (
    <Sheet open={open} onClose={() => { if (!busy) onClose(); }} title="Novo post"
      right={<button className="pill on" disabled={busy || (!file && !body.trim())} onClick={publish}>{busy ? 'Postando…' : 'Postar'}</button>}>
      {url ? (
        <div className="pc-media">
          {video ? <video src={url} controls playsInline /> : <img src={url} alt="" />}
          <button className="viewer-btn pc-remove" aria-label="Remover mídia" onClick={() => { setFile(null); setUrl(null); }}><X size={18} /></button>
        </div>
      ) : (
        <div className="attach-grid" style={{ marginTop: 4 }}>
          <motion.button whileTap={{ scale: 0.95 }} className="attach-tile" onClick={() => cam.current?.click()}>
            <span className="attach-ico" style={{ background: '#0A84FF' }}><Camera size={22} color="#fff" /></span><span style={{ fontWeight: 600 }}>Câmera</span><span className="caption">tirar agora</span>
          </motion.button>
          <motion.button whileTap={{ scale: 0.95 }} className="attach-tile" onClick={() => pick.current?.click()}>
            <span className="attach-ico" style={{ background: '#BF5AF2' }}><ImageSquare size={22} color="#fff" /></span><span style={{ fontWeight: 600 }}>Galeria</span><span className="caption">foto ou vídeo</span>
          </motion.button>
        </div>
      )}
      <input ref={pick} type="file" accept="image/*,video/*" hidden onChange={(e) => { choose(e.currentTarget.files?.[0]); e.currentTarget.value = ''; }} />
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { choose(e.currentTarget.files?.[0]); e.currentTarget.value = ''; }} />
      <label className="lbl">{file ? 'Legenda' : 'Ou só texto'}</label>
      <textarea className="field" value={body} onChange={(e) => setBody(e.target.value)} placeholder={file ? 'Diga algo sobre isso' : 'O que está na sua cabeça?'} maxLength={2000} />
      <p className="footnote" style={{ marginTop: 10 }}>Posts ficam no seu perfil e qualquer pessoa do app pode ver.</p>
    </Sheet>
  );
}

/* ───────── post viewer ───────── */
function PostViewer({ post, author, own, onClose, onDeleted }: { post: Post | null; author: P | null; own: boolean; onClose: () => void; onDeleted: (id: string) => void }) {
  useBackHandler(!!post, onClose);
  const confirm = useConfirm();
  const toast = useToast();
  return createPortal(
    <AnimatePresence>
      {post && (
        <motion.div key={post.id} className="viewer" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          <motion.div className="viewer-stage" drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={0.7}
            onDragEnd={(_, i) => { if (Math.abs(i.offset.y) > 110 || Math.abs(i.velocity.y) > 700) onClose(); }}
            initial={{ scale: 0.92 }} animate={{ scale: 1 }} exit={{ scale: 0.94, opacity: 0 }} transition={spring}>
            {post.kind === 'video' && post.media_path ? <video src={publicUrl(post.media_path)} controls autoPlay playsInline className="viewer-media" />
              : post.kind === 'image' && post.media_path ? <img src={publicUrl(post.media_path)} alt="" className="viewer-media" />
              : <div className="pv-text serif" translate="no">{post.body}</div>}
          </motion.div>
          <div className="viewer-bar top">
            <button className="viewer-btn" aria-label="Fechar" onClick={onClose}><X size={20} /></button>
            <span className="viewer-title" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <Avatar p={author} size={26} /> {author?.nickname}
            </span>
            {own ? <button className="viewer-btn danger" aria-label="Apagar post" onClick={async () => {
              if (!(await confirm({ title: 'Apagar post?', confirm: 'Apagar', destructive: true }))) return;
              try { await deletePost(post); onDeleted(post.id); onClose(); } catch (e) { toast((e as Error).message); }
            }}><Trash size={18} /></button> : <span style={{ width: 44 }} />}
          </div>
          {post.body && post.kind !== 'text' && <div className="viewer-bar bottom"><p className="pv-caption" translate="no">{post.body}</p></div>}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/* ───────── a profile (own or someone else's) ───────── */
function Tile({ icon, label, onClick, accent }: { icon: React.ReactNode; label: string; onClick?: () => void; accent?: boolean }) {
  return (
    <motion.button whileTap={{ scale: 0.95 }} className={'pf-tile-btn' + (accent ? ' accent' : '')} onClick={onClick}>
      {icon}<span>{label}</span>
    </motion.button>
  );
}

// last known posts/message count per person: re-opening a profile paints instantly, then refreshes
const postsCache = new Map<string, Post[]>();
const msgCount = new Map<string, number>();

function ProfileBody({ userId, own, onEdit, onPost, onMention, reloadKey }: {
  userId: string; own: boolean; onEdit?: () => void; onPost?: () => void; onMention?: (username: string) => void; reloadKey?: number;
}) {
  const cached = useSocial((s) => s.profiles[userId] ?? null);
  const myId = useSocial((s) => s.uid);
  const [p, setP] = useState<P | null>(cached);
  const [posts, setPosts] = useState<Post[] | null>(() => postsCache.get(userId) ?? null);
  const [msgs, setMsgs] = useState<number | null>(() => msgCount.get(userId) ?? null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<Post | null>(null);
  const toast = useToast();
  const online = useSocial((s) => s.onlineIds.includes(userId));
  const copyHandle = () => { if (p) navigator.clipboard.writeText('@' + p.username).then(() => toast('@' + p.username + ' copiado')).catch(() => {}); };
  const load = useCallback(() => {
    setErr(null);
    getProfile(userId, true).then((x) => x && setP(x)).catch(() => {});
    listPosts(userId).then((l) => { postsCache.set(userId, l); setPosts(l); }).catch((e) => setErr((e as Error).message));
    countMessages(userId).then((n) => { if (n !== null) { msgCount.set(userId, n); setMsgs(n); } }).catch(() => {});
  }, [userId]);
  useEffect(load, [load, reloadKey]);
  useEffect(() => { if (cached) setP(cached); }, [cached]);

  return (
    <>
      <div className="pf-hero">
        <div className="pf-glow" aria-hidden />
        <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring}><Avatar p={p} size={104} ring /></motion.div>
        <div className="pf-name serif">{p?.nickname ?? '…'}</div>
        <div className="pf-handle">@{p?.username ?? ''}{online ? <span className="pf-online"> · online</span> : null}</div>
      </div>
      <div className="pf-tiles">
        {own ? (
          <>
            <Tile icon={<Pen size={20} />} label="Editar" onClick={onEdit} />
            <Tile icon={<Plus size={21} />} label="Postar" onClick={onPost} accent />
            <Tile icon={<Copy size={19} />} label="Copiar @" onClick={copyHandle} />
          </>
        ) : (
          <>
            {onMention && p && userId !== myId && <Tile icon={<At size={20} />} label="Marcar" onClick={() => onMention(p.username)} accent />}
            <Tile icon={<Copy size={19} />} label="Copiar @" onClick={copyHandle} />
          </>
        )}
      </div>
      <div className="pf-info">
        {p?.bio ? <div className="pf-row"><div className="pf-val" translate="no">{p.bio}</div><div className="pf-lab">bio</div></div> : null}
        <div className="pf-row"><div className="pf-val">@{p?.username ?? ''}</div><div className="pf-lab">username</div></div>
        <div className="pf-row pf-nums">
          <span><b className="mono">{posts?.length ?? '–'}</b>posts</span>
          <span><b className="mono">{msgs ?? '–'}</b>no chat</span>
          <span><b>{since(p?.created_at)}</b>desde</span>
        </div>
      </div>
      <div className="pf-section">Posts</div>
      {err ? (
        <div className="empty"><p>Não carreguei os posts: {err}</p><button className="pill" onClick={load}><ArrowClockwise size={15} /> Tentar de novo</button></div>
      ) : posts && posts.length === 0 ? (
        <div className="empty pf-empty">
          <TextT size={26} />
          <div>{own ? 'Seu perfil está vazio. Poste a primeira foto.' : 'Nada postado ainda.'}</div>
        </div>
      ) : (
        <div className="pf-grid">
          {(posts ?? Array.from({ length: 6 }, () => null)).map((x, i) => x ? (
            <motion.button key={x.id} className="pf-tile" onClick={() => setOpen(x)}
              initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ ...spring, delay: Math.min(i, 12) * 0.025 }}>
              {x.kind === 'text' ? <span className="pf-tile-text" translate="no">{x.body}</span>
                : <Thumb src={publicUrl(x.thumb_path ?? x.media_path!)} video={x.kind === 'video' && x.media_path ? publicUrl(x.media_path) : undefined} />}
              {x.kind === 'video' && <span className="pf-tile-badge"><Play size={11} weight="fill" color="#fff" />{x.dur ? fmtDur(x.dur) : ''}</span>}
            </motion.button>
          ) : <span key={i} className="pf-tile skeleton" />)}
        </div>
      )}
      <PostViewer post={open} author={p} own={own} onClose={() => setOpen(null)} onDeleted={(id) => setPosts((l) => l?.filter((y) => y.id !== id) ?? l)} />
    </>
  );
}

/** someone else's profile, opened from the chat */
export function ProfileSheet({ userId, onClose, onMention }: { userId: string | null; onClose: () => void; onMention?: (username: string) => void }) {
  return (
    <Sheet open={!!userId} onClose={onClose} height="full">
      {userId && <ProfileBody userId={userId} own={false} onMention={onMention} />}
    </Sheet>
  );
}

/* ───────── tab ───────── */
export function Profile({ active }: { active: boolean }) {
  const me = useSocial((s) => s.me);
  const meLoaded = useSocial((s) => s.meLoaded);
  const [err, setErr] = useState<string | null>(null);
  const [edit, setEdit] = useState(false);
  const [posting, setPosting] = useState(false);
  const [reload, setReload] = useState(0);
  const toast = useToast();
  const boot = useCallback(() => { setErr(null); loadMe().catch((e) => setErr((e as Error).message)); }, []);
  useEffect(() => { if (active && !meLoaded) boot(); }, [active, meLoaded, boot]);
  useFab('perfil', () => { if (me) setPosting(true); });

  return (
    <div className="screen profile-screen">
      {me ? (
        <ProfileBody userId={me.id} own onEdit={() => setEdit(true)} onPost={() => setPosting(true)} reloadKey={reload} />
      ) : !meLoaded ? (
        <div className="chat-empty" style={{ marginTop: '36vh' }}>
          {err ? <><p className="footnote">Não deu pra conectar: {err}</p><button className="pill" onClick={boot}><ArrowClockwise size={15} /> Tentar de novo</button></>
            : <span className="spin" style={{ width: 22, height: 22, borderRadius: 99, border: '2.5px solid rgba(255,255,255,.2)', borderTopColor: '#fff' }} />}
        </div>
      ) : (
        <div className="pf-onboard">
          <div className="join-orbit"><img src={logo} alt="" /></div>
          <h1 className="large-title" style={{ marginTop: 18, textAlign: 'center' }}>Seu perfil</h1>
          <p className="footnote" style={{ textAlign: 'center', maxWidth: 300, margin: '6px auto 4px' }}>É como você aparece no chat público. As pessoas podem te marcar com @ e ver o que você posta.</p>
          <ProfileForm initial={null} submitLabel="Criar perfil" onDone={() => toast('Perfil criado. Bem-vindo.')} />
        </div>
      )}
      <Sheet open={edit} onClose={() => setEdit(false)} title="Editar perfil" height="full">
        {me && <ProfileForm initial={me} submitLabel="Salvar" onDone={() => { setEdit(false); toast('Perfil salvo'); }} />}
      </Sheet>
      <PostComposer open={posting} onClose={() => setPosting(false)} onPosted={() => { setReload((n) => n + 1); toast('Postado'); }} />
    </div>
  );
}
