import {service,servicePath} from './services.js';
import {retryAfter} from './limit.js';
import {imageResponse} from './images.js';
import {catalogue,catalogueRoute} from './catalogue.js';
const SERVICE='812-edge';
const ORIGINS=new Set(['https://localhost','capacitor://localhost']);
const PLAYER_ORIGIN='https://app.oitodoze.app812';
const FLAGS={cinema:false,ai:false,dev:true,calistenia:true,kit_v2:true,busca_universal:true,remoteCrash:false};
const MAX_BODY=4096;
const HEADERS={'Content-Type':'application/json; charset=utf-8','X-Content-Type-Options':'nosniff','Cache-Control':'no-store','Vary':'Origin'};
function response(origin,status,data,extra={}){
 const headers={...HEADERS,...extra};
 if(ORIGINS.has(origin)||origin===PLAYER_ORIGIN)headers['Access-Control-Allow-Origin']=origin;
 return new Response(JSON.stringify(data),{status,headers});
}
async function readBody(request){
 const size=request.headers.get('content-length');
 if(size!==null&&(!/^\d+$/.test(size)||Number(size)>MAX_BODY))throw new Error('size');
 if(!request.body)throw new Error('json');
 const reader=request.body.getReader();let sizeRead=0;const chunks=[];
 try{while(true){const r=await reader.read();if(r.done)break;sizeRead+=r.value.length;if(sizeRead>MAX_BODY){await reader.cancel();throw new Error('size');}chunks.push(r.value);}}
 finally{reader.releaseLock();}
 const bytes=new Uint8Array(sizeRead);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
function cleanFlags(data){
 const out={...FLAGS};if(data&&typeof data==='object')for(const k of Object.keys(FLAGS))if(typeof data[k]==='boolean')out[k]=data[k];
 return out;
}
// Only predefined codes and opaque fingerprints. No messages, raw stacks, URLs or user content.
function crashEvent(value){
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const {version,screen,code,fingerprint}=value;
 if(Object.keys(value).some(k=>!['version','screen','code','fingerprint'].includes(k)))return null;
 if(typeof version!=='string'||!/^1\.\d{1,3}\.\d{1,5}$/.test(version)||!['home','training','notes','music','social','chat','profile','tools','research','settings','unknown'].includes(screen)||!['render','native','network','storage','unexpected'].includes(code)||typeof fingerprint!=='string'||!/^[a-f0-9]{64}$/.test(fingerprint))return null;
 return {version,screen,code,fingerprint};
}
async function equalSecret(a,b){
 const enc=new TextEncoder();const [x,y]=await Promise.all([crypto.subtle.digest('SHA-256',enc.encode(a)),crypto.subtle.digest('SHA-256',enc.encode(b))]);
 const u=new Uint8Array(x),v=new Uint8Array(y);let d=0;for(let i=0;i<u.length;i++)d|=u[i]^v[i];return d===0;
}
async function flagsFor(env){let stored;try{stored=await env.EDGE_KV?.get('flags','json')}catch{}const flags=cleanFlags(stored);return flags;}
async function handle(request,env){
 const origin=request.headers.get('Origin')||'';
 const url=new URL(request.url);
 const playerMetadata=origin===PLAYER_ORIGIN&&/^\/yt\/(videos|channels|uploads|comments)$/.test(url.pathname)&&['GET','OPTIONS'].includes(request.method);
 if(origin&&!ORIGINS.has(origin)&&!playerMetadata)return response('',403,{error:'origin_denied'});
 if(url.pathname.startsWith('/imgs/')){
  if(request.method!=='GET')return new Response(null,{status:405,headers:{Allow:'GET'}});
  const wait=await retryAfter(request,false,'images',180);
  if(wait)return new Response(null,{status:429,headers:{'Retry-After':String(wait)}});
  return imageResponse(url);
 }
 const methods={'/health':'GET','/flags':'GET','/crash':'POST'};
 const media=catalogueRoute(url);
 const extra=servicePath(url.pathname);
 if(!media&&/^\/(yt|tmdb|lastfm)\//.test(url.pathname))return response(origin,400,{error:'bad_request'});
 if(extra)methods[url.pathname]=url.pathname.startsWith('/hb/')||url.pathname==='/speed'&&request.method==='POST'?'POST':'GET';
 if(media)methods[url.pathname]='GET';
 if(!Object.hasOwn(methods,url.pathname)||(!media&&!extra&&url.search))return response(origin,404,{error:'not_found'});
 if(request.method==='OPTIONS'){
  if((!ORIGINS.has(origin)&&!playerMetadata)||request.headers.get('Access-Control-Request-Method')!==methods[url.pathname])return response(origin,403,{error:'preflight_denied'});
  return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':methods[url.pathname],'Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Max-Age':'600','Vary':'Origin, Access-Control-Request-Method'}});
 }
 if(request.method!==methods[url.pathname])return response(origin,405,{error:'method_not_allowed'},{Allow:methods[url.pathname]});
 try{
  if(media||extra){
   if(!origin&&!url.pathname.startsWith('/hb/'))return response('',403,{error:'origin_denied'});
   const wait=await retryAfter(request,url.pathname==='/yt/search');
   if(wait)return response(origin,429,{error:'rate_limited'},{'Retry-After':String(wait),'Access-Control-Expose-Headers':'Retry-After'});
   if(media&&media.kind!=='lastfm'&&!(await flagsFor(env)).cinema)return response(origin,503,{error:'disabled'});
   const result=await (extra?service:catalogue)(request,env);
   const out=new Response(result.body,result);
   out.headers.set('Vary','Origin');
   if(origin)out.headers.set('Access-Control-Allow-Origin',origin);
   return out;
  }
  if(url.pathname==='/health'){
   let kv=false,flags=cleanFlags();
   try{if(env.EDGE_KV){flags=cleanFlags(await env.EDGE_KV.get('flags','json'));kv=true}}catch{}
   return response(origin,200,{ok:kv,service:SERVICE,schema:1,sha:env.SHA||'local',kv,tmdb:!!env.TMDB_TOKEN,yt:!!(env.YT_KEY||env.YT_KEY_2),lastfm:!!env.LASTFM_KEY,flags:{cinema:flags.cinema},crashConfigured:!!(env.CRASH_TOKEN&&env.TELEGRAM_BOT_TOKEN&&env.TELEGRAM_CHAT_ID)});
  }
  if(url.pathname==='/flags'){
   const flags=await flagsFor(env);
   flags.remoteCrash=flags.remoteCrash&&!!(env.CRASH_TOKEN&&env.TELEGRAM_BOT_TOKEN&&env.TELEGRAM_CHAT_ID);
   return response(origin,200,{schema:1,flags},{'Cache-Control':'public, max-age=60'});
  }
  // Never accept arbitrary telemetry from the public internet before explicit configuration.
  if(!env.CRASH_TOKEN||!env.TELEGRAM_BOT_TOKEN||!env.TELEGRAM_CHAT_ID)return response(origin,503,{error:'not_configured'});
  const auth=request.headers.get('Authorization')||'';
  if(auth.length>512||!auth.startsWith('Bearer ')||!await equalSecret(auth.slice(7),env.CRASH_TOKEN))return response(origin,401,{error:'unauthorized'});
  const flags=await flagsFor(env);
  if(!flags.remoteCrash)return response(origin,503,{error:'disabled'});
  if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return response(origin,415,{error:'content_type'});
  let data;try{data=await readBody(request);}catch(e){return response(origin,e.message==='size'?413:400,{error:'invalid_body'});}
  const event=crashEvent(data);if(!event)return response(origin,400,{error:'invalid_event'});
  const dedup='crash:'+event.fingerprint;
  if(await env.EDGE_KV.get(dedup))return response(origin,202,{ok:true,duplicate:true});
  // KV is eventually consistent: this is a conservative best-effort budget, not an atomic global quota.
  // One accepted event per 5-minute window: at most 288 windows/day before concurrency effects.
  const slot='rate:crash:'+Math.floor(Date.now()/300000);
  if(await env.EDGE_KV.get(slot))return response(origin,429,{error:'rate_limit'},{'Retry-After':'300'});
  await env.EDGE_KV.put(slot,'1',{expirationTtl:600});
  await env.EDGE_KV.put(dedup,'1',{expirationTtl:21600});
  const message='Misanthropy '+event.version+' / '+event.screen+' / '+event.code+' / '+event.fingerprint;
  const sent=await fetch('https://api.telegram.org/bot'+env.TELEGRAM_BOT_TOKEN+'/sendMessage',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:env.TELEGRAM_CHAT_ID,text:message}),signal:AbortSignal.timeout(8000)});
  if(!sent.ok)return response(origin,502,{error:'delivery_failed'});
  return response(origin,202,{ok:true});
 }catch{return response(origin,503,{error:'provider_unavailable'},{'X-Edge-Stage':'routing'});}
}
export default {async fetch(request,env){
 try{return await handle(request,env)}catch{return Response.json({error:'provider_unavailable'},{status:503})}
},async scheduled(_controller,env){
 await env.EDGE_KV?.put('heartbeat',new Date().toISOString(),{expirationTtl:86400});
}};
