import {limitedBody} from './limit.js';
const bots=['behanc','playbot','pix','downloader','inluvianna'];
const enc=new TextEncoder();
const gh='https://api.github.com';
export const servicePath=p=>/^\/(gh\/|hb\/|social\/|bots$|meteo$|overpass$|rates$|speed$|ci$|usage$)/.test(p);
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
async function upstream(url,ttl,headers={}){
 const r=await fetch(url,{headers:{Accept:'application/json','User-Agent':'812-edge/1.0 (github.com/Bloodwall333/812)',...headers},redirect:'manual',signal:AbortSignal.timeout(6000),cf:{cacheEverything:true,cacheTtlByStatus:{'200-299':ttl,'400-599':0}}});
 if(!r.ok)throw Error('upstream');
 return JSON.parse(await limitedBody(r));
}
export async function heartbeat(req,env,bot,now=Date.now()){
 const key=env['HB_SECRET_'+bot.toUpperCase()],stamp=req.headers.get('X-812-Time'),sig=req.headers.get('X-812-Signature');
 if(!bots.includes(bot)||!key||!/^\d{10}$/.test(stamp)||Math.abs(+stamp*1000-now)>90000||!/^[a-f0-9]{64}$/.test(sig))return reply({error:'unauthorized'},401);
 if(!req.body||Number(req.headers.get('content-length'))>1024)return reply({},413);
 const body=await limitedBody(req);if(body.length>1024)return reply({},413);
 const secret=await crypto.subtle.importKey('raw',enc.encode(key),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 if(!await crypto.subtle.verify('HMAC',secret,Uint8Array.from(sig.match(/../g),s=>parseInt(s,16)),enc.encode(bot+'.'+stamp+'.'+body)))return reply({},401);
 let data;try{data=JSON.parse(body)}catch{return reply({},400)}
 if(!Number.isFinite(data.uptime)||data.uptime<0||!Number.isFinite(data.memory)||data.memory<0||!/^([0-9]+\.){0,3}[0-9]+$/.test(data.version))return reply({},400);
 const row={time:+stamp*1000,uptime:Math.floor(data.uptime),memory:Math.round(data.memory),version:data.version,error:['network','timeout','storage','runtime'].includes(data.error)?data.error:null};
 const prev=await env.EDGE_KV.get('hb:'+bot,'json');
 if(prev?.time>=row.time)return reply({},409);
 const history=[...(prev?.history||[]).filter(x=>x[0]>now-86400000&&now-x[0]>600000),[row.time,row.memory]];
 await env.EDGE_KV.put('hb:'+bot,JSON.stringify({...row,history}),{expirationTtl:172800});return reply({ok:true});
}
export async function offline(env,now=Date.now(),send=fetch){
 for(const bot of bots){
  if(!env['HB_SECRET_'+bot.toUpperCase()])continue;
  const row=await env.EDGE_KV.get('hb:'+bot,'json');
  if(!row||now-row.time<=300000||!env.TG_CRASH_TOKEN||!env.TG_CRASH_CHAT)continue;
  const id='alert:'+bot;
  if(await env.EDGE_KV.get(id)===String(row.time))continue;
  const r=await send('https://api.telegram.org/bot'+env.TG_CRASH_TOKEN+'/sendMessage',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:env.TG_CRASH_CHAT,text:'812 · '+bot+' sem sinal há mais de 5 min.'}),redirect:'manual'});
  if(r.ok)await env.EDGE_KV.put(id,String(row.time),{expirationTtl:172800})
 }
}
export async function service(req,env){
 const url=new URL(req.url),p=url.pathname,q=url.searchParams;
 if(p.startsWith('/hb/'))return heartbeat(req,env,p.slice(4));

 if(p==='/bots')return reply(await Promise.all(bots.map(async name=>({name,...await env.EDGE_KV.get('hb:'+name,'json')}))));
 if(p==='/usage')return reply({heartbeat:await env.EDGE_KV.get('heartbeat')});
 if(p==='/speed'){
  if(req.method==='GET')return new Response(crypto.getRandomValues(new Uint8Array(65536)),{headers:{'Cache-Control':'no-store'}});
  if(req.headers.get('Content-Length')!=='65536')return reply({},413);
  return reply({bytes:(await req.arrayBuffer()).byteLength});
 }
 if(p==='/meteo'||p==='/overpass'){
  const lat=q.get('lat'),lon=q.get('lon');
  if(![lat,lon].every(x=>/^-?\d{1,3}\.\d{2}$/.test(x))||Math.abs(+lat)>90||Math.abs(+lon)>180)return reply({},400);
  if(p==='/meteo')return reply(await upstream('https://api.open-meteo.com/v1/forecast?latitude='+lat+'&longitude='+lon+'&hourly=temperature_2m,precipitation_probability,uv_index,wind_speed_10m,apparent_temperature&forecast_hours=12&timeformat=unixtime',3600));
  const data='[out:json][timeout:12];('+['leisure=fitness_station','leisure=park','sport=fitness'].map(x=>'nwr['+x+'](around:3000,'+lat+','+lon+');').join('')+');out center 120;';
  return reply(await upstream('https://overpass-api.de/api/interpreter?data='+encodeURIComponent(data),604800))
 }
 if(p==='/rates'&&/^(USD|EUR|GBP)$/.test(q.get('from')))return reply(await upstream('https://economia.awesomeapi.com.br/json/daily/'+q.get('from')+'-BRL/30',3600));
 if(p==='/social/github'&&/^[a-zA-Z0-9-]{1,39}$/.test(q.get('user')||'')){
  const {login,avatar_url,html_url,created_at,public_repos,followers}=await upstream(gh+'/users/'+q.get('user'),3600);
  return reply({login,avatar_url,html_url,created_at,public_repos,followers})
 }
 const github=async(path,ttl=120)=>{
  const data=await upstream(gh+path,ttl,env.GH_TOKEN?{Authorization:'Bearer '+env.GH_TOKEN}:{});
  if(env.GH_TOKEN&&JSON.stringify(data).includes(env.GH_TOKEN))throw Error('credential');
  return data
 };
 if(p==='/gh/search'){
  const lang=q.get('language')||'',tag=q.get('topic')||'',query=(q.get('q')||'').trim();
  if(!/^[a-zA-Z+#\d-]{0,24}$/.test(lang)||!/^[a-z-]{0,30}$/.test(tag)||!/^[-\p{L}\p{N}_ .]{0,60}$/u.test(query))return reply({},400);
  const date=new Date(Date.now()-(q.get('days')==='30'?30:7)*86400000).toISOString().slice(0,10);
  const term=(query||'created:>='+date)+(lang?' language:'+lang:'')+(tag?' topic:'+tag:'')+' is:public';
  const path='/search/repositories?sort=stars&order=desc&per_page=30&q='+encodeURIComponent(term);
  const cache='gh:'+path,old=await env.EDGE_KV.get(cache,'json');
  if(old)return reply(old);
  const {items}=await github(path,21600);
  const rows=items.filter(x=>!x.private).map(({id,full_name,description,owner,language,stargazers_count,created_at})=>({id,full_name,description,avatar:owner.avatar_url,language,stars:stargazers_count,created_at}));
  if(!query&&!lang)await env.EDGE_KV.put(cache,JSON.stringify(rows),{expirationTtl:21600});
  return reply(rows);
 }
 if(p==='/gh/repos'){
  // This public Worker has no user authentication. Never expose private repository metadata.
  const rows=[];
  for(let page=1;page<=10;page++){
   const result=await upstream(gh+'/users/Bloodwall333/repos?type=owner&sort=pushed&per_page=100&page='+page,300);
   if(!Array.isArray(result))break;
   rows.push(...result.filter(r=>r.private===false).map(({name,full_name,default_branch,pushed_at,description,language,stargazers_count,fork,archived,owner})=>({name,full_name,default_branch,pushed_at,description,language,stars:stargazers_count,fork,archived,avatar:owner?.avatar_url})));
   if(result.length<100)break;
  }
  return reply(rows);
 }
 if(p==='/gh/repo'){
  const full=q.get('full')||'';
  if(!/^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9_.-]{1,100}$/.test(full)||full.split('/').some(x=>x==='.'||x==='..'))return reply({},400);
  const path='/repos/'+full;
  // Intentionally no GH_TOKEN: public browsing must not grant access to private repositories.
  const meta=await upstream(gh+path,300);
  if(meta.private!==false)return reply({},404);
  const languages=await upstream(gh+path+'/languages',300).catch(()=>({}));
  const {full_name,description,language,stargazers_count,forks_count,open_issues_count,default_branch,pushed_at,topics,fork,archived}=meta;
  return reply({full_name,description,language,stars:stargazers_count,forks:forks_count,issues:open_issues_count,default_branch,pushed_at,topics,fork,archived,languages});
 }
 if(p==='/gh/releases'){
  const rel=await github('/repos/Bloodwall333/812/releases?per_page=30');
  return reply(rel.filter(x=>!x.draft).map(r=>({tag:r.tag_name,beta:r.prerelease,apk:r.assets.find(a=>a.name.endsWith('.apk'))?.browser_download_url})));
 }
 if(p==='/ci'||p==='/gh/ci'){
  const repo=q.get('repo')||'812';
  if(!/^[a-zA-Z0-9_-][\w.-]{0,90}$/.test(repo))return reply({},400);
  const path='/repos/Bloodwall333/'+repo;
  const [runs,commits]=await Promise.all([upstream(gh+path+'/actions/runs?per_page=1',60).catch(()=>null),upstream(gh+path+'/commits?per_page=1',120).catch(()=>[])]);
  const run=runs?.workflow_runs?.[0];
  return reply({commit:commits[0]?.commit.message.split('\n')[0],state:run?.conclusion||run?.status,url:run?.html_url});
 }
 return reply({error:'not_found'},404)
}
