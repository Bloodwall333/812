import { AnimatePresence, motion } from 'motion/react';
import { Check, Droplet, Flame, GlassWater, Minus, Plus, Settings2, Trash2, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import hero from '../assets/hero.jpg';
import { Belt } from '../components/Belt';
import { Screen, useFab } from '../components/Screen';
import { LiquidGlass } from '../glass/LiquidGlass';
import { GlassButton, GlassSlider, Ring, Sheet, spring, Stepper, useConfirm, useToast } from '../glass/ui';
import { daysBetween, longDate, startOfWeek, streak, time, todayKey } from '../lib/date';
import { haptic } from '../lib/native';
import { useToday } from '../lib/useToday';
import { getState, uid, update, useStore, type Counter } from '../lib/store';
import { nextOf, planReminders } from '../lib/reminderPlan';
import { SessionSheet } from './Training';

const COUNTER_COLORS = ['#0A84FF', '#30D158', '#FF9F0A', '#BF5AF2', '#FF375F', '#64D2FF', '#FFD60A', '#FFFFFF'];

/** Hero lens scale: 1 on ≥ 412 dp phones, down to .76 on 320 dp ones (same look, no overlap). */
function useViewportScale() {
  const get = () => Math.min(1, Math.max(0.76, window.innerWidth / 412));
  const [k, setK] = useState(get);
  useEffect(() => {
    const on = () => setK(get());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return k;
}

export function addWater(ml: number) {
  const entry = { id: uid(), t: Date.now(), ml };
  update((s) => { s.water.push(entry); });
  return entry.id;
}

export function Home({ active, openSettings, goTo }: { active: boolean; openSettings: () => void; goTo: (t: 'treino' | 'pesquisa') => void }) {
  const k = useViewportScale();
  const settings = useStore((s) => s.settings);
  const water = useStore((s) => s.water);
  const sessions = useStore((s) => s.sessions);
  const belt = useStore((s) => s.belt);
  const counters = useStore((s) => s.counters);
  const protocols = useStore((s) => s.protocols);
  const toast = useToast();
  const confirm = useConfirm();
  const photo = useRef<HTMLImageElement>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [customMl, setCustomMl] = useState(settings.cupSize);
  const [sessionOpen, setSessionOpen] = useState(false);
  const [counterEdit, setCounterEdit] = useState<Counter | 'new' | null>(null);
  const [pulse, setPulse] = useState(0);

  const today = useToday();
  const todayWater = useMemo(() => water.filter((w) => todayKey(new Date(w.t)) === today).sort((a, b) => b.t - a.t), [water, today]);
  const total = todayWater.reduce((a, w) => a + w.ml, 0);
  const pct = total / settings.waterGoal;
  const last = todayWater[0];

  const days = useMemo(() => new Set(sessions.map((s) => s.date)), [sessions]);
  const st = streak(days);
  const weekStart = startOfWeek(today);
  const weekCount = useMemo(() => new Set(sessions.filter((s) => s.date >= weekStart).map((s) => s.date)).size, [sessions, weekStart]);
  const trainedToday = days.has(today);
  const activeProtocols = protocols.filter((p) => p.active);
  const remindersOn = settings.reminders.water;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const nextWater = useMemo(() => (remindersOn ? nextOf(planReminders(getState()), 'water') : null), [remindersOn, water, settings, today]);

  const drink = (ml: number) => {
    const before = total;
    const idAdded = addWater(ml);
    setPulse((p) => p + 1);
    const undo = { label: 'Desfazer', run: () => update((s) => { s.water = s.water.filter((w) => w.id !== idAdded); }) };
    if (before < settings.waterGoal && before + ml >= settings.waterGoal) { haptic.success(); toast('Meta de água batida. Respeito.', undo); }
    else { haptic.medium(); toast(`+${ml} ml às ${time(Date.now())}`, undo); }
  };

  useFab('home', () => drink(settings.cupSize));

  const week = useMemo(() => {
    const ws = startOfWeek(today);
    const waterByDay = new Map<string, number>();
    water.forEach((w) => { const k = todayKey(new Date(w.t)); waterByDay.set(k, (waterByDay.get(k) ?? 0) + w.ml); });
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(ws + 'T12:00:00'); d.setDate(d.getDate() + i);
      const k = todayKey(d);
      return { k, day: d.getDate(), dow: d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '').slice(0, 3),
        today: k === today, future: k > today, trained: days.has(k), water: (waterByDay.get(k) ?? 0) >= settings.waterGoal };
    });
  }, [today, days, water, settings.waterGoal]);

  const hour = new Date().getHours(); // re-evaluated on every render (state, resume, midnight)
  const greet = hour < 5 ? 'Boa madrugada' : hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';

  return (
    <Screen
      active={active}
      title={settings.name ? `${greet}, ${settings.name}` : greet}
      subtitle={longDate()}
      glow="#64D2FF"
      right={<GlassButton label="Ajustes" onClick={openSettings}><Settings2 size={20} /></GlassButton>}
    >
      {/* ───── week strip ───── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6, marginBottom: 14 }}>
        {week.map((w) => (
          <div key={w.k} style={{ display: 'grid', justifyItems: 'center', gap: 4 }}>
            <span className="caption" style={{ fontSize: 10.5, textTransform: 'uppercase', color: w.today ? '#fff' : 'var(--label3)' }}>{w.dow}</span>
            <span className="mono" style={{ width: 36, height: 36, borderRadius: 99, display: 'grid', placeItems: 'center', fontSize: 14, fontWeight: 600,
              background: w.trained ? 'var(--glass-white)' : w.today ? 'radial-gradient(120% 100% at 50% 0%, rgba(100,210,255,.32), rgba(100,210,255,.12))' : 'var(--glass)', color: w.trained ? '#000' : w.future ? 'var(--label3)' : '#fff',
              boxShadow: w.today ? '0 0 0 1.5px #64D2FF' : 'none' }}>{w.day}</span>
            <span style={{ width: 4, height: 4, borderRadius: 9, background: w.water ? '#64D2FF' : 'transparent' }} />
          </div>
        ))}
      </div>

      {/* ───── Water hero over the real photo ───── */}
      <div style={{ position: 'relative', borderRadius: 34, overflow: 'hidden', height: 300, isolation: 'isolate',
        boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.08), 0 20px 50px rgba(0,0,0,.7)' }}>
        <img ref={photo} src={hero} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(0,0,0,.1) 0%, rgba(0,0,0,.05) 40%, rgba(0,0,0,.75) 100%)', pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', top: 16, left: 18, right: 18, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Droplet size={16} fill="#64D2FF" color="#64D2FF" />
          <span style={{ fontWeight: 600, fontSize: 15, textShadow: '0 1px 6px #000' }}>Hidratação</span>
          <span style={{ flex: 1 }} />
          {(last || nextWater) && <span className="footnote" style={{ color: '#fff', textShadow: '0 1px 6px #000' }}>
            {[last && `último ${time(last.t)}`, nextWater && `próximo ${time(nextWater)}`].filter(Boolean).join(' · ')}
          </span>}
        </div>

        <div style={{ position: 'absolute', left: 14, bottom: 76, display: 'flex', alignItems: 'center', gap: 12 }}>
          <LiquidGlass rim="classic" backdropImage={photo} borderRadius="999px" width={`${Math.round(112 * k)}px`} height={`${Math.round(112 * k)}px`} bevel={0.2} refraction={1}
            frost={6} edgeHighlight={0.9} shadowIntensity="md" glowIntensity="md" style={{ display: 'grid', placeItems: 'center' }}>
            <span style={{ position: 'relative', zIndex: 2 }}>
              <Ring value={pct} size={Math.round(102 * k)} stroke={8} color={pct >= 1 ? '#30D158' : '#64D2FF'}>
                <div>
                  <motion.div key={pulse} initial={{ scale: 1.25 }} animate={{ scale: 1 }} transition={spring}
                    className="mono" style={{ fontSize: Math.round(20 * k), fontWeight: 700, letterSpacing: '-.03em', textShadow: '0 1px 8px #000' }}>
                    {total >= 1000 ? (total / 1000).toFixed(total % 1000 ? 2 : 1).replace('.', ',') + ' L' : total + ' ml'}
                  </motion.div>
                  <div className="caption" style={{ color: 'rgba(255,255,255,.8)' }}>de {(settings.waterGoal / 1000).toString().replace('.', ',')} L</div>
                </div>
              </Ring>
            </span>
          </LiquidGlass>
          <div style={{ textShadow: '0 1px 8px #000', minWidth: 0, maxWidth: `calc(100vw - ${32 + Math.round(112 * k) + Math.round(96 * k) + 58}px)` }}>
            <div style={{ fontWeight: 700, letterSpacing: '-.03em' }} className="mono hero-pct">{Math.round(pct * 100)}%</div>
            <div className="footnote" style={{ color: 'rgba(255,255,255,.85)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {pct >= 1 ? 'meta concluída' : `faltam ${Math.max(0, settings.waterGoal - total)} ml`}
            </div>
            <div className="footnote hero-cups" style={{ color: 'rgba(255,255,255,.65)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{todayWater.length} {todayWater.length === 1 ? 'copo' : 'copos'} hoje</div>
          </div>
        </div>

        {/* big drink button */}
        <motion.button whileTap={{ scale: 1.12 }} transition={spring} onClick={() => drink(settings.cupSize)}
          aria-label={`Bebi ${settings.cupSize} ml`}
          style={{ position: 'absolute', right: 16, bottom: 84 + Math.round(8 * (1 - k)), width: Math.round(96 * k), height: Math.round(96 * k), borderRadius: 999 }}>
          <LiquidGlass rim="classic" backdropImage={photo} borderRadius="999px" width="100%" height="100%" bevel={0.24} refraction={1.25}
            frost={0} edgeHighlight={1} shadowIntensity="lg" glowIntensity="lg" style={{ display: 'grid', placeItems: 'center' }}>
            <span style={{ position: 'relative', zIndex: 2, display: 'grid', placeItems: 'center', gap: 2, textShadow: '0 1px 8px #000a' }}>
              <GlassWater size={Math.round(30 * k)} strokeWidth={2} />
              <span style={{ fontWeight: 700, fontSize: 15 }}>+{settings.cupSize}</span>
            </span>
          </LiquidGlass>
        </motion.button>

        {/* presets row */}
        <div style={{ position: 'absolute', left: 12, right: 12, bottom: 14, display: 'flex', gap: 8 }}>
          {settings.presets.filter((p) => p !== settings.cupSize).slice(0, 3).map((ml) => (
            <motion.button key={ml} whileTap={{ scale: 1.1 }} transition={spring} onClick={() => drink(ml)} aria-label={`Bebi ${ml} ml`}
              style={{ flex: 1, height: 50, borderRadius: 999 }}>
              <LiquidGlass rim="classic" backdropImage={photo} borderRadius="999px" width="100%" height="100%" bevel={0.3} refraction={1.1}
                frost={4} edgeHighlight={0.8} shadowIntensity="sm" glowIntensity="sm" style={{ display: 'grid', placeItems: 'center' }}>
                <span style={{ position: 'relative', zIndex: 2, fontWeight: 600, fontSize: 15, textShadow: '0 1px 6px #000a' }}>{ml} ml</span>
              </LiquidGlass>
            </motion.button>
          ))}
          <motion.button whileTap={{ scale: 1.1 }} transition={spring} onClick={() => { setCustomMl(settings.cupSize); setCustomOpen(true); }}
            aria-label="Quantidade personalizada" style={{ width: 50, height: 50, borderRadius: 999, flexShrink: 0 }}>
            <LiquidGlass rim="classic" backdropImage={photo} borderRadius="999px" width="100%" height="100%" bevel={0.3} refraction={1.1}
              frost={4} edgeHighlight={0.8} shadowIntensity="sm" glowIntensity="sm" style={{ display: 'grid', placeItems: 'center' }}>
              <Plus size={22} style={{ position: 'relative', zIndex: 2 }} />
            </LiquidGlass>
          </motion.button>
        </div>
      </div>

      {/* ───── Today's water log ───── */}
      <AnimatePresence initial={false}>
        {todayWater.length > 0 && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
            <div className="chips" style={{ marginTop: 12 }}>
              {todayWater.slice(0, 20).map((w) => (
                <motion.button layout key={w.id} className="pill" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring}
                  onClick={async () => {
                    if (await confirm({ title: `Remover ${w.ml} ml?`, message: `Registro das ${time(w.t)}`, confirm: 'Remover', destructive: true }))
                      update((s) => { s.water = s.water.filter((x) => x.id !== w.id); });
                  }}>
                  <Droplet size={14} color="#64D2FF" />
                  <span className="mono">{time(w.t)}</span>
                  <span style={{ color: 'var(--label2)', fontWeight: 500 }}>{w.ml} ml</span>
                </motion.button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ───── Training summary ───── */}
      <div className="section-title">Treino <small onClick={() => goTo('treino')} role="button">Abrir</small></div>
      <div className="card">
        <Belt color={belt.color} degrees={belt.degrees} height={40} />
        <div className="grid2" style={{ marginTop: 12, gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
          <div>
            <div className="stat" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <Flame size={22} color={st > 0 ? '#FF9F0A' : 'var(--label3)'} fill={st > 0 ? '#FF9F0A' : 'none'} />{st}
            </div>
            <div className="footnote">sequência</div>
          </div>
          <div>
            <div className="stat">{weekCount}<small>/{settings.trainingGoalWeek}</small></div>
            <div className="footnote">esta semana</div>
          </div>
          <div>
            <div className="stat">{days.size}</div>
            <div className="footnote">dias totais</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
          <button className={'pill big wide ' + (trainedToday ? '' : 'on')} onClick={() => setSessionOpen(true)}>
            {trainedToday ? <><Check size={18} /> Treinou hoje · registrar outro</> : <><Plus size={18} /> Fui treinar hoje</>}
          </button>
        </div>
      </div>

      {/* ───── Custom counters ───── */}
      <div className="section-title">Contadores <small role="button" onClick={() => setCounterEdit('new')}>Novo</small></div>
      {counters.length === 0 ? (
        <button className="card" style={{ width: '100%', textAlign: 'left' }} onClick={() => setCounterEdit('new')}>
          <div style={{ fontWeight: 600 }}>Crie sua própria contagem</div>
          <div className="footnote" style={{ marginTop: 2 }}>Você define nome, passo e meta.</div>
        </button>
      ) : (
        <div className="grid2">
          {counters.map((c) => <CounterCard key={c.id} c={c} onEdit={() => setCounterEdit(c)} />)}
        </div>
      )}

      {/* ───── Protocol checklist ───── */}
      {activeProtocols.length > 0 && (
        <>
          <div className="section-title">Rotina de hoje <small role="button" onClick={() => goTo('pesquisa')}>Protocolos</small></div>
          <div className="group">
            {activeProtocols.map((p) => {
              const done = p.doses.includes(today);
              return (
                <button key={p.id} className="row" onClick={() => {
                  haptic.light();
                  update((s) => {
                    const x = s.protocols.find((y) => y.id === p.id);
                    if (!x) return;
                    x.doses = done ? x.doses.filter((d) => d !== today) : [...x.doses, today].sort();
                  });
                }}>
                  <motion.span animate={{ scale: done ? [1, 1.25, 1] : 1 }} transition={{ duration: 0.3 }}
                    style={{ width: 28, height: 28, borderRadius: 99, display: 'grid', placeItems: 'center', flexShrink: 0,
                      background: done ? '#30D158' : 'transparent', boxShadow: done ? 'none' : 'inset 0 0 0 2px rgba(255,255,255,.3)' }}>
                    {done && <Check size={16} strokeWidth={3} color="#000" />}
                  </motion.span>
                  <span className="grow">
                    <div className="title" style={{ textDecoration: done ? 'line-through' : 'none', color: done ? 'var(--label2)' : '#fff' }}>{p.name}</div>
                    <div className="sub">{[p.dose, p.frequency, p.area].filter(Boolean).join(' · ')}</div>
                  </span>
                  <span className="caption">{adherence(p.doses, p.startDate)}%</span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* ───── Sheets ───── */}
      <Sheet open={customOpen} onClose={() => setCustomOpen(false)} title="Quanto você bebeu?">
        <div style={{ textAlign: 'center', margin: '8px 0 4px' }}>
          <div className="mono" style={{ fontSize: 56, fontWeight: 700, letterSpacing: '-.04em' }}>{customMl}<span style={{ fontSize: 24, color: 'var(--label2)' }}> ml</span></div>
        </div>
        <GlassSlider label="Quantidade em ml" value={customMl} min={50} max={1500} step={10} onValueChange={setCustomMl} accent="#64D2FF" />
        <div style={{ display: 'flex', justifyContent: 'center', margin: '6px 0 14px' }}>
          <Stepper value={customMl} onChange={setCustomMl} min={10} max={3000} step={10} suffix=" ml" />
        </div>
        <div className="chips" style={{ justifyContent: 'center' }}>
          {[100, 200, 300, 400, 600, 750, 1000].map((v) => (
            <button key={v} className={'pill ' + (customMl === v ? 'on' : '')} onClick={() => setCustomMl(v)}>{v}</button>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 18 }}>
          <button className="pill big" onClick={() => {
            update((s) => { s.settings.cupSize = customMl; if (!s.settings.presets.includes(customMl)) s.settings.presets = [...s.settings.presets, customMl].sort((a, b) => a - b).slice(-6); });
            toast(`Copo padrão agora é ${customMl} ml`);
          }}>Definir padrão</button>
          <button className="pill big on" onClick={() => { drink(customMl); setCustomOpen(false); }}><GlassWater size={18} /> Registrar</button>
        </div>
      </Sheet>

      <SessionSheet open={sessionOpen} onClose={() => setSessionOpen(false)} />
      <CounterSheet value={counterEdit} onClose={() => setCounterEdit(null)} />
    </Screen>
  );
}

export function adherence(doses: string[], start: string) {
  const today = todayKey();
  const total = Math.max(1, daysBetween(start, today) + 1);
  const n = doses.filter((d) => d >= start && d <= today).length;
  return Math.min(100, Math.round((n / total) * 100));
}

function CounterCard({ c, onEdit }: { c: Counter; onEdit: () => void }) {
  const bump = (dir: 1 | -1) => {
    haptic.light();
    update((s) => {
      const x = s.counters.find((y) => y.id === c.id);
      if (x) { x.value = Math.round((x.value + dir * x.step) * 100) / 100; x.updatedAt = Date.now(); }
    });
  };
  const pct = c.goal > 0 ? Math.min(1, c.value / c.goal) : 0;
  return (
    <div className="card" style={{ padding: 14, overflow: 'hidden' }}>
      <button onClick={onEdit} style={{ display: 'block', width: '100%', textAlign: 'left' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 8, height: 8, borderRadius: 9, background: c.color }} />
          <span className="footnote" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name}</span>
        </div>
        <motion.div key={c.value} initial={{ y: -6, opacity: 0.4 }} animate={{ y: 0, opacity: 1 }} transition={spring} className="stat" style={{ marginTop: 4 }}>
          {c.value.toLocaleString('pt-BR')}{c.goal > 0 && <small>/{c.goal.toLocaleString('pt-BR')}</small>}
        </motion.div>
      </button>
      {c.goal > 0 && (
        <div style={{ height: 4, borderRadius: 4, background: 'rgba(255,255,255,.1)', marginTop: 8, overflow: 'hidden' }}>
          <motion.div initial={false} animate={{ width: `${pct * 100}%` }} transition={spring} style={{ height: '100%', background: c.color, borderRadius: 4 }} />
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
        <button className="pill" aria-label="Diminuir" style={{ flex: 1, height: 38 }} onClick={() => bump(-1)}><Minus size={18} /></button>
        <button className="pill" aria-label="Aumentar" style={{ flex: 2, height: 38, background: c.color + '33', color: c.color === '#FFFFFF' ? '#fff' : c.color }} onClick={() => bump(1)}><Plus size={18} /> {c.step}</button>
      </div>
    </div>
  );
}

function CounterSheet({ value, onClose }: { value: Counter | 'new' | null; onClose: () => void }) {
  const editing = value && value !== 'new' ? value : null;
  const [name, setName] = useState('');
  const [step, setStep] = useState(1);
  const [goal, setGoal] = useState(0);
  const [color, setColor] = useState(COUNTER_COLORS[0]);
  const [val, setVal] = useState(0);
  const confirm = useConfirm();
  const [lastOpen, setLastOpen] = useState<typeof value>(null);
  if (value !== lastOpen) {
    setLastOpen(value);
    if (value) {
      setName(editing?.name ?? ''); setStep(editing?.step ?? 1); setGoal(editing?.goal ?? 0);
      setColor(editing?.color ?? COUNTER_COLORS[0]); setVal(editing?.value ?? 0);
    }
  }
  const save = () => {
    const n = name.trim() || 'Contador';
    update((s) => {
      if (editing) {
        const x = s.counters.find((c) => c.id === editing.id);
        if (x) Object.assign(x, { name: n, step: Math.max(0.01, step), goal: Math.max(0, goal), color, value: val, updatedAt: Date.now() });
      } else {
        s.counters.push({ id: uid(), name: n, value: val, goal: Math.max(0, goal), step: Math.max(0.01, step), color, createdAt: Date.now(), updatedAt: Date.now() });
      }
    });
    haptic.success();
    onClose();
  };
  return (
    <Sheet open={!!value} onClose={onClose} title={editing ? 'Editar contador' : 'Novo contador'}
      right={<button className="pill on" onClick={save}>Salvar</button>}>
      <label className="lbl">Nome</label>
      <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Dias sem faltar no treino" maxLength={40} />
      <div className="chips" style={{ marginTop: 8 }}>
        {['Dias de jiu-jitsu', 'Finalizações', 'Flexões', 'Barras', 'Dias sem doce', 'Minoxidil (dias)'].map((s) => (
          <button key={s} className="pill" onClick={() => setName(s)}>{s}</button>
        ))}
      </div>
      <label className="lbl">Valor atual</label>
      <Stepper value={val} onChange={setVal} min={-1e9} max={1e9} step={step} />
      <label className="lbl">Passo por toque</label>
      <div className="chips">{[1, 5, 10, 0.5, 25, 100].map((v) => <button key={v} className={'pill ' + (step === v ? 'on' : '')} onClick={() => setStep(v)}>{v}</button>)}</div>
      <label className="lbl">Meta (0 = sem meta)</label>
      <input className="field mono" inputMode="decimal" value={goal || ''} placeholder="0"
        onChange={(e) => setGoal(Math.max(0, Number(e.target.value.replace(',', '.')) || 0))} />
      <label className="lbl">Cor</label>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {COUNTER_COLORS.map((c) => (
          <button key={c} aria-label={'Cor ' + c} onClick={() => setColor(c)}
            style={{ width: 36, height: 36, borderRadius: 99, background: c, boxShadow: color === c ? '0 0 0 3px #000, 0 0 0 5px #fff' : 'inset 0 0 0 1px rgba(255,255,255,.2)' }} />
        ))}
      </div>
      {editing && (
        <div style={{ display: 'grid', gap: 10, marginTop: 24 }}>
          <button className="pill big wide" onClick={() => setVal(0)}><Undo2 size={18} /> Zerar</button>
          <button className="pill big wide danger" onClick={async () => {
            if (await confirm({ title: `Apagar "${editing.name}"?`, confirm: 'Apagar', destructive: true })) {
              update((s) => { s.counters = s.counters.filter((c) => c.id !== editing.id); });
              onClose();
            }
          }}><Trash2 size={18} /> Apagar contador</button>
        </div>
      )}
      <div style={{ height: 8 }} />
    </Sheet>
  );
}
