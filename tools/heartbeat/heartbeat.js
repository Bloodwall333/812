import {createHmac} from 'node:crypto';
const bots=new Set(['behanc','playbot','pix','downloader','inluvianna']);
export function signHeartbeat(bot,stamp,body,secret){
 return createHmac('sha256',secret).update(bot+'.'+stamp+'.'+body,'utf8').digest('hex');
}
export function startHeartbeat({bot=process.env.HB_BOT,version='1.0',getError=()=>null}={}){
 const base=process.env.EDGE_URL||'https://812-edge.inluvianna812.workers.dev',secret=process.env.HB_SECRET;
 if(!bots.has(bot)||!secret||!/^([0-9]+\.){0,3}[0-9]+$/.test(version))throw Error('Configuração de heartbeat incompleta');
 const url=new URL('/hb/'+bot,base);
 if(url.protocol!=='https:'||url.username||url.password)throw Error('EDGE_URL inválida');
 let stopped=false,timer;
 async function send(){
  if(stopped)return;
  try{
   const stamp=String(Math.floor(Date.now()/1000));
   const body=JSON.stringify({uptime:Math.floor(process.uptime()),memory:Math.round(process.memoryUsage().rss/1048576),version,error:getError()});
   const res=await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),headers:{'Content-Type':'application/json','X-812-Time':stamp,'X-812-Signature':signHeartbeat(bot,stamp,body,secret)},body});
   await res.body?.cancel();
  }catch{/* do not interrupt the bot or log credentials */}
  if(!stopped){timer=setTimeout(send,60000);timer.unref?.()}
 }
 void send();return ()=>{stopped=true;clearTimeout(timer)};
}
