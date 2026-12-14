export const EDGE_URL='https://812-edge.kenedyreichskonkordat.workers.dev';
export async function edge<T>(path:string,signal?:AbortSignal):Promise<T>{
 if(!/^\/[a-z]/.test(path))throw Error('Rota inválida');
 const c=new AbortController(),stop=()=>c.abort(),timer=setTimeout(stop,21000);
 if(signal?.aborted)stop();
 signal?.addEventListener('abort',stop);
 try{
  const r=await fetch(EDGE_URL+path,{signal:c.signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
  if(!r.ok)throw Error(r.status===429?'Limite temporário. Tente de novo mais tarde.':'Serviço indisponível. Tente novamente.');
  return await r.json() as T;
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',stop)}
}
