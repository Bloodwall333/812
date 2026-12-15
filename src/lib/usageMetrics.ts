type Counts={total:number;success:number;failed:number;latencySum:number};
export type UsageSnapshot=Counts&{day:string;routes:Record<string,Counts>};
const key='812.usage.device.v1';
const empty=():Counts=>({total:0,success:0,failed:0,latencySum:0});
const day=(now=Date.now())=>new Date(now).toISOString().slice(0,10);
export function routeGroup(path:string){
 const p=path.split('?')[0];
 if(p.startsWith('/imgs/'))return 'Imagens';
 if(p.startsWith('/tmdb/'))return 'Cinema';
 if(p.startsWith('/yt/'))return 'YouTube';
 if(p.startsWith('/lastfm/'))return 'Música';
 if(p.startsWith('/gh/')||p==='/ci')return 'GitHub';
 if(p==='/bots')return 'Bots';
 if(p==='/health'||p==='/flags'||p==='/usage')return 'Serviço';
 if(p==='/meteo'||p==='/overpass')return 'Mapas';
 return 'Outros';
}
const labels=['Imagens','Cinema','YouTube','Música','GitHub','Bots','Serviço','Mapas','Outros'];
let current:UsageSnapshot|undefined;
function valid(v:unknown):v is Counts{
 if(!v||typeof v!=='object')return false;
 const n=v as Counts;
 return [n.total,n.success,n.failed,n.latencySum].every(x=>Number.isFinite(x)&&x>=0)&&n.total===n.success+n.failed;
}
export function getUsageSnapshot(now=Date.now()):UsageSnapshot{
 const date=day(now);
 if(current?.day===date)return current;
 const fresh={day:date,...empty(),routes:{}} as UsageSnapshot;
 try{
  const x=JSON.parse(localStorage.getItem(key)||'null') as UsageSnapshot|null;
  if(x?.day===date&&valid(x)&&x.routes&&typeof x.routes==='object'){
   current={day:date,total:x.total,success:x.success,failed:x.failed,latencySum:x.latencySum,routes:Object.fromEntries(Object.entries(x.routes).filter(([k,v])=>labels.includes(k)&&valid(v)))};
   return current;
  }
 }catch{/* storage unavailable */}
 return current=fresh;
}
export function recordEdgeRequest(path:string,status:number,ms:number,now=Date.now()){
 const snapshot=getUsageSnapshot(now);
 const group=routeGroup(path),duration=Number.isFinite(ms)?Math.max(0,Math.min(60000,Math.round(ms))):0;
 const ok=status>=200&&status<400;
 for(const row of [snapshot,snapshot.routes[group]??=empty()]){
  row.total++;if(ok)row.success++;else row.failed++;
  row.latencySum+=duration;
 }
 try{localStorage.setItem(key,JSON.stringify(snapshot))}catch{}
 if(typeof window!=='undefined')window.dispatchEvent(new Event('812:usage'));
}
