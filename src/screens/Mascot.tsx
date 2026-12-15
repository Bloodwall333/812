import {useState,useEffect} from 'react';
import {plans,dayIndex,nameOf} from '../lib/calistenia/work';
import {createRepository} from '../lib/localRecords';
import {todayKey} from '../lib/date';
import Figure from './Figure';
export default function Mascot({go,streak}:{go:()=>void;streak:number}){
 const [state,set]=useState({pose:'rest',title:'Descanso',weather:''});
 useEffect(()=>{let disposed=false;
 async function refresh(){
  const days=(await plans.list()).find(x=>x.id==='week')?.payload.days||[],d=days[dayIndex(days)],id=d?.blocks[0]?.exercise;
  const park=(await createRepository<{time:number;summary:string}>('parks').list()).find(x=>x.id==='snapshot')?.payload;
  if(!disposed)set({pose:streak>=7?'win':id||'rest',title:id?nameOf(id):'Descanso',weather:park&&Date.now()-park.time<43200000?park.summary:''})
 }
 void refresh().catch(()=>{});return()=>{disposed=true}
 },[streak]);
 const phrases=['Uma série de cada vez.','Movimento com controle.','Reserve um tempo para você.'];
 return <section className="card home-training-card"><button style={{width:'100%',textAlign:'left'}} onClick={go}><small>Treino de hoje</small><h2>{state.title}</h2>{streak>0&&<small>Sequência: {streak} {streak===1?'dia':'dias'}</small>}<Figure id={state.pose} compact/><p>{state.pose==='rest'?'Recuperar também faz parte.':phrases[Number(todayKey().slice(-2))%3]}</p><small>{state.weather}</small></button></section>
}
