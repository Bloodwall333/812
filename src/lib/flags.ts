import {useSyncExternalStore} from 'react';
import {edge} from './edge';
const defaults={cinema:false,dev:true,kit_v2:true,calistenia:true,busca_universal:true};
type Flags=typeof defaults;
function clean(r:Partial<Flags>){const f={...defaults};for(const k of Object.keys(f) as (keyof Flags)[])f[k]=r?.[k]===true;return f}
const cacheKey='812.flags.last-good.v2';
function cached():Flags{try{const v=localStorage.getItem(cacheKey);return v?clean({...defaults,...JSON.parse(v)}):defaults}catch{return defaults}}
let state={...cached(),cinema:false};
let pending:AbortController|undefined;
export function cinemaAvailable(){return state.cinema}

async function verifyCinema(signal:AbortSignal){
 const health=await edge<{ok?:boolean;tmdb?:boolean}>('/health',signal);
 if(!health||typeof health!=='object'||Array.isArray(health)||health.ok===false||health.tmdb===false)return false;
 const data=await edge<{enabled?:boolean;results?:{id:number;title?:string;name?:string}[]}>('/tmdb/trending',signal);
 return data?.enabled!==false&&Array.isArray(data?.results)&&data.results.some(i=>i?.id>0&&Boolean(i.title||i.name));
}
const listeners=new Set<()=>void>();
export const useFlags=()=>useSyncExternalStore(cb=>{listeners.add(cb);return()=>{listeners.delete(cb)}},()=>state);
export async function refreshFlags(){
 pending?.abort();
 const c=new AbortController(),timer=setTimeout(()=>c.abort(),6000);
 pending=c;
 let next={...cached(),cinema:false};
 try{
  const r=await edge<{flags:Partial<Flags>}>('/flags',c.signal);
  if(!r?.flags||typeof r.flags!=='object'||Array.isArray(r.flags))return;
  next=clean({...defaults,...r.flags,cinema:false});
  try{localStorage.setItem(cacheKey,JSON.stringify(next))}catch{/* storage unavailable */}
  if(r.flags.cinema===true)next.cinema=await verifyCinema(c.signal);
 }catch{next.cinema=false}
 finally{
  clearTimeout(timer);
  if(pending===c){
   pending=undefined;
   state=next;
   listeners.forEach(f=>f());
  }
 }
}
