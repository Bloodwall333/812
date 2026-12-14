import {Capacitor} from '@capacitor/core';
import {createRepository,records,type LocalRecord,type RecordValue} from './localRecords';
import {restoreLegacy,snapshotLegacy,type LegacyBackup} from './legacyBackup';
const keys=['routines','workouts','parks','skills','pain'] as const;
type Table=typeof keys[number];
type Row=LocalRecord<RecordValue>;
export type TrainingBackup=Record<Table,Row[]>;
const ok=(x:unknown):x is RecordValue=>!!x&&typeof x==='object'&&!Array.isArray(x);
const val=(x:unknown,max=3600):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=max;
const text=(x:unknown,max=128)=>typeof x==='string'&&x.length<=max;
const days=(d:unknown)=>Array.isArray(d)&&d.length<=7&&d.every(x=>ok(x)&&text(x.title)&&val(x.warmup)&&val(x.cooldown)&&val(x.estimatedSeconds,86400)&&Array.isArray(x.blocks)&&x.blocks.length<=150&&x.blocks.every(b=>ok(b)&&text(b.exercise)&&val(b.sets,50)&&b.sets>0&&val(b.min)&&val(b.max)&&val(b.rest)&&['s','reps'].includes(String(b.unit))));
function valid(k:Table,id:string,p:RecordValue){
 switch(k){
  case 'routines':return id==='week'&&days(p.days);
  case 'pain':return text(p.region)&&val(p.at,1e14);
  case 'parks':return id==='favorites'?ok(p.notes)&&Object.values(p.notes).every(n=>text(n,5000)):id==='snapshot'&&days(p.days)&&text(p.summary,4096)&&val(p.time,1e14)&&typeof p.lat==='number'&&Math.abs(p.lat)<=90&&typeof p.lon==='number'&&Math.abs(p.lon)<=180&&Array.isArray(p.places)&&p.places.every(a=>ok(a)&&text(a.name,1024)&&text(a.id)&&typeof a.lat==='number'&&typeof a.lon==='number');
  default:return text(p.skill)&&text(p.date)&&Array.isArray(p.values)&&p.values.length<=100&&p.values.every(n=>val(n,86400))
 }
}
export function validateTraining(t:unknown):asserts t is TrainingBackup{
 const bad=()=>Error('Dados de treino inválidos');
 if(!ok(t)||Object.keys(t).length!==keys.length)throw bad();
 for(const k of keys){
  const rows=t[k],ids=new Set();
  if(!Array.isArray(rows)||rows.length>50000)throw bad();
  for(const r of rows){
   if(!ok(r)||typeof r.id!=='string'||!/^[A-Za-z0-9_.:-]{1,128}$/.test(r.id)||ids.has(r.id)||!val(r.updated,1e14)||!ok(r.payload)||!valid(k,r.id,r.payload)||JSON.stringify(r.payload).length>262144)throw bad();
   ids.add(r.id)
  }
 }
}
async function read():Promise<TrainingBackup>{
 const result={} as TrainingBackup;
 for(const k of keys){
  const db=createRepository(k),all:Row[]=[];
  for(;;){const rows=await db.list({offset:all.length,limit:100});all.push(...rows);if(rows.length<100)break}
  result[k]=all;
 }
 validateTraining(result);return result
}
async function apply(data:TrainingBackup){
 if(Capacitor.getPlatform()==='android')await records.restoreTraining({data});
 else for(const k of keys){
  const db=createRepository(k);await db.clear();
  for(const r of [...data[k]].reverse())await db.put(r.id,r.payload)
 }
 window.dispatchEvent(new Event('812:training'))
}
export async function snapshotAll(state:RecordValue):Promise<LegacyBackup>{
 return {...snapshotLegacy(state),training:await read()}
}
export async function restoreAll(b:LegacyBackup){
 if(!b.training){restoreLegacy(b);return}
 validateTraining(b.training);const old=await read();
 try{await apply(b.training);restoreLegacy(b)}catch(e){await apply(old);throw e}
}
