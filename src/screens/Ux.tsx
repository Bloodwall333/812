import { AnimatePresence, motion } from 'motion/react';
import { ExternalLink, KeyRound, Loader2, MessageSquareReply, RefreshCw, Send, Unplug } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Screen, useFab } from '../components/Screen';
import { Segmented, Sheet, spring, useConfirm, useToast } from '../glass/ui';
import { haptic, openUrl } from '../lib/native';
import { relTime } from '../lib/date';
import {
  canReply, connect, disconnect, discover, markRead, NET_NAME, publish, reply, replyTopic, sync, unreadCount, useUx,
  type Net, type Reply, type Thread, type Topic,
} from '../lib/ux';

const NETS: Net[] = ['bsky', 'masto', 'reddit'];
const SUBS = ['UXDesign', 'userexperience', 'UI_Design', 'UXResearch', 'web_design'];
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
  return <span className={'ux-badge ' + net}>{NET_NAME[net]}</span>;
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
        <button className="pill big on" onClick={onCompose}><Send size={16} /> Escrever</button>
      </div>
    );
  }
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <button className="pill" style={{ justifySelf: 'end' }} disabled={syncing}
        onClick={() => sync().then((n) => toast(n ? `${n} resposta(s) nova(s)` : 'Nada novo')).catch((e) => toast((e as Error).message))}>
        {syncing ? <Loader2 className="spin" size={15} /> : <RefreshCw size={15} />} Atualizar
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
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  useEffect(() => { setTo(null); setText(''); }, [thread?.id]);
  if (!thread) return <Sheet open={false} onClose={onClose}>{null}</Sheet>;
  const list = replies.filter((r) => r.thread === thread.id);
  const roots = thread.targets.filter((t) => acc[t.net]);
  const target = to ?? (roots[0] ? { net: roots[0].net, ref: roots[0].ref, cid: roots[0].cid, who: 'sua publicação' } : null);
  const send = async () => {
    if (!target || !text.trim() || busy) return;
    setBusy(true);
    try { await reply({ ...target, thread: thread.id }, text.trim()); setText(''); setTo(null); haptic.success(); toast('Resposta publicada'); }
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
                {acc[r.net] && !r.mine && <button onClick={() => setTo({ net: r.net, ref: r.ref, cid: r.cid, who: r.handle ?? r.author })}><MessageSquareReply size={14} /> Responder</button>}
                {r.url && <button onClick={() => openUrl(r.url!)}><ExternalLink size={14} /> Abrir</button>}
              </div>
            </div>
          </motion.div>
        ))}
      </div>
      {target && (
        <div className="cm-compose">
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="ux-to">{NET_NAME[target.net]} · respondendo a {target.who}{to && <button onClick={() => setTo(null)}>×</button>}</div>
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Escreva sua resposta…" enterKeyHint="send"
              onKeyDown={(e) => { if (e.key === 'Enter') send(); }} aria-label="Resposta" />
          </div>
          <motion.button whileTap={{ scale: 0.88 }} className="cm-send" aria-label="Enviar" disabled={!text.trim() || busy} onClick={send}>
            {busy ? <Loader2 className="spin" size={18} /> : <Send size={18} />}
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
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [nets, setNets] = useState<Net[]>([]);
  const [subs, setSubs] = useState<string[]>(['UXDesign']);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  useEffect(() => { if (open) setNets(connected); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = <T,>(l: T[], v: T) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]);
  const needTitle = nets.includes('reddit') && !title.trim();
  const go = async () => {
    if (!text.trim() || !nets.length || needTitle || busy) return;
    setBusy(true);
    try {
      await publish({ title: title.trim(), text: text.trim(), nets, subs });
      haptic.success(); toast('Publicado. As respostas chegam em Conversas.');
      setTitle(''); setText(''); onClose();
    } catch (e) {
      const partial = (e as { partial?: Thread }).partial;
      toast((e as Error).message);
      if (partial) { setTitle(''); setText(''); onClose(); }
    } finally { setBusy(false); }
  };
  return (
    <Sheet open={open} onClose={onClose} title="Nova publicação" height="full" solid>
      <label className="lbl">Título {nets.includes('reddit') ? '(obrigatório no Reddit)' : '(opcional)'}</label>
      <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Feedback no meu portfólio de UX" maxLength={300} />
      <label className="lbl">Mensagem</label>
      <textarea className="field" value={text} onChange={(e) => setText(e.target.value)} rows={7}
        placeholder="Conte quem você é, o que quer trocar e como responder. Hashtags como #UX #UXDesign #UXBrasil ajudam no Bluesky e no Mastodon." />
      <div className="ux-chars">{[...text].length} · Bluesky corta em 300, Mastodon em 500</div>
      <label className="lbl">Publicar em</label>
      <div className="chips">
        {NETS.map((n) => (
          <button key={n} className={'pill' + (nets.includes(n) ? ' on' : '')} disabled={!acc[n]} onClick={() => setNets(toggle(nets, n))}>
            {NET_NAME[n]}{!acc[n] && ' · conectar em Contas'}
          </button>
        ))}
      </div>
      {nets.includes('reddit') && (
        <>
          <label className="lbl">Subreddits</label>
          <div className="chips">{SUBS.map((s) => <button key={s} className={'pill' + (subs.includes(s) ? ' on' : '')} onClick={() => setSubs(toggle(subs, s))}>r/{s}</button>)}</div>
          <p className="ux-note" style={{ textAlign: 'left' }}>Cada subreddit tem regras próprias (alguns pedem conta antiga ou karma). Se recusar, o erro aparece aqui.</p>
        </>
      )}
      <button className="pill big on wide" style={{ marginTop: 18 }} disabled={!text.trim() || !nets.length || needTitle || busy} onClick={go}>
        {busy ? <Loader2 className="spin" size={17} /> : <Send size={17} />} Publicar em {nets.length || 0} {nets.length === 1 ? 'rede' : 'redes'}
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
        <button className="pill" onClick={load} aria-label="Recarregar"><RefreshCw size={15} /></button>
      </div>
      {err && !list?.length && <p className="ux-note">{err}</p>}
      {!list && !err && <p className="ux-note"><Loader2 className="spin" size={20} /></p>}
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
                {canReply(t) && <button onClick={() => setTo(t)}><MessageSquareReply size={14} /> Responder</button>}
                <button onClick={() => openUrl(t.url)}><ExternalLink size={14} /> Abrir</button>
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
      }}>{busy ? <Loader2 className="spin" size={17} /> : <Send size={17} />} Responder</button>
    </Sheet>
  );
}

/* ───────── accounts ───────── */
const HOW: Record<Net, string> = {
  bsky: 'No app do Bluesky: Configurações → Privacidade e segurança → Senhas de app → Adicionar. Use essa senha aqui, nunca a principal.',
  masto: 'No seu servidor: Preferências → Desenvolvimento → Novo aplicativo, marque read e write, salve e copie "Seu token de acesso".',
  reddit: 'Em reddit.com/prefs/apps crie um app do tipo "script" (redirect: http://localhost). O client id fica embaixo do nome; o secret aparece ao lado.',
};
function AccountsView() {
  const acc = useUx((s) => s.acc);
  const [form, setForm] = useState<Net | null>(null);
  const confirm = useConfirm();
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <p className="ux-note" style={{ textAlign: 'left', margin: 0 }}>
        <KeyRound size={14} style={{ verticalAlign: -2 }} /> As credenciais ficam só neste celular. O app fala direto com cada rede, sem servidor no meio.
      </p>
      {NETS.map((n) => {
        const a = acc[n];
        const who = n === 'bsky' ? acc.bsky?.handle : n === 'masto' ? (acc.masto?.acct ? `@${acc.masto.acct}@${acc.masto.instance}` : acc.masto?.instance) : acc.reddit ? 'u/' + acc.reddit.username : '';
        return (
          <div key={n} className="ux-acc">
            <NetBadge net={n} />
            <div style={{ flex: 1, minWidth: 0 }}><b>{a ? who : 'Não conectado'}</b><span>{a ? 'Conectado' : HOW[n].split('.')[0]}</span></div>
            {a ? <button className="pill" aria-label={`Desconectar ${NET_NAME[n]}`} onClick={async () => {
              if (await confirm({ title: `Desconectar ${NET_NAME[n]}?`, message: 'As conversas continuam salvas; só param de atualizar.', confirm: 'Desconectar', destructive: true })) disconnect(n);
            }}><Unplug size={15} /></button>
              : <button className="pill on" onClick={() => setForm(n)}>Conectar</button>}
          </div>
        );
      })}
      <ConnectSheet net={form} onClose={() => setForm(null)} />
    </div>
  );
}
function ConnectSheet({ net, onClose }: { net: Net | null; onClose: () => void }) {
  const [v, setV] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const toast = useToast();
  useEffect(() => { setV(net === 'masto' ? { instance: 'mastodon.social' } : {}); setErr(''); }, [net]);
  const fields: [string, string, string?][] = net === 'bsky' ? [['handle', 'Usuário (ex.: voce.bsky.social)'], ['password', 'Senha de app', 'password']]
    : net === 'masto' ? [['instance', 'Servidor'], ['token', 'Token de acesso', 'password']]
    : [['clientId', 'Client id'], ['secret', 'Secret', 'password'], ['username', 'Usuário (sem u/)'], ['password', 'Senha', 'password']];
  const ready = fields.every(([k]) => v[k]?.trim());
  return (
    <Sheet open={!!net} onClose={onClose} title={net ? `Conectar ${NET_NAME[net]}` : ''} solid>
      {net && <p className="ux-note" style={{ textAlign: 'left' }}>{HOW[net]}</p>}
      {fields.map(([k, label, type]) => (
        <div key={k}><label className="lbl">{label}</label>
          <input className="field" type={type ?? 'text'} autoCapitalize="off" autoCorrect="off" value={v[k] ?? ''} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></div>
      ))}
      {err && <p className="sb-err">{err}</p>}
      <button className="pill big on wide" style={{ marginTop: 16 }} disabled={!ready || busy} onClick={async () => {
        if (!net) return;
        setBusy(true); setErr('');
        try { await connect(net, v as never); haptic.success(); toast(`${NET_NAME[net]} conectado`); onClose(); }
        catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
      }}>{busy ? <Loader2 className="spin" size={17} /> : null} Conectar</button>
    </Sheet>
  );
}

export const uxUnread = unreadCount;
export default Ux;
