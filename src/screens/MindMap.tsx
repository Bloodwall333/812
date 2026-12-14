import { Copy } from '@phosphor-icons/react/Copy';
import { DownloadSimple } from '@phosphor-icons/react/DownloadSimple';
import { EyeSlash } from '@phosphor-icons/react/EyeSlash';
import { FilePlus } from '@phosphor-icons/react/FilePlus';
import { ImageSquare } from '@phosphor-icons/react/ImageSquare';
import { TreeStructure } from '@phosphor-icons/react/TreeStructure';
import { ArrowsOut } from '@phosphor-icons/react/ArrowsOut';
import { Plus } from '@phosphor-icons/react/Plus';
import { ArrowUUpRight } from '@phosphor-icons/react/ArrowUUpRight';
import { Trash } from '@phosphor-icons/react/Trash';
import { ArrowUUpLeft } from '@phosphor-icons/react/ArrowUUpLeft';
import { ArrowUp } from '@phosphor-icons/react/ArrowUp';
import { ArrowDown } from '@phosphor-icons/react/ArrowDown';
import { ArrowBendDownRight } from '@phosphor-icons/react/ArrowBendDownRight';
import { Pencil } from '@phosphor-icons/react/Pencil';
import { Eye } from '@phosphor-icons/react/Eye';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Segmented, useConfirm, useToast } from '../glass/ui';
import { haptic } from '../lib/native';
import * as vfs from '../lib/vfs';
import './mindmap.css';

export interface MM { id: string; t: string; c?: number; fold?: boolean; kids: MM[] }
const KEY = 'misanthropy.void.map2', OLD = 'misanthropy.void.map';
export const PAL = ['#0a84ff', '#30d158', '#ff9f0a', '#bf5af2', '#ff375f', '#64d2ff', '#ffd60a'];
let seq = 0;
const nid = () => 'n' + Date.now().toString(36) + (seq++).toString(36);
export const mk = (t: string, kids: MM[] = []): MM => ({ id: nid(), t, kids });

/** indented text ⇄ tree (2 spaces or a tab per level; "- " and "• " bullets are ignored) */
export function parse(src: string): MM {
  const root = mk('');
  const st: [number, MM][] = [[-1, root]];
  for (const l of src.split('\n')) {
    if (!l.trim()) continue;
    const d = l.match(/^\s*/)![0].replace(/\t/g, '  ').length;
    while (st.length > 1 && st[st.length - 1][0] >= d) st.pop();
    const n = mk(l.trim().replace(/^[-*•]\s+/, ''));
    st[st.length - 1][1].kids.push(n); st.push([d, n]);
  }
  return root.kids.length === 1 ? root.kids[0] : mk('Mapa', root.kids);
}
export function stringify(n: MM, d = 0): string { return '  '.repeat(d) + n.t + '\n' + n.kids.map((k) => stringify(k, d + 1)).join(''); }
export function toMarkdown(n: MM, d = 0): string { return (d ? '  '.repeat(d - 1) + '- ' : '# ') + n.t + '\n' + n.kids.map((k) => toMarkdown(k, d + 1)).join(''); }

const clone = (n: MM): MM => ({ ...n, kids: n.kids.map(clone) });
export function find(n: MM, id: string, parent: MM | null = null): { n: MM; parent: MM | null } | null {
  if (n.id === id) return { n, parent };
  for (const k of n.kids) { const r = find(k, id, n); if (r) return r; }
  return null;
}
export function count(n: MM): number { return 1 + n.kids.reduce((s, k) => s + count(k), 0); }

const TEMPLATES: Record<string, string> = {
  'Brainstorm': 'Ideia central\n  Quem\n    Público\n    Dor principal\n  O quê\n    Solução\n    Diferencial\n  Como\n    Passos\n    Recursos\n  Quando\n    Prazo\n    Marcos',
  'Projeto': 'Projeto\n  Objetivo\n  Tarefas\n    Pesquisar\n    Construir\n    Testar\n    Lançar\n  Riscos\n  Pessoas',
  'Estudo': 'Tema\n  Conceitos\n    Definições\n    Exemplos\n  Fontes\n  Dúvidas\n  Revisão\n    Resumo\n    Exercícios',
};

/* layout: horizontal tree, node width from its text, parents centred on their visible children */
const H = 34, GAPY = 12, GAPX = 46;
const wOf = (t: string) => Math.min(220, Math.max(64, t.length * 7.4 + 30));
interface Box { n: MM; x: number; y: number; w: number; color: number; depth: number; parent?: Box }
export function layout(root: MM) {
  const boxes: Box[] = [];
  let row = 0;
  const colW: number[] = [];
  const widths = (n: MM, d: number) => { colW[d] = Math.max(colW[d] ?? 0, wOf(n.t)); if (!n.fold) n.kids.forEach((k) => widths(k, d + 1)); };
  widths(root, 0);
  const xs: number[] = []; colW.forEach((_w, i) => { xs[i] = i ? xs[i - 1] + colW[i - 1] + GAPX : 0; });
  const place = (n: MM, d: number, color: number, parent?: Box): Box => {
    const b: Box = { n, x: xs[d], y: 0, w: wOf(n.t), color, depth: d, parent };
    boxes.push(b);
    const kids = n.fold ? [] : n.kids;
    if (!kids.length) { b.y = row; row += H + GAPY; return b; }
    const bs = kids.map((k, i) => place(k, d + 1, d === 0 ? (k.c ?? i) % PAL.length : (k.c ?? color), b));
    b.y = (bs[0].y + bs[bs.length - 1].y) / 2;
    return b;
  };
  place(root, 0, 0);
  return { boxes, w: (xs[xs.length - 1] ?? 0) + (colW[colW.length - 1] ?? 0) + 40, h: Math.max(row, H) + 20 };
}

export function MindMap() {
  const toast = useToast(), confirm = useConfirm();
  const [root, setRoot] = useState<MM>(() => {
    try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j?.id) return j as MM; } catch { /* fall through */ }
    return parse(localStorage.getItem(OLD) ?? TEMPLATES['Projeto']);
  });
  const [sel, setSel] = useState<string>(root.id);
  const [mode, setMode] = useState<'map' | 'text'>('map');
  const [edit, setEdit] = useState<string | null>(null);
  const hist = useRef<{ past: MM[]; future: MM[] }>({ past: [], future: [] });
  const [, tick] = useState(0);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(root)); } catch { /* quota: heal prunes caches */ } }, [root]);

  const commit = (fn: (r: MM) => void, keepSel?: string) => {
    const next = clone(root); fn(next);
    hist.current.past = [...hist.current.past.slice(-59), root]; hist.current.future = [];
    setRoot(next); if (keepSel) setSel(keepSel); tick((x) => x + 1);
  };
  const undo = () => { const h = hist.current, p = h.past.pop(); if (!p) return; h.future.push(root); setRoot(p); if (!find(p, sel)) setSel(p.id); tick((x) => x + 1); haptic.light(); };
  const redo = () => { const h = hist.current, f = h.future.pop(); if (!f) return; h.past.push(root); setRoot(f); tick((x) => x + 1); haptic.light(); };

  const { boxes, w, h } = useMemo(() => layout(root), [root]);
  const cur = find(root, sel) ?? { n: root, parent: null };
  const isRoot = cur.n.id === root.id;

  const addChild = () => { const k = mk('Novo galho'); commit((r) => { const t = find(r, sel)!.n; t.fold = false; t.kids.push(k); }, k.id); setEdit(k.id); haptic.light(); };
  const addSibling = () => {
    if (isRoot) return addChild();
    const k = mk('Novo galho');
    commit((r) => { const f = find(r, sel)!; f.parent!.kids.splice(f.parent!.kids.indexOf(f.n) + 1, 0, k); }, k.id); setEdit(k.id); haptic.light();
  };
  const del = async () => {
    if (isRoot) return;
    const nn = count(cur.n);
    if (nn > 1 && !(await confirm({ title: `Apagar ${nn} nós?`, message: 'O galho e tudo dentro dele serão removidos.', confirm: 'Apagar', destructive: true }))) return;
    const pid = cur.parent!.id;
    commit((r) => { const f = find(r, sel)!; f.parent!.kids = f.parent!.kids.filter((x) => x.id !== sel); }, pid); haptic.medium();
  };
  const move = (dir: -1 | 1) => commit((r) => { const f = find(r, sel)!; if (!f.parent) return; const a = f.parent.kids, i = a.indexOf(f.n), j = i + dir; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; });
  const rename = (id: string, t: string) => { const v = t.trim(); setEdit(null); if (v && v !== find(root, id)?.n.t) commit((r) => { find(r, id)!.n.t = v; }); };
  const paint = (c: number) => commit((r) => { find(r, sel)!.n.c = c; });
  const fold = () => commit((r) => { const n = find(r, sel)!.n; n.fold = !n.fold; });
  const reset = async (src: string) => {
    if (count(root) > 3 && !(await confirm({ title: 'Substituir o mapa?', message: 'O mapa atual será trocado (dá para desfazer).', confirm: 'Substituir' }))) return;
    const r = parse(src); commit((x) => { Object.assign(x, r); }, r.id);
  };

  /* view: pan with one finger, pinch / wheel to zoom */
  const box = useRef<HTMLDivElement>(null);
  const view = useRef({ x: 12, y: 12, k: 1 });
  const g = useRef<SVGGElement>(null);
  const apply = () => g.current?.setAttribute('transform', `translate(${view.current.x},${view.current.y}) scale(${view.current.k})`);
  const fit = () => {
    const r = box.current?.getBoundingClientRect(); if (!r) return;
    const k = Math.min(1.3, (r.width - 24) / w, (r.height - 24) / h);
    view.current = { k, x: (r.width - w * k) / 2, y: Math.max(12, (r.height - h * k) / 2) }; apply();
  };
  useEffect(() => { fit(); }, [w, h, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const gest = useRef<{ d?: number; moved: boolean; sx: number; sy: number; id?: string }>({ moved: false, sx: 0, sy: 0 });
  const zoomAt = (mx: number, my: number, k: number) => { const v = view.current; k = Math.min(3, Math.max(0.25, k)); v.x = mx - ((mx - v.x) * k) / v.k; v.y = my - ((my - v.y) * k) / v.k; v.k = k; apply(); };
  const onDown = (e: React.PointerEvent) => {
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const id = (e.target as Element).closest('[data-id]')?.getAttribute('data-id') ?? undefined;
    if (ptrs.current.size === 1) gest.current = { moved: false, sx: e.clientX, sy: e.clientY, id };
    else { const [a, b] = [...ptrs.current.values()]; gest.current = { moved: true, sx: 0, sy: 0, d: Math.hypot(a.x - b.x, a.y - b.y) }; }
  };
  const onMove = (e: React.PointerEvent) => {
    const p = ptrs.current.get(e.pointerId); if (!p) return;
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const gs = gest.current, r = box.current!.getBoundingClientRect();
    if (ptrs.current.size === 2 && gs.d) {
      const [a, b] = [...ptrs.current.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      zoomAt((a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top, view.current.k * (d / gs.d)); gs.d = d; return;
    }
    if (!gs.moved && Math.hypot(e.clientX - gs.sx, e.clientY - gs.sy) > 6) gs.moved = true;
    if (gs.moved) { view.current.x += e.clientX - p.x; view.current.y += e.clientY - p.y; apply(); }
  };
  const onUp = (e: React.PointerEvent) => {
    ptrs.current.delete(e.pointerId);
    const gs = gest.current;
    if (ptrs.current.size === 0 && !gs.moved) { if (gs.id) { if (gs.id === sel && !edit) setEdit(gs.id); else setSel(gs.id); haptic.light(); } else setEdit(null); }
  };
  const onWheel = (e: React.WheelEvent) => { const r = box.current!.getBoundingClientRect(); zoomAt(e.clientX - r.left, e.clientY - r.top, view.current.k * Math.exp(-e.deltaY * 0.0015)); };

  const svgText = (bg = '#000') => {
    const e = (b: Box) => b.parent ? `<path d="M${b.parent.x + b.parent.w},${b.parent.y + H / 2} C${b.parent.x + b.parent.w + GAPX / 2},${b.parent.y + H / 2} ${b.x - GAPX / 2},${b.y + H / 2} ${b.x},${b.y + H / 2}" fill="none" stroke="${PAL[b.color]}" stroke-opacity=".6" stroke-width="2"/>` : '';
    const nd = (b: Box) => `<rect x="${b.x}" y="${b.y}" rx="17" width="${b.w}" height="${H}" fill="${b.depth === 0 ? '#0a84ff' : PAL[b.color] + '33'}" stroke="${PAL[b.color]}" stroke-width="1.4"/><text x="${b.x + b.w / 2}" y="${b.y + 21}" text-anchor="middle" fill="#fff" font-size="13" font-weight="600">${b.n.t.replace(/&/g, '&amp;').replace(/</g, '&lt;').slice(0, 30)}</text>`;
    return `<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -10 ${w + 20} ${h + 20}" width="${(w + 20) * 2}" height="${(h + 20) * 2}" font-family="system-ui,sans-serif"><rect x="-10" y="-10" width="100%" height="100%" fill="${bg}"/>${boxes.map(e).join('')}${boxes.map(nd).join('')}</svg>`;
  };
  const save = async (name: string, data: string) => { const n = await vfs.freeName('mapas', name); await vfs.writeText('mapas/' + n, data); toast('Salvo em mapas/' + n); void vfs.exportFile('mapas/' + n); };
  const exportPng = () => {
    const url = URL.createObjectURL(new Blob([svgText()], { type: 'image/svg+xml' })), img = new Image();
    img.onload = async () => {
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d')!.drawImage(img, 0, 0); URL.revokeObjectURL(url);
      const n = await vfs.freeName('mapas', 'mapa.png'); await vfs.writeBase64('mapas/' + n, c.toDataURL('image/png').split(',')[1]); toast('Salvo em mapas/' + n); void vfs.exportFile('mapas/' + n);
    };
    img.onerror = () => toast('Não deu para gerar o PNG'); img.src = url;
  };

  const editing = edit ? boxes.find((b) => b.n.id === edit) : null;
  return (
    <>
      <div className="mm-top">
        <Segmented value={mode} onChange={setMode} label="Modo" options={[{ id: 'map', label: 'Mapa' }, { id: 'text', label: 'Texto' }]} />
        <button aria-label="Desfazer" disabled={!hist.current.past.length} onClick={undo}><ArrowUUpLeft size={17} /></button>
        <button aria-label="Refazer" disabled={!hist.current.future.length} onClick={redo}><ArrowUUpRight size={17} /></button>
      </div>
      {mode === 'map' ? (
        <>
          <div className="mm-board" ref={box} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel}>
            <svg width="100%" height="100%"><g ref={g}>
              {boxes.map((b) => b.parent && <path key={'e' + b.n.id} className="mm-edge" stroke={PAL[b.color]} d={`M${b.parent.x + b.parent.w},${b.parent.y + H / 2} C${b.parent.x + b.parent.w + GAPX / 2},${b.parent.y + H / 2} ${b.x - GAPX / 2},${b.y + H / 2} ${b.x},${b.y + H / 2}`} />)}
              {boxes.map((b) => (
                <g key={b.n.id} data-id={b.n.id} className={'mm-node' + (b.n.id === sel ? ' sel' : '')}>
                  <rect x={b.x} y={b.y} rx={17} width={b.w} height={H} style={{ stroke: PAL[b.color], fill: b.depth === 0 ? '#0a84ff' : PAL[b.color] + '26' }} />
                  <text x={b.x + b.w / 2} y={b.y + 21} textAnchor="middle">{b.n.t.length > 28 ? b.n.t.slice(0, 27) + '…' : b.n.t}</text>
                  {b.n.fold && b.n.kids.length > 0 && <text className="mm-fold" x={b.x + b.w + 8} y={b.y + 21}>+{count(b.n) - 1}</text>}
                </g>
              ))}
            </g></svg>
            {editing && (
              <input className="mm-edit" autoFocus defaultValue={editing.n.t} onFocus={(e) => e.currentTarget.select()}
                style={{ left: view.current.x + editing.x * view.current.k, top: view.current.y + editing.y * view.current.k, width: Math.max(140, editing.w * view.current.k), height: H * view.current.k + 6 }}
                onBlur={(e) => rename(editing.n.id, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setEdit(null); }} />
            )}
            <button className="mm-fit" aria-label="Enquadrar" onPointerDown={(e) => e.stopPropagation()} onClick={fit}><ArrowsOut size={16} /></button>
          </div>
          <div className="mm-bar" role="toolbar" aria-label="Editar nó selecionado">
            <button onClick={addChild}><ArrowBendDownRight size={17} /> Galho</button>
            <button onClick={addSibling}><Plus size={17} /> Irmão</button>
            <button onClick={() => setEdit(sel)}><Pencil size={17} /> Editar</button>
            <button onClick={() => move(-1)} disabled={isRoot} aria-label="Subir"><ArrowUp size={17} /></button>
            <button onClick={() => move(1)} disabled={isRoot} aria-label="Descer"><ArrowDown size={17} /></button>
            <button onClick={fold} disabled={!cur.n.kids.length}>{cur.n.fold ? <Eye size={17} /> : <EyeSlash size={17} />}{cur.n.fold ? ' Abrir' : ' Recolher'}</button>
            <button className="danger" onClick={del} disabled={isRoot} aria-label="Apagar"><Trash size={17} /></button>
          </div>
          {!isRoot && <div className="mm-sw" role="radiogroup" aria-label="Cor do galho">{PAL.map((c, i) => <button key={c} role="radio" aria-checked={cur.n.c === i} aria-label={'Cor ' + (i + 1)} style={{ background: c }} className={cur.n.c === i ? 'on' : ''} onClick={() => paint(i)} />)}</div>}
          <p className="mm-hint">Toque num nó para selecionar, toque de novo para editar. Arraste para mover, pince para dar zoom. {count(root)} nós.</p>
        </>
      ) : (
        <>
          <label className="lbl">Estrutura (recue com 2 espaços para criar galhos)</label>
          <textarea className="field vd-mono" rows={12} defaultValue={stringify(root)} key={root.id + count(root)} spellCheck={false}
            onBlur={(e) => { const r = parse(e.target.value); if (stringify(r) !== stringify(root)) { commit((x) => { Object.assign(x, r); }, r.id); } }} />
        </>
      )}
      <label className="lbl">Modelos</label>
      <div className="mm-tpl">{Object.entries(TEMPLATES).map(([k, v]) => <button key={k} onClick={() => reset(v)}><TreeStructure size={15} /> {k}</button>)}<button onClick={() => reset('Novo mapa')}><FilePlus size={15} /> Em branco</button></div>
      <label className="lbl">Exportar</label>
      <div className="mm-tpl">
        <button onClick={() => save('mapa.svg', svgText())}><DownloadSimple size={15} /> SVG</button>
        <button onClick={exportPng}><ImageSquare size={15} /> PNG</button>
        <button onClick={() => { void navigator.clipboard?.writeText(toMarkdown(root)); toast('Markdown copiado'); }}><Copy size={15} /> Markdown</button>
      </div>
    </>
  );
}
