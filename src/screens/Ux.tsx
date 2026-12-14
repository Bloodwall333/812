import { AnimatePresence, motion, Reorder, useReducedMotion, type PanInfo } from 'motion/react';
import { ArrowSquareOut } from '@phosphor-icons/react/ArrowSquareOut';
import { ImageSquare } from '@phosphor-icons/react/ImageSquare';
import { Key } from '@phosphor-icons/react/Key';
import { SpinnerGap } from '@phosphor-icons/react/SpinnerGap';
import { ChatTeardropDots } from '@phosphor-icons/react/ChatTeardropDots';
import { ArrowsClockwise } from '@phosphor-icons/react/ArrowsClockwise';
import { PaperPlaneTilt } from '@phosphor-icons/react/PaperPlaneTilt';
import { Plug } from '@phosphor-icons/react/Plug';
import { X } from '@phosphor-icons/react/X';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BrandIcon } from '../components/BrandIcon';
import { createTrail } from '../glass/ditherTrail';
import { Screen, useFab } from '../components/Screen';
import { Segmented, Sheet, spring, useConfirm, useToast } from '../glass/ui';
import { haptic, openUrl, toMedia } from '../lib/native';
import { relTime } from '../lib/date';
import {
  canReply, connectBsky, connectLemmy, connectMisskey, connectMatrix, connectTelegram, connectDiscord, connectMasto, disconnect, discover, getUx, refreshProfiles, markRead, NET_NAME, publish, reply, replyTopic, sync, unreadCount, useUx,
  type Net, type Reply, type Thread, type Topic,
} from '../lib/ux';

const NETS: Net[] = ['bsky', 'masto', 'misskey', 'lemmy', 'matrix', 'tg', 'discord'];
const SUBS = ['uxdesign@lemmy.world', 'design@lemmy.world'];
type Tab = 'conversas' | 'descobrir' | 'contas';

/** Conexões UX: publish to the UX communities and talk to whoever answers, all in one inbox. */
export function Ux({ active }: { active: boolean }) {
  const [tab, setTab] = useState<Tab>('conversas');
  const [compose, setCompose] = useState(false);
  const [open, setOpen] = useState<Thread | null>(null);
  const acc = useUx((s) => s.acc);
  const connected = NETS.filter((n) => acc[n]);
  useFab('ux', () => (connected.length ? setCompose(true) : setTab('contas')));
  useEffect(() => { if (active && connected.length) sync().catch(() => {}); }, [active]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Screen title="Conexões UX" active={active} glow="#5E5CE6"
      subtitle={connected.length ? `${connected.map((n) => NET_NAME[n]).join(' · ')} conectados` : 'Publique nas comunidades de UX e receba as respostas aqui'}>
      <div style={{ margin: '4px 0 16px' }}>
        <Segmented label="Seção" value={tab} onChange={setTab}
          options={[{ id: 'conversas', label: 'Conversas' }, { id: 'descobrir', label: 'Descobrir' }, { id: 'contas', label: 'Contas' }]} />
      </div>
      {tab === 'conversas' && <Inbox onOpen={setOpen} onCompose={() => (connected.length ? setCompose(true) : setTab('contas'))} />}
      {tab === 'descobrir' && <Discover active={active} />}
      {tab === 'contas' && <AccountsView />}
      <ComposeSheet open={compose} onClose={() => setCompose(false)} />
      <ThreadSheet thread={open} onClose={() => setOpen(null)} />
    </Screen>
  );
}

function NetBadge({ net }: { net: Net | Topic['src'] }) {
  return <span className={'ux-badge ' + net}><BrandIcon id={net} size={12} />{NET_NAME[net]}</span>;
}

/* ───────── inbox ───────── */
function Inbox({ onOpen, onCompose }: { onOpen: (t: Thread) => void; onCompose: () => void }) {
  const threads = useUx((s) => s.threads);
  const replies = useUx((s) => s.replies);
  const seen = useUx((s) => s.seen);
  const syncing = useUx((s) => s.syncing);
  const toast = useToast();
  const seenSet = useMemo(() => new Set(seen), [seen]);
  if (!threads.length) {
    return (
      <div className="ux-empty">
        <b>Nenhuma publicação ainda</b>
        <span>Escreva uma vez e publique no Bluesky, no Mastodon e no Reddit. Cada resposta chega aqui como conversa, e você responde sem sair do app.</span>
        <button className="pill big on" onClick={onCompose}><PaperPlaneTilt size={16} /> Escrever</button>
      </div>
    );
  }
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <button className="pill" style={{ justifySelf: 'end' }} disabled={syncing}
        onClick={() => sync().then((n) => toast(n ? `${n} resposta(s) nova(s)` : 'Nada novo')).catch((e) => toast((e as Error).message))}>
        {syncing ? <SpinnerGap className="spin" size={15} /> : <ArrowsClockwise size={15} />} Atualizar
      </button>
      {threads.map((t) => {
        const rs = replies.filter((r) => r.thread === t.id && !r.mine);
        const unread = rs.filter((r) => !seenSet.has(r.id)).length;
        const last = rs[rs.length - 1];
        return (
          <motion.button key={t.id} layout="position" className="ux-thread" whileTap={{ scale: 0.98 }} onClick={() => { onOpen(t); markRead(t.id); }}>
            <div className="ux-thread-top">
              {t.targets.map((g, i) => <NetBadge key={i} net={g.net} />)}
              <span className="ux-time">{relTime(t.at)}</span>
            </div>
            <b translate="no" className="clamp2">{t.title || t.text}</b>
            {last ? <span className="ux-last" translate="no"><i>{last.author}:</i> {last.text}</span> : <span className="ux-last">Aguardando respostas…</span>}
            <span className="ux-count">{rs.length} {rs.length === 1 ? 'resposta' : 'respostas'}{unread > 0 && <em>{unread} nova{unread > 1 ? 's' : ''}</em>}</span>
          </motion.button>
        );
      })}
    </div>
  );
}

/* ───────── one conversation, chat-style ───────── */
function ThreadSheet({ thread, onClose }: { thread: Thread | null; onClose: () => void }) {
  const replies = useUx((s) => s.replies);
  const acc = useUx((s) => s.acc);
  const [to, setTo] = useState<{ net: Net; ref: string; cid?: string; who: string } | null>(null);
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const pick = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  useEffect(() => { setTo(null); setText(''); setFile(null); }, [thread?.id]);
  if (!thread) return <Sheet open={false} onClose={onClose}>{null}</Sheet>;
  const list = replies.filter((r) => r.thread === thread.id);
  const roots = thread.targets.filter((t) => acc[t.net]);
  const target = to ?? (roots[0] ? { net: roots[0].net, ref: roots[0].ref, cid: roots[0].cid, who: 'sua publicação' } : null);
  const send = async () => {
    if (!target || (!text.trim() && !file) || busy) return;
    setBusy(true);
    try { await reply({ ...target, thread: thread.id }, text.trim(), file ? [await toMedia(file)] : []); setText(''); setFile(null); setTo(null); haptic.success(); toast('Resposta publicada'); }
    catch (e) { toast((e as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <Sheet open onClose={onClose} title="Conversa" height="full" solid>
      <div className="ux-chat">
        <div className="ux-bubble mine" translate="no">
          {thread.title && <b>{thread.title}</b>}
          <p>{thread.text}</p>
          <div className="ux-meta">{thread.targets.map((g, i) => (
            <button key={i} onClick={() => openUrl(g.url)}><NetBadge net={g.net} />{g.sub ? ` r/${g.sub}` : ''}</button>
          ))}</div>
        </div>
        {!list.length && <p className="ux-note">Ninguém respondeu ainda. As respostas aparecem aqui sozinhas.</p>}
        {list.map((r: Reply) => (
          <motion.div key={r.id} className={'ux-msg' + (r.mine ? ' mine' : '')} style={{ marginLeft: r.mine ? 40 : Math.min(r.depth, 3) * 14 }}
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
            {!r.mine && (r.avatar ? <img src={r.avatar} alt="" className="ux-ava" /> : <span className="ux-ava ph">{r.author.slice(0, 1).toUpperCase()}</span>)}
            <div className="ux-bubble" translate="no">
              <div className="ux-who"><b>{r.mine ? 'Você' : r.author}</b><NetBadge net={r.net} /><span>{relTime(r.at)}</span></div>
              <p>{r.text}</p>
              <div className="ux-actions">
                {acc[r.net] && !r.mine && <button onClick={() => setTo({ net: r.net, ref: r.ref, cid: r.cid, who: r.handle ?? r.author })}><ChatTeardropDots size={14} /> Responder</button>}
                {r.url && <button onClick={() => openUrl(r.url!)}><ArrowSquareOut size={14} /> Abrir</button>}
              </div>
            </div>
          </motion.div>
        ))}
      </div>
      {target && (
        <div className="cm-compose">
          <button className="cm-attach" aria-label="Anexar foto ou vídeo" onClick={() => pick.current?.click()} style={file ? { color: '#fff' } : undefined}><ImageSquare size={20} /></button>
          <input ref={pick} type="file" accept="image/*,video/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f && f.size > 80e6) toast('Só arquivos até 80 MB'); else setFile(f ?? null); e.target.value = ''; }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="ux-to">{NET_NAME[target.net]} · respondendo a {target.who}{to && <button aria-label="Cancelar resposta" onClick={() => setTo(null)}><X size={14} /></button>}{file && <> · {file.type.startsWith('video/') ? 'vídeo' : 'foto'} anexado<button aria-label="Remover anexo" onClick={() => setFile(null)}><X size={14} /></button></>}</div>
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Escreva sua resposta…" enterKeyHint="send"
              onKeyDown={(e) => { if (e.key === 'Enter') send(); }} aria-label="Resposta" />
          </div>
          <motion.button whileTap={{ scale: 0.88 }} className="cm-send" aria-label="Enviar" disabled={(!text.trim() && !file) || busy} onClick={send}>
            {busy ? <SpinnerGap className="spin" size={18} /> : <PaperPlaneTilt size={18} />}
          </motion.button>
        </div>
      )}
    </Sheet>
  );
}

/* ───────── compose ───────── */
function ComposeSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const acc = useUx((s) => s.acc);
  const connected = NETS.filter((n) => acc[n]);
  const [text, setText] = useState('');
  const [media, setMedia] = useState<{ file: File; url: string }[]>([]);
  const pick = useRef<HTMLInputElement>(null);
  const addFiles = (fl: FileList | null) => {
    const add = [...(fl ?? [])].filter((f) => /^(image|video)\//.test(f.type) && f.size <= 80e6).map((file) => ({ file, url: URL.createObjectURL(file) }));
    if ((fl?.length ?? 0) > add.length) toast('Só fotos e vídeos até 80 MB');
    setMedia((m) => [...m, ...add].slice(0, 4));
  };
  const clearMedia = () => setMedia((m) => { m.forEach((x) => URL.revokeObjectURL(x.url)); return []; });
  const [nets, setNets] = useState<Net[]>([]);
  const [subs, setSubs] = useState<string[]>([SUBS[0]]);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  useEffect(() => { if (open) setNets(connected); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = <T,>(l: T[], v: T) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]);
  const empty = !text.trim() && !media.length;
  const go = async () => {
    if (empty || !nets.length || busy) return;
    setBusy(true);
    try {
      await publish({ title: '', text: text.trim(), nets, subs, media: await Promise.all(media.map((m) => toMedia(m.file))) });
      haptic.success(); toast('Publicado. As respostas chegam em Conversas.');
      setText(''); clearMedia(); onClose();
    } catch (e) {
      const partial = (e as { partial?: Thread }).partial;
      toast((e as Error).message);
      if (partial) { setText(''); clearMedia(); onClose(); }
    } finally { setBusy(false); }
  };
  return (
    <Sheet open={open} onClose={onClose} title="Nova publicação" height="full" solid>
      <label className="lbl">Mensagem</label>
      <textarea className="field" value={text} onChange={(e) => setText(e.target.value)} rows={7}
        placeholder="Conte quem você é, o que quer trocar e como responder. Hashtags como #UX #UXDesign #UXBrasil ajudam no Bluesky e no Mastodon." />
      <div className="ux-chars">{[...text].length} · Bluesky corta em 300, Mastodon em 500</div>
      <div className="ux-media">
        {media.map((m, i) => (
          <div key={m.url} className="ux-media-item">
            {m.file.type.startsWith('video/') ? <video src={m.url} muted playsInline preload="metadata" /> : <img src={m.url} alt="" />}
            <button aria-label="Remover" onClick={() => { URL.revokeObjectURL(m.url); setMedia(media.filter((_, j) => j !== i)); }}><X size={14} /></button>
          </div>
        ))}
        {media.length < 4 && <button className="ux-media-add" onClick={() => pick.current?.click()}><ImageSquare size={22} /><span>Foto ou vídeo</span></button>}
        <input ref={pick} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
      </div>
      {media.some((m) => m.file.type.startsWith('video/')) && nets.includes('bsky') && <p className="ux-note" style={{ textAlign: 'left' }}>O Bluesky só recebe fotos por aqui; vídeo vai para as outras redes.</p>}
      <label className="lbl">Publicar em</label>
      <div className="chips">
        {NETS.map((n) => (
          <button key={n} className={'pill' + (nets.includes(n) ? ' on' : '')} disabled={!acc[n]} onClick={() => setNets(toggle(nets, n))}>
            {NET_NAME[n]}{!acc[n] && ' · conectar em Contas'}
          </button>
        ))}
      </div>
      {nets.includes('lemmy') && (
        <>
          <label className="lbl">Comunidades</label>
          <div className="chips">{SUBS.map((s) => <button key={s} className={'pill' + (subs.includes(s) ? ' on' : '')} onClick={() => setSubs(toggle(subs, s))}>c/{s.split('@')[0]}</button>)}</div>
          <p className="ux-note" style={{ textAlign: 'left' }}>Cada comunidade tem regras próprias. Se recusar, o erro aparece aqui.</p>
        </>
      )}
      <button className="pill big on wide" style={{ marginTop: 18 }} disabled={empty || !nets.length || busy} onClick={go}>
        {busy ? <SpinnerGap className="spin" size={17} /> : <PaperPlaneTilt size={17} />} Publicar em {nets.length || 0} {nets.length === 1 ? 'rede' : 'redes'}
      </button>
      {!connected.length && <p className="ux-note">Conecte pelo menos uma conta na aba Contas.</p>}
    </Sheet>
  );
}

/* ───────── discover ───────── */
function Discover({ active }: { active: boolean }) {
  const [list, setList] = useState<Topic[] | null>(null);
  const [err, setErr] = useState('');
  const [src, setSrc] = useState<'all' | Topic['src']>('all');
  const [to, setTo] = useState<Topic | null>(null);
  const load = useCallback(() => { setErr(''); setList(null); discover((l) => setList(l)).catch((e) => setErr((e as Error).message)); }, []);
  useEffect(() => { if (active && !list) load(); }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = (list ?? []).filter((t) => src === 'all' || t.src === src);
  return (
    <>
      <div className="chips" style={{ marginBottom: 12 }}>
        {(['all', 'reddit', 'masto', 'bsky', 'lemmy', 'hn'] as const).map((s) => (
          <button key={s} className={'pill' + (src === s ? ' on' : '')} onClick={() => setSrc(s)}>{s === 'all' ? 'Tudo' : NET_NAME[s]}</button>
        ))}
        <button className="pill" onClick={load} aria-label="Recarregar"><ArrowsClockwise size={15} /></button>
      </div>
      {err && !list?.length && <p className="ux-note">{err}</p>}
      {!list && !err && <p className="ux-note"><SpinnerGap className="spin" size={20} /></p>}
      <div style={{ display: 'grid', gap: 10 }}>
        <AnimatePresence initial={false}>
          {shown.slice(0, 80).map((t) => (
            <motion.article key={t.id} className="ux-topic" layout="position" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
              <div className="ux-thread-top"><NetBadge net={t.src} /><span className="ux-where">{t.where}</span><span className="ux-time">{relTime(t.at)}</span></div>
              <div translate="no">
                {t.title && <b className="clamp2">{t.title}</b>}
                {t.text && <p className="clamp3">{t.text}</p>}
              </div>
              <div className="ux-actions">
                <span className="ux-small">{t.author}{t.replies !== undefined ? ` · ${t.replies} respostas` : ''}</span>
                {canReply(t) && <button onClick={() => setTo(t)}><ChatTeardropDots size={14} /> Responder</button>}
                <button onClick={() => openUrl(t.url)}><ArrowSquareOut size={14} /> Abrir</button>
              </div>
            </motion.article>
          ))}
        </AnimatePresence>
      </div>
      <QuickReply topic={to} onClose={() => setTo(null)} />
    </>
  );
}
function QuickReply({ topic, onClose }: { topic: Topic | null; onClose: () => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  useEffect(() => setText(''), [topic?.id]);
  return (
    <Sheet open={!!topic} onClose={onClose} title={topic ? `Responder no ${NET_NAME[topic.src]}` : ''} solid>
      {topic && <p className="ux-quote clamp3" translate="no">{topic.title || topic.text}</p>}
      <textarea className="field" rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="Sua resposta…" />
      <button className="pill big on wide" style={{ marginTop: 12 }} disabled={!text.trim() || busy} onClick={async () => {
        if (!topic) return;
        setBusy(true);
        try { await replyTopic(topic, text.trim()); haptic.success(); toast('Resposta publicada'); onClose(); }
        catch (e) { toast((e as Error).message); } finally { setBusy(false); }
      }}>{busy ? <SpinnerGap className="spin" size={17} /> : <PaperPlaneTilt size={17} />} Responder</button>
    </Sheet>
  );
}

/* ───────── accounts: identity cards ───────── */
const RGB: Record<Net, string> = { bsky: '17,133,254', masto: '99,100,255', lemmy: '0,188,140', misskey: '134,179,0', matrix: '160,160,160', tg: '38,165,228', discord: '88,101,242' };
const ORDER_KEY = 'misanthropy.ux.order';
const fmtK = (n?: number) => (n === undefined ? '' : n >= 1000 ? (n / 1000).toFixed(1).replace('.0', '') + ' mil' : String(n));

function AccountsView() {
  const acc = useUx((s) => s.acc);
  const [form, setForm] = useState<Net | null>(null);
  const [order, setOrder] = useState<Net[]>(() => {
    try { const o = JSON.parse(localStorage.getItem(ORDER_KEY) || '[]') as Net[]; return [...o.filter((n) => NETS.includes(n)), ...NETS.filter((n) => !o.includes(n))]; } catch { return NETS; }
  });
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const trail = useRef<ReturnType<typeof createTrail> | null>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (!canvas.current || reduced) return;
    trail.current = createTrail(canvas.current, document.documentElement.dataset.tier === 'lite');
    return () => trail.current?.dispose();
  }, [reduced]);
  useEffect(() => { refreshProfiles().catch(() => {}); }, []);
  const connected = order.filter((n) => acc[n]);
  const free = order.filter((n) => !acc[n]);
  const reorder = (l: Net[]) => { const next = [...l, ...free]; setOrder(next); localStorage.setItem(ORDER_KEY, JSON.stringify(next)); };
  return (
    <div className="ux-accs" ref={box}>
      <p className="ux-note ux-lead"><Key size={14} /> Login oficial de cada rede. Os tokens ficam só neste celular, e o app fala direto com cada API.</p>
      <canvas ref={canvas} className="ux-trail" aria-hidden />
      {connected.length > 0 && (
        <Reorder.Group axis="y" values={connected} onReorder={reorder} className="ux-ids">
          {connected.map((n) => <IdentityCard key={n} net={n} bounds={box} trail={trail} />)}
        </Reorder.Group>
      )}
      {free.map((n) => (
        <div key={n} className="ux-acc">
          <div className="ux-acc-t"><NetBadge net={n} /><span>{HOW[n].title}</span></div>
          <button className="pill on" onClick={() => setForm(n)}>Conectar</button>
        </div>
      ))}
      <div className="ux-limits">
        <b>Outras plataformas</b>
        <p><BrandIcon id="tt" /> TikTok: o Login Kit só funciona com um app aprovado pelo TikTok e um servidor guardando o segredo do app. Os vídeos do TikTok continuam pelo player oficial de incorporação.</p>
        <p>Google: nenhuma função do app usa dados da sua conta Google, então pedir esse login seria só coleta de dados.</p>
        <p>Brave: não oferece login nem API pública de contas.</p>
        <p>X e Reddit: saíram. O X cobra por post publicado pela API, e o Reddit parou de liberar apps novos. As discussões do Reddit continuam em Descobrir, só para ler.</p>
      </div>
      <ConnectSheet net={form} onClose={() => setForm(null)} />
    </div>
  );
}

function IdentityCard({ net, bounds, trail }: { net: Net; bounds: React.RefObject<HTMLDivElement | null>; trail: React.RefObject<ReturnType<typeof createTrail> | null> }) {
  const a = useUx((s) => s.acc[net]);
  const p = a?.profile;
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const confirm = useConfirm();
  const toast = useToast();
  const el = useRef<HTMLLIElement>(null);
  const expired = false;
  // trailing edge dissolves into dots while the card moves, proportional to its speed
  const onDrag = (_: unknown, info: PanInfo) => {
    const c = el.current, b = bounds.current;
    if (!c || !b) return;
    const r = c.getBoundingClientRect(), o = b.getBoundingClientRect();
    trail.current?.emit({ x: r.left - o.left + r.width / 2, y: r.top - o.top + r.height / 2, w: r.width, h: r.height }, info.velocity.x, info.velocity.y, RGB[net]);
    const v = Math.hypot(info.velocity.x, info.velocity.y);
    const k = Math.min(24, v / 60);
    const ang = (Math.atan2(info.velocity.y, info.velocity.x) * 180) / Math.PI + 90;
    // the mask also clips the card's shadow, so it is on only while the card is actually moving
    c.classList.toggle('moving', k > 2);
    c.style.setProperty('--fade', `${100 - k}%`);
    c.style.setProperty('--ang', `${ang}deg`);
  };
  const end = () => {
    const c = el.current, b = bounds.current;
    if (c) c.classList.remove('moving');
    if (!c || !b) return;
    const r = c.getBoundingClientRect(), o = b.getBoundingClientRect();
    trail.current?.settle({ x: r.left - o.left + r.width / 2, y: r.top - o.top + r.height / 2 });
  };
  return (
    <Reorder.Item ref={el} value={net} className="ux-id" drag dragConstraints={bounds} dragElastic={0.12} dragSnapToOrigin
      onDrag={onDrag} onDragEnd={end} whileDrag={{ scale: 1.03, zIndex: 5 }}
      transition={spring} layout="position">
      <div className="ux-id-top">
        <span className={'ux-ava' + (loaded ? ' in' : '')}>
          {p?.avatar ? <img src={p.avatar} alt="" loading="lazy" decoding="async" draggable={false} onLoad={() => setLoaded(true)} onError={() => setLoaded(false)} /> : null}
          <i>{(p?.name ?? NET_NAME[net])[0]?.toUpperCase()}</i>
        </span>
        <div className="ux-id-who" translate="no">
          <b>{p?.name ?? 'Carregando perfil…'}</b>
          <span>{p?.handle ?? ''}</span>
        </div>
        <span className="ux-id-net" style={{ color: `rgb(${RGB[net]})` }}><BrandIcon id={net} size={20} /></span>
      </div>
      {p?.bio && <p className="ux-id-bio clamp3" translate="no">{p.bio}</p>}
      <div className="ux-id-meta">
        <span className={'ux-dot' + (expired ? ' off' : '')} />{expired ? 'Sessão expirada' : 'Conectado'}
        {p?.followers !== undefined && <span>· {fmtK(p.followers)} seguidores</span>}
        {p && <span>· atualizado {relTime(p.at)}</span>}
      </div>
      <div className="ux-id-act" onPointerDownCapture={(e) => e.stopPropagation()}>
        {p?.url && <button className="pill" onClick={() => openUrl(p.url)}><ArrowSquareOut size={15} /> Perfil</button>}
        <button className="pill" disabled={busy} aria-label="Atualizar perfil" onClick={async () => {
          setBusy(true);
          try { await refreshProfiles(true); if (!getUx().acc[net]?.profile) throw new Error('Não deu para ler o perfil'); } catch (e) { toast((e as Error).message); } finally { setBusy(false); }
        }}>{busy ? <SpinnerGap className="spin" size={15} /> : <ArrowsClockwise size={15} />}</button>
        <button className="pill" aria-label={`Desconectar ${NET_NAME[net]}`} onClick={async () => {
          if (await confirm({ title: `Desconectar ${NET_NAME[net]}?`, message: 'O acesso é revogado na rede e removido deste celular. As conversas continuam salvas.', confirm: 'Desconectar', destructive: true })) disconnect(net);
        }}><Plug size={15} /></button>
      </div>
    </Reorder.Item>
  );
}

const HOW: Record<Net, { title: string; steps: string[]; link?: string }> = {
  bsky: { title: 'Usuário e senha de app', steps: ['No app do Bluesky: Configurações → Privacidade e segurança → Senhas de app → Adicionar.', 'Use essa senha de app aqui, nunca a sua senha principal.'] },
  masto: { title: 'Login oficial do seu servidor', steps: ['Digite o seu servidor (ex.: mastodon.social).', 'A página oficial dele abre para você autorizar. Depois você volta direto para o app.'] },
  lemmy: { title: 'Usuário e senha da instância', steps: ['Crie uma conta grátis numa instância do Lemmy (ex.: lemmy.world).', 'Informe a instância, o usuário e a senha. Contas com verificação em duas etapas não funcionam aqui.'] },
  misskey: { title: 'Login oficial do seu servidor', steps: ['Funciona com Misskey, Sharkey, Firefish e afins.', 'Digite o servidor (ex.: misskey.io), autorize na página que abrir e volte para o app.'] },
  matrix: { title: 'Usuário, senha e salas', steps: ['Conta grátis em matrix.org ou outro servidor (o mesmo login do Element).', 'Informe as salas públicas onde postar, ex.: #design:matrix.org. O app entra nelas sozinho.', 'As respostas são as mensagens que chegarem na sala depois da sua.'] },
  tg: { title: 'Bot grátis do Telegram', steps: ['No Telegram, fale com @BotFather → /newbot e copie o token.', 'Adicione o bot como admin no grupo ou canal.', 'Informe o @ do canal ou o ID do grupo. As respostas às mensagens do bot aparecem aqui.'], link: 'https://t.me/BotFather' },
  discord: { title: 'Bot grátis do Discord', steps: ['No portal de desenvolvedores: New Application → Bot → Reset Token e copie.', 'Ligue "Message Content Intent" e convide o bot pro servidor (OAuth2 → bot → Send Messages).', 'Com o modo desenvolvedor ligado, copie o ID dos canais (toque longo → Copiar ID).'], link: 'https://discord.com/developers/applications' },
};
function ConnectSheet({ net, onClose }: { net: Net | null; onClose: () => void }) {
  const [v, setV] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const toast = useToast();
  useEffect(() => { setV(net === 'masto' ? { instance: 'mastodon.social' } : net === 'lemmy' ? { instance: 'lemmy.world' } : net === 'misskey' ? { instance: 'misskey.io' } : net === 'matrix' ? { hs: 'matrix.org' } : {}); setErr(''); setBusy(false); }, [net]);
  const fields: [string, string, string?][] = net === 'bsky' ? [['handle', 'Usuário (ex.: voce.bsky.social)'], ['password', 'Senha de app', 'password']]
    : net === 'masto' || net === 'misskey' ? [['instance', 'Servidor']]
    : net === 'matrix' ? [['hs', 'Servidor'], ['user', 'Usuário'], ['password', 'Senha', 'password'], ['rooms', 'Salas (separe por vírgula)']]
    : net === 'tg' ? [['token', 'Token do bot', 'password'], ['chats', 'Canais ou grupos (@canal, -100…)']]
    : net === 'discord' ? [['token', 'Token do bot', 'password'], ['channels', 'IDs dos canais']] : [['instance', 'Instância'], ['username', 'Usuário'], ['password', 'Senha', 'password']];
  const ready = fields.every(([k]) => v[k]?.trim());
  const go = async () => {
    if (!net) return;
    setBusy(true); setErr('');
    try {
      if (net === 'bsky') await connectBsky(v.handle, v.password);
      else if (net === 'masto') await connectMasto(v.instance);
      else if (net === 'misskey') await connectMisskey(v.instance);
      else if (net === 'matrix') await connectMatrix(v.hs, v.user, v.password, v.rooms);
      else if (net === 'tg') await connectTelegram(v.token, v.chats);
      else if (net === 'discord') await connectDiscord(v.token, v.channels);
      else await connectLemmy(v.instance, v.username, v.password);
      haptic.success(); toast(`${NET_NAME[net]} conectado`); onClose();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const how = net ? HOW[net] : null;
  return (
    <Sheet open={!!net} onClose={onClose} title={net ? `Conectar ${NET_NAME[net]}` : ''} solid>
      {how && <ol className="ux-steps">{how.steps.map((t) => <li key={t}>{t}</li>)}</ol>}
      {how?.link && <button className="pill" onClick={() => openUrl(how.link!)}><ArrowSquareOut size={15} /> Abrir a página de apps</button>}
      {fields.map(([k, label, type]) => (
        <div key={k}><label className="lbl">{label}</label>
          <input className="field" type={type ?? 'text'} autoCapitalize="off" autoCorrect="off" spellCheck={false} value={v[k] ?? ''} onChange={(e) => setV({ ...v, [k]: e.target.value })}
            onKeyDown={(e) => { if (e.key === 'Enter' && ready && !busy) go(); }} /></div>
      ))}
      {err && <p className="sb-err">{err}</p>}
      <button className="pill big on wide" style={{ marginTop: 16 }} disabled={!ready || busy} onClick={go}>
        {busy ? <SpinnerGap className="spin" size={17} /> : net === 'masto' ? <ArrowSquareOut size={17} /> : null}
        {busy && net === 'masto' ? 'Aguardando autorização…' : net === 'masto' ? 'Continuar no Mastodon' : 'Conectar'}
      </button>
    </Sheet>
  );
}

export const uxUnread = unreadCount;
export default Ux;
