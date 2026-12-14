import './training052.css';
import {useJump} from '../lib/useJump';
import {useEffect} from 'react';
import {useFlags} from '../lib/flags';
import { AnimatePresence, motion } from 'motion/react';
import { CalendarDots } from '@phosphor-icons/react/CalendarDots';
import { Check } from '@phosphor-icons/react/Check';
import { Barbell } from '@phosphor-icons/react/Barbell';
import { Plus } from '@phosphor-icons/react/Plus';
import { Sword } from '@phosphor-icons/react/Sword';
import { Timer } from '@phosphor-icons/react/Timer';
import { Trash } from '@phosphor-icons/react/Trash';
import { X } from '@phosphor-icons/react/X';
import { lazy, Suspense, useMemo, useState } from 'react';
import { DesignState } from '../components/DesignSystem';
const Calistenia = lazy(() => import('./Calistenia'));
import { Belt } from '../components/Belt';
import { Heatmap } from '../components/Heatmap';
import { Screen, useFab } from '../components/Screen';
import { Sheet, spring, Stepper, useConfirm, useToast } from '../glass/ui';
import { addDays, bestStreak, shortDate, startOfWeek, streak, todayKey } from '../lib/date';
import { haptic } from '../lib/native';
import { useToday } from '../lib/useToday';
import { BELTS, MODALITIES, uid, update, useStore, type Session } from '../lib/store';
import { pl } from '../lib/text';
import { LOC } from '../lib/i18n';

const MOD_COLORS: Record<string, string> = {
  'Jiu-jitsu': '#0A84FF', 'No-gi': '#64D2FF', 'Musculação': '#FF9F0A', 'Calistenia': '#30D158', 'Muay Thai': '#FF453A',
  'Boxe': '#FF375F', 'Wrestling': '#BF5AF2', 'Judô': '#5E5CE6', 'MMA': '#FFD60A', 'Corrida': '#66D4CF', 'Mobilidade': '#AC8E68', 'Outro': '#8E8E93',
};
export const modColor = (m: string) => MOD_COLORS[m] ?? '#8E8E93';
const isGrappling = (m: string) => ['Jiu-jitsu', 'No-gi', 'Wrestling', 'Judô', 'MMA', 'Muay Thai', 'Boxe'].includes(m);

export function Training({ active }: { active: boolean }) {
  const sessions = useStore((s) => s.sessions);
  const belt = useStore((s) => s.belt);
  const tasks = useStore((s) => s.tasks);
  const goal = useStore((s) => s.settings.trainingGoalWeek);
  const [sheet, setSheet] = useState<{ edit?: Session; date?: string } | null>(null);
  const [beltOpen, setBeltOpen] = useState(false);
  const [dayFilter, setDayFilter] = useState<string | null>(null);
  const [taskText, setTaskText] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [calisteniaOpen, setCalisteniaOpen] = useState(false);
  const {calistenia}=useFlags();
  useJump(active,'session',id=>{const edit=sessions.find(x=>x.id===id);if(edit)setSheet({edit})});
  useEffect(()=>{if(!active)return;const show=()=>{if(sessionStorage.getItem('812.exercise')||sessionStorage.getItem('812.skill')||sessionStorage.getItem('812.training')){setCalisteniaOpen(true);sessionStorage.removeItem('812.training')}};show();window.addEventListener('812:jump',show);return()=>window.removeEventListener('812:jump',show)},[active]);
  const confirm = useConfirm();

  useFab('treino', () => setSheet({}));

  const today = useToday();
  const stats = useMemo(() => {
    const days = new Set(sessions.map((s) => s.date));
    const counts = new Map<string, number>();
    sessions.forEach((s) => counts.set(s.date, (counts.get(s.date) ?? 0) + 1));
    const monthPrefix = today.slice(0, 7);
    const ws = startOfWeek(today);
    const last30 = addDays(today, -29);
    const byMod = new Map<string, number>();
    sessions.filter((s) => s.date >= last30).forEach((s) => byMod.set(s.type, (byMod.get(s.type) ?? 0) + 1));
    const minutes = sessions.reduce((a, s) => a + s.minutes, 0);
    const mat = sessions.filter((s) => isGrappling(s.type)).reduce((a, s) => a + s.minutes, 0);
    return {
      days, counts,
      streak: streak(days), best: bestStreak(days),
      month: new Set(sessions.filter((s) => s.date.startsWith(monthPrefix)).map((s) => s.date)).size,
      week: new Set(sessions.filter((s) => s.date >= ws).map((s) => s.date)).size,
      hours: Math.round(minutes / 6) / 10, matHours: Math.round(mat / 6) / 10,
      byMod: [...byMod].sort((a, b) => b[1] - a[1]),
      total30: [...byMod.values()].reduce((a, b) => a + b, 0),
    };
  }, [sessions, today]);

  const months = useMemo(() => {
    const out: { key: string; label: string; days: number; hours: number; c1: string; c2: string }[] = [];
    for (let i = 0; i < 3; i++) {
      const d = new Date(today + 'T12:00:00'); d.setDate(1); d.setMonth(d.getMonth() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const ss = sessions.filter((x) => x.date.startsWith(key));
      if (!ss.length) continue;
      const mods = new Map<string, number>();
      ss.forEach((x) => mods.set(x.type, (mods.get(x.type) ?? 0) + x.minutes));
      const top = [...mods].sort((a, b) => b[1] - a[1]).map(([k]) => modColor(k));
      const label = d.toLocaleDateString(LOC, { month: 'long' });
      out.push({ key, label: label.charAt(0).toUpperCase() + label.slice(1), days: new Set(ss.map((x) => x.date)).size,
        hours: Math.round(ss.reduce((a, x) => a + x.minutes, 0) / 6) / 10, c1: top[0], c2: top[1] ?? top[0] });
    }
    return out;
  }, [sessions, today]);

  const list = useMemo(() => {
    const l = [...sessions].sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1));
    return dayFilter ? l.filter((s) => s.date.startsWith(dayFilter)) : l;
  }, [sessions, dayFilter]);
  const shown = showAll || dayFilter ? list : list.slice(0, 12);

  const beltInfo = BELTS.find((b) => b.id === belt.color)!;
  const openTasks = tasks.filter((t) => !t.done);
  const doneTasks = tasks.filter((t) => t.done);

  const addTask = () => {
    const t = taskText.trim();
    if (!t) return;
    update((s) => { s.tasks.unshift({ id: uid(), text: t, done: false, createdAt: Date.now() }); });
    setTaskText('');
    haptic.light();
  };

  return (
    <Screen active={active} title="Treino" glow="#30D158"
      subtitle={sessions.length ? `${stats.streak > 0 ? pl(stats.streak, 'dia seguido', 'dias seguidos') : 'Sequência zerada'} · ${stats.week} de ${goal} nesta semana` : 'Registre o primeiro treino para começar a sequência'}>
      {/* belt */}
      <button className="card" style={{ width: '100%', textAlign: 'left' }} onClick={() => setBeltOpen(true)}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
          <span style={{ fontWeight: 700, fontSize: 16 }}>Faixa {beltInfo.label}</span>
          <span className="footnote">{pl(belt.degrees, 'grau', 'graus')} · desde {shortDate(belt.since).replace(/^(Hoje|Ontem)$/, (m) => m.toLowerCase())}</span>
        </div>
        <Belt color={belt.color} degrees={belt.degrees} />
      </button>

      {calistenia && active && <section className="training-section"><button className="training-section-toggle" aria-expanded={calisteniaOpen} onClick={()=>setCalisteniaOpen(v=>!v)}><span><b>Calistenia</b><small>Biblioteca, habilidades e rotina</small></span><span aria-hidden="true">{calisteniaOpen?'−':'+'}</span></button>{calisteniaOpen&&<Suspense fallback={<DesignState kind="loading" compact/>}><Calistenia /></Suspense>}</section>}

      {/* stats — one quiet row */}
      <div className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: 6, marginTop: 10 }}>
        <div><div className="stat">{stats.streak}</div><div className="caption">Sequência · melhor {stats.best}</div></div>
        <div><div className="stat">{stats.week}<small>/{goal}</small></div><div className="caption">Esta semana</div></div>
        <div><div className="stat">{stats.hours.toLocaleString(LOC)}<small>h</small></div><div className="caption">Horas treinadas</div></div>
      </div>

      {/* months — big glass type over a color field */}
      {months.length > 0 && (
        <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
          {months.map((m) => (
            <motion.button key={m.key} whileTap={{ scale: 0.98 }} transition={spring}
              onClick={() => { haptic.select(); setDayFilter(dayFilter === m.key ? null : m.key); }}
              style={{ position: 'relative', height: 118, borderRadius: 24, overflow: 'hidden', textAlign: 'left',
                outline: dayFilter === m.key ? '2px solid rgba(255,255,255,.7)' : 'none', outlineOffset: -2,
                background: `radial-gradient(110% 120% at 10% 0%, ${m.c1}d0 0%, transparent 62%), radial-gradient(90% 110% at 100% 100%, ${m.c2}b0 0%, transparent 60%), #0c0c0e` }}>
              <span className="tag" style={{ position: 'absolute', top: 12, left: 12 }}>{m.days} {m.days === 1 ? 'dia' : 'dias'}</span>
              <span className="tag" style={{ position: 'absolute', top: 12, right: 12 }}>{m.hours.toLocaleString(LOC)} h</span>
              <span className="glass-word" style={{ position: 'absolute', left: 12, bottom: -4, fontSize: 62 }}>{m.label}</span>
            </motion.button>
          ))}
        </div>
      )}

      {/* heatmap */}
      <div className="section-title">Frequência {dayFilter && <small role="button" onClick={() => setDayFilter(null)}>Limpar filtro</small>}</div>
      <div className="card">
        <Heatmap counts={stats.counts} color="#FFFFFF" onPick={(d) => { haptic.select(); setDayFilter(d === dayFilter ? null : d); }} />
        {stats.total30 > 0 && (
          <>
            <div style={{ display: 'flex', height: 10, borderRadius: 6, overflow: 'hidden', marginTop: 16, gap: 2 }}>
              {stats.byMod.map(([m, n]) => <div key={m} style={{ flex: n, background: modColor(m) }} />)}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px', marginTop: 8 }}>
              {stats.byMod.map(([m, n]) => (
                <span key={m} className="caption" style={{ display: 'flex', alignItems: 'center', gap: 5, color: 'var(--label2)' }}>
                  <span style={{ width: 8, height: 8, borderRadius: 9, background: modColor(m) }} /><span translate={MODALITIES.some(x=>x===m)?"yes":"no"}>{m}</span> {n}
                </span>
              ))}
              <span className="caption">· últimos 30 dias</span>
            </div>
          </>
        )}
      </div>

      {/* sessions */}
      <div className="section-title">
        {dayFilter ? (dayFilter.length === 7 ? months.find((m) => m.key === dayFilter)?.label ?? dayFilter : shortDate(dayFilter)) : 'Histórico'}
        <small role="button" onClick={() => setSheet({ date: dayFilter?.length === 10 ? dayFilter : undefined })}>Registrar</small>
      </div>
      {shown.length === 0 ? (
        <div className="card empty">
          <Sword size={34} />
          <div>{dayFilter ? 'Nenhum treino neste dia.' : 'Nenhum treino ainda.'}</div>
          {dayFilter?.length === 10
            ? <button className="pill on" style={{ marginTop: 12 }} onClick={() => setSheet({ date: dayFilter })}>Registrar neste dia</button>
            : !dayFilter && <button className="pill on" style={{ marginTop: 12 }} onClick={() => setSheet({})}><Plus size={16} /> Registrar treino</button>}
        </div>
      ) : (
        <div className="group">
          <AnimatePresence initial={false}>
            {shown.map((s) => (
              <motion.button layout key={s.id} className="row" onClick={() => setSheet({ edit: s })}
                initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, height: 0 }} transition={spring}>
                <span className="icon-tile" style={{ background: modColor(s.type) }}>
                  {isGrappling(s.type) ? <Sword size={18} color="#fff" /> : <Barbell size={18} color="#fff" />}
                </span>
                <span className="grow">
                  <div className="title" translate={MODALITIES.some(m=>m===s.type)?"yes":"no"}>{s.type}</div>
                  <div className="sub">{shortDate(s.date)} · {s.minutes} min{s.notes && <> · <span translate="no">{s.notes}</span></>}</div>
                </span>
                <span style={{ display: 'flex', gap: 3 }}>
                  {[1, 2, 3, 4, 5].map((i) => <span key={i} style={{ width: 5, height: 14, borderRadius: 3, background: i <= s.intensity ? modColor(s.type) : 'rgba(255,255,255,.12)' }} />)}
                </span>
              </motion.button>
            ))}
          </AnimatePresence>
        </div>
      )}
      {!dayFilter && list.length > 12 && (
        <button className="pill wide" style={{ marginTop: 10 }} onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Mostrar menos' : `Ver todos (${list.length})`}
        </button>
      )}

      {/* tasks */}
      <div className="section-title">Tarefas de treino
        {doneTasks.length > 0 && <small role="button" onClick={async () => {
          if (await confirm({ title: 'Limpar concluídas?', message: `${doneTasks.length} tarefa(s)`, confirm: 'Limpar', destructive: true }))
            update((s) => { s.tasks = s.tasks.filter((t) => !t.done); });
        }}>Limpar feitas</small>}
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <input className="field" value={taskText} onChange={(e) => setTaskText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addTask()}
          placeholder="Ex.: drillar raspagem de gancho 50x" maxLength={300} enterKeyHint="done" />
        <button className="circle-btn" aria-label="Adicionar tarefa" onClick={addTask} style={{ width: 48, height: 48, background: taskText.trim() ? 'var(--glass-white)' : undefined, color: taskText.trim() ? '#000' : '#fff' }}>
          <Plus size={22} />
        </button>
      </div>
      {tasks.length > 0 && (
        <div className="group" style={{ marginTop: 10 }}>
          <AnimatePresence initial={false}>
            {[...openTasks, ...doneTasks].map((t) => (
              <motion.div layout key={t.id} className="row plain" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, height: 0 }} transition={spring}>
                <button aria-label={t.done ? 'Desmarcar' : 'Concluir'} onClick={() => {
                  haptic.light();
                  update((s) => { const x = s.tasks.find((y) => y.id === t.id); if (x) { x.done = !x.done; x.doneAt = x.done ? Date.now() : undefined; } });
                }} style={{ width: 26, height: 26, borderRadius: 99, flexShrink: 0, display: 'grid', placeItems: 'center',
                  background: t.done ? '#0A84FF' : 'transparent', boxShadow: t.done ? 'none' : 'inset 0 0 0 2px rgba(255,255,255,.3)' }}>
                  {t.done && <Check size={15} weight="bold" />}
                </button>
                <span className="grow" style={{ fontSize: 16, color: t.done ? 'var(--label3)' : '#fff', textDecoration: t.done ? 'line-through' : 'none', wordBreak: 'break-word' }}>{t.text}</span>
                <button aria-label="Apagar tarefa" onClick={() => update((s) => { s.tasks = s.tasks.filter((x) => x.id !== t.id); })} style={{ color: 'var(--label3)', padding: 6 }}>
                  <X size={18} />
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      <SessionSheet open={!!sheet} onClose={() => setSheet(null)} edit={sheet?.edit} date={sheet?.date} />
      <BeltSheet open={beltOpen} onClose={() => setBeltOpen(false)} />
    </Screen>
  );
}

export function SessionSheet({ open, onClose, edit, date }: { open: boolean; onClose: () => void; edit?: Session; date?: string }) {
  const [type, setType] = useState('Jiu-jitsu');
  const [d, setD] = useState(todayKey());
  const [minutes, setMinutes] = useState(60);
  const [intensity, setIntensity] = useState(3);
  const [notes, setNotes] = useState('');
  const [prevOpen, setPrevOpen] = useState(false);
  const lastType = useStore((s) => s.sessions[s.sessions.length - 1]?.type);
  const confirm = useConfirm();
  const toast = useToast();
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setType(edit?.type ?? lastType ?? 'Jiu-jitsu'); setD(edit?.date ?? date ?? todayKey());
      setMinutes(edit?.minutes ?? 60); setIntensity(edit?.intensity ?? 3); setNotes(edit?.notes ?? '');
    }
  }
  const save = () => {
    const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= todayKey() ? d : todayKey();
    update((s) => {
      if (edit) {
        const x = s.sessions.find((y) => y.id === edit.id);
        if (x) Object.assign(x, { type, date: safeDate, minutes, intensity, notes: notes.trim() });
      } else {
        s.sessions.push({ id: uid(), type, date: safeDate, minutes, intensity, notes: notes.trim(), createdAt: Date.now() });
      }
    });
    haptic.success();
    toast(edit ? 'Treino atualizado' : `${type} registrado · ${shortDate(safeDate)}`);
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title={edit ? 'Editar treino' : 'Registrar treino'} right={<button className="pill on" onClick={save}>Salvar</button>}>
      <label className="lbl">Modalidade</label>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {MODALITIES.map((m) => (
          <button key={m} className="pill" onClick={() => { haptic.select(); setType(m); }}
            style={type === m ? { background: `radial-gradient(120% 100% at 50% 0%, rgba(255,255,255,.3), transparent 65%), ${modColor(m)}c4`, color: '#fff' } : undefined}>{m}</button>
        ))}
      </div>
      <label className="lbl">Data</label>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        {[0, -1, -2].map((n) => {
          const k = addDays(todayKey(), n);
          return <button key={n} className={'pill ' + (d === k ? 'on' : '')} onClick={() => setD(k)}>{shortDate(k)}</button>;
        })}
        <label className="pill" style={{ position: 'relative', overflow: 'hidden' }}>
          <CalendarDots size={16} /> {[0, -1, -2].some((n) => addDays(todayKey(), n) === d) ? 'Outra' : shortDate(d)}
          <input type="date" value={d} max={todayKey()} onChange={(e) => e.target.value && setD(e.target.value)}
            style={{ position: 'absolute', inset: 0, opacity: 0 }} aria-label="Escolher data" />
        </label>
      </div>
      <label className="lbl">Duração</label>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--label2)' }}><Timer size={18} /> minutos</span>
        <Stepper value={minutes} onChange={setMinutes} min={0} max={600} step={15} />
      </div>
      <div className="chips" style={{ marginTop: 8 }}>
        {[30, 45, 60, 75, 90, 120].map((m) => <button key={m} className={'pill ' + (minutes === m ? 'on' : '')} onClick={() => setMinutes(m)}>{m}</button>)}
      </div>
      <label className="lbl">Intensidade</label>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 6 }}>
        {['Leve', 'Moderado', 'Forte', 'Pesado', 'Guerra'].map((l, i) => (
          <button key={l} onClick={() => { haptic.select(); setIntensity(i + 1); }} className="pill"
            style={{ height: 44, fontSize: 12, letterSpacing: '-.01em', padding: 0, ...(intensity === i + 1 ? { background: `radial-gradient(120% 100% at 50% 0%, rgba(255,255,255,.3), transparent 65%), ${modColor(type)}c4`, color: '#fff' } : {}) }}>{l}</button>
        ))}
      </div>
      <label className="lbl">O que rolou</label>
      <textarea className="field" value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} maxLength={5000}
        placeholder="Posições treinadas, finalizações, o que corrigir no próximo…" />
      {edit && (
        <button className="pill big wide danger" style={{ marginTop: 18 }} onClick={async () => {
          if (await confirm({ title: 'Apagar este treino?', confirm: 'Apagar', destructive: true })) {
            update((s) => { s.sessions = s.sessions.filter((x) => x.id !== edit.id); });
            onClose();
          }
        }}><Trash size={18} /> Apagar treino</button>
      )}
    </Sheet>
  );
}

function BeltSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const belt = useStore((s) => s.belt);
  return (
    <Sheet open={open} onClose={onClose} title="Sua faixa">
      <div style={{ margin: '6px 0 10px' }}><Belt color={belt.color} degrees={belt.degrees} /></div>
      <label className="lbl">Cor</label>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
        {BELTS.map((b) => (
          <button key={b.id} className="pill" onClick={() => { haptic.select(); update((s) => { if (s.belt.color !== b.id) { s.belt.color = b.id; s.belt.degrees = 0; s.belt.since = todayKey(); } }); }}
            style={{ height: 44, padding: 0, ...(belt.color === b.id ? { boxShadow: '0 0 0 2px #fff' } : {}) }}>
            <span style={{ width: 14, height: 14, borderRadius: 4, background: b.fill, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.3)' }} />
            <span style={{ fontSize: 13 }}>{b.label}</span>
          </button>
        ))}
      </div>
      <label className="lbl">Graus</label>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="footnote">Listras brancas na ponteira</span>
        <Stepper value={belt.degrees} min={0} max={6} onChange={(v) => update((s) => { s.belt.degrees = v; })} />
      </div>
      <label className="lbl">Graduado em</label>
      <input className="field" type="date" value={belt.since} max={todayKey()} onChange={(e) => e.target.value && update((s) => { s.belt.since = e.target.value; })} />
      <div style={{ height: 12 }} />
    </Sheet>
  );
}
