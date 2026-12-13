import { Image as ImageIcon, Palette } from 'lucide-react';
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { Sheet, useToast } from '../glass/ui';
import { AnsiParser, columns, complete, isSimple, promptPath, sgrCss, splitPath, wordAt, type Line } from '../lib/ansi';
import { useKeyboard } from '../lib/keyboard';
import { commandNames, listForCompletion, openShell, plan, shellInfo, type Ctx, type Shell, type ShellInfo } from '../lib/shell';
import './terminal.css';

/* ───────── screen buffer: append-only blocks of lines, committed once per frame ───────── */
const MAX = 5000, BS = 64;
interface Row { id: number; l: Line }
interface Block { id: number; rows: Row[] }
class Screen {
  private blocks: Block[] = [];
  private partial: Line = [];
  private pend: Line[] = [];
  private pendClear = false;
  private count = 0;
  private nextRow = 0;
  private nextBlock = 0;
  private raf = 0;
  private subs = new Set<() => void>();
  snap = { blocks: this.blocks, partial: this.partial };
  push(lines: Line[], clear: boolean, partial: Line) {
    if (clear) { this.pend = []; this.pendClear = true; }
    for (const l of lines) this.pend.push(l);
    if (this.pend.length > MAX) { this.pend = this.pend.slice(-MAX); this.pendClear = true; }
    this.partial = partial;
    if (!this.raf) this.raf = requestAnimationFrame(this.commit);
  }
  clear() { this.push([], true, []); }
  private commit = () => {
    this.raf = 0;
    let blocks = this.blocks;
    if (this.pendClear) { blocks = []; this.count = 0; this.pendClear = false; }
    if (this.pend.length) {
      blocks = blocks.slice();
      const last = blocks[blocks.length - 1];
      let cur: Block = last && last.rows.length < BS ? (blocks.pop(), { id: last.id, rows: last.rows.slice() }) : { id: this.nextBlock++, rows: [] };
      for (const l of this.pend) {
        if (cur.rows.length === BS) { blocks.push(cur); cur = { id: this.nextBlock++, rows: [] }; }
        cur.rows.push({ id: this.nextRow++, l });
      }
      blocks.push(cur);
      this.count += this.pend.length;
      this.pend = [];
      while (blocks.length > 1 && this.count - blocks[0].rows.length >= MAX) this.count -= blocks.shift()!.rows.length;
    }
    this.blocks = blocks;
    this.snap = { blocks, partial: this.partial };
    this.subs.forEach((f) => f());
  };
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  get = () => this.snap;
}

const Spans = ({ l, fg, bg }: { l: Line; fg: string; bg: string }) => <>{l.map((s, i) => (s.s ? <span key={i} style={sgrCss(s.s, fg, bg) as CSSProperties}>{s.t}</span> : s.t))}</>;
const LineView = memo(({ l, fg, bg }: { l: Line; fg: string; bg: string }) => <div className="tx-l">{l.length ? <Spans l={l} fg={fg} bg={bg} /> : ' '}</div>);
const BlockView = memo(({ b, fg, bg }: { b: Block; fg: string; bg: string }) => <>{b.rows.map((r) => <LineView key={r.id} l={r.l} fg={fg} bg={bg} />)}</>);
const Output = memo(({ screen, fg, bg, after }: { screen: Screen; fg: string; bg: string; after: () => void }) => {
  const { blocks } = useSyncExternalStore(screen.subscribe, screen.get);
  useLayoutEffect(after, [blocks, after]);
  return <>{blocks.map((b) => <BlockView key={b.id} b={b} fg={fg} bg={bg} />)}</>;
});
const Partial = ({ screen, fg, bg }: { screen: Screen; fg: string; bg: string }) => {
  const { partial } = useSyncExternalStore(screen.subscribe, screen.get);
  return partial.length ? <span className="tx-part"><Spans l={partial} fg={fg} bg={bg} /></span> : null;
};

/* ───────── theme ───────── */
interface Theme { fg: string; bg: string; size: number; wall?: string; dim: number }
const KEY = 'misanthropy.term.v2', HIST = 'misanthropy.term.hist';
const DEF: Theme = { fg: '#ffffff', bg: '#000000', size: 13, dim: 0.6 };
const PRESETS: [string, string][] = [['#ffffff', 'Branco'], ['#30d158', 'Verde'], ['#64d2ff', 'Ciano'], ['#ff9f0a', 'Âmbar'], ['#bf5af2', 'Roxo'], ['#ff375f', 'Rosa']];
const KEYS = [['ESC', '/', '-', 'HOME', '↑', 'END', 'PGUP'], ['TAB', 'CTRL', 'ALT', '←', '↓', '→', 'PGDN']];
const PS = (p: string) => `\x1b[32m${p}\x1b[0m \x1b[97m$\x1b[0m `;
const clean = (s: string) => s.replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '');

async function shrink(f: File): Promise<string> {
  const img = await createImageBitmap(f);
  const s = Math.min(1, 900 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.78);
}

export function Terminal({ active }: { active: boolean }) {
  const [theme, setTheme] = useState<Theme>(() => { try { return { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return DEF; } });
  const [edit, setEdit] = useState(false);
  const [val, setVal] = useState('');
  const [busy, setBusy] = useState(true);
  const [ended, setEnded] = useState(false);
  const [cwd, setCwd] = useState('');
  const [home, setHome] = useState('');
  const [mods, setMods] = useState({ ctrl: false, alt: false });
  const toast = useToast();
  const kb = useKeyboard();
  const screen = useRef(new Screen()).current;
  const parser = useRef(new AnsiParser()).current;
  const shell = useRef<Shell | null>(null);
  const info = useRef<ShellInfo>({ native: false, arch: '', bin: '', home: '', applets: [] });
  const field = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const hist = useRef<string[]>((() => { try { return JSON.parse(localStorage.getItem(HIST) || '[]') as string[]; } catch { return []; } })());
  const hi = useRef(-1);
  const draft = useRef('');
  const lastTab = useRef(0);
  const st = useRef({ busy: true, cwd: '', home: '', exiting: false });
  st.current.busy = busy; st.current.cwd = cwd; st.current.home = home;

  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(theme)); } catch { toast('Papel de parede grande demais'); } }, [theme]); // eslint-disable-line react-hooks/exhaustive-deps

  const write = useCallback((t: string) => { const r = parser.feed(t); screen.push(r.lines, r.clear, parser.partial()); }, [parser, screen]);
  const after = useCallback(() => { const b = box.current; if (b && stick.current) b.scrollTop = b.scrollHeight; }, []);
  const cols = () => Math.max(20, Math.floor(((box.current?.clientWidth ?? 360) - 16) / (theme.size * 0.6)));

  const spawn = useCallback(async (banner: boolean) => {
    setBusy(true); setEnded(false);
    const s = await openShell({
      data: (t) => write(t),
      done: (_code, d) => { setCwd(d); setBusy(false); },
      exit: (code) => {
        if (shell.current !== s) return;
        if (st.current.exiting) { write(`\n[Processo concluído (código ${code}) - pressione Enter]\n`); setEnded(true); setBusy(true); }
        else { write(`\n\x1b[33m[shell encerrado (código ${code}); reiniciando…]\x1b[0m\n`); void spawn(false); }
      },
    }, { cols: cols(), rows: 40 });
    st.current.exiting = false;
    shell.current = s;
    info.current = await shellInfo();
    setHome(s.home); setCwd(s.home);
    if (banner) {
      write('\n\x1b[1mWelcome to Void Terminal!\x1b[0m\n\n' +
        `Docs:       help\nPacotes:    pkg list   (${info.current.native ? 'BusyBox · ' : 'simulado · '}${info.current.applets.length} comandos)\n` +
        'Rede:       curl · wget · http · dig · nslookup · myip\nFerramentas: tools\n\n' +
        'Atalhos:\n CTRL+C interromper  CTRL+D fim\n ↑ ↓ histórico        TAB completar\n CTRL+L limpar        theme tema\n\n');
    }
    if (s.warning) write(`\x1b[33m${s.warning}\x1b[0m\n`);
    setBusy(false);
  }, [write]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    void spawn(true);
    const vis = () => { if (document.visibilityState !== 'visible') return; after(); const s = shell.current; if (s) void s.alive().then((ok) => { if (!ok && shell.current === s && !st.current.exiting) { write('\n\x1b[33m[o sistema encerrou o shell em segundo plano; reiniciando…]\x1b[0m\n'); void spawn(false); } }); };
    document.addEventListener('visibilitychange', vis);
    return () => { document.removeEventListener('visibilitychange', vis); void shell.current?.close(); shell.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const prompt = () => promptPath(st.current.cwd, st.current.home);
  const caret = (p: number) => requestAnimationFrame(() => field.current?.setSelectionRange(p, p));

  const submit = async (line: string) => {
    stick.current = true;
    if (ended) { write('\n'); setEnded(false); void spawn(false); return; }
    const s = shell.current;
    if (!s) return;
    if (st.current.busy) { write(clean(line) + '\n'); s.input(line + '\n'); return; }
    write(PS(prompt()) + clean(line) + '\n');
    const t = line.trim();
    if (!t) return;
    hist.current = [...hist.current.filter((x) => x !== t), t].slice(-200); hi.current = -1;
    try { localStorage.setItem(HIST, JSON.stringify(hist.current)); } catch { /* full */ }
    if (t === 'clear') { screen.clear(); parser.reset(); return; }
    if (t === 'theme') { setEdit(true); return; }
    if (t === 'history') { write(hist.current.map((h, i) => `${String(i + 1).padStart(5)}  ${h}\n`).join('')); return; }
    if (/^exit(\s|$)/.test(t)) st.current.exiting = true;
    const p = plan(t, info.current, isSimple(t));
    setBusy(true);
    if (p.kind === 'builtin') {
      const c: Ctx = { out: write, err: write, cwd: st.current.cwd, cols: cols(), shell: s, info: info.current };
      await p.run(c).catch((e) => write(`${(e as Error).message}\n`));
      setBusy(false);
      return;
    }
    let cmd = p.cmd;
    if (p.note) {
      try { const r = await p.note; if (r) { cmd = r.cmd; write(`\x1b[2m(DNS: ${r.note})\x1b[0m\n`); } } catch (e) { write(`${(e as Error).message}\n`); setBusy(false); return; }
    }
    s.run(cmd);
  };

  const interrupt = async () => {
    const s = shell.current;
    if (!st.current.busy || !s) { write(PS(prompt()) + clean(val) + '^C\n'); setVal(''); return; }
    write('^C');
    const n = await s.interrupt();
    if (n <= 0) { write('\n'); setBusy(false); } // nothing to kill (lost sentinel or builtin): give the prompt back
  };

  const tab = async () => {
    const s = shell.current;
    const el = field.current;
    if (!s || !el) return;
    const pos = el.selectionStart ?? val.length;
    const w = wordAt(val, pos);
    const path = !w.first || w.word.includes('/');
    const { dir, name } = path ? splitPath(w.word) : { dir: '', name: w.word };
    const cands = path ? await listForCompletion(s, st.current.cwd, dir) : commandNames(info.current);
    const r = complete(name, name.startsWith('.') ? cands : cands.filter((c) => !c.startsWith('.')));
    const esc = (x: string) => (path ? x.replace(/([\s'"\\$`&|;<>()])/g, '\\$1') : x);
    if (r.insert || (r.done && r.matches.length === 1)) {
      const ins = esc(r.insert) + (r.done ? ' ' : '');
      const nv = val.slice(0, pos) + ins + val.slice(pos);
      setVal(nv); caret(pos + ins.length); lastTab.current = 0;
    } else if (r.matches.length > 1) {
      if (Date.now() - lastTab.current < 1500) { write(PS(prompt()) + clean(val) + '\n' + columns(r.matches, cols()).join('\n') + '\n'); lastTab.current = 0; }
      else lastTab.current = Date.now();
    }
  };

  const histMove = (d: 1 | -1) => {
    if (hi.current === -1) draft.current = val;
    const n = Math.max(-1, Math.min(hist.current.length - 1, hi.current + d));
    hi.current = n;
    const v = n === -1 ? draft.current : hist.current[hist.current.length - 1 - n];
    setVal(v); caret(v.length);
  };
  const move = (to: (p: number) => number) => { const el = field.current; if (!el) return; const p = Math.max(0, Math.min(val.length, to(el.selectionStart ?? val.length))); el.setSelectionRange(p, p); };
  const page = (d: number) => { const b = box.current; if (b) b.scrollBy({ top: d * b.clientHeight * 0.9 }); };

  /** CTRL+<key>; returns true when consumed */
  const ctrl = (k: string): boolean => {
    const el = field.current;
    const pos = el?.selectionStart ?? val.length;
    switch (k.toLowerCase()) {
      case 'c': void interrupt(); return true;
      case 'd':
        if (st.current.busy) { if (val) { void submit(val); setVal(''); } shell.current?.eof(); }
        else if (!val) { setVal(''); void submit('exit'); }
        else { setVal(val.slice(0, pos) + val.slice(pos + 1)); caret(pos); }
        return true;
      case 'l': screen.clear(); parser.reset(); return true;
      case 'z': return true;
      case 'a': move(() => 0); return true;
      case 'e': move(() => val.length); return true;
      case 'u': setVal(val.slice(pos)); caret(0); return true;
      case 'k': setVal(val.slice(0, pos)); return true;
      case 'w': { const s = val.slice(0, pos).replace(/\S+\s*$/, ''); setVal(s + val.slice(pos)); caret(s.length); return true; }
      default: return true;
    }
  };
  const alt = (k: string): boolean => {
    if (k === 'b') { move((p) => val.slice(0, p).replace(/\S+\s*$/, '').length); return true; }
    if (k === 'f') { move((p) => p + (val.slice(p).match(/^\s*\S+/)?.[0].length ?? 0)); return true; }
    return false;
  };

  const key = (k: string) => {
    if (k === 'CTRL' || k === 'ALT') { setMods((m) => (k === 'CTRL' ? { ...m, ctrl: !m.ctrl } : { ...m, alt: !m.alt })); return; }
    if (mods.ctrl && k.length === 1) { ctrl(k); setMods({ ctrl: false, alt: false }); return; }
    switch (k) {
      case 'ESC': if (st.current.busy) shell.current?.input('\x1b'); break;
      case 'TAB': void tab(); break;
      case 'HOME': move(() => 0); break;
      case 'END': move(() => val.length); break;
      case '↑': histMove(1); break;
      case '↓': histMove(-1); break;
      case '←': move((p) => p - 1); break;
      case '→': move((p) => p + 1); break;
      case 'PGUP': page(-1); break;
      case 'PGDN': page(1); break;
      default: { const el = field.current; const p = el?.selectionStart ?? val.length; setVal(val.slice(0, p) + k + val.slice(p)); caret(p + k.length); }
    }
    if (mods.ctrl || mods.alt) setMods({ ctrl: false, alt: false });
  };

  /* extra keys: act on pointerdown so the field keeps focus; arrows auto-repeat */
  const rep = useRef<number>(0);
  const keyDown = (k: string) => (e: React.PointerEvent) => {
    e.preventDefault();
    navigator.vibrate?.(8);
    key(k);
    if ('↑↓←→'.includes(k)) { let n = 0; rep.current = window.setInterval(() => { if (++n > 6) key(k); }, 60); }
  };
  const keyUp = () => { clearInterval(rep.current); rep.current = 0; };

  /* pinch to zoom the font */
  const pinch = useRef<{ d: number; size: number } | null>(null);
  const dist = (t: React.TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

  return (
    <div className="tx" style={{ '--fg': theme.fg, '--tbg': theme.bg, fontSize: theme.size, paddingBottom: kb.open ? kb.inset : undefined } as CSSProperties} data-active={active || undefined}>
      {theme.wall && <div className="tx-wall" style={{ backgroundImage: `url(${theme.wall})`, opacity: 1 - theme.dim }} />}
      <button className="tx-theme" onClick={() => setEdit(true)} aria-label="Personalizar terminal"><Palette size={15} /></button>
      <div className="tx-out" ref={box} translate="no"
        onScroll={(e) => { const b = e.currentTarget; stick.current = b.scrollHeight - b.scrollTop - b.clientHeight < 40; }}
        onClick={() => { if (window.getSelection()?.isCollapsed !== false) field.current?.focus({ preventScroll: true }); }}
        onTouchStart={(e) => { if (e.touches.length === 2) pinch.current = { d: dist(e.touches), size: theme.size }; }}
        onTouchMove={(e) => { const p = pinch.current; if (p && e.touches.length === 2) { const size = Math.max(8, Math.min(28, Math.round(p.size * (dist(e.touches) / p.d)))); if (size !== theme.size) setTheme((t) => ({ ...t, size })); } }}
        onTouchEnd={(e) => { if (e.touches.length < 2) pinch.current = null; }}>
        <Output screen={screen} fg={theme.fg} bg={theme.bg} after={after} />
        <div className="tx-l tx-in">
          <Partial screen={screen} fg={theme.fg} bg={theme.bg} />
          {!busy && !ended && <span className="tx-ps"><span style={{ color: '#00cd00' }}>{promptPath(cwd, home)}</span> <span style={{ color: '#fff' }}>$</span> </span>}
          <input ref={field} value={val} aria-label="Comando" autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} enterKeyHint="enter"
            onChange={(e) => {
              const nv = e.target.value;
              if ((mods.ctrl || mods.alt) && nv.length === val.length + 1) {
                const p = e.target.selectionStart ?? nv.length;
                const ch = nv[p - 1] ?? '';
                const used = mods.ctrl ? ctrl(ch) : alt(ch);
                setMods({ ctrl: false, alt: false });
                if (used) return;
              }
              setVal(nv); hi.current = -1; after();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); const v = val; setVal(''); void submit(v); }
              else if (e.ctrlKey && e.key.length === 1) { e.preventDefault(); ctrl(e.key); }
              else if (e.altKey && e.key.length === 1) { if (alt(e.key)) e.preventDefault(); }
              else if (e.key === 'Tab') { e.preventDefault(); void tab(); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); histMove(1); }
              else if (e.key === 'ArrowDown') { e.preventDefault(); histMove(-1); }
              else if (e.key === 'PageUp') { e.preventDefault(); page(-1); }
              else if (e.key === 'PageDown') { e.preventDefault(); page(1); }
              else if (e.key === 'Escape' && st.current.busy) shell.current?.input('\x1b');
            }} />
        </div>
      </div>
      <div className="tx-keys" onContextMenu={(e) => e.preventDefault()}>
        {KEYS.map((row, r) => (
          <div key={r} className="tx-row">
            {row.map((k) => (
              <button key={k} tabIndex={-1} className={(k === 'CTRL' && mods.ctrl) || (k === 'ALT' && mods.alt) ? 'on' : undefined}
                onPointerDown={keyDown(k)} onPointerUp={keyUp} onPointerLeave={keyUp} onPointerCancel={keyUp} onMouseDown={(e) => e.preventDefault()}>{k}</button>
            ))}
          </div>
        ))}
      </div>
      <Sheet open={edit} onClose={() => setEdit(false)} title="Personalizar terminal" solid>
        <label className="lbl">Cor da fonte</label>
        <div className="vd-swatches">{PRESETS.map(([c, n]) => <button key={c} aria-label={n} className={theme.fg === c ? 'on' : ''} style={{ background: c }} onClick={() => setTheme({ ...theme, fg: c })} />)}
          <input type="color" value={theme.fg} onChange={(e) => setTheme({ ...theme, fg: e.target.value })} aria-label="Outra cor" /></div>
        <label className="lbl">Fundo</label>
        <div className="vd-swatches">{['#000000', '#0b0b0f', '#0a1a10', '#10081c', '#1a0a0a'].map((c) => <button key={c} className={theme.bg === c ? 'on' : ''} style={{ background: c }} onClick={() => setTheme({ ...theme, bg: c })} aria-label={c} />)}
          <input type="color" value={theme.bg} onChange={(e) => setTheme({ ...theme, bg: e.target.value })} aria-label="Outro fundo" /></div>
        <label className="lbl">Tamanho da fonte · {theme.size}px</label>
        <div className="vd-chips">
          <button className="vd-chip" onClick={() => setTheme({ ...theme, size: Math.max(8, theme.size - 1) })}>−</button>
          <input type="range" min={8} max={28} value={theme.size} onChange={(e) => setTheme({ ...theme, size: Number(e.target.value) })} className="vd-range" style={{ flex: 1 }} />
          <button className="vd-chip" onClick={() => setTheme({ ...theme, size: Math.min(28, theme.size + 1) })}>+</button>
        </div>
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
