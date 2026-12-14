import {useOnline} from '../lib/useOnline';
import { Academic } from './Academic';
import { Archive } from '@phosphor-icons/react/Archive';
import { Binary } from '@phosphor-icons/react/Binary';
import { Bug } from '@phosphor-icons/react/Bug';
import { Copy } from '@phosphor-icons/react/Copy';
import { Cpu } from '@phosphor-icons/react/Cpu';
import { ArrowSquareOut } from '@phosphor-icons/react/ArrowSquareOut';
import { FileCode } from '@phosphor-icons/react/FileCode';
import { FileText } from '@phosphor-icons/react/FileText';
import { Fingerprint } from '@phosphor-icons/react/Fingerprint';
import { Globe } from '@phosphor-icons/react/Globe';
import { SpinnerGap } from '@phosphor-icons/react/SpinnerGap';
import { Lock } from '@phosphor-icons/react/Lock';
import { Envelope } from '@phosphor-icons/react/Envelope';
import { MapPin } from '@phosphor-icons/react/MapPin';
import { ArrowsOut } from '@phosphor-icons/react/ArrowsOut';
import { TreeStructure } from '@phosphor-icons/react/TreeStructure';
import { Crosshair } from '@phosphor-icons/react/Crosshair';
import { HardDrives } from '@phosphor-icons/react/HardDrives';
import { ShieldWarning } from '@phosphor-icons/react/ShieldWarning';
import { Stop } from '@phosphor-icons/react/Stop';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPE } from 'react';
import { Segmented, Sheet, useToast } from '../glass/ui';
import { haptic } from '../lib/native';
import {
  detect, expand, investigate, mergeGraph, neighbours, pivotOf, reportHtml, riskLabel, riskScore, TYPE_COLOR, TYPE_LABEL,
  type Entity, type EntityType, type Finding, type Graph, type Investigation, type SourceKind, type Summary,
} from '../lib/osint';
import * as vfs from '../lib/vfs';
import './osint.css';
import { SearchField, DesignState } from '../components/DesignSystem';

const HIST = 'misanthropy.osint.hist';
interface Hist { q: string; type: EntityType; risk: number; at: number }
const loadHist = (): Hist[] => { try { const rows: Hist[] = JSON.parse(localStorage.getItem(HIST) || '[]'); return rows.filter(r=>typeof r?.q==='string' && !r.q.includes('@')); } catch { return []; } };

const KIND_ICON: Record<SourceKind, typeof Globe> = {
  geo: MapPin, net: TreeStructure, dns: HardDrives, whois: FileText, threat: ShieldWarning, scan: Crosshair, cert: Lock, web: Globe, archive: Archive, mail: Envelope, file: Binary, vuln: Bug,
};
const EMPTY: Graph = { nodes: [], edges: [] };
const copy = async (t: string, toast: (m: string) => void) => { try { await navigator.clipboard.writeText(t); haptic.light(); toast('Copiado'); } catch { toast('Não deu para copiar'); } };

export function Osint({ active }: { active: boolean }) {
  const online=useOnline();
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [graph, setGraph] = useState<TreeStructure>(EMPTY);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [view, setView] = useState<'res' | 'graph'>('res');
  const [sel, setSel] = useState<Entity | null>(null);
  const [hist, setHist] = useState<Hist[]>(loadHist);
  useEffect(()=>{try{localStorage.setItem(HIST,JSON.stringify(hist))}catch{/* storage full */}},[hist]);
  const [expanding, setExpanding] = useState<string | null>(null);
  const [cur, setCur] = useState<{ input: string; type: EntityType | null; at: number } | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  const pos = useRef(new Map<string, { x: number; y: number }>());
  const toast = useToast();
  const type = detect(q);

  const add = useCallback((f: Finding) => {
    setFindings((l) => [...l, f]);
    setGraph((g) => mergeGraph(g, f.entities, f.links));
  }, []);

  const run = async (input = q) => {
    const t = detect(input);
    if (!t || busy) return;
    haptic.medium();
    ctrl.current?.abort();
    const c = new AbortController(); ctrl.current = c;
    setQ(input); setBusy(true); setFindings([]); setSummary(null); setTotal(0); pos.current.clear();
    setCur({ input, type: t, at: Date.now() });
    const s = await investigate(input, add, c.signal, { onStart: (n, root) => { setTotal(n); setGraph({ nodes: [root], edges: [] }); } });
    if (c.signal.aborted) return;
    setSummary(s); setBusy(false); haptic.success();
    const key = t === 'email-domain' ? input.split('@').pop()!.trim() : input;
    const h = [{ q: key, type: t, risk: s.risk, at: Date.now() }, ...loadHist().filter((x) => x.q !== key)].slice(0, 20);
    setHist(h);
  };
  const stop = () => { ctrl.current?.abort(); setBusy(false); };
  useEffect(() => () => ctrl.current?.abort(), []);

  const doExpand = async (e: Entity) => {
    setExpanding(e.id); haptic.light();
    const s = await expand(e, add);
    setExpanding(null);
    if (s) { toast(`${s.ok} fonte(s) · ${s.entities} entidade(s)`); setTotal((t) => t + s.sources); }
  };

  const live = useMemo(() => riskScore(findings.map((f) => f.signals ?? {})), [findings]);
  const risk = summary?.risk ?? live.score;
  const reasons = summary?.reasons ?? live.reasons;
  const sorted = useMemo(() => [...findings].sort((a, b) => Number(!!a.error) - Number(!!b.error)), [findings]);

  const exportAs = async (kind: 'json' | 'html') => {
    if (!cur) return;
    const inv: Investigation = { ...cur, summary, findings, graph };
    await vfs.mkdir('osint');
    const base = `${cur.input.replace(/[^\w.-]+/g, '_').slice(0, 40)}-${new Date(cur.at).toISOString().slice(0, 10)}.${kind}`;
    const name = await vfs.freeName('osint', base);
    await vfs.writeText(`osint/${name}`, kind === 'json' ? JSON.stringify(inv, null, 2) : reportHtml(inv, pos.current));
    toast(`Salvo em osint/${name}`);
    await vfs.exportFile(`osint/${name}`);
  };

  return (
    <div className="vd screen os">
      <header className="vd-head"><div><h1>OSINT</h1><p>Infraestrutura e inteligência de ameaças · fontes públicas</p></div></header>
      <SearchField label="Alvo" placeholder="IP, domínio, URL, hash ou e-mail" value={q} onChange={setQ} onEnter={()=>void run()}/>
      <div className="os-bar">
        <span className={'os-type' + (type ? ' on' : '')} style={type ? { color: TYPE_COLOR[type] } : undefined}>{type ? TYPE_LABEL[type] : q ? 'Não reconhecido' : 'Tipo automático'}</span>
        {busy ? <button className="vd-run os-go" onClick={stop}><Stop size={15} weight="fill" /> Parar</button>
          : <button className="vd-run os-go" onClick={() => run()} disabled={!type}><Fingerprint size={17} /> Investigar</button>}
      </div>
      {type === 'email-domain' && <p className="vd-hint">Só o domínio é consultado (MX, SPF, DMARC, DKIM…). Nenhuma busca sobre a pessoa.</p>}

      {!cur && hist.length > 0 && (<>
        <h2 className="vd-sec">Recentes <button style={{float:"right"}} onClick={()=>setHist([])}>Limpar</button></h2>
        <div className="vd-chips">{hist.map((h) => <button key={h.q} className="vd-chip" onClick={() => run(h.q)}><i className="os-dot" style={{ background: riskColor(h.risk) }} />{h.q}</button>)}</div>
      </>)}

      {!online&&<DesignState kind="offline" description="As consultas de rede exigem conexão."/>}
      {!cur && <Academic />}
      {cur && (<>
        <div className="os-prog">
          <div className="os-prog-t"><span>{busy ? <SpinnerGap size={13} className="spin" /> : null} {findings.length}/{total || '…'} fontes</span><span>{graph.nodes.length} entidades</span></div>
          <div className="os-prog-b"><i style={{ transform: `scaleX(${total ? findings.length / total : 0})` }} /></div>
        </div>
        <Gauge value={risk} reasons={reasons} busy={busy} />
        <div className="os-tools">
          <Segmented value={view} onChange={setView} label="Visão" options={[{ id: 'res', label: 'Resultados' }, { id: 'graph', label: 'Grafo' }]} />
          <button onClick={() => exportAs('json')} aria-label="Exportar JSON" disabled={busy}><FileCode size={17} /></button>
          <button onClick={() => exportAs('html')} aria-label="Exportar relatório HTML" disabled={busy}><FileText size={17} /></button>
        </div>
        {view === 'res'
          ? <div className="os-list">{sorted.map((f) => <Card key={f.id} f={f} />)}</div>
          : <GraphView graph={graph} active={active && view === 'graph'} pos={pos.current} onSelect={setSel} />}
      </>)}

      <Sheet open={!!sel} onClose={() => setSel(null)} title={sel ? TYPE_LABEL[sel.type] : ''} solid>
        {sel && <NodeSheet e={sel} graph={graph} busy={expanding === sel.id} onExpand={() => doExpand(sel)} onPick={setSel}
          onNew={() => { setSel(null); setView('res'); void run(pivotOf(sel)?.value ?? sel.value); }} />}
      </Sheet>
    </div>
  );
}

const riskColor = (n: number) => (n >= 70 ? '#ff453a' : n >= 45 ? '#ff9f0a' : n >= 20 ? '#ffd60a' : '#30d158');

function Gauge({ value, reasons, busy }: { value: number; reasons: string[]; busy: boolean }) {
  const r = 52, c = Math.PI * r, col = riskColor(value);
  return (
    <div className="os-gauge">
      <svg width="132" height="76" viewBox="0 0 132 76">
        <path d="M14 70 A52 52 0 0 1 118 70" fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="11" strokeLinecap="round" />
        <path d="M14 70 A52 52 0 0 1 118 70" fill="none" stroke={col} strokeWidth="11" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} style={{ transition: 'stroke-dashoffset .6s, stroke .6s' }} />
        <text x="66" y="62" textAnchor="middle" className="os-gauge-n">{value}</text>
      </svg>
      <div className="os-gauge-t">
        <b style={{ color: col }}>Risco {riskLabel(value).toLowerCase()}{busy ? '…' : ''}</b>
        {reasons.length ? <ul>{reasons.slice(0, 4).map((x) => <li key={x}>{x}</li>)}</ul> : <small>Nenhum sinal relevante até agora</small>}
      </div>
    </div>
  );
}

const Card = memo(function Card({ f }: { f: Finding }) {
  const [more, setMore] = useState(false);
  const toast = useToast();
  const I = KIND_ICON[f.kind];
  const rows = more ? f.rows : f.rows.slice(0, 7);
  return (
    <section className={`os-card sev-${f.severity ?? 'info'}${f.error ? ' err' : ''}`}>
      <div className="os-card-h">
        <span className={`os-ic k-${f.kind}`}><I size={15} strokeWidth={2.3} /></span>
        <div className="os-card-t"><b>{f.source}{f.pivot && <small> ↳ {f.pivot}</small>}</b><span>{f.title}</span></div>
        <span className="os-ms">{f.ms ? `${(f.ms / 1000).toFixed(1)}s` : ''}</span>
        {f.url && <button onClick={() => copy(f.url!,toast)} aria-label="Copiar endereço da fonte"><Globe size={15} /></button>}
        <button onClick={() => copy(`${f.source} — ${f.title}\n` + f.rows.map(([k, v]) => `${k}: ${v}`).join('\n'), toast)} aria-label="Copiar"><Copy size={15} /></button>
      </div>
      <dl className="vd-kv os-kv">{rows.map(([k, v], i) => <div key={i}><dt>{k}</dt><dd translate="no">{v}</dd></div>)}</dl>
      {f.rows.length > 7 && <button className="os-more" onClick={() => setMore(!more)}>{more ? 'Mostrar menos' : `Mostrar mais ${f.rows.length - 7}`}</button>}
    </section>
  );
});

function NodeSheet({ e, graph, busy, onExpand, onPick, onNew }: { e: Entity; graph: Graph; busy: boolean; onExpand: () => void; onPick: (e: Entity) => void; onNew: () => void }) {
  const toast = useToast();
  const nb = neighbours(graph, e.id);
  const canPivot = !!pivotOf(e);
  const data = Object.entries(e.data ?? {}).filter(([k]) => k !== 'root');
  return (
    <div className="os-node">
      <div className="os-node-v" style={{ color: TYPE_COLOR[e.type] }} translate="no">{e.value}</div>
      {e.label && e.label !== e.value && <p className="os-node-l">{e.label}</p>}
      {data.length > 0 && <dl className="vd-kv">{data.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{String(v)}</dd></div>)}</dl>}
      <div className="os-node-a">
        {canPivot && <button className="vd-run" onClick={onExpand} disabled={busy}>{busy ? <SpinnerGap size={17} className="spin" /> : <ArrowsOut size={16} />} {busy ? 'Expandindo…' : 'Expandir'}</button>}
        <div className="os-node-r">
          <button className="pill big" onClick={() => copy(e.value, toast)}><Copy size={15} /> Copiar</button>
          {canPivot && <button className="pill big" onClick={onNew}><Cpu size={15} /> Nova investigação</button>}
        </div>
      </div>
      <h2 className="vd-sec">Conexões ({nb.length})</h2>
      <div className="vd-list">{nb.slice(0, 60).map((n) => (
        <button key={n.id} className="vd-row" onClick={() => onPick(n)}>
          <i className="os-dot" style={{ background: TYPE_COLOR[n.type] }} />
          <span className="vd-row-t"><b translate="no">{n.label ?? n.value}</b><small>{TYPE_LABEL[n.type]}</small></span>
        </button>))}
      </div>
    </div>
  );
}

/* ───────── force-directed graph ───────── */
interface P { x: number; y: number; vx: number; vy: number; fixed?: boolean }
const R = (e: Entity) => (e.data?.root ? 17 : e.type === 'port' || e.type === 'cve' || e.type === 'tech' ? 8 : 11);
const GLYPH: Partial<Record<EntityType, typeof Globe>> = {
  ip: HardDrives, domain: Globe, asn: TreeStructure, url: ArrowSquareOut, hash: Binary, 'email-domain': Envelope, cert: Lock, netblock: TreeStructure, ns: HardDrives, mx: Envelope, cve: Bug, location: MapPin, tech: Cpu,
};

function GraphView({ graph: full, active, pos, onSelect }: { graph: Graph; active: boolean; pos: Map<string, { x: number; y: number }>; onSelect: (e: Entity) => void }) {
  const [hide, setHide] = useState<Set<EntityType>>(() => new Set());
  const graph = useMemo<TreeStructure>(() => {
    if (!hide.size) return full;
    const nodes = full.nodes.filter((n) => n.data?.root || !hide.has(n.type)), ids = new Set(nodes.map((n) => n.id));
    return { ...full, nodes, edges: full.edges.filter(([a, b]) => ids.has(a) && ids.has(b)) };
  }, [full, hide]);
  const deg = useMemo(() => { const m = new Map<string, number>(); for (const [a, b] of graph.edges) { m.set(a, (m.get(a) ?? 0) + 1); m.set(b, (m.get(b) ?? 0) + 1); } return m; }, [graph.edges]);
  const degRef = useRef(deg); degRef.current = deg;
  const fitSoon = useRef(false);
  const sim = useRef(new Map<string, P>());
  const nodeEls = useRef(new Map<string, SVGGElement>());
  const edgeEls = useRef<(SVGLineElement | null)[]>([]);
  const world = useRef<SVGGElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const view = useRef({ x: 0, y: 0, k: 1 });
  const alpha = useRef(1);
  const raf = useRef(0);
  const g = useRef(graph); g.current = graph;
  const fresh = useRef(new Set<string>());

  const applyView = () => {
    const v = view.current;
    world.current?.setAttribute('transform', `translate(${v.x},${v.y}) scale(${v.k})`);
    svg.current?.classList.toggle('os-far', v.k < 0.55);
    svg.current?.classList.toggle('os-near', v.k >= 1.25);
  };
  const draw = () => {
    const s = sim.current;
    for (const [id, el] of nodeEls.current) { const p = s.get(id); if (p) el.setAttribute('transform', `translate(${p.x.toFixed(1)},${p.y.toFixed(1)})`); }
    g.current.edges.forEach(([a, b], i) => {
      const el = edgeEls.current[i], p = s.get(a), q = s.get(b);
      if (el && p && q) { el.setAttribute('x1', p.x.toFixed(1)); el.setAttribute('y1', p.y.toFixed(1)); el.setAttribute('x2', q.x.toFixed(1)); el.setAttribute('y2', q.y.toFixed(1)); }
    });
  };
  const tick = () => {
    const s = sim.current, ns = g.current.nodes, n = ns.length;
    const arr = ns.map((e) => s.get(e.id)!).filter(Boolean);
    const a = alpha.current;
    // repulsion through a spatial grid: only the 3x3 neighbouring cells are compared (O(n) instead of O(n²))
    const grid = new Map<number, P[]>(), C = 400, key = (cx: number, cy: number) => cx * 73856093 ^ cy * 19349663;
    for (const p of arr) { const k = key(Math.floor(p.x / C), Math.floor(p.y / C)); const c = grid.get(k); if (c) c.push(p); else grid.set(k, [p]); }
    const charge = 1400 + Math.min(n, 400) * 6;
    for (const p of arr) {
      const cx = Math.floor(p.x / C), cy = Math.floor(p.y / C);
      for (let gx = -1; gx <= 1; gx++) for (let gy = -1; gy <= 1; gy++) {
        const cell = grid.get(key(cx + gx, cy + gy)); if (!cell) continue;
        for (const q of cell) {
          if (q === p || q.x < p.x || (q.x === p.x && q.y <= p.y)) continue;
          let dx = q.x - p.x, dy = q.y - p.y, d2 = dx * dx + dy * dy;
          if (d2 < 1) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d2 = 1; }
          if (d2 > 160000) continue;
          const f = (charge / d2) * a, d = Math.sqrt(d2);
          p.vx -= (dx / d) * f; p.vy -= (dy / d) * f; q.vx += (dx / d) * f; q.vy += (dy / d) * f;
        }
      }
    }
    const dg = degRef.current;
    for (const [ia, ib] of g.current.edges) {
      const p = s.get(ia), q = s.get(ib);
      if (!p || !q) continue;
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      const hub = Math.max(dg.get(ia) ?? 1, dg.get(ib) ?? 1);
      const rest = 62 + Math.min(70, Math.sqrt(hub) * 9);
      const f = (d - rest) * (0.05 / Math.sqrt(Math.min(dg.get(ia) ?? 1, dg.get(ib) ?? 1))) * a;
      p.vx += (dx / d) * f; p.vy += (dy / d) * f; q.vx -= (dx / d) * f; q.vy -= (dy / d) * f;
    }
    for (const p of arr) {
      if (p.fixed) { p.vx = p.vy = 0; continue; }
      p.vx = (p.vx - p.x * 0.006 * a) * 0.62; p.vy = (p.vy - p.y * 0.006 * a) * 0.62;
      p.x += p.vx; p.y += p.vy;
    }
    alpha.current *= n > 150 ? 0.975 : 0.985;
    draw();
    for (const [id, p] of s) pos.set(id, { x: p.x, y: p.y });
    raf.current = alpha.current > 0.012 ? requestAnimationFrame(tick) : 0;
    if (!raf.current && fitSoon.current) { fitSoon.current = false; fit(); }
  };
  const start = (heat = 0.7) => { alpha.current = Math.max(alpha.current, heat); if (!raf.current && active) raf.current = requestAnimationFrame(tick); };

  // seed new nodes next to a linked neighbour, drop removed ones
  useEffect(() => {
    const s = sim.current;
    const ids = new Set(graph.nodes.map((n) => n.id));
    for (const id of [...s.keys()]) if (!ids.has(id)) s.delete(id);
    let added = 0;
    for (const n of graph.nodes) {
      if (s.has(n.id)) continue;
      const link = graph.edges.find(([a, b]) => (a === n.id && s.has(b)) || (b === n.id && s.has(a)));
      const anchor = link ? s.get(link[0] === n.id ? link[1] : link[0]) : undefined;
      const ang = Math.random() * Math.PI * 2;
      s.set(n.id, { x: (anchor?.x ?? 0) + Math.cos(ang) * 30, y: (anchor?.y ?? 0) + Math.sin(ang) * 30, vx: 0, vy: 0 });
      fresh.current.add(n.id); added++;
    }
    if (added > 8) fitSoon.current = true;
    if (added) start(added > 5 ? 0.8 : 0.4); else draw();
  }, [graph]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (active) { applyView(); start(0.05); }
    return () => { cancelAnimationFrame(raf.current); raf.current = 0; };
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const el = svg.current; if (!el) return; const r = el.getBoundingClientRect(); view.current = { x: r.width / 2, y: r.height / 2, k: 1 }; applyView(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function fit() {
    const el = svg.current; if (!el) return;
    const ps = [...sim.current.values()]; if (!ps.length) return;
    const r = el.getBoundingClientRect();
    const minX = Math.min(...ps.map((p) => p.x)) - 40, maxX = Math.max(...ps.map((p) => p.x)) + 40, minY = Math.min(...ps.map((p) => p.y)) - 40, maxY = Math.max(...ps.map((p) => p.y)) + 40;
    const k = Math.min(2, r.width / (maxX - minX), r.height / (maxY - minY));
    view.current = { k, x: r.width / 2 - ((minX + maxX) / 2) * k, y: r.height / 2 - ((minY + maxY) / 2) * k };
    applyView();
  }

  // pointers: one finger pans (or drags a node), two pinch-zoom; a tap selects
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const gest = useRef<{ node?: string; sx: number; sy: number; moved: boolean; dist?: number } | null>(null);
  const toWorld = (cx: number, cy: number) => { const r = svg.current!.getBoundingClientRect(), v = view.current; return { x: (cx - r.left - v.x) / v.k, y: (cy - r.top - v.y) / v.k }; };
  const onDown = (e: RPE<SVGSVGElement>) => {
    svg.current?.setPointerCapture(e.pointerId);
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const node = (e.target as Element).closest('[data-id]')?.getAttribute('data-id') ?? undefined;
    if (ptrs.current.size === 1) gest.current = { node, sx: e.clientX, sy: e.clientY, moved: false };
    else if (ptrs.current.size === 2) { const [a, b] = [...ptrs.current.values()]; gest.current = { sx: 0, sy: 0, moved: true, dist: Math.hypot(a.x - b.x, a.y - b.y) }; }
  };
  const onMove = (e: RPE<SVGSVGElement>) => {
    const prev = ptrs.current.get(e.pointerId); if (!prev || !gest.current) return;
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const gs = gest.current, v = view.current;
    if (ptrs.current.size === 2 && gs.dist) {
      const [a, b] = [...ptrs.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y), r = svg.current!.getBoundingClientRect();
      const mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top;
      const k = Math.min(4, Math.max(0.2, v.k * (d / gs.dist)));
      v.x = mx - ((mx - v.x) * k) / v.k; v.y = my - ((my - v.y) * k) / v.k; v.k = k; gs.dist = d;
      applyView(); return;
    }
    if (!gs.moved && Math.hypot(e.clientX - gs.sx, e.clientY - gs.sy) > 6) gs.moved = true;
    if (!gs.moved) return;
    if (gs.node) {
      const p = sim.current.get(gs.node); if (!p) return;
      const w = toWorld(e.clientX, e.clientY); p.x = w.x; p.y = w.y; p.fixed = true; start(0.3);
      if (!raf.current) draw();
    } else { v.x += e.clientX - prev.x; v.y += e.clientY - prev.y; applyView(); }
  };
  const onUp = (e: RPE<SVGSVGElement>) => {
    ptrs.current.delete(e.pointerId);
    const gs = gest.current;
    if (gs?.node) { const p = sim.current.get(gs.node); if (p) p.fixed = false; }
    if (gs && !gs.moved && gs.node && ptrs.current.size === 0) { const n = g.current.nodes.find((x) => x.id === gs.node); if (n) { haptic.light(); onSelect(n); } }
    if (ptrs.current.size === 0) gest.current = null;
  };
  const onWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    const v = view.current, r = svg.current!.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    const k = Math.min(4, Math.max(0.2, v.k * Math.exp(-e.deltaY * 0.0015)));
    v.x = mx - ((mx - v.x) * k) / v.k; v.y = my - ((my - v.y) * k) / v.k; v.k = k; applyView();
  };

  const counts = useMemo(() => { const m = new Map<EntityType, number>(); for (const n of full.nodes) m.set(n.type, (m.get(n.type) ?? 0) + 1); return [...m]; }, [full.nodes]);
  edgeEls.current.length = graph.edges.length;
  return (
    <div className="os-graph">
      <svg ref={svg} className="os-svg" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel}>
        <g ref={world}>
          <g className="os-edges">{graph.edges.map(([a, b], i) => <line key={a + '|' + b} ref={(el) => { edgeEls.current[i] = el; }} />)}</g>
          {graph.nodes.map((n) => {
            const r = R(n), I = GLYPH[n.type], isNew = fresh.current.has(n.id);
            if (isNew) fresh.current.delete(n.id);
            return (
              <g key={n.id} data-id={n.id} className={'os-n' + (n.data?.root ? ' root' : '') + ((deg.get(n.id) ?? 0) >= 4 ? ' hub' : '')} ref={(el) => { if (el) nodeEls.current.set(n.id, el); else nodeEls.current.delete(n.id); }}>
                <g className={isNew ? 'os-pop' : undefined}>
                  <circle r={r + 4} className="os-halo" style={{ fill: TYPE_COLOR[n.type] }} />
                  <circle r={r} style={{ fill: TYPE_COLOR[n.type] }} />
                  {I && r >= 11 && <I x={-r * 0.55} y={-r * 0.55} width={r * 1.1} height={r * 1.1} color="#000" strokeWidth={2.4} />}
                  <text y={r + 12}>{(n.label && n.type !== 'mx' && n.type !== 'cert' ? n.label : n.value).slice(0, 24)}</text>
                </g>
              </g>
            );
          })}
        </g>
      </svg>
      <button className="os-fit" onClick={fit} aria-label="Enquadrar"><ArrowsOut size={16} /></button>
      <div className="os-legend">{counts.map(([t, c]) => <button key={t} className={hide.has(t) ? 'off' : undefined} onClick={() => setHide((h) => { const x = new Set(h); if (x.has(t)) x.delete(t); else x.add(t); return x; })}><i style={{ background: TYPE_COLOR[t] }} />{TYPE_LABEL[t]} {c}</button>)}</div>
    </div>
  );
}
