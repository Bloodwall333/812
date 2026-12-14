import {useSyncExternalStore} from 'react';
import {edge} from './edge';
const defaults={cinema:true,dev:true,kit_v2:true,calistenia:true,busca_universal:true};
type Flags=typeof defaults;
function clean(r:Partial<Flags>){const f={...defaults};for(const k of Object.keys(f) as (keyof Flags)[])f[k]=r?.[k]===true;return f}
const cacheKey='812.flags.last-good.v2';
function cached():Flags{try{const v=localStorage.getItem(cacheKey);return v?clean({...defaults,...JSON.parse(v)}):defaults}catch{return defaults}}
let state=cached();
const listeners=new Set<()=>void>();
export const useFlags=()=>useSyncExternalStore(cb=>{listeners.add(cb);return()=>{listeners.delete(cb)}},()=>state);
export async function refreshFlags(){
 const c=new AbortController(),timer=setTimeout(()=>c.abort(),4000);
 try{const r=await edge<{flags:Partial<Flags>}>("/flags",c.signal);if(!r?.flags||typeof r.flags!=="object")throw Error();state=clean({...defaults,...r.flags});try{localStorage.setItem(cacheKey,JSON.stringify(state))}catch{/* storage unavailable */}}catch{state=cached()}finally{clearTimeout(timer);listeners.forEach(f=>f())}
}
