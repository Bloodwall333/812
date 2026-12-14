import {createRepository} from '../localRecords';
import {exercises} from '../../data/exercises.pt';
import {tracks,type Block,type Day,type SkillLog} from './rotina';
import {todayKey} from '../date';
export const plans=createRepository<{days:Day[]}>('routines');
export type Log=Record<string,unknown>&SkillLog&{success:boolean;unit:string};
export const workouts=createRepository<Log>('workouts');
export const pains=createRepository<{region:string;at:number}>('pain');
export const moves=tracks.flatMap(t=>t.nodes.map(n=>({...n,nome:t.nome+' · '+n.nome})));
export const nameOf=(id:string)=>exercises.find(e=>e.id===id)?.nome||moves.find(e=>e.id===id)?.nome||id;
export const dayIndex=(days:Day[],date=new Date())=>Array.from({length:days.length},(_,i)=>Math.floor(i*7/days.length)).indexOf((date.getDay()+6)%7);
export const dateKey=()=>todayKey();
export function advance(b:Block,logs:Log[],allowed:string[]){
 const recent=logs.filter(l=>l.skill===b.exercise);
 const failed=recent.length>=2&&recent.slice(0,2).every(l=>!l.success);
 const won=recent[0]?.success&&recent[0].values.length>=b.sets;
 const chain=[['Incline_Push-Up','Pushups','Push-Ups_-_Close_Triceps_Position'],['Scapular_Pull-Up','Chin-Up','Pullups'],['Sit_Squats','Bodyweight_Squat','Split_Squats']].find(a=>a.includes(b.exercise));
 const next=chain?.[chain.indexOf(b.exercise)+(failed?-1:1)];
 const top=won&&recent[0].values.every(v=>v>=b.max);
 if((top||failed)&&next&&allowed.includes(exercises.find(e=>e.id===next)!.equipamento))return {...b,exercise:next,min:Math.max(1,b.max-4)};
 return {...b,min:failed?Math.max(1,b.min-1):won?Math.min(b.min+1,b.max):b.min}
}
export const regions=['ombros','peito','costas','braços','abdômen','pernas'];
export function loads(id:string){
 const e=exercises.find(x=>x.id===id);
 const g=e?.grupo??(/legs/.test(id)?'pernas':/bar|front|back/.test(id)?'puxada':'empurrada');
 return [...(e?.musculos||[]),...(g==='pernas'?['pernas']:g==='core'?['abdômen']:g==='puxada'?['costas','ombros','braços']:g==='empurrada'?['peito','ombros','braços']:[])];
}
