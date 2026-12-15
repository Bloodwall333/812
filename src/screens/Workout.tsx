import {resumeClocks,elapsedSeconds} from '../lib/calistenia/clock';
import {Accordion,GlassSelect,DesignState} from '../components/DesignSystem';
import {exercises,photoURL} from '../data/exercises.pt';
import {lazy,Suspense,useEffect,useRef,useState} from 'react';
import {Heatmap} from '../components/Heatmap';
import {haptic} from '../lib/native';
import {todayKey} from '../lib/date';
import {update} from '../lib/store';
import {nameOf,pains,regions,workouts,type Log} from '../lib/calistenia/work';
import type {Block} from '../lib/calistenia/rotina';
const Figure=lazy(()=>import('./Figure'));
const Camera=lazy(()=>import('./PoseCamera'));
export function Muscles({active,choose}:{active:string[];choose?:(s:string)=>void}){
 return <svg viewBox="0 0 240 158" width="100%" height="180" aria-label="Grupos musculares">{[0,1].map(back=><g key={back} transform={'translate('+(60+120*back)+' 0)'} fill="#44454b" stroke="#151515" strokeWidth="2"><circle cy="14" r="11"/>{['M-33 42Q-32 21 0 27Q32 21 33 42L19 46L0 33L-19 46Z','M-21 36Q0 30 21 36L16 58H-16Z','M-22 35H22L13 84H-13Z','M-32 42L-21 45L-32 96H-41ZM32 42L21 45L32 96H41Z','M-16 58H16L13 85H-13Z','M-14 84H14L19 148H7L0 100L-7 148H-19Z'].map((d,i)=>(i===2&&!back||back&&(i===1||i===4))?null:<path key={d} d={d} fill={active.includes(regions[i])?'var(--ds-accent)':'#41424a'} onClick={()=>choose?.(regions[i])}><title>{regions[i]}</title></path>)}</g>)}</svg>
}
export function History({logs}:{logs:Log[]}){
 const counts=new Map<string,number>();logs.forEach(l=>counts.set(l.date,(counts.get(l.date)||0)+1));
 return <Accordion title="Histórico e recordes">{!logs.length&&<DesignState kind="empty" title="Nenhum treino registrado" description="Adicione um exercício à rotina para começar."/>}<Heatmap counts={counts} color="var(--ds-accent)"/>{[...new Set(logs.map(l=>l.skill))].map(id=>{const seq=logs.filter(l=>l.skill===id).map(l=>Math.max(...l.values)).reverse();return <div key={id}><b>{nameOf(id)} · {Math.max(...seq)}</b><svg viewBox="0 0 260 40" width="100%">{seq.slice(-25).map((n,i)=><rect key={i} width="8" x={i*10} y={40-38*n/Math.max(1,...seq)} height={38*n/Math.max(1,...seq)} fill="var(--ds-accent)"/>)}</svg></div>})}</Accordion>
}
export default function Workout({blocks,finish}:{blocks:Block[];finish:(logs:Log[])=>void}){
 const [summary,setSummary]=useState(false),[paused,pause]=useState(0),[stopped,stop]=useState(false);
 const [i,next]=useState(0),[values,save]=useState<number[]>([]),[reps,set]=useState(blocks[0].min),[until,rest]=useState(0),[now,tick]=useState(Date.now),[hold,start]=useState(0),[mode,pick]=useState('Normal'),[pain,hurt]=useState(false),[cam,watch]=useState(false),[msg,say]=useState(''),[busy,lock]=useState(false);
 const b=blocks[i],exercise=exercises.find(e=>e.id===b.exercise),logs=useRef<Log[]>([]),began=useRef(Date.now()),failed=useRef(false);
 const clock=paused||now;
 const remain=Math.max(0,Math.ceil((until-clock)/1000));
 function togglePause(){const time=Date.now();if(paused){const shifted=resumeClocks({until,hold,began:began.current},paused,time);rest(shifted.until);start(shifted.hold);began.current=shifted.began;tick(time);pause(0)}else{pause(time);watch(false);window.speechSynthesis?.cancel()}}
 useEffect(()=>{let wl:WakeLockSentinel|undefined,done=false;const wake=()=>{if(!document.hidden)navigator.wakeLock?.request('screen').then(w=>{if(done)void w.release();else wl=w}).catch(()=>{})};
 wake();document.addEventListener('visibilitychange',wake);
 return()=>{done=true;void wl?.release();document.removeEventListener('visibilitychange',wake);window.speechSynthesis?.cancel()}},[]);
 useEffect(()=>{
  if(paused||stopped||summary||(!until&&!hold))return;
  const refresh=()=>{if(!document.hidden)tick(Date.now())};
  refresh();
  const id=setInterval(refresh,250);
  document.addEventListener('visibilitychange',refresh);
  return()=>{clearInterval(id);document.removeEventListener('visibilitychange',refresh)};
 },[until,hold,paused,stopped,summary]);
 useEffect(()=>{
  if(!until||paused||stopped||summary)return;
  if(remain&&remain<=3&&window.speechSynthesis){const u=new SpeechSynthesisUtterance(String(remain));u.lang='pt-BR';speechSynthesis.speak(u)}
  if(!remain){rest(0);haptic.success();try{const a=new AudioContext(),o=a.createOscillator();o.connect(a.destination);o.start();o.stop(a.currentTime+.15);o.onended=()=>void a.close()}catch{/* vibração */}}
 },[remain,until,paused,stopped,summary]);
 async function record(fail=false){
  if(busy||paused||stopped||summary)return;lock(true);say('');const n=hold?elapsedSeconds(hold,Date.now()):reps;
  const series=[...values,n];failed.current ||=fail||n<b.min;
  try{
   if(series.length===b.sets){
    const log={skill:b.exercise,date:todayKey(),values:series,success:!failed.current,unit:b.unit};await workouts.put(crypto.randomUUID(),log);logs.current.unshift(log);failed.current=false;
    if(i+1===blocks.length){
     update(s=>{s.sessions.push({id:crypto.randomUUID(),type:'Calistenia',date:todayKey(),minutes:Math.max(1,Math.round((Date.now()-began.current)/60000)),intensity:5,createdAt:Date.now(),notes:logs.current.map(l=>nameOf(l.skill)).join(', ')})});
     setSummary(true);start(0);watch(false);return
    }
    save([]);next(i+1);set(blocks[i+1].min)
   }else{save(series);set(b.min)}
   start(0);watch(false);tick(Date.now());rest(Date.now()+1000*(mode==='EMOM'?60-Math.floor((Date.now()-began.current)/1000)%60:mode==='Tabata'?10:mode==='Circuito'?30:b.rest))
  }catch{say('Falha ao registrar. Tente novamente.')}finally{lock(false)}
 }
 async function exclude(region:string){
  try{await pains.put(crypto.randomUUID(),{region,at:Date.now()});const repeated=(await pains.list({limit:100})).filter(r=>r.payload.region===region&&Date.now()-r.payload.at<30*86400000).length>=3;
   say(region+' em pausa por 7 dias.'+(repeated?' A dor se repetiu. Procure um profissional de saúde.':''));hurt(false);watch(false);start(0);stop(true)
  }catch{say('Não foi possível registrar a pausa.')}
 }
 if(summary)return <section className="card active052"><h2>Treino concluído</h2><p>{logs.current.length} exercícios · {Math.max(1,Math.round((Date.now()-began.current)/60000))} min</p><p>{logs.current.filter(l=>l.unit==='reps').flatMap(l=>l.values).reduce((a,b)=>a+b,0)} repetições · {logs.current.filter(l=>l.unit==='s').flatMap(l=>l.values).reduce((a,b)=>a+b,0)} s de isometria</p><button className="pill on" onClick={()=>finish(logs.current)}>Concluir</button></section>;
 if(stopped)return <section className="card active052"><h2>Treino interrompido</h2><p role="status">{msg}</p><p>Descanse e não force o movimento que causou dor.</p><button className="pill on" onClick={()=>finish(logs.current)}>Encerrar treino</button></section>;
 return <section className="card active052"><div className="workout-toolbar"><small>Exercício {i+1} de {blocks.length}</small><button className="pill" disabled={busy||pain} onClick={togglePause}>{paused?'Retomar treino':'Pausar treino'}</button></div><strong>{nameOf(b.exercise)}</strong><p>Série {values.length+1} de {b.sets} · {b.min}–{b.max} {b.unit}</p>
 {msg&&<div role="alert"><p>{msg}</p><button className="pill" onClick={()=>say('')}>Fechar aviso</button></div>}{paused?<div className="workout-paused"><h2>Treino pausado</h2><p>Seu descanso e cronômetro estão preservados.</p></div>:pain?<><p>Interrompa o treino. Selecione a região.</p><Muscles active={[]} choose={exclude}/>{regions.map(r=><button key={r} onClick={()=>exclude(r)}>{r}</button>)}</>:remain?<><div className="training-timer" role="timer">{remain}s</div><h2>Descanso</h2><div className="camera-actions"><button onClick={()=>rest(v=>v+15000)}>+15 s</button><button onClick={()=>rest(0)}>Pular</button></div></>:<>
 {exercise&&<div className="trainingPhoto">{exercise.fotos.map((p,i)=><img key={p} src={photoURL(p)} alt={i?'Posição final':'Posição inicial'} referrerPolicy="no-referrer"/>)}</div>}{!exercise&&<Suspense fallback={null}><Figure id={b.exercise}/></Suspense>}<GlassSelect value={mode} onChange={pick} options={['Normal','EMOM','Tabata','Circuito'].map(m=>({value:m,label:m}))}/>
 <div><button onClick={()=>set(Math.max(0,reps-1))}>−</button><strong style={{fontSize:34,padding:15}}>{hold?elapsedSeconds(hold,clock):reps}</strong><button onClick={()=>set(reps+1)}>+</button></div>
 {(b.unit==='s'||mode==='Tabata')&&!hold&&<button onClick={()=>{tick(Date.now());start(Date.now())}}>Cronometrar</button>}
 <button className="pill on workout-done" disabled={busy||(b.unit==='s'&&!hold)} onClick={()=>record()}>Feito</button><button disabled={busy} onClick={()=>record(true)}>Falhei</button><button onClick={()=>{watch(false);hurt(true)}}>Senti dor</button>
 {b.unit==='reps'&&<button onClick={()=>watch(!cam)}>Câmera</button>}{cam&&<Suspense fallback="Carregando…"><Camera onCount={n=>{set(n);watch(false);start(0)}}/></Suspense>}</>}
 {blocks[i+1]&&<p className="footnote">Próximo: {nameOf(blocks[i+1].exercise)}</p>}<button onClick={()=>finish(logs.current)}>Encerrar</button></section>
}
