import {execFileSync} from 'node:child_process';
import config from '../../config/edge.json' with {type:'json'};
const {CLOUDFLARE_API_TOKEN,TMDB_TOKEN,YT_KEY,LASTFM_KEY}=process.env;
function fail(message){console.error('::error::'+message);process.exit(1)}
for(const [name,v] of Object.entries({TMDB_TOKEN,YT_KEY,LASTFM_KEY}))if(!v)console.warn('::warning::'+name+' ausente no repositório. Mantendo a configuração existente do Worker.');
if(!CLOUDFLARE_API_TOKEN)fail('CLOUDFLARE_API_TOKEN ausente nos Secrets do repositório');
const run=(...args)=>execFileSync('npx',['wrangler',...args],{encoding:'utf8',stdio:['ignore','pipe','ignore']});
if(!run('whoami').includes(config.accountId))fail('O token do Cloudflare não é da conta inluvianna812');
if(!run('kv','namespace','list').includes(config.kvId))fail('KV configurado não encontrado na conta');
async function get(url,headers){try{return await fetch(url,{headers,redirect:'error',signal:AbortSignal.timeout(6000)})}catch{fail('Provedor inacessível na pré-checagem')}}
if(TMDB_TOKEN){
 const r=await get('https://api.themoviedb.org/3/configuration',{Authorization:'Bearer '+TMDB_TOKEN});
 if(!r.ok)fail('TMDB_TOKEN recusado: confira se é o API Read Access Token v4');
}
if(YT_KEY){
 const r=await get('https://www.googleapis.com/youtube/v3/videos?part=id&chart=mostPopular&maxResults=1&regionCode=BR',{'X-Goog-Api-Key':YT_KEY});
 if(!r.ok){
  const e=(await r.json().catch(()=>({}))).error;
  const code=e?.errors?.[0]?.reason+' '+e?.details?.[0]?.reason;
  if(/quotaExceeded|dailyLimitExceeded/.test(code))console.warn('::warning::Cota do YouTube estourada hoje');
  else if(/Blocked|BLOCKED/.test(code))fail('YT_KEY tem restrição de app/site: deixe só a restrição de API (YouTube Data API v3)');
  else fail('YT_KEY inválida');
 }
}
