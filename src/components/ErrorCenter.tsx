import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { AnimatePresence, motion } from 'motion/react';
import { WarningOctagon as AlertOctagon } from '@phosphor-icons/react/WarningOctagon';
import { Bug } from '@phosphor-icons/react/Bug';
import { CheckCircle as CheckCircle2 } from '@phosphor-icons/react/CheckCircle';
import { Copy } from '@phosphor-icons/react/Copy';
import { Database } from '@phosphor-icons/react/Database';
import { DownloadSimple as Download } from '@phosphor-icons/react/DownloadSimple';
import { Gauge } from '@phosphor-icons/react/Gauge';
import { HardDrive } from '@phosphor-icons/react/HardDrive';
import { Hourglass } from '@phosphor-icons/react/Hourglass';
import { Package as PackageX } from '@phosphor-icons/react/Package';
import { Broadcast as RadioTower } from '@phosphor-icons/react/Broadcast';
import { DeviceMobile as Smartphone } from '@phosphor-icons/react/DeviceMobile';
import { Clock } from '@phosphor-icons/react/Clock';
import { Trash as Trash2 } from '@phosphor-icons/react/Trash';
import { WifiSlash as WifiOff } from '@phosphor-icons/react/WifiSlash';
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Sheet, spring, useToast } from '../glass/ui';
import { clearReports, getReports, reportJson, subscribeIncidents, type ErrKind, type ErrReport } from '../lib/errors';
import { haptic, isNative } from '../lib/native';
import { LOC } from '../lib/i18n';

const LOOK: Record<ErrKind, { icon: ReactNode; color: string }> = {
  crash: { icon: <Bug size={18} />, color: '#FF453A' },
  render: { icon: <AlertOctagon size={18} />, color: '#FF453A' },
  promise: { icon: <Hourglass size={18} />, color: '#FF9F0A' },
  latency: { icon: <Clock size={18} />, color: '#FFD60A' },
  network: { icon: <WifiOff size={18} />, color: '#FF9F0A' },
  freeze: { icon: <Gauge size={18} />, color: '#BF5AF2' },
  realtime: { icon: <RadioTower size={18} />, color: '#64D2FF' },
  quota: { icon: <HardDrive size={18} />, color: '#FF9F0A' },
  chunk: { icon: <PackageX size={18} />, color: '#64D2FF' },
  native: { icon: <Smartphone size={18} />, color: '#FF9F0A' },
  storage: { icon: <Database size={18} />, color: '#FF453A' },
};
const look = (k: ErrKind) => LOOK[k] ?? LOOK.crash; // reports saved by a newer build may carry a kind we do not know
const HEALED = '#30D158';

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
/** time only for today, short date + time otherwise */
const when = (iso: string) => {
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString() ? hhmm(iso) : d.toLocaleString(LOC, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
};
const plain = (list: ErrReport[]) => list.map((r) => `${r.at}  [${r.kind}${r.healed ? ' · corrigido' : ''}] ${r.title}: ${r.message}${r.healed ? `\n    → ${r.healed}` : ''}`).join('\n');

/** Tiny JSON highlighter: keys, strings, numbers, literals. Escapes nothing because React does. */
function Json({ text }: { text: string }) {
  const parts = useMemo(() => {
    const out: ReactNode[] = [];
    const re = /("(?:\\.|[^"\\])*")(\s*:)?|\b(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)\b|\b(true|false|null)\b/gi;
    let last = 0, m: RegExpExecArray | null, k = 0;
    while ((m = re.exec(text))) {
      if (m.index > last) out.push(text.slice(last, m.index));
      if (m[1]) out.push(<span key={k++} className={m[2] ? 'j-key' : 'j-str'}>{m[1]}</span>, m[2] ?? '');
      else if (m[3]) out.push(<span key={k++} className="j-num">{m[3]}</span>);
      else out.push(<span key={k++} className="j-lit">{m[4]}</span>);
      last = re.lastIndex;
    }
    out.push(text.slice(last));
    return out;
  }, [text]);
  return <pre className="err-json mono">{parts.map((p, i) => <Fragment key={i}>{p}</Fragment>)}</pre>;
}

async function exportJson(name: string, json: string) {
  if (isNative) {
    const { uri } = await Filesystem.writeFile({ path: name, data: json, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title: name, files: [uri] });
    return;
  }
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * On-screen side of the error capture: a glass pill for minor problems (latency, freezes, network)
 * and a diagnostic sheet with the plain-language explanation, the full JSON log and export.
 * Fatal errors open the sheet by themselves. Settings opens it through the `app:errors` event.
 */
export function ErrorCenter() {
  const toast = useToast();
  const [pill, setPill] = useState<ErrReport | null>(null);
  const [fixed, setFixed] = useState<ErrReport | null>(null);
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState<ErrReport | null>(null);
  const [list, setList] = useState<ErrReport[]>(getReports);

  // fixed during startup (store repaired, caches scrubbed) before this mounted: still say so
  useEffect(() => {
    const r = getReports().find((x) => x.healedAt && Date.now() - Date.parse(x.healedAt) < 10_000);
    if (r) setFixed({ ...r });
  }, []);
  useEffect(() => subscribeIncidents((r) => {
    setList([...getReports()]);
    // fixed by the app itself: a short, calm confirmation instead of an error
    if (r.healed) { setPill((p) => (p?.id === r.id ? null : p)); setFixed({ ...r }); return; }
    if (r.severity === 'fatal') { setSel(r); setOpen(true); haptic.warn(); }
    else setPill(r);
  }), []);
  useEffect(() => {
    if (!pill) return;
    const t = setTimeout(() => setPill(null), 6500);
    return () => clearTimeout(t);
  }, [pill]);
  useEffect(() => {
    if (!fixed) return;
    const t = setTimeout(() => setFixed(null), 3800);
    return () => clearTimeout(t);
  }, [fixed]);
  useEffect(() => {
    const show = () => { setList(getReports()); setSel(getReports()[0] ?? null); setOpen(true); };
    window.addEventListener('app:errors', show);
    return () => window.removeEventListener('app:errors', show);
  }, []);

  const cur = sel ?? list[0] ?? null;
  const json = cur ? reportJson(cur) : '';
  const lk = cur ? (cur.healed ? { ...look(cur.kind), color: HEALED } : look(cur.kind)) : null;
  const run = (fn: () => Promise<unknown>, ok?: string) => fn().then(() => ok && toast(ok)).catch((e) => toast('Não deu: ' + ((e as Error).message || 'erro')));

  return (
    <>
      <AnimatePresence>
        {fixed && !pill && (
          <motion.button key={'ok' + fixed.id} className="err-pill glass-float" role="status" aria-live="polite"
            style={{ left: '50%', right: 'auto', x: '-50%', maxWidth: 'calc(100vw - 24px)', padding: '7px 14px 7px 8px', gap: 8, borderRadius: 999 }}
            initial={{ y: -40, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -30, opacity: 0, scale: 0.94 }} transition={spring}
            onClick={() => { setSel(fixed); setFixed(null); setOpen(true); }}>
            <span className="err-ico" style={{ width: 28, height: 28, borderRadius: 99, color: HEALED, background: HEALED + '22' }}><CheckCircle2 size={17} /></span>
            <span className="grow" style={{ minWidth: 0 }}><b>Corrigido automaticamente</b><small>{fixed.healed}</small></span>
          </motion.button>
        )}
        {pill && (
          <motion.button key={pill.id} className="err-pill glass-float" role="status"
            initial={{ y: -40, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -30, opacity: 0, scale: 0.94 }} transition={spring}
            onClick={() => { setSel(pill); setPill(null); setOpen(true); }}>
            <span className="err-ico" style={{ color: look(pill.kind).color, background: look(pill.kind).color + '22' }}>{look(pill.kind).icon}</span>
            <span className="grow"><b>{pill.title}</b><small>{pill.message}</small></span>
            <span className="err-see">Ver</span>
          </motion.button>
        )}
      </AnimatePresence>

      <Sheet open={open} onClose={() => setOpen(false)} title="Diagnóstico" height="full">
        {!cur ? (
          <div className="empty"><Bug size={26} /><div>Nenhum erro registrado. Tudo limpo.</div></div>
        ) : (
          <div className="err-body">
            <div className="err-card glass" style={{ ['--tint' as string]: lk!.color }}>
              <div className="err-head">
                <span className="err-ico big" style={{ color: lk!.color, background: lk!.color + '22' }}>{lk!.icon}</span>
                <div className="grow">
                  <div className="err-title">{cur.title}</div>
                  <div className="footnote">{when(cur.at)} · {cur.healed ? 'corrigido automaticamente' : cur.severity === 'fatal' ? 'grave' : 'leve'} · enviado para correção</div>
                </div>
              </div>
              <p className="err-explain">{cur.explain}</p>
              <div className="err-msg mono">{cur.message}</div>
              {cur.healed && (
                <div className="err-msg" style={{ marginTop: 8, color: HEALED, display: 'flex', gap: 7, alignItems: 'center' }}>
                  <CheckCircle2 size={15} /> {cur.healed}{cur.healedAt ? ` · ${when(cur.healedAt)}` : ''}
                </div>
              )}
            </div>

            <div className="err-actions">
              <motion.button whileTap={{ scale: 0.96 }} className="cta" onClick={() => run(() => exportJson(`misanthropy-erro-${cur.id}.json`, json))}><Download size={17} /> Exportar JSON</motion.button>
              <motion.button whileTap={{ scale: 0.96 }} className="pill big" onClick={() => run(() => navigator.clipboard.writeText(json), 'JSON copiado')}><Copy size={16} /> Copiar</motion.button>
            </div>

            <div className="section-title" style={{ fontSize: 15 }}>Log em JSON</div>
            <Json text={json} />

            <div className="section-title" style={{ fontSize: 15 }}>Últimos {list.length} incidentes
              <small role="button" onClick={() => run(() => navigator.clipboard.writeText(plain(list) + '\n\n' + reportJson(list)), 'Histórico copiado')}>Copiar tudo</small>
            </div>
            <div className="err-list">
              {list.map((r) => {
                const l = look(r.kind);
                return (
                  <button key={r.id} className={'err-row' + (r.id === cur.id ? ' on' : '')} onClick={() => { haptic.select(); setSel(r); }}>
                    <span className="err-ico" style={{ color: r.healed ? HEALED : l.color, background: (r.healed ? HEALED : l.color) + '1f' }}>{r.healed ? <CheckCircle2 size={18} /> : l.icon}</span>
                    <span className="grow"><b>{r.title}</b><small>{r.healed ? '✓ ' + r.healed : r.message}</small></span>
                    <span className="footnote mono">{when(r.at)}</span>
                  </button>
                );
              })}
            </div>
            <div className="err-actions">
              <button className="pill big" style={{ flex: 1 }} onClick={() => run(() => exportJson(`misanthropy-erros-${Date.now()}.json`, reportJson(list)))}><Download size={15} /> Exportar todos</button>
              <button className="pill big danger" style={{ flex: 1 }} onClick={() => { clearReports(); setList([]); setSel(null); toast('Registro limpo'); }}><Trash2 size={15} /> Limpar</button>
            </div>
          </div>
        )}
      </Sheet>
    </>
  );
}
