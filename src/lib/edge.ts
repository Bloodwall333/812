import {recordEdgeRequest} from './usageMetrics';
import config from '../../config/edge.json' with {type:'json'};
export const EDGE_URL=config.url;
const kinds=['offline','timeout','unreachable','disabled','key_missing','provider_unavailable','provider_quota','rate_limited','origin_denied','not_found','bad_request'] as const;
export type EdgeKind=typeof kinds[number];
export class EdgeError extends Error{
 constructor(public kind:EdgeKind,public status=0,public retryAfter?:number){super(kind);this.name='EdgeError'}
}
export function quotaReset(now=Date.now()){
 const fmt=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',day:'numeric'});
 const today=fmt.format(now);
 let low=now,high=now+26*3600000;
 while(high-low>500){const mid=Math.floor((low+high)/2);if(fmt.format(mid)===today)low=mid;else high=mid}
 return new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'}).format(high);
}
export function edgeMessage(e:EdgeError,provider='TMDB'){
 switch(e.kind){
 case 'offline':return 'Sem internet agora.';
 case 'timeout':return 'O servidor demorou para responder.';
 case 'unreachable':return 'Não consegui falar com o servidor do Misanthropy.';
 case 'disabled':return 'O catálogo está desligado no servidor.';
 case 'key_missing':return 'Falta configurar a chave do catálogo no servidor.';
 case 'provider_unavailable':return 'O '+provider+' não respondeu agora.';
 case 'provider_quota':return 'O limite diário do YouTube acabou. Volta às '+quotaReset()+'.';
 case 'rate_limited':return 'Muitas buscas seguidas. Tenta de novo em '+(e.retryAfter??60)+' s.';
 case 'origin_denied':return 'O servidor não reconheceu a origem do aplicativo.';
 case 'not_found':return 'Conteúdo não encontrado.';
 case 'bad_request':return 'Confira o termo da busca.';
 }
}
export type Health={ok:boolean;service:string;schema:number;sha:string;kv:boolean;tmdb:boolean;yt:boolean;lastfm:boolean;crashConfigured:boolean;flags:{cinema:boolean}};
export const edgeStatus:{url:string;health?:Health;lastError?:{kind:EdgeKind;status:number;at:number}}={url:EDGE_URL};
export async function health(signal?:AbortSignal){
 const h=await edge<Health>('/health',signal);
 if(h.service!=='812-edge')throw new EdgeError('unreachable');
 return edgeStatus.health={ok:h.ok===true,service:'812-edge',schema:Number(h.schema),sha:/^[a-f0-9]{7,40}$/.test(h.sha)?h.sha:'',kv:h.kv===true,tmdb:h.tmdb===true,yt:h.yt===true,lastfm:h.lastfm===true,crashConfigured:h.crashConfigured===true,flags:{cinema:h.flags?.cinema===true}};
}
function pause(signal?:AbortSignal){
 return new Promise<void>((resolve,reject)=>{
  const stop=()=>{clearTimeout(id);reject(new DOMException('Cancelado','AbortError'))};
  const id=setTimeout(()=>{signal?.removeEventListener('abort',stop);resolve()},600+Math.random()*240);
  if(signal?.aborted)stop();else signal?.addEventListener('abort',stop,{once:true});
 });
}
export async function edge<T>(path:string,signal?:AbortSignal):Promise<T>{
 if(!/^\/[a-z]/.test(path))throw new EdgeError('bad_request');
 for(let attempt=0;;attempt++){
  const start=performance.now(),c=new AbortController(),stop=()=>c.abort(),timer=setTimeout(stop,8000);
  const combined=signal&&AbortSignal.any?AbortSignal.any([signal,c.signal]):c.signal;
  if(combined===c.signal)signal?.addEventListener('abort',stop,{once:true});
  let attempted=false,counted=false;
  try{
   if(signal?.aborted)throw new DOMException('Cancelado','AbortError');
   if(globalThis.navigator?.onLine===false)throw new EdgeError('offline');
   attempted=true;
   const r=await fetch(EDGE_URL+path,{signal:combined,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
   const data=await r.json();
   recordEdgeRequest(path,r.status,performance.now()-start);counted=true;
   if(!r.ok)throw new EdgeError(kinds.includes(data?.error)?data.error:r.status===429?'rate_limited':'unreachable',r.status,Number(r.headers.get('Retry-After'))||undefined);
   return data as T;
  }catch(err){
   if(attempted&&!counted&&!signal?.aborted)recordEdgeRequest(path,0,performance.now()-start);
   if(signal?.aborted)throw new DOMException('Cancelado','AbortError');
   const e=err instanceof EdgeError?err:new EdgeError(c.signal.aborted?'timeout':globalThis.navigator?.onLine===false?'offline':'unreachable');
   edgeStatus.lastError={kind:e.kind,status:e.status,at:Date.now()};
   if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('edge:error',{detail:{kind:e.kind,status:e.status,ms:performance.now()-start}}));
   if(attempt||['disabled','key_missing','provider_quota','rate_limited'].includes(e.kind)||!(e.status>=500||['timeout','unreachable'].includes(e.kind)))throw e;
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',stop)}
  await pause(signal);
 }
}
