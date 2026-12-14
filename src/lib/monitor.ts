declare const __APP_VERSION__: string;
import {registerPlugin,Capacitor} from '@capacitor/core';
export const square=registerPlugin<{open:()=>Promise<void>;console:()=>Promise<void>;videos:(options:{video?:string;topic?:string})=>Promise<void>;health:()=>Promise<{reports:number;last:number}>}>('SquareMusic');
type Area='yt'|'tt'|'rd'|'ig'|'pin'|'x'|'network'|'http'|'retry'|'socket'|'message'|'post'|'square'|'ui'|'cache'|'probe'|'runtime';
let worker:Worker|undefined;
let serial=0;
const key='monitor.1';
export function metric(area:Area,code:number,ms=0){
 worker?.postMessage({at:Date.now(),area,code,ms:Math.round(ms)});
}
export function startMonitor(){
 if(worker||typeof Worker==='undefined')return;
 try{
  worker=new Worker(new URL('./monitor.worker.ts',import.meta.url),{type:'module'});
  worker.onmessage=e=>{
   if(e.data.maintenance && !document.hidden){
    import('./heal').then(({scrubCorruptCaches})=>{
     const count=scrubCorruptCaches(localStorage).length;
     metric('cache',count?206:200);
    }).catch(()=>metric('cache',500));
   }
   if(e.data.save)try{localStorage.setItem(key,JSON.stringify(e.data.save))}catch{/* storage unavailable */}};
  const old=JSON.parse(localStorage.getItem(key)||'[]');
  if(Array.isArray(old))worker.postMessage({restore:old.filter(v=>v&&/^(yt|tt|rd|ig|pin|x|network|http|retry|socket|message|post|square|ui|cache|probe|runtime)$/.test(v.area)).map(v=>({at:+v.at,area:v.area,code:+v.code,ms:+v.ms}))});
 }catch{if(!worker)return}
 const network=()=>metric('network',navigator.onLine?200:503);
 network(); window.addEventListener('online',()=>{
  network();
  import('./social').then(async({catchUp,getSocial})=>{
    if(!getSocial().loaded && getSocial().live==='off')return;
    await catchUp();
  }).catch(()=>metric('socket',503));
 });window.addEventListener('offline',network);
 window.addEventListener('error',()=>metric('runtime',500));
 window.addEventListener('unhandledrejection',()=>metric('runtime',501));
 let last=performance.now();
 document.addEventListener('visibilitychange',()=>{last=performance.now();metric('ui',document.hidden?0:1)});
 setInterval(()=>{const now=performance.now();if(!document.hidden&&now-last>2000)metric('ui',504,now-last-1000);last=now},1000);
}
export async function diagnostics(){
 const id=++serial;
 const events=await new Promise(resolve=>{
  const w=worker;
  if(!w){resolve({worker:'unavailable'});return}
  const timeout=setTimeout(()=>{w?.removeEventListener('message',read);resolve({worker:'timeout'})},1800);
  function read(e:MessageEvent){if(e.data.id===id){clearTimeout(timeout);w?.removeEventListener('message',read);resolve(e.data)}}
  w.addEventListener('message',read);w.postMessage({dump:id});
 });
 const {getReports}=await import('./errors');
 const native=Capacitor.isNativePlatform()?await square.health().catch(()=>null):null;
 return JSON.stringify({version:__APP_VERSION__,generated:new Date().toISOString(),online:navigator.onLine,native,events,
  incidents:getReports().map(r=>({kind:r.kind,severity:r.severity,at:r.at,healed:!!r.healed}))},null,2);
}
