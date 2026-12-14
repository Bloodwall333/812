import {plans,workouts,dayIndex,nameOf} from './work';
import {getState,subscribe} from '../store';
import {records} from '../localRecords';
import {streak} from '../date';
export function syncWidget(){
 let timer=0,closed=false;
 const sync=async()=>{
  const days=(await plans.list()).find(x=>x.id==='week')?.payload.days||[];
  const titles=Array.from({length:7},(_,i)=>{
   const d=days[dayIndex(days,new Date(2026,0,5+i))];
   return d?.blocks.length?nameOf(d.blocks[0].exercise):''
  });
  const dates=new Set(getState().sessions.map(s=>s.date));
  for(let offset=0;;offset+=100){
   const rows=await workouts.list({offset,limit:100});
   for(const x of rows)dates.add(x.payload.date);
   if(rows.length<100)break
  }
  if(!closed)await records.refreshTraining({titles,streak:streak(dates)})
 };
 const refresh=()=>{clearTimeout(timer);timer=window.setTimeout(()=>void sync().catch(()=>{}),400)};
 const off=subscribe(refresh);window.addEventListener('812:training',refresh);document.addEventListener('visibilitychange',refresh);refresh();
 return ()=>{closed=true;off();clearTimeout(timer);window.removeEventListener('812:training',refresh);document.removeEventListener('visibilitychange',refresh)}
}
