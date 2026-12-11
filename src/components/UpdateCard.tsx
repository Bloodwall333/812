import { App as CapApp } from '@capacitor/app';
import { AnimatePresence, motion, useMotionValue, useTransform } from 'motion/react';
import { ArrowDownToLine, Check, RotateCw, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import logo from '../assets/logo.webp';
import { LiquidGlass } from '../glass/LiquidGlass';
import { useBackHandler, useToast } from '../glass/ui';
import { haptic, isNative, openUrl } from '../lib/native';
import {
  checkForUpdate, currentVersion, expectedSha, justUpdated, markPending, mb, snooze, Updater, type Release,
} from '../lib/updater';

type Phase = 'offer' | 'download' | 'verify' | 'install' | 'permission' | 'error';
const drop = { type: 'spring', stiffness: 360, damping: 30, mass: 0.9 } as const;

/** Update notice: a Liquid Glass card drops from the top whenever GitHub has a newer signed release. */
export function UpdateCard() {
  const toast = useToast();
  const [rel, setRel] = useState<Release | null>(null);
  const [from, setFrom] = useState('');
  const [phase, setPhase] = useState<Phase>('offer');
  const [pct, setPct] = useState(0);
  const [loaded, setLoaded] = useState(0);
  const [err, setErr] = useState('');
  const busy = phase === 'download' || phase === 'verify';
  const y = useMotionValue(0);
  const fade = useTransform(y, [-160, 0], [0, 1]);
  const relRef = useRef(rel);
  relRef.current = rel;

  const check = useCallback(async (force = false) => {
    if (relRef.current) return;
    try {
      const r = await checkForUpdate(force);
      if (!r) return;
      setFrom((await currentVersion()).version);
      setPhase('offer'); setPct(0); setErr('');
      setRel(r);
      haptic.success();
    } catch { /* offline / rate limited: try again on next resume */ }
  }, []);

  useEffect(() => {
    justUpdated().then((v) => { if (v) toast(`812 atualizado para v${v}`); });
    const t = setTimeout(() => check(), 1800);
    const manual = () => check(true);
    window.addEventListener('update:check', manual);
    let sub: Promise<{ remove: () => void }> | undefined;
    if (isNative) {
      sub = CapApp.addListener('resume', () => {
        // back from "install unknown apps" settings → continue the install by itself
        if (phaseRef.current === 'permission') install();
        else check();
      });
    }
    return () => { clearTimeout(t); window.removeEventListener('update:check', manual); sub?.then((s) => s.remove()).catch(() => {}); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const later = () => {
    if (!rel) return;
    if (busy) Updater.cancel().catch(() => {});
    snooze(rel.build);
    haptic.light();
    setRel(null);
  };
  useBackHandler(!!rel, later);

  async function install() {
    setPhase('install');
    try {
      const r = await Updater.install();
      if (r.status === 'permission') setPhase('permission');
    } catch (e) {
      setErr((e as Error).message || 'Não foi possível abrir o instalador'); setPhase('error');
    }
  }

  const update = async () => {
    if (!rel) return;
    haptic.medium();
    if (!isNative) { openUrl(rel.apkUrl); return; }
    setPhase('download'); setPct(0); setLoaded(0); setErr('');
    const h = await Updater.addListener('progress', (p) => {
      const total = p.total > 0 ? p.total : rel.apkSize;
      setLoaded(p.loaded);
      setPct(total ? Math.min(1, p.loaded / total) : 0);
    });
    try {
      const [res, sha] = await Promise.all([Updater.download({ url: rel.apkUrl }), expectedSha(rel)]);
      setPhase('verify');
      if (sha && sha !== res.sha256) { await Updater.clear(); throw new Error('SHA-256 não confere — download descartado'); }
      markPending(rel);
      haptic.success();
      await new Promise((r) => setTimeout(r, 450));
      await install();
    } catch (e) {
      const m = (e as Error).message || 'Falha no download';
      if (m !== 'cancelado') { setErr(m); setPhase('error'); haptic.warn(); }
    } finally {
      h.remove();
    }
  };

  const status =
    phase === 'download' ? `Baixando · ${mb(loaded)} de ${mb(rel?.apkSize ?? 0)}`
    : phase === 'verify' ? 'Verificando assinatura e SHA-256'
    : phase === 'install' ? 'Abrindo o instalador'
    : phase === 'permission' ? 'Permita "instalar apps" para o 812 e volte'
    : phase === 'error' ? err
    : null;

  return createPortal(
    <AnimatePresence>
      {rel && (
        <>
          <motion.div key="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}
            style={{ position: 'fixed', inset: 0, zIndex: 290, background: 'linear-gradient(180deg, rgba(0,0,0,.78), rgba(0,0,0,.2) 75%)', pointerEvents: 'none' }} />
          <motion.div
            key="card" role="dialog" aria-label="Atualização disponível"
            initial={{ y: -360, scale: 0.92 }} animate={{ y: 0, scale: 1 }} exit={{ y: -380, scale: 0.94 }} transition={drop}
            drag={busy ? false : 'y'} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0.9, bottom: 0.08 }}
            onDragEnd={(_, i) => { if (i.offset.y < -60 || i.velocity.y < -500) later(); }}
            style={{ position: 'fixed', top: 'calc(var(--sat) + 8px)', left: 10, right: 10, zIndex: 300, y, opacity: fade, maxWidth: 460, margin: '0 auto' }}
          >
            <LiquidGlass borderRadius="30px" bevel={0.18} refraction={0.6} frost={26} edgeHighlight={0.7}
              tint="rgba(26,26,29,.86)" shadowIntensity="lg" glowIntensity="md"
              style={{ padding: 16 }}>
              <div style={{ position: 'relative', zIndex: 2 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <img src={logo} alt="" width={46} height={46} style={{ borderRadius: 99, boxShadow: '0 0 0 1px rgba(255,255,255,.1), 0 6px 18px rgba(0,0,0,.5)' }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 16.5, fontWeight: 700, letterSpacing: '-.02em' }}>Atualização disponível</div>
                    <div className="footnote mono" style={{ marginTop: 2, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span>v{from} → <b style={{ color: '#E9D6B0' }}>v{rel.version}</b> · {mb(rel.apkSize)}</span>
                      <span className="tag" style={{ height: 20, padding: '0 7px', gap: 3, fontSize: 11, background: 'rgba(48,209,88,.16)', color: '#5BE07F' }}><ShieldCheck size={12} />assinada</span>
                    </div>
                  </div>
                </div>

                <div className="update-notes">
                  {(rel.notes.length ? rel.notes : ['Correções e melhorias de estabilidade.']).map((n, i) => (
                    <div key={i} style={{ display: 'flex', gap: 9 }}>
                      <span style={{ width: 5, height: 5, borderRadius: 9, background: '#E9D6B0', marginTop: 7, flexShrink: 0 }} />
                      <span>{n}</span>
                    </div>
                  ))}
                </div>

                <AnimatePresence initial={false}>
                  {phase !== 'offer' && (
                    <motion.div key="prog" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.25 }} style={{ overflow: 'hidden' }}>
                      <div style={{ paddingTop: 12 }}>
                        <div className="progress-track">
                          <motion.div className="progress-fill" initial={false}
                            animate={{ scaleX: phase === 'download' ? Math.max(pct, 0.02) : phase === 'error' ? pct : 1 }}
                            transition={{ type: 'spring', stiffness: 160, damping: 26 }}
                            style={phase === 'error' ? { background: 'linear-gradient(90deg,#ff6961,#ff453a)' } : undefined} />
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, gap: 10 }} className="caption mono">
                          <span style={{ color: phase === 'error' ? '#ff6961' : 'var(--label2)' }}>{status}</span>
                          {phase === 'download' && <span style={{ color: '#E9D6B0', fontWeight: 600 }}>{Math.round(pct * 100)}%</span>}
                          {(phase === 'verify' || phase === 'install') && <Check size={14} color="#5BE07F" />}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 14 }}>
                  <motion.button whileTap={{ scale: 0.96 }} onClick={later} aria-label="Mais tarde" style={{ height: 46, borderRadius: 999 }}>
                    <LiquidGlass borderRadius="999px" width="100%" height="100%" bevel={0.35} refraction={1.1} frost={6} edgeHighlight={0.9}
                      tint="rgba(255,255,255,.16)" shadowIntensity="sm" glowIntensity="md"
                      style={{ display: 'grid', placeItems: 'center' }}>
                      <span style={{ position: 'relative', zIndex: 2, fontWeight: 600, fontSize: 15.5, color: '#fff' }}>{busy ? 'Cancelar' : 'Mais tarde'}</span>
                    </LiquidGlass>
                  </motion.button>
                  <motion.button whileTap={{ scale: 0.96 }} className="btn-beige" disabled={busy || phase === 'install'}
                    onClick={() => (phase === 'permission' ? install() : update())}>
                    {phase === 'error' ? <><RotateCw size={17} /> Tentar de novo</>
                      : phase === 'permission' ? <>Instalar</>
                      : busy || phase === 'install' ? <><span className="spin" style={{ width: 16, height: 16, borderRadius: 99, border: '2px solid rgba(40,28,10,.25)', borderTopColor: '#2a1d08' }} /> Atualizando</>
                      : <><ArrowDownToLine size={17} /> Atualizar</>}
                  </motion.button>
                </div>
                {phase === 'error' && (
                  <button className="caption" onClick={() => openUrl(rel.pageUrl)} style={{ display: 'block', margin: '10px auto 0', color: 'var(--label2)', textDecoration: 'underline' }}>
                    Baixar pelo GitHub
                  </button>
                )}
              </div>
            </LiquidGlass>
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  );
}
