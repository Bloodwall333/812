import config from '../config/edge.json' with {type:'json'};
import {mkdir,writeFile} from 'node:fs/promises';
await mkdir('edge-smoke',{recursive:true});
const origin='https://localhost';
async function check(path,accept){
 let reason='sem resposta';
 for(let n=0;n<4;n++){
  try{
   const health=path==='/health';
   const r=await fetch(config.url+path,{headers:health?{}:{Origin:origin},redirect:'error',signal:AbortSignal.timeout(15000)});
   const data=await r.json();
   const safe=health?Object.fromEntries(['ok','service','schema','sha','kv','tmdb','yt','lastfm','flags'].map(k=>[k,data[k]])):
    {status:r.status,count:(data.items||data.results||[]).length,error:data.error,flags:data.flags};
   await writeFile('edge-smoke/'+path.slice(1).replaceAll('/','-')+'.json',Buffer.from(JSON.stringify(safe)).subarray(0,2048));
   reason=r.status+' '+(r.headers.get('X-Edge-Stage')||'')+' '+(data.error||'conteúdo inválido');
   if(r.ok&&(health||r.headers.get('access-control-allow-origin')===origin)&&accept(data)){
    console.log(path,JSON.stringify(safe));return data;
   }
  }catch{}
  if(n<3)await new Promise(r=>setTimeout(r,4000));
 }
 console.error('::error::'+path+' '+reason);process.exitCode=1;
}
const h=await check('/health',d=>d.ok===true&&d.service==='812-edge'&&d.kv===true&&(!process.env.EXPECTED_SHA||d.sha===process.env.EXPECTED_SHA));
await Promise.all([
 check('/flags',d=>['cinema','dev','kit_v2','calistenia','busca_universal'].every(k=>d.flags?.[k]===true)),
 h?.tmdb!==false&&check('/tmdb/trending',d=>d.results?.some(x=>Number(x.id)>0&&x.title)),
 h?.yt!==false&&check('/yt/trending',d=>d.items?.some(x=>/^[\w-]{11}$/.test(x.id)&&x.snippet?.title))
]);
