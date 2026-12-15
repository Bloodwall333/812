import {edgeStatus} from './edge';
import {noteResume,resuming} from './resume';
import {App as NativeApp} from '@capacitor/app';
declare const __APP_VERSION__: string;
import {registerPlugin,Capacitor} from '@capacitor/core';
export const square=registerPlugin<{officialVideo:(options:{id:string;title?:string})=>Promise<void>;youtubeLibrary:(options:{ids:string[]})=>Promise<{favorites:{id:string;title:string}[];positions:Record<string,number>}>;open:()=>Promise<void>;videos:(options:{video?:string;topic?:string})=>Promise<void>;health:()=>Promise<{reports:number;last:number}>}>('SquareMusic');
type Area='yt'|'tt'|'rd'|'ig'|'pin'|'x'|'network'|'http'|'retry'|'socket'|'message'|'post'|'square'|'edge'|'visibility'|'stall'|'socket_retry'|'cache'|'probe'|'runtime';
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
  if(Array.isArray(old))worker.postMessage({restore:old.filter(v=>v&&/^(yt|tt|rd|ig|pin|x|network|http|retry|socket|message|post|square|ui|edge|visibility|stall|socket_retry|cache|probe|runtime)$/.test(v.area)).map(v=>({at:+v.at,area:v.area==='ui'?(+v.code===504?'stall':'visibility'):v.area,code:v.area==='ui'&&+v.code===504?1:+v.code,ms:+v.ms}))});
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
 window.addEventListener('edge:error',e=>{
  const {status,kind,ms}=(e as CustomEvent).detail;
  worker?.postMessage({at:Date.now(),area:'edge',code:status,kind,ms:Math.round(ms)});
 });
 let last=performance.now();
 function resume(){last=performance.now();noteResume();metric('visibility',1)}
 document.addEventListener('visibilitychange',()=>document.hidden?metric('visibility',0):resume());
 window.addEventListener('pageshow',resume);
 if(Capacitor.isNativePlatform())void NativeApp.addListener('resume',resume).catch(()=>{});
 let attribution:{file:string;fn:string;duration:number;at:number}|undefined;
 try{
  const type=PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')?'long-animation-frame':'longtask';
  new PerformanceObserver(list=>{
   for(const item of list.getEntries()){
    if(item.duration<150||resuming())continue;
    const script=(item as PerformanceEntry&{scripts?:{sourceURL:string;sourceFunctionName:string;duration:number}[]}).scripts?.slice().sort((a,b)=>b.duration-a.duration)[0];
    const file=script?.sourceURL?.split(/[?#]/)[0].split('/').pop()||'';
    const fn=script?.sourceFunctionName||'';
    attribution={file:/^[\w.-]{1,90}\.js$/.test(file)?file:'',fn:/^[\w$.]{1,80}$/.test(fn)?fn:'',duration:Math.round(script?.duration??item.duration),at:performance.now()};
   }
  }).observe({type});
 }catch{/* registro de intervalo entre quadros continua ativo */}
 function tick(now:number){
  if(now-last>=250){
   const gap=now-last;last=now;
   if(gap>1000&&!document.hidden&&!resuming()){
    const pane=document.querySelector('.app-pane[aria-hidden=false]');
    worker?.postMessage({at:Date.now(),area:'stall',code:gap<3000?1:2,ms:Math.round(gap),tab:pane?.id,longList:(pane?.querySelectorAll('li,button,[role=listitem]').length??0)>60,source:attribution&&now-attribution.at<1500?attribution:undefined});
   }
  }
  requestAnimationFrame(tick);
 }
 requestAnimationFrame(tick);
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
 return JSON.stringify({version:__APP_VERSION__,generated:new Date().toISOString(),online:navigator.onLine,native,events,edge:edgeStatus,
  codes:{visibility:'0 oculta, 1 visível',stall:'1 informativa, 2 longa, duração em ms',square:'100 abertura solicitada, 200 aberta, 500 falha',socket_retry:'Reconexão breve',socket:'200 conectado, 503 indisponível após 10 s',edge:'HTTP do 812-edge, 0 sem resposta, kind indica causa',http:'Status HTTP'},
  incidents:getReports().map(r=>({kind:r.kind,severity:r.severity,at:r.at,healed:!!r.healed}))},null,2);
}
