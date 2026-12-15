import {useSyncExternalStore} from 'react';
import {edge,health} from './edge';
import {YOUTUBE_INTEGRATION_ENABLED} from './features';
const defaults={cinema:false,youtube:false,dev:true,kit_v2:true,calistenia:true,busca_universal:true};
type Flags=typeof defaults;
function clean(r:Partial<Flags>){const f={...defaults};for(const k of Object.keys(f) as (keyof Flags)[])f[k]=r?.[k]===true;f.youtube=YOUTUBE_INTEGRATION_ENABLED&&f.youtube;return f}
const cacheKey='812.flags.last-good.v2';
function cached():Flags{try{const v=localStorage.getItem(cacheKey);return v?clean({...defaults,...JSON.parse(v)}):defaults}catch{return defaults}}
const goodKey='812.catalogue.verified';
function offlineFlags(){
 try{
  const saved=JSON.parse(localStorage.getItem(goodKey)||'null');
  if(saved&&Date.now()>=saved.at&&Date.now()-saved.at<86400000)return clean(saved.flags);
 }catch{}
 return {...cached(),cinema:false,youtube:false};
}
let state=globalThis.navigator?.onLine===false?offlineFlags():{...cached(),cinema:false,youtube:false};
let pending:AbortController|undefined;
export function cinemaAvailable(){return state.cinema}
export function youtubeAvailable(){return state.youtube}

async function verifyCinema(signal:AbortSignal){

 const data=await edge<{enabled?:boolean;results?:{id:number;title?:string;name?:string}[]}>('/tmdb/trending',signal);
 return data?.enabled!==false&&Array.isArray(data?.results)&&data.results.some(i=>i?.id>0&&Boolean(i.title||i.name));
}
const listeners=new Set<()=>void>();
export const useFlags=()=>useSyncExternalStore(cb=>{listeners.add(cb);return()=>{listeners.delete(cb)}},()=>state);
export async function refreshFlags(){
 pending?.abort();
 const c=new AbortController(),timer=setTimeout(()=>c.abort(),36000);
 pending=c;
 let next={...cached(),cinema:false,youtube:false};
 try{
  const [r,h]=await Promise.all([edge<{flags:Partial<Flags>}>('/flags',c.signal),health(c.signal)]);
  if(!r?.flags||typeof r.flags!=='object'||Array.isArray(r.flags))return;
  next=clean({...defaults,...r.flags,cinema:false,youtube:false});
  try{localStorage.setItem(cacheKey,JSON.stringify(next))}catch{/* storage unavailable */}
  if(r.flags.cinema===true&&h.ok&&h.tmdb)next.cinema=await verifyCinema(c.signal);
  next.youtube=YOUTUBE_INTEGRATION_ENABLED&&next.cinema&&h.yt;
  if(pending===c)try{
   if(next.cinema)localStorage.setItem(goodKey,JSON.stringify({at:Date.now(),flags:next}));
   else localStorage.removeItem(goodKey);
  }catch{}
 }catch{if(globalThis.navigator?.onLine===false)next=offlineFlags()}
 finally{
  clearTimeout(timer);
  if(pending===c){
   pending=undefined;
   state=next;
   listeners.forEach(f=>f());
  }
 }
}
