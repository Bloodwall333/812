export function imageURL(url){
 const path=url.pathname.slice(6);
 if(!url.pathname.startsWith('/imgs/')||url.search)return null;
 if(/^tmdb\/(w92|w185|w342|w500|w780|w1280|original)\/[\w-]{1,100}\.(jpg|jpeg|png|webp|avif|gif)$/.test(path))return 'https://image.tmdb.org/t/p/'+path.slice(5);
 if(/^yt\/[\w-]{11}\/(maxresdefault|hqdefault)\.jpg$/.test(path))return 'https://i.ytimg.com/vi/'+path.slice(3);
 if(/^avatar\/[\w.=-]{1,240}$/.test(path))return 'https://yt3.ggpht.com/'+path.slice(7);
 return null;
}
export async function imageResponse(url){
 const upstream=imageURL(url);
 if(!upstream)return new Response(null,{status:404});
 const ttl=url.pathname.startsWith('/imgs/tmdb/')?604800:86400;
 const key=new Request(url.origin+url.pathname);
 const cache=globalThis.caches?.default;
 try{const hit=await cache?.match(key);if(hit)return hit}catch{}
 try{
  const res=await fetch(upstream,{cf:{cacheTtl:ttl,cacheEverything:true},redirect:'error',signal:AbortSignal.timeout(5500)});
  const mime=(res.headers.get('Content-Type')||'').split(';')[0].trim().toLowerCase();
  if(!res.ok||!res.body||!/^image\/(jpeg|png|webp|avif|gif)$/.test(mime))return new Response(null,{status:404});
  if(Number(res.headers.get('Content-Length'))>2000000)return new Response(null,{status:413});
  const reader=res.body.getReader(),chunks=[];let n=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>2000000){await reader.cancel();return new Response(null,{status:413})}chunks.push(value)}}finally{reader.releaseLock()}
  const out=new Response(new Blob(chunks),{headers:{'Content-Type':mime,'Cache-Control':'public, max-age='+ttl+(ttl===604800?', immutable':''),'Access-Control-Allow-Origin':'*','X-Content-Type-Options':'nosniff'}});
  try{await cache?.put(key,out.clone())}catch{}
  return out;
 }catch{return new Response(null,{status:502})}
}
