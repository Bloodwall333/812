import {NumberStepper} from '../components/NumberStepper';
import {exerciseVariations,levelFromTest,type TrainingProfile} from '../lib/calistenia/profile';
import {programs,programProgress,programWeek,type ProgramRun} from '../lib/calistenia/programs';
import {createRepository} from '../lib/localRecords';
import {useJump} from '../lib/useJump';
import Workout,{History,Muscles} from './Workout';
import {advance,workouts,plans,loads,pains,moves,nameOf,dayIndex,type Log} from '../lib/calistenia/work';
import type {Block} from '../lib/calistenia/rotina';
import './training052.css';
const Figure=lazy(()=>import('./Figure'));
function Photos({paths}:{paths:string[]}){
 const [urls,set]=useState(paths.map(photoURL));
 useEffect(()=>{let closed=false;const used:string[]=[];
 if('caches' in window)void Promise.all(paths.map(async path=>{const url=photoURL(path),r=await caches.match(url);if(!r)return url;const b=await r.blob();if(closed)return url;const o=URL.createObjectURL(b);used.push(o);return o})).then(next=>{if(!closed)set(next)}).catch(()=>{});
 return()=>{closed=true;used.forEach(u=>URL.revokeObjectURL(u))}
 },[paths]);
 return <div className="trainingPhoto">{urls.map((u,i)=><img key={u} src={u} alt={i?'Posição final':'Posição inicial'} referrerPolicy="no-referrer"/>)}</div>
}
import {lazy,Suspense,useEffect,useState} from 'react';
import {SearchField,DesignState,Accordion,GlassSelect} from '../components/DesignSystem';
import {exercises,photoURL,type Equipamento} from '../data/exercises.pt';
import {generateRoutine,tracks,skillStatus,type Day,type Levels,type Objective,type SkillLog} from '../lib/calistenia/rotina';
const options:Equipamento[]=['barra','paralelas','banco','parede'];
const programDB=createRepository<ProgramRun>('routines');
const profileDB=createRepository<TrainingProfile>('routines');
const planKey='812.calistenia.plan.v1',logKey='812.calistenia.skilllogs.v1';
function read<T>(key:string,fallback:T):T{try{return JSON.parse(localStorage.getItem(key)||'null') as T??fallback;}catch{return fallback;}}
export default function Calistenia(){
 const [tab,setTab]=useState<'biblioteca'|'skills'|'rotina'>('rotina'),[q,setQ]=useState(''),[chosen,setChosen]=useState<string|null>(null),[limit,setLimit]=useState(20),[error,setError]=useState('');
 const [equipment,setEquipment]=useState<Equipamento[]>(['barra','paralelas']),[days,setDays]=useState(3),[minutes,setMinutes]=useState(40),[week,setWeek]=useState(1),[objective,setObjective]=useState<Objective>('força'),[levels,setLevels]=useState<Levels>({puxada:0,empurrada:0,pernas:0,core:0});
 const [plan,setPlan]=useState<Day[]>(()=>read(planKey,[])),[logs,setLogs]=useState<SkillLog[]>(()=>read(logKey,[])),[node,setNode]=useState<string|null>(null),[values,setValues]=useState('');
 const [program,setProgram]=useState<ProgramRun>();
 const [active,train]=useState<Block[]>(),[history,remember]=useState<Log[]>([]),[focus,aim]=useState(''),[blocked,exclude]=useState<string[]>([]),[test,assess]=useState([0,0,0,0,0]);
 async function sync(){
  const rows=await workouts.list({limit:100});const items=rows.map(r=>r.payload);
  remember(items);setLogs([...items,...read<SkillLog[]>(logKey,[])]);
  const enrollment=(await programDB.list()).find(r=>r.id==='program')?.payload;if(enrollment)setProgram(enrollment);
  const routine=(await plans.list()).find(r=>r.id==='week')?.payload.days;if(routine)setPlan(routine);
  exclude((await pains.list()).map(x=>x.payload).filter(p=>p.at>Date.now()-7*86400000).map(p=>p.region));
 }
 useEffect(()=>{let live=true;void sync().catch(()=>setError('Falha ao ler treinos.'));void profileDB.list().then(rows=>{const p=rows.find(r=>r.id==='profile')?.payload;if(live&&p){setLevels(p.levels);assess(p.test);setEquipment(p.equipment);setDays(p.days);setMinutes(p.minutes);setObjective(p.objective)}}).catch(()=>setError('Falha ao ler perfil de treino.'));void createRepository('parks').clear().catch(()=>{});return()=>{live=false}},[]);
 useJump(true,'exercise',id=>{setChosen(id);setTab('biblioteca')});
 useJump(true,'skill',id=>{setNode(id);setTab('skills')});
 function allowed(id:string){return !loads(id).some(m=>blocked.includes(m))}
 function finish(items:Log[]){
  if(program&&currentProgram&&active?.length&&active.length===items.length&&today?.blocks.length===active.length&&today.blocks.every((b,i)=>b.exercise===active[i]?.exercise)){const date=new Date().toLocaleDateString('sv-SE');const updated={...program,completed:[...new Set([...program.completed,date])]};setProgram(updated);void programDB.put('program',updated).then(()=>sync()).catch(()=>setError('Não foi possível salvar o progresso do programa.'));}
  train(undefined);
  if(items.length)persistPlan(plan.map(d=>({...d,blocks:d.blocks.map(b=>items.some(l=>l.skill===b.exercise)?advance(b,[...items,...history],['nenhum',...equipment]):b)})));
  void sync().catch(()=>setError('Não foi possível atualizar o histórico.'))
 }
 function add(exercise:string){
  if(!allowed(exercise)){setError('Movimento em pausa por dor registrada.');return}
  const block:Block={exercise,sets:3,min:5,max:9,rest:90,unit:exercise==='Plank'?'s':'reps'};
  const d=plan[0]||{title:'Hoje',warmup:5,cooldown:3,estimatedSeconds:480,blocks:[]};
  if(!d.blocks.some(x=>x.exercise===exercise))persistPlan([{...d,blocks:[...d.blocks,block],estimatedSeconds:d.estimatedSeconds+288},...plan.slice(1)]);
  setTab('rotina')
 }
 const [group,setGroup]=useState(''),[level,setLevel]=useState(''),[gear,setGear]=useState('');
 const fold=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR');const query=fold(q.trim());const filtered=exercises.filter(e=>(!group||e.grupo===group)&&(!level||e.nivel===level)&&(!gear||e.equipamento===gear)&&fold([e.nome,...e.aliases,e.grupo,e.equipamento,...e.musculos].join(' ')).includes(query));
 const today=plan[dayIndex(plan)];
 const currentProgram=programs.find(p=>p.id===program?.programId);
 const progress=program&&currentProgram?programProgress(program,currentProgram):undefined;
 const selected=exercises.find(e=>e.id===chosen);
 const variants=selected?exerciseVariations(selected.id):undefined;
 function persistPlan(next:Day[]){try{void plans.put('week',{days:next}).catch(()=>setError('Não foi possível salvar a rotina.'));setPlan(next);setError('');}catch{setError('Não foi possível salvar a rotina.');}}
 function saveProfile(nextLevels:Levels){void profileDB.put('profile',{levels:nextLevels,test,equipment,days,minutes,objective}).catch(()=>setError('Não foi possível salvar o perfil de treino.'));}
 function generate(){try{persistPlan(generateRoutine({days,minutes,objective,equipment,levels,week,seed:0,focus}));saveProfile(levels);}catch(e){setError(e instanceof Error?e.message:'Não foi possível gerar.');}}
 async function enroll(id:string){const p=programs.find(x=>x.id===id);if(!p)return;try{const run:ProgramRun={programId:id,started:new Date().toLocaleDateString('sv-SE'),completed:[]};const result=programWeek(p,levels,equipment,1);await programDB.put('program',run);setProgram(run);setDays(p.days);setMinutes(p.minutes);setObjective(p.objective);setWeek(1);persistPlan(result)}catch{setError('Não foi possível iniciar o programa.')}}
 async function log(skill:string){const reps=values.trim().split(/[;\s]+/).map(Number);if(reps.length!==3||reps.some(v=>!Number.isInteger(v)||v<0||v>3600)){setError('Informe três valores inteiros separados por espaço.');return;}try{const step=moves.find(x=>x.id===skill)!;await workouts.put(crypto.randomUUID(),{skill,date:new Date().toLocaleDateString('sv-SE'),values:reps,unit:step.unit,success:reps.every(v=>v>=step.target)});await sync();setValues('');setNode(null);setError('');}catch{setError('Não foi possível registrar.');}}
 const [expanded,expand]=useState<string|null>(tracks[0]?.nome??null);
 useEffect(()=>{if(node)expand(tracks.find(t=>t.nodes.some(n=>n.id===node))?.nome??null)},[node]);
 useEffect(()=>{
  const el=document.querySelector<HTMLElement>('#pane-treino .calistenia-tabs');
  if(!el)return;
  const screen=el.closest<HTMLElement>('.screen');
  const measure=()=>screen?.style.setProperty('--sections-h',el.offsetHeight+'px');
  const observer=new ResizeObserver(measure);observer.observe(el);measure();
  return()=>{observer.disconnect();screen?.style.removeProperty('--sections-h')};
 },[active]);
 if(active)return <Workout blocks={active} finish={finish}/>;
 return <section className="calistenia-content" data-section={tab}>
 {blocked.length>0&&<p>Em pausa por dor · {blocked.join(', ')}</p>}
 <div className="calistenia-tabs" role="group" aria-label="Seções de calistenia">{(['rotina','skills','biblioteca'] as const).map(t=><button key={t} aria-pressed={tab===t} ref={el=>{if(el&&tab===t){const p=el.parentElement;if(p){const a=el.getBoundingClientRect(),b=p.getBoundingClientRect();if(a.left<b.left)p.scrollLeft+=a.left-b.left;else if(a.right>b.right)p.scrollLeft+=a.right-b.right}}}} className={'pill'+(tab===t?' on':'')} onClick={()=>{setTab(t);setError('');}}>{t==='biblioteca'?'Biblioteca':t==='skills'?'Skills':'Treinar'}</button>)}</div>
 <History logs={history}/>
 {tab==='biblioteca'&&<><SearchField value={q} onChange={v=>{setQ(v);setLimit(20);setChosen(null);}} label="Buscar exercício"/>{!selected&&<div className="training-filters"><GlassSelect value={group} onChange={setGroup} options={[{value:'',label:'Todos os grupos'},...['puxada','empurrada','pernas','core','mobilidade'].map(v=>({value:v,label:v==='core'?'Abdômen':v}))]}/><GlassSelect value={gear} onChange={setGear} options={[{value:'',label:'Equipamento'},...['nenhum','barra','paralelas','banco','parede'].map(v=>({value:v,label:v==='nenhum'?'Sem equipamento':v}))]}/><GlassSelect value={level} onChange={setLevel} options={[{value:'',label:'Todos os níveis'},...Array.from(new Set(exercises.map(e=>e.nivel))).map(v=>({value:v,label:v}))]}/></div>}<p className="footnote">{filtered.length} movimentos · fotos online</p>
 {selected?<><button className="pill" onClick={()=>setChosen(null)}>Voltar aos exercícios</button><h3>{selected.nome}</h3><div className="exercise-tags"><span>{selected.grupo==="core"?"Abdômen":selected.grupo}</span><span>{selected.nivel}</span><span>{selected.equipamento==="nenhum"?"Sem equipamento":selected.equipamento}</span></div><Photos key={selected.id} paths={selected.fotos}/>{/Push|Dip|Pull|Squat|Chin/.test(selected.id)&&<Suspense fallback={null}><Figure key={selected.id} id={selected.id} photo={photoURL(selected.fotos[0])}/></Suspense>}<Muscles active={loads(selected.id)}/><button className="pill on" onClick={()=>add(selected.id)}>Adicionar ao treino de hoje</button><p className="footnote">Músculos: {selected.musculos.join(', ')}</p>{variants&&(variants.easier||variants.harder)&&<section className="exercise-variations"><h3>Variações</h3>{variants.easier&&<button className="pill" onClick={()=>setChosen(variants.easier!)}>Mais fácil · {nameOf(variants.easier)}</button>}{variants.harder&&<button className="pill" onClick={()=>setChosen(variants.harder!)}>Mais difícil · {nameOf(variants.harder)}</button>}</section>}<Accordion title="Instruções da fonte (inglês)"><ol>{selected.instrucoesOriginais.map((s,i)=><li key={i}>{s}</li>)}</ol></Accordion><p className="footnote">Use equipamento firme e adequado. Interrompa se sentir dor.</p></>:<><div className="vd-list">{filtered.slice(0,limit).map(e=><button className="vd-row" key={e.id} onClick={()=>setChosen(e.id)}><img src={photoURL(e.fotos[0])} alt="" loading="lazy" referrerPolicy="no-referrer" style={{width:50,height:50,objectFit:'cover',borderRadius:8}}/><span className="vd-row-t"><b>{e.nome}</b><small>{e.grupo==="core"?"Abdômen":e.grupo} · {e.equipamento==="nenhum"?"Sem equipamento":e.equipamento}</small></span></button>)}</div>{filtered.length>limit&&<button className="pill" onClick={()=>setLimit(x=>x+20)}>Mostrar mais</button>}{!filtered.length&&<DesignState kind="empty" title="Nenhum exercício encontrado"/>}</>}<small>Fonte: free-exercise-db · dados sob Unlicense. Fotos da fonte original.</small></>}
 {tab==='skills'&&<><p className="footnote">Registre três séries reais para progredir. As metas são referências, não garantias de prontidão para movimentos avançados.</p>{tracks.map(t=><div key={t.nome} className="glass pathCard">
 <button className="pathToggle" aria-expanded={expanded===t.nome} onClick={()=>expand(expanded===t.nome?null:t.nome)}>{t.nome}<span aria-hidden>{expanded===t.nome?'−':'+'}</span></button>
 {expanded===t.nome&&t.nodes.map((n,i)=>{
 const status=skillStatus(t,logs),done=status[n.id]==='desbloqueado',locked=status[n.id]==='bloqueado',prev=t.nodes[i-1];
 const entries=logs.filter(l=>l.skill===n.id);
 const best=Math.max(0,...entries.map(l=>l.values.filter(v=>v>=n.target).length));
 const date=entries.find(l=>l.values.filter(v=>v>=n.target).length>=n.sets)?.date;
 return <div key={n.id} className="pathStep">
 <svg className="pathMarker" width="24" height="24" aria-hidden="true" style={{opacity:locked ? 0.4 : 1}}>
 <circle cx="12" cy="12" r="10" fill={done?'white':'#161616'} stroke="#777"/>
 {done?<path stroke="black" fill="none" strokeWidth="2" d="m6 12 4 4 8-9"/>:locked?<path stroke="white" fill="none" d="M8 11h8v6H8zM10 11V9a2 2 0 0 1 4 0v2"/>:<circle cx="12" cy="12" r="10" fill="none" stroke="white" strokeWidth="2" strokeDasharray={62.83*best/n.sets+' 63'} transform="rotate(-90 12 12)"/>}
 </svg>
 <b>{n.nome}</b>{n.en&&<small translate="no">{n.en}</small>}
 <span className="skillBadge">{done?'Concluído':locked?'Bloqueado':'Em progresso'}</span>
 <p className="footnote">{locked&&prev?'Libera com '+prev.sets+' × '+prev.target+' '+prev.unit+' de '+prev.nome:done?date?.split('-').reverse().join('/'):best+' de '+n.sets+' séries no critério · '+n.target+' '+n.unit}</p>{status[n.id]!=='bloqueado'&&<button className="pill" onClick={()=>{setNode(n.id);setValues('');}}>Registrar séries</button>}{node===n.id&&<><Suspense fallback={null}><Figure key={n.id} id={n.id}/></Suspense><input className="field" translate="no" aria-label="Três séries" placeholder="8 8 8" value={values} onChange={e=>setValues(e.target.value)}/><button className="pill on" onClick={()=>log(n.id)}>Salvar registro</button></>}</div>})}</div>)}</>}
 {tab==='rotina'&&<><div className="glass training-today"><small>Treino de hoje</small><h3>{today?.title||'Comece sua rotina'}</h3><p>{today?Math.ceil(today.estimatedSeconds/60)+' min · '+today.blocks.length+' exercícios':'Gere um plano para o seu nível e equipamento.'}</p><button className="pill on" onClick={()=>{const day=today??plan.find(d=>d.blocks.some(b=>allowed(b.exercise)));if(day?.blocks.some(b=>allowed(b.exercise)))train(day.blocks.filter(b=>allowed(b.exercise)));else generate()}}>{today?'Começar':plan.length?'Treinar agora':'Gerar rotina'}</button></div>{currentProgram&&progress&&<section className="glass training-today"><small>Programa em andamento</small><h3>{currentProgram.title}</h3><p>Semana {progress.week} de {currentProgram.weeks} · {progress.done} de {progress.total} treinos</p><progress max={progress.total} value={progress.done} aria-label="Progresso do programa"/><div className="exercise-tags">{progress.weeks.map((n,i)=><span key={i}>S{i+1} · {n}/{currentProgram.days}</span>)}</div><button className="pill" onClick={()=>{setWeek(progress.week);persistPlan(programWeek(currentProgram,levels,equipment,progress.week))}}>Preparar semana {progress.week}</button></section>}<Accordion title="Programas de treino">{programs.map(p=><div className="program-card" key={p.id}><b>{p.title}</b><p className="footnote">{p.level} · {p.weeks} semanas · {p.days} dias/semana</p><p>{p.description}</p><button className="pill" disabled={program?.programId===p.id} onClick={()=>void enroll(p.id)}>{program?.programId===p.id?'Em andamento':'Iniciar programa'}</button></div>)}</Accordion><div className="training-quick"><h3>Treinos rápidos</h3>{[15,20,30].map(m=><button key={m} className="pill" onClick={()=>{const d=generateRoutine({days:3,minutes:m,objective,equipment,levels,week:1,seed:0});const blocks=d[0].blocks.filter(b=>allowed(b.exercise));if(blocks.length)train(blocks);else setError('Nenhum exercício disponível para este tempo.')}}>{m} min</button>)}</div><Accordion title="Teste inicial por grupo">{['Flexões','Barras estritas','Mergulhos','Agachamentos em 60 s','Prancha em segundos'].map((v,i)=><NumberStepper key={v} label={v} min={0} max={3600} step={i===4?5:1} value={test[i]} onChange={value=>assess(test.map((n,j)=>i===j?value:n))}/>)}<button className="pill" onClick={()=>{const next=levelFromTest(test);setLevels(next);saveProfile(next)}}>Aplicar níveis</button></Accordion>
 <label className="lbl">Habilidade foco<GlassSelect value={focus} onChange={aim} options={[{value:"",label:"Sem foco"},...moves.filter(n=>tracks.some(t=>skillStatus(t,logs)[n.id]==='em progresso')).map(n=>({value:n.id,label:n.nome}))]}/></label><NumberStepper label="Dias por semana" min={2} max={6} value={days} onChange={setDays}/><NumberStepper label="Minutos por dia" min={15} max={120} step={5} value={minutes} onChange={setMinutes}/><div className="training-segments" aria-label="Duração sugerida">{[20,30,40,60].map(m=><button key={m} type="button" className={'pill'+(minutes===m?' on':'')} aria-pressed={minutes===m} onClick={()=>setMinutes(m)}>{m} min</button>)}</div><NumberStepper label="Semana do ciclo" min={1} max={52} value={week} onChange={setWeek}/><label className="lbl">Objetivo<GlassSelect value={objective} onChange={v=>setObjective(v as Objective)} options={['força','hipertrofia','skill','resistência'].map(v=>({value:v,label:v==="skill"?"Habilidade":v[0].toUpperCase()+v.slice(1)}))}/></label><div className="vd-chips">{options.map(e=><button key={e} className={'pill'+(equipment.includes(e)?' on':'')} aria-pressed={equipment.includes(e)} onClick={()=>setEquipment(old=>old.includes(e)?old.filter(x=>x!==e):[...old,e])}>{e}</button>)}</div>{(Object.keys(levels) as (keyof Levels)[]).map(g=><div className="number-field" key={g}><span>{g==='core'?'Core (abdômen)':g[0].toUpperCase()+g.slice(1)}</span><div className="training-segments levels" role="group" aria-label={'Nível de '+g}>{['Iniciante','Intermediário','Avançado'].map((label,n)=><button type="button" key={n} className={'pill'+(levels[g]===n?' on':'')} aria-pressed={levels[g]===n} onClick={()=>setLevels(v=>({...v,[g]:n}))}>{label}</button>)}</div></div>)}<button className="pill on" onClick={generate}>Gerar rotina</button>{plan.map((d,i)=><div key={i} className="glass" style={{padding:12,borderRadius:16}}><h3>Dia {i+1} · {d.title}</h3><p>{Math.ceil(d.estimatedSeconds/60)} min estimados · aquecimento {d.warmup} min</p><button className="pill on" disabled={!d.blocks.some(b=>allowed(b.exercise))} onClick={()=>train(d.blocks.filter(b=>allowed(b.exercise)))}>Começar treino</button>
 {d.blocks.map((b,j)=><div key={b.exercise}><p>{nameOf(b.exercise)}{!allowed(b.exercise)&&' · Em pausa'} · {b.sets} × {b.min}–{b.max} {b.unit} · descanso {b.rest}s</p><Accordion title="Editar">{(['sets','min','max','rest'] as const).map((k,index)=><NumberStepper key={k} label={['Séries','Mínimo','Máximo','Descanso'][index]} min={1} max={600} value={b[k]} onChange={value=>persistPlan(plan.map((day,a)=>a!==i?day:{...day,blocks:day.blocks.map((x,h)=>j===h?{...x,[k]:value}:x)}))}/>)}<button className="pill" onClick={()=>persistPlan(plan.map((day,a)=>a!==i?day:{...day,blocks:day.blocks.filter((_,h)=>h!==j)}))}>Remover</button></Accordion></div>)}{!d.blocks.length&&<p>Sem exercícios compatíveis com o tempo e equipamentos selecionados.</p>}<p className="footnote">Desaquecimento {d.cooldown} min</p></div>)}</>}
 {error&&<DesignState kind="error" description={error}/>}
 </section>;
}
