import {useSyncExternalStore} from 'react';
import {edge} from './edge';
const defaults={cinema:false,dev:false,kit_v2:true,calistenia:true,busca_universal:true};
type Flags=typeof defaults;
function clean(r:Partial<Flags>){const f={...defaults};for(const k of Object.keys(f) as (keyof Flags)[])f[k]=r?.[k]===true;return f}
let state=defaults;
try{const cached=localStorage.getItem('812.features');if(cached)state=clean(JSON.parse(cached))}catch{}
const listeners=new Set<()=>void>();
export const useFlags=()=>useSyncExternalStore(cb=>{listeners.add(cb);return()=>{listeners.delete(cb)}},()=>state);
export async function refreshFlags(){
 try{const r=await edge<{flags:Flags}>('/flags');state=clean(r.flags);listeners.forEach(f=>f());localStorage.setItem('812.features',JSON.stringify(state))}catch{/* use last successful configuration offline */}
}
