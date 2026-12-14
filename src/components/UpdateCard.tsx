import { App as CapApp } from '@capacitor/app';
import { AnimatePresence, motion, useMotionValue, useTransform } from 'motion/react';
import { DownloadSimple as ArrowDownToLine } from '@phosphor-icons/react/DownloadSimple';
import { ArrowClockwise as RotateCw } from '@phosphor-icons/react/ArrowClockwise';
import { ShieldCheck } from '@phosphor-icons/react/ShieldCheck';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import logo from '../assets/logo.webp';
import { Glass } from '../glass/Glass';
import { useBackHandler, useToast } from '../glass/ui';
import { haptic, isNative, openUrl } from '../lib/native';
import { report } from '../lib/errors';
import {
  cachedUpdate, canSelfUpdate, checkForUpdate, currentVersion, expectedSha, justUpdated, markPending, mb, snooze, Updater, type Release,
} from '../lib/updater';

type Phase = 'offer' | 'download' | 'verify' | 'install' | 'permission' | 'error';
const rise = { type: 'spring', stiffness: 340, damping: 32, mass: 0.9 } as const;

/** Update notice: a Liquid Glass card rises from the bottom whenever GitHub has a newer signed release. */
export function UpdateCard() {
  const toast = useToast();
  const [rel, setRel] = useState<Release | null>(null);
  const [from, setFrom] = useState('');
  const [phase, setPhase] = useState<Phase>('offer');
  const [pct, setPct] = useState(0);
  const [loaded, setLoaded] = useState(0);
  const [err, setErr] = useState('');
  const busy = phase === 'download' || phase === 'verify' || phase === 'install';
  const y = useMotionValue(0);
  const fade = useTransform(y, [0, 220], [1, 0]);
  const relRef = useRef(rel);
  relRef.current = rel;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const show = useCallback(async (r: Release) => {
    if (relRef.current) return;
    setFrom((await currentVersion()).version);
    setPhase('offer'); setPct(0); setErr('');
    setRel(r);
    haptic.success();
  }, []);

  const check = useCallback(async (force = false, announce = false) => {
    if (relRef.current) return;
    try {
      const r = await checkForUpdate(force);
      if (!r) { if (announce) toast('Você já está na versão mais recente'); return; }
      show(r);
    } catch { if (announce) toast('Sem conexão com o GitHub agora'); }
  }, [toast, show]);

  // one silent retry: the first session commit sometimes fails before the system dialog can open
  const tries = useRef(0);
  const started = useRef(0);
  const install = useCallback(async (retry = false) => {
    if (!retry) tries.current = 0;
    started.current = Date.now();
    setPhase('install');
    try {
      const r = await Updater.install();
      if (r.status === 'permission') setPhase('permission');
    } catch (e) {
      const m = (e as Error).message || 'Não foi possível instalar';
      if (tries.current++ < 1) { setTimeout(() => install(true), 900); return; }
      report('crash', e, { where: 'updater.install' }, 'minor');
      setErr(m); setPhase('error');
    }
  }, []);

  useEffect(() => {
    justUpdated().then((v) => { if (v) toast(`Misanthropy atualizado para v${v}`); });
    cachedUpdate().then((r) => { if (r) show(r); });
    const t = setTimeout(() => check(), 500);
    const manual = () => check(true, true);
    window.addEventListener('update:check', manual);
    const channelChanged=()=>{if(['download','verify','install','permission'].includes(phaseRef.current))return;relRef.current=null;setRel(null);void check(true,true);};
    window.addEventListener('update:channel',channelChanged);
    const subs: Promise<{ remove: () => void }>[] = [];
    if (isNative) {
      subs.push(CapApp.addListener('resume', () => {
        // back from the "install unknown apps" screen → continue by itself
        if (phaseRef.current === 'permission') install();
        else if (!relRef.current) check();
      }));
      subs.push(Updater.addListener('status', (s) => {
        if (s.status === 'failure' || s.status === 'aborted') {
          // quick failure (not the user pressing Cancel) → try once more by itself
          const quick = Date.now() - started.current < 4000;
          if ((s.status === 'failure' || quick) && tries.current++ < 1) { setTimeout(() => install(true), 900); return; }
          report('crash', new Error(s.message || s.status), { where: 'updater.status', status: s.status }, 'minor');
          setErr(s.status === 'aborted' ? 'Instalação cancelada' : s.message || 'O Android recusou a instalação');
          setPhase('error'); haptic.warn();
        }
      }));
    }
    return () => { clearTimeout(t); window.removeEventListener('update:check', manual);window.removeEventListener('update:channel',channelChanged); subs.forEach((p) => p.then((s) => s.remove()).catch(() => {})); };
  }, [check, install, toast, show]);

  const later = () => {
    if (!rel) return;
    if (phase === 'download') Updater.cancel().catch(() => {});
    snooze(rel.build);
    haptic.light();
    setRel(null);
  };
  useBackHandler(!!rel, later);

  const downloaded = useRef(false);
  const update = async () => {
    if (!rel) return;
    haptic.medium();
    if (!canSelfUpdate()) { openUrl(rel.apkUrl); return; }
    setPhase('download'); setPct(0); setLoaded(0); setErr('');
    const h = await Updater.addListener('progress', (p) => {
      const total = p.total > 0 ? p.total : rel.apkSize;
      setLoaded(p.loaded);
      setPct(total ? Math.min(1, p.loaded / total) : 0);
    });
    try {
      const [res, sha] = await Promise.all([Updater.download({ url: rel.apkUrl }), expectedSha(rel)]);
      setPhase('verify');
      if (sha && res.sha256 && sha !== res.sha256) { await Updater.clear(); throw new Error('SHA-256 não confere, download descartado'); }
      markPending(rel);
      downloaded.current = true;
      haptic.success();
      await new Promise((r) => setTimeout(r, 400));
      await install();
    } catch (e) {
      const m = (e as Error).message || 'Falha no download';
      if (m !== 'cancelado') { report('network', e, { where: 'updater.download' }, 'minor'); setErr(m); setPhase('error'); haptic.warn(); }
    } finally {
      h.remove();
    }
  };

  const status =
    phase === 'download' ? `Baixando · ${mb(loaded)} de ${mb(rel?.apkSize ?? 0)}`
    : phase === 'verify' ? 'Verificando assinatura e SHA-256'
    : phase === 'install' ? 'Instalando · o app reinicia sozinho'
    : phase === 'permission' ? 'Permita "instalar apps" para o Misanthropy e volte'
    : phase === 'error' ? err
    : '';
  const fill = phase === 'download' ? Math.max(pct, 0.015) : phase === 'error' || phase === 'permission' ? pct : 1;

  return createPortal(
    <AnimatePresence>
      {rel && (
        <>
          <motion.div key="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}
            style={{ position: 'fixed', inset: 0, zIndex: 290, background: 'linear-gradient(0deg, rgba(0,0,0,.82), rgba(0,0,0,.25) 70%)', pointerEvents: 'none' }} />
          <motion.div
            key="card" role="dialog" aria-label="Atualização disponível"
            initial={{ y: 420 }} animate={{ y: 0 }} exit={{ y: 440 }} transition={rise}
            drag={busy ? false : 'y'} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0.06, bottom: 0.9 }}
            onDragEnd={(_, i) => { if (i.offset.y > 70 || i.velocity.y > 500) later(); }}
            style={{ position: 'fixed', left: 10, right: 10, bottom: 'calc(var(--sab) + 10px)', zIndex: 300, y, opacity: fade, maxWidth: 460, margin: '0 auto' }}
          >
            <Glass float borderRadius="34px" tint="rgba(26,26,29,.8)" style={{ padding: '10px 16px 16px' }}>
              <div style={{ position: 'relative', zIndex: 2 }}>
                <div style={{ width: 36, height: 5, borderRadius: 3, background: 'rgba(255,255,255,.22)', margin: '0 auto 12px' }} />
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <img src={logo} alt="" width={46} height={46} style={{ borderRadius: 99, boxShadow: '0 6px 18px rgba(0,0,0,.5)' }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 16.5, fontWeight: 700, letterSpacing: '-.02em' }}>Atualização disponível</div>
                    <div className="footnote mono" style={{ marginTop: 3, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span>v{from} → <b style={{ color: '#fff' }}>v{rel.version}</b> · {mb(rel.apkSize)}</span>
                      <span className="tag" style={{ height: 20, padding: '0 8px', gap: 4, fontSize: 11, background: 'rgba(255,255,255,.12)', color: 'rgba(235,235,245,.75)' }}>
                        <ShieldCheck size={12} />assinada
                      </span>
                      {rel.prerelease&&<span className="tag" translate="no">beta</span>}
                    </div>
                  </div>
                </div>

                <div className="update-notes">
                  {(rel.notes.length ? rel.notes : ['Correções e melhorias de estabilidade.']).map((n, i) => (
                    <div key={i} style={{ display: 'flex', gap: 9 }}>
                      <span style={{ width: 5, height: 5, borderRadius: 9, background: 'rgba(235,235,245,.5)', marginTop: 7, flexShrink: 0 }} />
                      <span>{n}</span>
                    </div>
                  ))}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 14 }}>
                  <motion.button whileTap={{ scale: 0.96 }} onClick={later} aria-label={phase === 'download' ? 'Cancelar' : 'Mais tarde'}
                    disabled={phase === 'verify' || phase === 'install'} style={{ height: 48, borderRadius: 999 }}>
                    <Glass strong borderRadius="999px" width="100%" height="100%" tint="rgba(255,255,255,.12)" style={{ display: 'grid', placeItems: 'center' }}>
                      <span style={{ position: 'relative', zIndex: 2, fontWeight: 600, fontSize: 15.5, color: '#fff' }}>{phase === 'download' ? 'Cancelar' : 'Mais tarde'}</span>
                    </Glass>
                  </motion.button>
                  <motion.button whileTap={{ scale: 0.96 }} className="btn-beige" disabled={busy}
                    onClick={() => (phase === 'permission' ? install() : phase === 'error' && downloaded.current ? install() : update())}>
                    {phase === 'error' ? <><RotateCw size={17} /> Tentar de novo</>
                      : phase === 'permission' ? <>Instalar</>
                      : busy ? <><span className="spin" style={{ width: 16, height: 16, borderRadius: 99, border: '2px solid rgba(40,28,10,.25)', borderTopColor: '#2a1d08' }} /> Atualizando</>
                      : <><ArrowDownToLine size={17} /> Atualizar</>}
                  </motion.button>
                </div>

                <AnimatePresence initial={false}>
                  {phase !== 'offer' && (
                    <motion.div key="prog" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.28, ease: [0.25, 0.8, 0.25, 1] }} style={{ overflow: 'hidden' }}>
                      <div style={{ paddingTop: 14 }}>
                        <div className="progress-track">
                          <motion.div className={'progress-fill' + (phase === 'verify' || phase === 'install' ? ' working' : '')} initial={{ scaleX: 0 }}
                            animate={{ scaleX: fill }} transition={{ type: 'spring', stiffness: 170, damping: 28 }}
                            style={phase === 'error' ? { background: 'linear-gradient(90deg,#ff6961,#ff453a)' } : undefined} />
                        </div>
                        <div className="caption mono" style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginTop: 7 }}>
                          <span style={{ color: phase === 'error' ? '#ff6961' : 'var(--label2)' }}>{status}</span>
                          <span style={{ color: '#E9D6B0', fontWeight: 650 }}>{phase === 'download' ? `${Math.round(pct * 100)}%` : phase === 'error' ? '' : '100%'}</span>
                        </div>
                        {phase === 'error' && (
                          <button className="caption" onClick={() => openUrl(rel.pageUrl)} style={{ marginTop: 8, color: 'var(--label2)', textDecoration: 'underline' }}>
                            Baixar pelo GitHub
                          </button>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </Glass>
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  );
}
