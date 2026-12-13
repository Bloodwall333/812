import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft, ChevronRight, Copy, Download, FolderPlus, Loader2, Pencil, Play, Plus, Rocket, Save,
  Search, Send, Share, Trash2, X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Segmented, Sheet, spring, useConfirm, useToast } from '../glass/ui';
import { haptic, http } from '../lib/native';
import { CATS, findTools, saveResult, toolById, TOOLS, type Result, type Tool } from '../lib/tools';
import * as vfs from '../lib/vfs';
import { FileIcon, ToolIcon } from '../components/ToolIcon';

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
                      <ToolIcon id={t.id} cat={t.cat} />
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
      <FileIcon name={r.path} size={32} />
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

/* ───────── Arquivos (MT Manager, simplificado) ───────── */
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
            return (
              <button key={e.path} className="vd-row" onClick={() => tap(e)} onContextMenu={(ev) => { ev.preventDefault(); haptic.medium(); setMenu(e); }}>
                <FileIcon name={e.name} dir={e.dir} size={30} />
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
            <FileIcon name={d.name} size={30} /><span className="vd-row-t"><b>{d.name.replace(/\.md$/, '')}</b><small>{vfs.fmtSize(d.size)}</small></span><ChevronRight size={17} className="vd-chev" />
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
