import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft, Braces, ChevronRight, Code2, Globe, Shield, Type, Wrench, Copy, Download, File, FileCode2, FileText, Folder, FolderPlus, Image as ImageIcon, Loader2, Pencil, Play, Plus, Rocket, Save,
  Search, Send, Share, Trash2, X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Segmented, Sheet, spring, useConfirm, useToast } from '../glass/ui';
import { haptic, http } from '../lib/native';
import { CATS, findTools, saveResult, toolById, TOOLS, type Result, type Tool } from '../lib/tools';
import * as vfs from '../lib/vfs';

/* ───────── shell ───────── */
function VoidScreen({ title, sub, right, children }: { title: string; sub?: string; right?: ReactNode; children: ReactNode }) {
  return (
    <div className="vd screen">
      <header className="vd-head"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{right}</header>
      {children}
    </div>
  );
}
const copy = async (t: string, toast: (m: string) => void) => { try { await navigator.clipboard.writeText(t); haptic.light(); toast('Copiado'); } catch { toast('Não deu para copiar'); } };
const resultText = (r: Result) => (r.kind === 'rows' ? r.rows.map(([k, v]) => `${k}: ${v}`).join('\n') : r.kind === 'text' ? r.text : r.path);

/* ───────── Ferramentas ───────── */
const CAT_ICON = { Rede: Globe, Web: Code2, Segurança: Shield, Dados: Braces, Texto: Type, Utilidades: Wrench } as const;
const CatIcon = ({ cat }: { cat: Tool['cat'] }) => { const I = CAT_ICON[cat]; return <span className={'vd-dot c-' + cat.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()}><I size={14} strokeWidth={2.4} /></span>; };
export function Kit({ active }: { active: boolean }) {
  const [mode, setMode] = useState<'tools' | 'req'>('tools');
  const [q, setQ] = useState('');
  const [tool, setTool] = useState<Tool | null>(null);
  const list = useMemo(() => findTools(q), [q]);
  const recent = useMemo(() => { try { return (JSON.parse(localStorage.getItem('misanthropy.void.recent') || '[]') as string[]).map(toolById).filter(Boolean) as Tool[]; } catch { return []; } }, [tool]); // eslint-disable-line react-hooks/exhaustive-deps
  const open = (t: Tool) => {
    haptic.light(); setTool(t);
    try { const r = JSON.parse(localStorage.getItem('misanthropy.void.recent') || '[]') as string[]; localStorage.setItem('misanthropy.void.recent', JSON.stringify([t.id, ...r.filter((x) => x !== t.id)].slice(0, 6))); } catch { /* ok */ }
  };
  useEffect(() => { void vfs.ensure(); }, []);
  if (!active && !tool) { /* keep state; nothing to pause */ }
  return (
    <VoidScreen title="Ferramentas" sub={`${TOOLS.length} ferramentas · tudo roda no seu aparelho`}>
      <Segmented value={mode} onChange={setMode} label="Seção" options={[{ id: 'tools', label: 'Catálogo' }, { id: 'req', label: 'Requisições' }]} />
      {mode === 'tools' ? (
        <>
          <label className="vd-search"><Search size={17} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Pesquisar: ip, dns, clonar, senha…" enterKeyHint="search" aria-label="Pesquisar ferramentas" />{q && <button onClick={() => setQ('')} aria-label="Limpar"><X size={15} /></button>}</label>
          {!q && recent.length > 0 && (
            <>
              <h2 className="vd-sec">Recentes</h2>
              <div className="vd-chips">{recent.map((t) => <button key={t.id} className="vd-chip" onClick={() => open(t)}>{t.name}</button>)}</div>
            </>
          )}
          {(q ? [null] : CATS).map((cat) => {
            const items = q ? list : list.filter((t) => t.cat === cat);
            if (!items.length) return q ? <p key="none" className="vd-empty">Nenhuma ferramenta para “{q}”.</p> : null;
            return (
              <section key={cat ?? 'q'}>
                {cat && <h2 className="vd-sec">{cat}</h2>}
                <div className="vd-list">
                  {items.map((t, i) => (
                    <motion.button key={t.id} className="vd-row" onClick={() => open(t)} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: Math.min(i, 8) * 0.02 }}>
                      <CatIcon cat={t.cat} />
                      <span className="vd-row-t"><b>{t.name}</b><small>{t.desc}</small></span>
                      <ChevronRight size={17} className="vd-chev" />
                    </motion.button>
                  ))}
                </div>
              </section>
            );
          })}
        </>
      ) : <Requests />}
      <ToolSheet tool={tool} onClose={() => setTool(null)} />
    </VoidScreen>
  );
}

function ToolSheet({ tool, onClose }: { tool: Tool | null; onClose: () => void }) {
  const [v, setV] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const [err, setErr] = useState('');
  const [ms, setMs] = useState(0);
  const toast = useToast();
  useEffect(() => { setV(Object.fromEntries((tool?.fields ?? []).filter((f) => f.options).map((f) => [f.key, f.options![0]]))); setRes(null); setErr(''); }, [tool]);
  const run = async () => {
    if (!tool || busy) return;
    setBusy(true); setErr(''); setRes(null);
    const t0 = performance.now();
    try { const r = await tool.run(v); setRes(r); haptic.success(); } catch (e) { setErr((e as Error).message || 'Falhou'); haptic.warn(); }
    finally { setMs(performance.now() - t0); setBusy(false); }
  };
  useEffect(() => { if (tool && !tool.fields.length) void run(); }, [tool]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Sheet open={!!tool} onClose={onClose} title={tool?.name} height="full" solid>
      {tool && (
        <div className="vd-tool">
          <p className="vd-tool-d">{tool.desc}</p>
          {tool.fields.map((f) => (
            <div key={f.key}>
              <label className="lbl">{f.label}</label>
              {f.options ? (
                <div className="vd-chips">{f.options.map((o) => <button key={o} className={'vd-chip' + (v[f.key] === o ? ' on' : '')} onClick={() => setV({ ...v, [f.key]: o })}>{o}</button>)}</div>
              ) : f.area ? (
                <textarea className="field vd-mono" rows={5} value={v[f.key] ?? ''} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} placeholder={f.placeholder} spellCheck={false} />
              ) : (
                <input className="field" value={v[f.key] ?? ''} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} placeholder={f.placeholder} autoCapitalize="off" autoCorrect="off" spellCheck={false}
                  enterKeyHint="go" onKeyDown={(e) => { if (e.key === 'Enter') void run(); }} />
              )}
            </div>
          ))}
          <button className="vd-run" onClick={run} disabled={busy}>{busy ? <Loader2 className="spin" size={18} /> : <Play size={17} fill="currentColor" />} {busy ? 'Executando…' : 'Executar'}</button>
          <AnimatePresence mode="wait">
            {err && <motion.p key="e" className="vd-err" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{err}</motion.p>}
            {res && (
              <motion.div key="r" className="vd-res" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={spring}>
                <div className="vd-res-bar"><span>Resultado · {Math.round(ms)} ms</span>
                  <button onClick={() => copy(resultText(res), toast)} aria-label="Copiar"><Copy size={16} /></button>
                  <button onClick={async () => { const p = await saveResult(tool, res); toast('Salvo em ' + p); }} aria-label="Salvar"><Save size={16} /></button>
                </div>
                <ResultView r={res} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </Sheet>
  );
}

function ResultView({ r }: { r: Result }) {
  if (r.kind === 'rows') return <dl className="vd-kv">{r.rows.map(([k, v], i) => <div key={i}><dt>{k}</dt><dd translate="no">{v}</dd></div>)}</dl>;
  if (r.kind === 'text') return <pre className="vd-pre" translate="no">{r.text}</pre>;
  return (
    <div className="vd-file">
      <FileCode2 size={26} />
      <div><b>{r.path.split('/').pop()}</b><small>{vfs.fmtSize(r.size)}{r.note ? ' · ' + r.note : ''}</small></div>
      <button onClick={() => vfs.exportFile(r.path)} aria-label="Exportar"><Share size={18} /></button>
    </div>
  );
}

/* ───────── Requisições ───────── */
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'] as const;
function Requests() {
  const [m, setM] = useState<(typeof METHODS)[number]>('GET');
  const [u, setU] = useState('https://httpbin.org/anything');
  const [hs, setHs] = useState('Accept: application/json');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ status: number; ms: number; headers: Record<string, string>; body: string } | null>(null);
  const [tab, setTab] = useState<'body' | 'headers'>('body');
  const toast = useToast();
  const send = async () => {
    setBusy(true);
    const t0 = performance.now();
    try {
      const headers = Object.fromEntries(hs.split('\n').map((l) => l.split(':')).filter((p) => p.length > 1 && p[0].trim()).map(([k, ...v]) => [k.trim(), v.join(':').trim()]));
      const r = await http(/^https?:\/\//.test(u) ? u : 'https://' + u, { method: m, headers, body: m === 'GET' || m === 'HEAD' ? undefined : body, timeout: 30000 });
      let b = typeof r.data === 'string' ? r.data : JSON.stringify(r.data);
      try { b = JSON.stringify(JSON.parse(b), null, 2); } catch { /* not json */ }
      setRes({ status: r.status, ms: performance.now() - t0, headers: r.headers ?? {}, body: b });
      haptic.success();
    } catch (e) { toast((e as Error).message); haptic.warn(); } finally { setBusy(false); }
  };
  const cls = !res ? '' : res.status < 300 ? 'ok' : res.status < 400 ? 'mid' : 'bad';
  return (
    <div className="vd-req">
      <div className="vd-chips">{METHODS.map((x) => <button key={x} className={'vd-chip' + (m === x ? ' on' : '')} onClick={() => setM(x)}>{x}</button>)}</div>
      <input className="field vd-mono" value={u} onChange={(e) => setU(e.target.value)} placeholder="https://api.exemplo.com/…" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
      <label className="lbl">Cabeçalhos (um por linha)</label>
      <textarea className="field vd-mono" rows={3} value={hs} onChange={(e) => setHs(e.target.value)} spellCheck={false} />
      {m !== 'GET' && m !== 'HEAD' && <><label className="lbl">Corpo</label><textarea className="field vd-mono" rows={5} value={body} onChange={(e) => setBody(e.target.value)} placeholder='{"chave": "valor"}' spellCheck={false} /></>}
      <button className="vd-run" onClick={send} disabled={busy || !u.trim()}>{busy ? <Loader2 className="spin" size={18} /> : <Send size={17} />} Enviar</button>
      {res && (
        <motion.div className="vd-res" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
          <div className="vd-res-bar"><span className={'vd-status ' + cls}>{res.status}</span><span>{Math.round(res.ms)} ms · {vfs.fmtSize(res.body.length)}</span>
            <button onClick={() => copy(res.body, toast)} aria-label="Copiar"><Copy size={16} /></button>
            <button onClick={async () => { const n = await vfs.freeName('respostas', `resposta-${Date.now()}.txt`); await vfs.writeText('respostas/' + n, res.body); toast('Salvo em respostas/' + n); }} aria-label="Salvar"><Save size={16} /></button>
          </div>
          <Segmented value={tab} onChange={setTab} label="Seção" options={[{ id: 'body', label: 'Corpo' }, { id: 'headers', label: `Cabeçalhos (${Object.keys(res.headers).length})` }]} />
          {tab === 'body' ? <pre className="vd-pre" translate="no">{res.body.slice(0, 200000) || '(vazio)'}</pre>
            : <dl className="vd-kv">{Object.entries(res.headers).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
        </motion.div>
      )}
    </div>
  );
}

/* ───────── Console ───────── */
interface Line { k: 'in' | 'out' | 'err' | 'ok'; t: string }
interface Theme { fg: string; bg: string; size: number; wall?: string; dim: number }
const THEME_KEY = 'misanthropy.void.term';
const DEF: Theme = { fg: '#30d158', bg: '#000000', size: 13, dim: 0.6 };
const PRESETS: [string, string][] = [['#30d158', 'Verde'], ['#ffffff', 'Branco'], ['#64d2ff', 'Ciano'], ['#ff9f0a', 'Âmbar'], ['#bf5af2', 'Roxo'], ['#ff375f', 'Rosa']];
const ALIAS: Record<string, string> = { ip: 'ip', myip: 'myip', dns: 'dns', rdns: 'rdns', whois: 'whois', subs: 'subs', ping: 'latency', headers: 'headers', sec: 'sechead', meta: 'meta', links: 'links', robots: 'robots', ssl: 'ssl', clone: 'clone', wget: 'download', mac: 'mac', cep: 'cep', cnpj: 'cnpj', hash: 'hash', jwt: 'jwt', uuid: 'uuid', pass: 'pass', b64: 'b64', gh: 'gh', unshort: 'unshort', time: 'time' };

export function Term({ active }: { active: boolean }) {
  const [lines, setLines] = useState<Line[]>([{ k: 'ok', t: 'Void shell · digite help' }]);
  const [inp, setInp] = useState('');
  const [cwd, setCwd] = useState('');
  const [busy, setBusy] = useState(false);
  const [theme, setTheme] = useState<Theme>(() => { try { return { ...DEF, ...JSON.parse(localStorage.getItem(THEME_KEY) || '{}') }; } catch { return DEF; } });
  const [edit, setEdit] = useState(false);
  const hist = useRef<string[]>([]);
  const hi = useRef(-1);
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const toast = useToast();
  useEffect(() => { try { localStorage.setItem(THEME_KEY, JSON.stringify(theme)); } catch { toast('Papel de parede grande demais'); } }, [theme]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [lines]);
  const out = (t: string, k: Line['k'] = 'out') => setLines((l) => [...l, ...t.split('\n').map((x) => ({ k, t: x }))].slice(-2000));
  const path = (p?: string) => { if (!p) return cwd; const parts = (p.startsWith('/') ? '' : cwd).split('/').filter(Boolean); for (const s of p.split('/')) { if (s === '..') parts.pop(); else if (s && s !== '.') parts.push(s); } return parts.join('/'); };

  const exec = async (raw: string) => {
    const line = raw.trim();
    out(`${cwd || '~'} $ ${line}`, 'in');
    if (!line) return;
    hist.current = [line, ...hist.current.filter((x) => x !== line)].slice(0, 100); hi.current = -1;
    const [cmd, ...args] = line.match(/"[^"]*"|\S+/g)!.map((x) => x.replace(/^"|"$/g, ''));
    const rest = args.join(' ');
    try {
      switch (cmd) {
        case 'help': out([
          'arquivos   ls [dir] · cd <dir> · cat <arq> · rm <arq> · mkdir <dir> · mv <de> <para> · pwd · du',
          'rede       ' + Object.keys(ALIAS).join(' '),
          'http       curl [-X MÉTODO] [-H "K: V"] [-d corpo] <url>',
          'outros     echo · date · clear · history · tools · theme',
        ].join('\n')); break;
        case 'clear': setLines([]); break;
        case 'echo': out(rest); break;
        case 'date': out(new Date().toString()); break;
        case 'pwd': out('/' + cwd); break;
        case 'history': out(hist.current.slice().reverse().map((h, i) => `${i + 1}  ${h}`).join('\n')); break;
        case 'tools': out(TOOLS.map((t) => `${t.id.padEnd(9)} ${t.name}`).join('\n')); break;
        case 'theme': setEdit(true); break;
        case 'ls': { const l = await vfs.list(path(args[0])); out(l.length ? l.map((e) => (e.dir ? e.name + '/' : `${e.name}  ${vfs.fmtSize(e.size)}`)).join('\n') : '(vazio)'); break; }
        case 'cd': { const p = path(args[0] ?? '/'); await vfs.list(p); setCwd(p); break; }
        case 'cat': out((await vfs.readText(path(args[0]))).slice(0, 100000)); break;
        case 'rm': await vfs.remove(path(args[0]), args.includes('-r')); out('removido', 'ok'); break;
        case 'mkdir': await vfs.mkdir(path(args[0])); out('criado', 'ok'); break;
        case 'mv': await vfs.rename(path(args[0]), path(args[1])); out('movido', 'ok'); break;
        case 'du': { const u = await vfs.usage(); out(`${u.files} arquivos · ${vfs.fmtSize(u.bytes)}`); break; }
        case 'curl': {
          let method = 'GET', data: string | undefined, target = '';
          const headers: Record<string, string> = {};
          for (let i = 0; i < args.length; i++) {
            if (args[i] === '-X') method = args[++i].toUpperCase();
            else if (args[i] === '-H') { const [k, ...v] = args[++i].split(':'); headers[k.trim()] = v.join(':').trim(); }
            else if (args[i] === '-d') { data = args[++i]; if (method === 'GET') method = 'POST'; }
            else target = args[i];
          }
          const r = await http(/^https?:/.test(target) ? target : 'https://' + target, { method: method as 'GET', headers, body: data, timeout: 30000 });
          out(`HTTP ${r.status}`, r.status < 400 ? 'ok' : 'err');
          out((typeof r.data === 'string' ? r.data : JSON.stringify(r.data, null, 2)).slice(0, 60000));
          break;
        }
        default: {
          const t = toolById(ALIAS[cmd] ?? cmd);
          if (!t) { out(`comando não encontrado: ${cmd} (digite help)`, 'err'); break; }
          const v: Record<string, string> = {};
          t.fields.forEach((f, i) => { v[f.key] = i === t.fields.length - 1 ? args.slice(i).join(' ') : args[i] ?? ''; if (f.options && !v[f.key]) v[f.key] = f.options[0]; });
          setBusy(true);
          const r = await t.run(v);
          out(r.kind === 'rows' ? r.rows.map(([k, x]) => `${k.padEnd(14)} ${x}`).join('\n') : r.kind === 'text' ? r.text : `salvo em ${r.path} (${vfs.fmtSize(r.size)})${r.note ? ' · ' + r.note : ''}`, r.kind === 'file' ? 'ok' : 'out');
        }
      }
    } catch (e) { out((e as Error).message || 'erro', 'err'); } finally { setBusy(false); }
  };

  return (
    <div className="vd-term" style={{ '--fg': theme.fg, '--tbg': theme.bg, fontSize: theme.size } as React.CSSProperties} onClick={() => field.current?.focus()}>
      {theme.wall && <div className="vd-wall" style={{ backgroundImage: `url(${theme.wall})`, opacity: 1 - theme.dim }} />}
      <div className="vd-term-top"><span>{cwd ? '/' + cwd : '~'}</span><button onClick={(e) => { e.stopPropagation(); setEdit(true); }} aria-label="Personalizar console"><Pencil size={15} /></button></div>
      <div className="vd-term-out" ref={box} translate="no">
        {lines.map((l, i) => <div key={i} className={'vd-l ' + l.k}>{l.t || ' '}</div>)}
        <div className="vd-l in vd-prompt">
          <span>{cwd || '~'} $</span>
          <input ref={field} value={inp} onChange={(e) => setInp(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} enterKeyHint="send" aria-label="Comando" disabled={busy} autoFocus={active}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { const c = inp; setInp(''); void exec(c); }
              else if (e.key === 'ArrowUp') { hi.current = Math.min(hist.current.length - 1, hi.current + 1); setInp(hist.current[hi.current] ?? ''); e.preventDefault(); }
              else if (e.key === 'ArrowDown') { hi.current = Math.max(-1, hi.current - 1); setInp(hist.current[hi.current] ?? ''); }
            }} />
          {busy && <Loader2 className="spin" size={14} />}
        </div>
      </div>
      <div className="vd-keys" onClick={(e) => e.stopPropagation()}>
        {['ls', 'cd ..', 'myip', 'help', 'clear', '↑'].map((k) => (
          <button key={k} onClick={() => { if (k === '↑') { hi.current = Math.min(hist.current.length - 1, hi.current + 1); setInp(hist.current[hi.current] ?? ''); } else void exec(k); field.current?.focus(); }}>{k}</button>
        ))}
      </div>
      <Sheet open={edit} onClose={() => setEdit(false)} title="Personalizar console" solid>
        <label className="lbl">Cor da fonte</label>
        <div className="vd-swatches">{PRESETS.map(([c, n]) => <button key={c} aria-label={n} className={theme.fg === c ? 'on' : ''} style={{ background: c }} onClick={() => setTheme({ ...theme, fg: c })} />)}
          <input type="color" value={theme.fg} onChange={(e) => setTheme({ ...theme, fg: e.target.value })} aria-label="Outra cor" /></div>
        <label className="lbl">Fundo</label>
        <div className="vd-swatches">{['#000000', '#0b0b0f', '#0a1a10', '#10081c', '#1a0a0a'].map((c) => <button key={c} className={theme.bg === c ? 'on' : ''} style={{ background: c }} onClick={() => setTheme({ ...theme, bg: c })} aria-label={c} />)}</div>
        <label className="lbl">Tamanho da fonte · {theme.size}px</label>
        <input type="range" min={10} max={20} value={theme.size} onChange={(e) => setTheme({ ...theme, size: Number(e.target.value) })} className="vd-range" />
        <label className="lbl">Papel de parede</label>
        <div className="vd-chips">
          <label className="vd-chip"><ImageIcon size={15} /> Escolher foto
            <input type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; setTheme({ ...theme, wall: await shrink(f) }); }} /></label>
          {theme.wall && <button className="vd-chip" onClick={() => setTheme({ ...theme, wall: undefined })}>Remover</button>}
        </div>
        {theme.wall && <><label className="lbl">Escurecer · {Math.round(theme.dim * 100)}%</label><input type="range" min={0} max={95} value={theme.dim * 100} onChange={(e) => setTheme({ ...theme, dim: Number(e.target.value) / 100 })} className="vd-range" /></>}
        <button className="vd-chip" style={{ marginTop: 16 }} onClick={() => setTheme(DEF)}>Restaurar padrão</button>
      </Sheet>
    </div>
  );
}
/** wallpapers are stored in localStorage: scale to 900px JPEG so they fit */
async function shrink(f: File): Promise<string> {
  const img = await createImageBitmap(f);
  const s = Math.min(1, 900 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.78);
}

/* ───────── Arquivos (MT Manager, simplificado) ───────── */
const icon = (n: string) => (/\.(png|jpe?g|gif|webp|svg)$/i.test(n) ? ImageIcon : /\.(html?|css|js|ts|json|xml|py|sh)$/i.test(n) ? FileCode2 : /\.(txt|md)$/i.test(n) ? FileText : File);
export function Files({ active }: { active: boolean }) {
  const [cwd, setCwd] = useState('');
  const [list, setList] = useState<vfs.Entry[] | null>(null);
  const [open, setOpen] = useState<{ path: string; text: string } | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [menu, setMenu] = useState<vfs.Entry | null>(null);
  const [usage, setUsage] = useState('');
  const toast = useToast();
  const confirm = useConfirm();
  const load = async (p = cwd) => {
    try { await vfs.ensure(); setList(await vfs.list(p)); const u = await vfs.usage(); setUsage(`${u.files} arquivos · ${vfs.fmtSize(u.bytes)}`); } catch (e) { toast((e as Error).message); setList([]); }
  };
  useEffect(() => { if (active) void load(); }, [active, cwd]); // eslint-disable-line react-hooks/exhaustive-deps
  const crumbs = cwd ? cwd.split('/') : [];
  const tap = async (e: vfs.Entry) => {
    haptic.light();
    if (e.dir) { setCwd(e.path); return; }
    if (/\.html?$/i.test(e.name)) { setPreview(await vfs.readText(e.path)); return; }
    if (/\.(png|jpe?g|gif|webp|zip|pdf|mp3|mp4|apk)$/i.test(e.name)) { setMenu(e); return; }
    try { setOpen({ path: e.path, text: await vfs.readText(e.path) }); } catch { setMenu(e); }
  };
  const create = async (dir: boolean) => {
    const name = window.prompt(dir ? 'Nome da pasta' : 'Nome do arquivo', dir ? 'nova-pasta' : 'novo.txt')?.trim();
    if (!name || /[/\\]/.test(name)) return;
    const p = cwd ? `${cwd}/${name}` : name;
    if (dir) await vfs.mkdir(p); else await vfs.writeText(p, '');
    void load();
  };
  return (
    <VoidScreen title="Arquivos" sub={usage || 'Armazenamento do app no seu celular'}
      right={<div className="vd-actions"><button onClick={() => create(true)} aria-label="Nova pasta"><FolderPlus size={19} /></button><button onClick={() => create(false)} aria-label="Novo arquivo"><Plus size={20} /></button></div>}>
      <nav className="vd-crumbs" aria-label="Caminho">
        <button onClick={() => setCwd('')} className={!cwd ? 'on' : ''}>Void</button>
        {crumbs.map((c, i) => <span key={i}><ChevronRight size={13} /><button className={i === crumbs.length - 1 ? 'on' : ''} onClick={() => setCwd(crumbs.slice(0, i + 1).join('/'))}>{c}</button></span>)}
      </nav>
      {cwd && <button className="vd-row vd-up" onClick={() => setCwd(crumbs.slice(0, -1).join('/'))}><ArrowLeft size={17} /><span className="vd-row-t"><b>..</b></span></button>}
      {!list ? <p className="vd-empty"><Loader2 className="spin" size={20} /></p> : !list.length ? <p className="vd-empty">Pasta vazia.</p> : (
        <div className="vd-list">
          {list.map((e) => {
            const I = e.dir ? Folder : icon(e.name);
            return (
              <button key={e.path} className="vd-row" onClick={() => tap(e)} onContextMenu={(ev) => { ev.preventDefault(); haptic.medium(); setMenu(e); }}>
                <I size={21} className={e.dir ? 'vd-folder' : 'vd-fileic'} />
                <span className="vd-row-t"><b translate="no">{e.name}</b><small>{e.dir ? 'Pasta' : vfs.fmtSize(e.size)}{e.mtime ? ' · ' + new Date(e.mtime).toLocaleDateString('pt-BR') : ''}</small></span>
                <span className="vd-more" onClick={(ev) => { ev.stopPropagation(); setMenu(e); }} role="button" aria-label="Opções">···</span>
              </button>
            );
          })}
        </div>
      )}
      <Sheet open={!!menu} onClose={() => setMenu(null)} title={menu?.name} solid>
        {menu && (
          <div className="vd-menu">
            {!menu.dir && <button onClick={() => { void vfs.exportFile(menu.path); setMenu(null); }}><Share size={18} /> Exportar / compartilhar</button>}
            <button onClick={async () => { const n = window.prompt('Novo nome', menu.name)?.trim(); if (n && !/[/\\]/.test(n)) { await vfs.rename(menu.path, menu.path.replace(/[^/]+$/, n)); setMenu(null); void load(); } }}><Pencil size={18} /> Renomear</button>
            <button className="danger" onClick={async () => { if (await confirm({ title: `Apagar ${menu.name}?`, message: menu.dir ? 'A pasta e tudo dentro dela.' : 'Não dá para desfazer.', confirm: 'Apagar', destructive: true })) { await vfs.remove(menu.path, menu.dir); setMenu(null); void load(); } }}><Trash2 size={18} /> Apagar</button>
          </div>
        )}
      </Sheet>
      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.path.split('/').pop()} height="full" solid
        right={open && <button className="vd-save" onClick={async () => { await vfs.writeText(open.path, open.text); haptic.success(); toast('Salvo'); void load(); }}><Save size={17} /></button>}>
        {open && <textarea className="vd-editor" value={open.text} onChange={(e) => setOpen({ ...open, text: e.target.value })} spellCheck={false} autoCapitalize="off" autoCorrect="off" />}
      </Sheet>
      <Sheet open={preview !== null} onClose={() => setPreview(null)} title="Visualizar" height="full" solid>
        {preview !== null && <iframe className="vd-preview" srcDoc={preview} sandbox="" title="Prévia" />}
      </Sheet>
    </VoidScreen>
  );
}

/* ───────── Estúdio: Docs, Mapa mental, Synth, Deploy ───────── */
export function Studio({ active }: { active: boolean }) {
  const [tab, setTab] = useState<'docs' | 'map' | 'synth' | 'deploy'>('docs');
  return (
    <VoidScreen title="Estúdio" sub="Escrever, mapear, tocar e publicar">
      <Segmented value={tab} onChange={setTab} label="Seção" options={[{ id: 'docs', label: 'Docs' }, { id: 'map', label: 'Mapa' }, { id: 'synth', label: 'Synth' }, { id: 'deploy', label: 'Deploy' }]} />
      <div className="vd-studio">
        {tab === 'docs' && <Docs />}
        {tab === 'map' && <MindMap />}
        {tab === 'synth' && <Synth active={active} />}
        {tab === 'deploy' && <Deploy />}
      </div>
    </VoidScreen>
  );
}

/* minimal, safe markdown: escape first, then headings, bold, italics, code, lists, links */
function md(src: string) {
  const esc = src.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const inline = (s: string) => s.replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*([^*]+)\*/g, '<i>$1</i>')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  let html = '', list = false, code = false;
  for (const l of esc.split('\n')) {
    if (l.startsWith('```')) { html += code ? '</pre>' : '<pre>'; code = !code; continue; }
    if (code) { html += l + '\n'; continue; }
    const li = /^\s*[-*] (.*)/.exec(l);
    if (li) { if (!list) { html += '<ul>'; list = true; } html += `<li>${inline(li[1])}</li>`; continue; }
    if (list) { html += '</ul>'; list = false; }
    const h = /^(#{1,3}) (.*)/.exec(l);
    html += h ? `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>` : l.trim() ? `<p>${inline(l)}</p>` : '';
  }
  return html + (list ? '</ul>' : '') + (code ? '</pre>' : '');
}
function Docs() {
  const [docs, setDocs] = useState<vfs.Entry[]>([]);
  const [cur, setCur] = useState<{ name: string; text: string } | null>(null);
  const [view, setView] = useState(false);
  const toast = useToast();
  const load = async () => { await vfs.ensure(); setDocs((await vfs.list('docs')).filter((e) => !e.dir)); };
  useEffect(() => { void load(); }, []);
  const save = async (c = cur) => { if (!c) return; await vfs.writeText('docs/' + c.name, c.text); void load(); };
  // autosave while typing, a beat after the last key
  useEffect(() => { if (!cur) return; const t = setTimeout(() => void save(), 800); return () => clearTimeout(t); }, [cur?.text]); // eslint-disable-line react-hooks/exhaustive-deps
  if (cur) return (
    <div className="vd-doc">
      <div className="vd-doc-bar">
        <button onClick={() => { void save(); setCur(null); }} aria-label="Voltar"><ArrowLeft size={18} /></button>
        <input value={cur.name.replace(/\.md$/, '')} onChange={(e) => setCur({ ...cur, name: e.target.value.replace(/[/\\]/g, '') + '.md' })} aria-label="Título" />
        <button onClick={() => setView(!view)}>{view ? 'Editar' : 'Ver'}</button>
        <button onClick={() => vfs.exportFile('docs/' + cur.name)} aria-label="Exportar"><Share size={17} /></button>
      </div>
      {view ? <article className="vd-md" dangerouslySetInnerHTML={{ __html: md(cur.text) }} />
        : <textarea className="vd-editor" value={cur.text} onChange={(e) => setCur({ ...cur, text: e.target.value })} placeholder={'# Título\n\nEscreva em markdown: **negrito**, *itálico*, - listas, `código`'} />}
    </div>
  );
  return (
    <>
      <button className="vd-run" onClick={async () => { const name = await vfs.freeName('docs', 'Sem título.md'); setCur({ name, text: '' }); }}><Plus size={18} /> Novo documento</button>
      {!docs.length ? <p className="vd-empty">Nenhum documento ainda.</p> : (
        <div className="vd-list">{docs.map((d) => (
          <button key={d.path} className="vd-row" onClick={async () => { try { setCur({ name: d.name, text: await vfs.readText(d.path) }); } catch (e) { toast((e as Error).message); } }}>
            <FileText size={20} className="vd-fileic" /><span className="vd-row-t"><b>{d.name.replace(/\.md$/, '')}</b><small>{vfs.fmtSize(d.size)}</small></span><ChevronRight size={17} className="vd-chev" />
          </button>))}</div>
      )}
    </>
  );
}

interface MNode { t: string; kids: MNode[]; x: number; y: number }
const MAP_KEY = 'misanthropy.void.map';
function MindMap() {
  const [src, setSrc] = useState(() => localStorage.getItem(MAP_KEY) ?? 'Projeto\n  Ideias\n    Música\n    Ferramentas\n  Tarefas\n    Lançar v1.0.26\n    Testar\n  Pessoas');
  const toast = useToast();
  useEffect(() => { localStorage.setItem(MAP_KEY, src); }, [src]);
  // indentation = depth; leaves get stacked rows, parents center on their children
  const { root, w, h } = useMemo(() => {
    const root: MNode = { t: '', kids: [], x: 0, y: 0 };
    const stack: [number, MNode][] = [[-1, root]];
    for (const l of src.split('\n')) {
      if (!l.trim()) continue;
      const d = l.match(/^\s*/)![0].replace(/\t/g, '  ').length;
      while (stack.length > 1 && stack[stack.length - 1][0] >= d) stack.pop();
      const n: MNode = { t: l.trim(), kids: [], x: 0, y: 0 };
      stack[stack.length - 1][1].kids.push(n); stack.push([d, n]);
    }
    let row = 0, maxX = 0;
    const place = (n: MNode, depth: number): number => {
      n.x = depth * 150;
      maxX = Math.max(maxX, n.x);
      if (!n.kids.length) { n.y = row++ * 44 + 30; return n.y; }
      const ys = n.kids.map((k) => place(k, depth + 1));
      n.y = (ys[0] + ys[ys.length - 1]) / 2;
      return n.y;
    };
    root.kids.forEach((k) => place(k, 0));
    return { root, w: maxX + 190, h: Math.max(row, 1) * 44 + 30 };
  }, [src]);
  const svg = useRef<SVGSVGElement>(null);
  const draw = (n: MNode, depth: number): ReactNode[] => n.kids.flatMap((k, i) => [
    n.t ? <path key={`e${k.x}-${k.y}-${i}`} d={`M${n.x + 130},${n.y} C${n.x + 145},${n.y} ${k.x - 15},${k.y} ${k.x},${k.y}`} className={'mm-e d' + Math.min(depth, 3)} /> : null,
    <g key={`n${k.x}-${k.y}-${i}`} transform={`translate(${k.x},${k.y})`}><rect x={0} y={-15} rx={15} width={130} height={30} className={'mm-n d' + Math.min(depth, 3)} /><text x={65} y={5} textAnchor="middle">{k.t.length > 18 ? k.t.slice(0, 17) + '…' : k.t}</text></g>,
    ...draw(k, depth + 1),
  ]);
  const exportSvg = async () => {
    if (!svg.current) return;
    const s = `<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" style="background:#000;font-family:system-ui"><style>.mm-e{fill:none;stroke:#3a3a3c;stroke-width:1.6}.mm-n{fill:#1c1c1e}.mm-n.d0{fill:#0a84ff}text{fill:#fff;font-size:12px}</style>${svg.current.innerHTML}</svg>`;
    const name = await vfs.freeName('mapas', 'mapa.svg');
    await vfs.writeText('mapas/' + name, s);
    toast('Salvo em mapas/' + name);
    void vfs.exportFile('mapas/' + name);
  };
  return (
    <>
      <div className="vd-map"><svg ref={svg} width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Mapa mental">{draw(root, 0)}</svg></div>
      <label className="lbl">Estrutura (recue com espaços para criar galhos)</label>
      <textarea className="field vd-mono" rows={8} value={src} onChange={(e) => setSrc(e.target.value)} spellCheck={false} />
      <button className="vd-run" onClick={exportSvg}><Download size={17} /> Exportar SVG</button>
    </>
  );
}

const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
function Synth({ active }: { active: boolean }) {
  const [wave, setWave] = useState<OscillatorType>('sawtooth');
  const [oct, setOct] = useState(4);
  const [cut, setCut] = useState(2400);
  const [rel, setRel] = useState(0.4);
  const [echo, setEcho] = useState(0.25);
  const ctx = useRef<{ ac: AudioContext; out: GainNode; filt: BiquadFilterNode; dly: DelayNode; fb: GainNode; an: AnalyserNode } | null>(null);
  const voices = useRef(new Map<number, { o: OscillatorNode; g: GainNode }>());
  const cv = useRef<HTMLCanvasElement>(null);
  const graph = () => {
    if (ctx.current) return ctx.current;
    const ac = new AudioContext();
    const out = ac.createGain(); out.gain.value = 0.6;
    const filt = ac.createBiquadFilter(); filt.type = 'lowpass'; filt.Q.value = 6;
    const dly = ac.createDelay(1); dly.delayTime.value = 0.28;
    const fb = ac.createGain();
    const an = ac.createAnalyser(); an.fftSize = 1024;
    filt.connect(out); filt.connect(dly); dly.connect(fb); fb.connect(dly); fb.connect(out); out.connect(an); an.connect(ac.destination);
    return (ctx.current = { ac, out, filt, dly, fb, an });
  };
  useEffect(() => { if (ctx.current) { ctx.current.filt.frequency.value = cut; ctx.current.fb.gain.value = echo; } }, [cut, echo]);
  useEffect(() => { if (!active) { ctx.current?.ac.suspend(); } return undefined; }, [active]);
  useEffect(() => () => { void ctx.current?.ac.close(); }, []);
  // oscilloscope, only while visible
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const buf = new Uint8Array(1024);
    const tick = () => {
      const c = cv.current, g = ctx.current;
      if (c && g) {
        const x = c.getContext('2d')!;
        g.an.getByteTimeDomainData(buf);
        x.clearRect(0, 0, c.width, c.height); x.strokeStyle = '#0a84ff'; x.lineWidth = 2; x.beginPath();
        for (let i = 0; i < buf.length; i++) { const px = (i / buf.length) * c.width, py = (buf[i] / 255) * c.height; if (i) x.lineTo(px, py); else x.moveTo(px, py); }
        x.stroke();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active]);
  const on = (id: number, semi: number) => {
    const g = graph();
    void g.ac.resume();
    g.filt.frequency.value = cut; g.fb.gain.value = echo;
    const o = g.ac.createOscillator(); o.type = wave; o.frequency.value = 440 * 2 ** ((semi + (oct - 4) * 12 - 9) / 12);
    const v = g.ac.createGain(); v.gain.setValueAtTime(0, g.ac.currentTime); v.gain.linearRampToValueAtTime(0.35, g.ac.currentTime + 0.012);
    o.connect(v); v.connect(g.filt); o.start();
    voices.current.get(id)?.o.stop();
    voices.current.set(id, { o, g: v });
    haptic.light();
  };
  const off = (id: number) => {
    const vc = voices.current.get(id), g = ctx.current;
    if (!vc || !g) return;
    vc.g.gain.cancelScheduledValues(g.ac.currentTime); vc.g.gain.setValueAtTime(vc.g.gain.value, g.ac.currentTime);
    vc.g.gain.linearRampToValueAtTime(0, g.ac.currentTime + rel); vc.o.stop(g.ac.currentTime + rel + 0.02);
    voices.current.delete(id);
  };
  const keys = Array.from({ length: 17 }, (_, i) => i);
  return (
    <div className="vd-synth">
      <canvas ref={cv} width={600} height={90} className="vd-scope" />
      <div className="vd-chips">{(['sine', 'triangle', 'sawtooth', 'square'] as OscillatorType[]).map((x) => <button key={x} className={'vd-chip' + (wave === x ? ' on' : '')} onClick={() => setWave(x)}>{{ sine: 'Seno', triangle: 'Triângulo', sawtooth: 'Serra', square: 'Quadrada' }[x as 'sine']}</button>)}</div>
      <div className="vd-knobs">
        <label>Filtro <input type="range" min={120} max={12000} value={cut} onChange={(e) => setCut(Number(e.target.value))} className="vd-range" /></label>
        <label>Release <input type="range" min={0.05} max={2} step={0.05} value={rel} onChange={(e) => setRel(Number(e.target.value))} className="vd-range" /></label>
        <label>Eco <input type="range" min={0} max={0.7} step={0.01} value={echo} onChange={(e) => setEcho(Number(e.target.value))} className="vd-range" /></label>
        <div className="vd-oct"><button onClick={() => setOct(Math.max(1, oct - 1))}>−</button><span>Oitava {oct}</span><button onClick={() => setOct(Math.min(7, oct + 1))}>+</button></div>
      </div>
      <div className="vd-kb" onContextMenu={(e) => e.preventDefault()}>
        {keys.map((k) => {
          const black = NOTES[k % 12].includes('#');
          return <button key={k} className={black ? 'blk' : 'wht'} aria-label={NOTES[k % 12]}
            onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); on(e.pointerId, k); }} onPointerUp={(e) => off(e.pointerId)} onPointerCancel={(e) => off(e.pointerId)} />;
        })}
      </div>
    </div>
  );
}

const DEPLOY_KEY = 'misanthropy.void.deploy';
function Deploy() {
  const [cfg, setCfg] = useState<{ token: string; repo: string }>(() => { try { return { token: '', repo: 'meu-site', ...JSON.parse(localStorage.getItem(DEPLOY_KEY) || '{}') }; } catch { return { token: '', repo: 'meu-site' }; } });
  const [files, setFiles] = useState<vfs.Entry[]>([]);
  const [pick, setPick] = useState('');
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  useEffect(() => { localStorage.setItem(DEPLOY_KEY, JSON.stringify(cfg)); }, [cfg]);
  useEffect(() => { void (async () => { await vfs.ensure(); const l = [...(await vfs.list('clones')), ...(await vfs.list('docs')), ...(await vfs.list('downloads'))].filter((e) => !e.dir && /\.(html?|md)$/i.test(e.name)); setFiles(l); setPick((p) => p || l[0]?.path || ''); })(); }, []);
  const gh = async (path: string, method: 'GET' | 'POST' | 'PUT' = 'GET', body?: unknown) => {
    const r = await http('https://api.github.com' + path, { method, json: true, timeout: 30000, headers: { Authorization: 'Bearer ' + cfg.token.trim(), Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { s: r.status, d: (typeof r.data === 'string' ? JSON.parse(r.data || 'null') : r.data) as any }; // eslint-disable-line @typescript-eslint/no-explicit-any
  };
  const go = async () => {
    setBusy(true); setLog([]); setDone('');
    const say = (s: string) => setLog((l) => [...l, s]);
    try {
      const me = await gh('/user');
      if (me.s !== 200) throw new Error('Token inválido (precisa de permissão em repositórios e Pages)');
      const owner = me.d.login as string, repo = cfg.repo.trim().replace(/[^\w.-]/g, '-');
      say(`Conta: ${owner}`);
      let r = await gh(`/repos/${owner}/${repo}`);
      if (r.s === 404) { say('Criando repositório…'); r = await gh('/user/repos', 'POST', { name: repo, auto_init: true, description: 'Publicado pelo Void' }); if (r.s >= 300) throw new Error('Não deu para criar o repositório: ' + (r.d?.message ?? r.s)); await new Promise((x) => setTimeout(x, 1500)); }
      const branch = r.d.default_branch ?? 'main';
      let text = await vfs.readText(pick);
      if (/\.md$/i.test(pick)) text = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${pick.split('/').pop()!.replace(/\.md$/, '')}</title><style>body{max-width:720px;margin:40px auto;padding:0 20px;font:17px/1.6 system-ui;background:#000;color:#eee}a{color:#0a84ff}pre,code{background:#111;border-radius:6px;padding:2px 6px}</style></head><body>${md(text)}</body></html>`;
      const cur = await gh(`/repos/${owner}/${repo}/contents/index.html?ref=${branch}`);
      say('Enviando index.html…');
      const put = await gh(`/repos/${owner}/${repo}/contents/index.html`, 'PUT', { message: 'Deploy pelo Void', content: btoa(String.fromCharCode(...new TextEncoder().encode(text).reduce<number[]>((a, b) => (a.push(b), a), []))), branch, ...(cur.s === 200 ? { sha: cur.d.sha } : {}) });
      if (put.s >= 300) throw new Error('Envio recusado: ' + (put.d?.message ?? put.s));
      const pages = await gh(`/repos/${owner}/${repo}/pages`);
      if (pages.s === 404) { say('Ativando GitHub Pages…'); const p = await gh(`/repos/${owner}/${repo}/pages`, 'POST', { source: { branch, path: '/' } }); if (p.s >= 300 && p.s !== 409) throw new Error('Pages: ' + (p.d?.message ?? p.s)); }
      const site = `https://${owner}.github.io/${repo}/`;
      say('Pronto. O GitHub leva cerca de 1 minuto para publicar.');
      setDone(site); haptic.success();
    } catch (e) { say('✗ ' + (e as Error).message); haptic.warn(); } finally { setBusy(false); }
  };
  return (
    <div className="vd-deploy">
      <p className="vd-tool-d">Publica um clone, um doc ou um HTML seu no GitHub Pages, de graça, com endereço próprio.</p>
      <label className="lbl">Token do GitHub (fica só neste aparelho)</label>
      <input className="field vd-mono" type="password" value={cfg.token} onChange={(e) => setCfg({ ...cfg, token: e.target.value })} placeholder="github_pat_…" autoCapitalize="off" />
      <label className="lbl">Nome do site (repositório)</label>
      <input className="field" value={cfg.repo} onChange={(e) => setCfg({ ...cfg, repo: e.target.value })} autoCapitalize="off" />
      <label className="lbl">Arquivo</label>
      {files.length ? <select className="field" value={pick} onChange={(e) => setPick(e.target.value)}>{files.map((f) => <option key={f.path} value={f.path}>{f.path}</option>)}</select>
        : <p className="vd-empty">Clone uma página ou crie um doc primeiro.</p>}
      <button className="vd-run" disabled={busy || !cfg.token.trim() || !pick} onClick={go}>{busy ? <Loader2 className="spin" size={18} /> : <Rocket size={17} />} Publicar</button>
      {log.length > 0 && <pre className="vd-pre">{log.join('\n')}</pre>}
      {done && <a className="vd-link" href={done} target="_blank" rel="noopener">{done}</a>}
      <p className="vd-hint">Crie o token em github.com → Settings → Developer settings → Fine-grained tokens, com acesso a “Administration”, “Contents” e “Pages”.</p>
    </div>
  );
}
