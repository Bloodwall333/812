import {useFlags} from '../lib/flags';
import {lazy as deferModule,Suspense as Loading} from 'react';
const Mascot=deferModule(()=>import('./Mascot'));
import { AnimatePresence, motion } from 'motion/react';
import { Check } from '@phosphor-icons/react/Check';
import { CaretRight } from '@phosphor-icons/react/CaretRight';
import { Drop } from '@phosphor-icons/react/Drop';
import { PintGlass } from '@phosphor-icons/react/PintGlass';
import { Minus } from '@phosphor-icons/react/Minus';
import { Plus } from '@phosphor-icons/react/Plus';
import { SlidersHorizontal } from '@phosphor-icons/react/SlidersHorizontal';
import { Trash } from '@phosphor-icons/react/Trash';
import { ArrowUUpLeft } from '@phosphor-icons/react/ArrowUUpLeft';
import { useMemo, useRef, useState } from 'react';
import hero from '../assets/hero.jpg';
import { Belt } from '../components/Belt';
import { DotDigits } from '../components/DotDigits';
import { Screen, useFab } from '../components/Screen';
import { GlassButton, GlassSlider, GlassSwitch, Sheet, spring, Stepper, useConfirm, useToast } from '../glass/ui';
import { addDays, daysBetween, longDate, startOfWeek, streak, time, todayKey } from '../lib/date';
import { haptic } from '../lib/native';
import { useToday } from '../lib/useToday';
import { getState, uid, update, useStore, type Counter } from '../lib/store';
import { nextOf, planReminders } from '../lib/reminderPlan';
import { SessionSheet } from './Training';
import { LOC } from '../lib/i18n';

const COUNTER_COLORS = ['#0A84FF', '#30D158', '#FF9F0A', '#BF5AF2', '#FF375F', '#64D2FF', '#FFD60A', '#FFFFFF'];

export function addWater(ml: number) {
  const entry = { id: uid(), t: Date.now(), ml };
  update((s) => { s.water.push(entry); });
  return entry.id;
}

/** "1,25" style liters for the dot display */
const liters = (ml: number) => {
  const l = ml / 1000;
  return (l >= 10 ? l.toFixed(1) : l.toFixed(ml % 100 ? 2 : 1)).replace('.', LOC === 'pt-BR' ? ',' : '.');
};

/** dotted half-circle arcs with today's entries sitting on them, by time of day (06h → 24h) */
function DayArcs({ points, color = '#fff' }: { points: number[]; color?: string }) {
  const W = 300, H = 110;
  const arcs = [{ cx: 70, r: 64 }, { cx: 150, r: 74 }, { cx: 232, r: 64 }];
  const onArc = (f: number) => {
    // walk along the three arcs left → right
    const seg = Math.min(2, Math.floor(f * 3)), u = f * 3 - seg, a = arcs[seg];
    const ang = Math.PI - u * Math.PI;
    return [a.cx + a.r * Math.cos(ang), H - a.r * Math.sin(ang)];
  };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax meet" className="arcs" aria-hidden>
      {arcs.map((a, i) => (
        <path key={i} d={`M ${a.cx - a.r} ${H} A ${a.r} ${a.r} 0 0 1 ${a.cx + a.r} ${H}`} fill="none" stroke="rgba(255,255,255,.22)" strokeWidth="1" strokeDasharray="1.5 4" />
      ))}
      {points.map((f, i) => { const [x, y] = onArc(Math.min(0.999, Math.max(0, f))); return <circle key={i} cx={x} cy={y} r="3.4" fill={color} />; })}
    </svg>
  );
}

function Ticks({ days, today, n = 24, accent = '#D7FF3A' }: { days: Set<string>; today: string; n?: number; accent?: string }) {
  return (
    <div className="ticks" aria-hidden>
      {Array.from({ length: n }, (_, i) => {
        const k = addDays(today, i - n + 1);
        const isToday = i === n - 1;
        return <span key={k} className={(days.has(k) ? 'on' : '') + (isToday ? ' now' : '')} style={isToday ? { background: accent } : undefined} />;
      })}
    </div>
  );
}

export function Home({ active, openSettings, goTo }: { active: boolean; openSettings: () => void; goTo: (t: 'treino' | 'pesquisa') => void }) {
  const settings = useStore((s) => s.settings);
  const water = useStore((s) => s.water);
  const sessions = useStore((s) => s.sessions);
  const belt = useStore((s) => s.belt);
  const counters = useStore((s) => s.counters);
  const protocols = useStore((s) => s.protocols);
  const toast = useToast();
  const confirm = useConfirm();
  const [customOpen, setCustomOpen] = useState(false);
  const [customMl, setCustomMl] = useState(settings.cupSize);
  const [sessionOpen, setSessionOpen] = useState(false);
  const [counterEdit, setCounterEdit] = useState<Counter | 'new' | null>(null);
  const [pulse, setPulse] = useState(0);
  const [page, setPage] = useState(0);
  const rail = useRef<HTMLDivElement>(null);

  const today = useToday();
  const todayWater = useMemo(() => water.filter((w) => todayKey(new Date(w.t)) === today).sort((a, b) => b.t - a.t), [water, today]);
  const total = todayWater.reduce((a, w) => a + w.ml, 0);
  const pct = total / settings.waterGoal;
  const last = todayWater[0];

  const days = useMemo(() => new Set(sessions.map((s) => s.date)), [sessions]);
  const st = streak(days);const flags=useFlags();
  const weekStart = startOfWeek(today);
  const weekCount = useMemo(() => new Set(sessions.filter((s) => s.date >= weekStart).map((s) => s.date)).size, [sessions, weekStart]);
  const trainedToday = days.has(today);
  const activeProtocols = protocols.filter((p) => p.active);
  const dosesToday = activeProtocols.filter((p) => p.doses.includes(today)).length;
  const remindersOn = settings.reminders.water;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const nextWater = useMemo(() => (remindersOn ? nextOf(planReminders(getState()), 'water') : null), [remindersOn, water, settings, today]);

  const waterByDay = useMemo(() => {
    const m = new Map<string, number>();
    water.forEach((w) => { const k = todayKey(new Date(w.t)); m.set(k, (m.get(k) ?? 0) + w.ml); });
    return m;
  }, [water]);
  const avg7 = useMemo(() => {
    let sum = 0, n = 0;
    for (let i = 1; i <= 7; i++) { const v = waterByDay.get(addDays(today, -i)) ?? 0; sum += v; if (v) n++; }
    return n ? Math.round(sum / 7) : 0;
  }, [waterByDay, today]);
  const last7 = useMemo(() => Array.from({ length: 7 }, (_, i) => waterByDay.get(addDays(today, i - 6)) ?? 0), [waterByDay, today]);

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
    return Array.from({ length: 7 }, (_, i) => {
      const k = addDays(ws, i);
      const d = new Date(k + 'T12:00:00');
      return { k, day: d.getDate(), dow: d.toLocaleDateString(LOC, { weekday: 'short' }).replace('.', '').slice(0, 3),
        today: k === today, future: k > today, trained: days.has(k), water: (waterByDay.get(k) ?? 0) >= settings.waterGoal };
    });
  }, [today, days, waterByDay, settings.waterGoal]);

  const hour = new Date().getHours(); // re-evaluated on every render (state, resume, midnight)
  const greet = hour < 5 ? 'Boa madrugada' : hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';

  const arcPoints = todayWater.map((w) => { const d = new Date(w.t); return (d.getHours() + d.getMinutes() / 60 - 6) / 18; });
  const presets = settings.presets.filter((p) => p !== settings.cupSize).slice(0, 2);
  const onRail = () => {
    const el = rail.current;
    if (!el) return;
    const w = el.firstElementChild ? (el.firstElementChild as HTMLElement).offsetWidth + 12 : el.clientWidth;
    const i = Math.round(el.scrollLeft / w);
    if (i !== page) { setPage(i); haptic.select(); }
  };
  const goPage = (i: number) => {
    const el = rail.current, c = el?.children[i] as HTMLElement | undefined;
    if (el && c) el.scrollTo({ left: c.offsetLeft - (el.clientWidth - c.offsetWidth) / 2, behavior: 'smooth' });
  };

  return (
    <Screen
      active={active}
      title={settings.name ? <>{greet}, <span translate="no">{settings.name}</span></> : greet}
      subtitle={longDate()}
      glow="#3D6BFF"
      right={<GlassButton className="home-settings" label="Ajustes" onClick={openSettings}><SlidersHorizontal size={20} /></GlassButton>}
    >
      {/* ───── week: date tiles ───── */}
      <div className="date-tiles">
        {week.map((w) => (
          <div key={w.k} className={'date-tile' + (w.today ? ' today' : '') + (w.future ? ' future' : '')}>
            <span className="dt-num mono">{w.day}</span>
            <span className="dt-dow">{w.dow}</span>
            <span className="dt-dots">
              <i style={{ background: w.trained ? '#30D158' : 'transparent' }} />
              <i style={{ background: w.water ? '#64D2FF' : 'transparent' }} />
            </span>
          </div>
        ))}
      </div>

      {/* ───── metric carousel ───── */}
      <div ref={rail} className="rail" onScroll={onRail}>
        <section className="glow-card g-water" aria-label="Água hoje">
          <div className="gc-head">
            <span><Drop size={14} weight="fill" /> Água hoje</span>
            <span className="gc-aside mono">{last ? `último ${time(last.t)}` : nextWater ? `próximo ${time(nextWater)}` : `meta ${liters(settings.waterGoal)} L`}</span>
          </div>
          <div className="gc-num">
            <motion.div key={pulse} initial={{ scale: 1.08, opacity: 0.6 }} animate={{ scale: 1, opacity: 1 }} transition={spring}>
              <DotDigits value={liters(total)} dot={7} label={`${total} ml`} />
            </motion.div>
            <div className="gc-unit">litros · <span className="hero-pct mono">{Math.round(pct * 100)}%</span> da meta</div>
          </div>
          <DayArcs points={arcPoints} />
          <div className="gc-foot">{pct >= 1 ? 'meta concluída' : `faltam ${Math.max(0, settings.waterGoal - total)} ml`} · {todayWater.length} {todayWater.length === 1 ? 'copo' : 'copos'}</div>
        </section>

        <section className="glow-card g-week" aria-label="Semana de treino" onClick={() => goTo('treino')}>
          <div className="gc-head"><span>Semana</span><span className="gc-aside">treinos</span></div>
          <div className="gc-num">
            <DotDigits value={`${weekCount}/${settings.trainingGoalWeek}`} dot={7} label={`${weekCount} de ${settings.trainingGoalWeek} treinos`} />
            <div className="gc-unit">{weekCount >= settings.trainingGoalWeek ? 'meta da semana batida' : `faltam ${settings.trainingGoalWeek - weekCount} pra meta`}</div>
          </div>
          <div className="week-bars">
            {week.map((w) => <span key={w.k} className={(w.trained ? 'on' : '') + (w.today ? ' now' : '')}><i />{w.dow.slice(0, 1)}</span>)}
          </div>
        </section>

        <section className="glow-card g-total" aria-label="Jornada" onClick={() => goTo('treino')}>
          <div className="gc-head"><span>Jornada</span><span className="gc-aside">{belt.degrees ? `${belt.degrees}º grau` : 'faixa'}</span></div>
          <div className="gc-num">
            <DotDigits value={String(days.size)} dot={7} label={`${days.size} dias de treino`} />
            <div className="gc-unit">{days.size === 1 ? 'dia de treino' : 'dias de treino'}</div>
          </div>
          <div style={{ marginTop: 'auto' }}><Belt color={belt.color} degrees={belt.degrees} height={30} /></div>
        </section>
      </div>
      <div className="page-dots" role="tablist" aria-label="Cartões">
        {[0, 1, 2].map((i) => <button key={i} role="tab" aria-selected={page === i} aria-label={`Cartão ${i + 1}`} onClick={() => goPage(i)} className={page === i ? 'on' : ''} />)}
      </div>

      {/* ───── water dock ───── */}
      <div className="dock">
        {presets.map((ml) => (
          <motion.button key={ml} whileTap={{ scale: 0.94 }} className="dock-chip" onClick={() => drink(ml)} aria-label={`Bebi ${ml} ml`}>{ml}</motion.button>
        ))}
        <motion.button whileTap={{ scale: 0.96 }} className="cta" onClick={() => drink(settings.cupSize)} aria-label={`Bebi ${settings.cupSize} ml`}>
          <PintGlass size={18} weight="bold" /> +{settings.cupSize} ml
        </motion.button>
        <motion.button whileTap={{ scale: 0.92 }} className="dock-chip round" onClick={() => { setCustomMl(settings.cupSize); setCustomOpen(true); }} aria-label="Quantidade personalizada">
          <Plus size={20} />
        </motion.button>
      </div>

      {/* ───── today's water log ───── */}
      <AnimatePresence initial={false}>
        {todayWater.length > 0 && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
            <div className="chips" style={{ marginTop: 10 }}>
              {todayWater.slice(0, 20).map((w) => (
                <motion.button layout key={w.id} className="pill" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring}
                  onClick={async () => {
                    if (await confirm({ title: `Remover ${w.ml} ml?`, message: `Registro das ${time(w.t)}`, confirm: 'Remover', destructive: true }))
                      update((s) => { s.water = s.water.filter((x) => x.id !== w.id); });
                  }}>
                  <Drop size={14} color="#64D2FF" />
                  <span className="mono">{time(w.t)}</span>
                  <span style={{ color: 'var(--label2)', fontWeight: 500 }}>{w.ml} ml</span>
                </motion.button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ───── bento ───── */}
      {flags.calistenia&&active&&<Loading fallback={null}><Mascot streak={st} go={()=>{sessionStorage.setItem('812.training','1');goTo('treino')}}/></Loading>}
      <div className="bento">
        <section className="tile t-streak" aria-label="Sequência">
          <div className="tile-head">Sequência</div>
          <div className="tile-num">
            <DotDigits value={String(st)} dot={5} />
            <span>{st === 1 ? 'dia' : 'dias'}</span>
          </div>
          <img src={hero} alt="" className="tile-photo" />
          <Ticks days={days} today={today} />
        </section>

        <section className="tile t-train" aria-label="Treino hoje">
          <div className="tile-head" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span>Treino hoje</span>
            <GlassSwitch label="Treinei hoje" checked={trainedToday}
              onCheckedChange={(v) => { if (v) setSessionOpen(true); else { goTo('treino'); toast('Para desfazer, apague o treino no histórico'); } }} />
          </div>
          <div className="tile-sub">{trainedToday ? <><Check size={14} /> registrado</> : 'toque pra registrar'}</div>
        </section>

        <section className="tile t-avg" aria-label="Média de água">
          <div className="tile-head">Média 7 dias</div>
          <div className="tile-num">
            <DotDigits value={liters(avg7)} dot={4} />
            <span>L</span>
          </div>
          <div className="mini-bars" aria-hidden>
            {last7.map((v, i) => <i key={i} style={{ transform: `scaleY(${Math.max(0.08, Math.min(1, v / settings.waterGoal))})`, opacity: i === 6 ? 1 : 0.7 }} />)}
          </div>
        </section>
      </div>

      {/* ───── protocol checklist ───── */}
      {activeProtocols.length > 0 && (
        <>
          <div className="section-title">Rotina de hoje <small role="button" onClick={() => goTo('pesquisa')}>{dosesToday}/{activeProtocols.length} <CaretRight size={14} style={{ verticalAlign: -2 }} /></small></div>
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
                    {done && <Check size={16} weight="bold" color="#000" />}
                  </motion.span>
                  <span className="grow">
                    <div translate="no" className="title" style={{ textDecoration: done ? 'line-through' : 'none', color: done ? 'var(--label2)' : '#fff' }}>{p.name}</div>
                    <div translate="no" className="sub">{[p.dose, p.frequency, p.area].filter(Boolean).join(' · ')}</div>
                  </span>
                  <span className="caption">{adherence(p.doses, p.startDate)}%</span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* ───── custom counters ───── */}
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

      {/* ───── sheets ───── */}
      <Sheet open={customOpen} onClose={() => setCustomOpen(false)} title="Quanto você bebeu?">
        <div style={{ display: 'grid', justifyItems: 'center', gap: 8, margin: '14px 0 8px' }}>
          <DotDigits value={String(customMl)} dot={8} label={`${customMl} ml`} />
          <span className="footnote">mililitros</span>
        </div>
        <GlassSlider label="Quantidade em ml" value={customMl} min={50} max={1500} step={10} onValueChange={setCustomMl} accent="#3D8BFF" />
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
          <button className="cta" onClick={() => { drink(customMl); setCustomOpen(false); }}><PintGlass size={18} /> Registrar</button>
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
          <span translate="no" className="footnote" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name}</span>
        </div>
        <motion.div key={c.value} initial={{ y: -6, opacity: 0.4 }} animate={{ y: 0, opacity: 1 }} transition={spring} className="stat" style={{ marginTop: 4 }}>
          {c.value.toLocaleString(LOC)}{c.goal > 0 && <small>/{c.goal.toLocaleString(LOC)}</small>}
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
          <button className="pill big wide" onClick={() => setVal(0)}><ArrowUUpLeft size={18} /> Zerar</button>
          <button className="pill big wide danger" onClick={async () => {
            if (await confirm({ title: `Apagar "${editing.name}"?`, confirm: 'Apagar', destructive: true })) {
              update((s) => { s.counters = s.counters.filter((c) => c.id !== editing.id); });
              onClose();
            }
          }}><Trash size={18} /> Apagar contador</button>
        </div>
      )}
      <div style={{ height: 8 }} />
    </Sheet>
  );
}
