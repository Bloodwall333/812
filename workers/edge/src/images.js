export function imageURL(url){
 const path=url.pathname.slice(6);
 if(url.search)return null;
 if(/^tmdb\/(w92|w185|w342|w500|w780|original)\/[\w-]{1,100}\.(jpg|png|webp)$/.test(path))return 'https://image.tmdb.org/t/p/'+path.slice(5);
 if(/^yt\/[\w-]{11}\/(maxresdefault|hqdefault)\.jpg$/.test(path))return 'https://i.ytimg.com/vi/'+path.slice(3);
 if(/^avatar\/[\w.=-]{1,240}$/.test(path))return 'https://yt3.ggpht.com/'+path.slice(7);
 return null;
}
export async function imageResponse(url,origin){
 const upstream=imageURL(url);
 if(!upstream)return new Response(null,{status:404});
 const res=await fetch(upstream,{cf:{cacheTtl:86400,cacheEverything:true},redirect:'error',signal:AbortSignal.timeout(8000)});
 const mime=res.headers.get('Content-Type')||'';
 if(!res.ok||!/^image\/(jpeg|png|webp)$/.test(mime)||Number(res.headers.get('Content-Length'))>2000000)return new Response(null,{status:404});
 const reader=res.body.getReader(),chunks=[];let n=0;
 for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>2000000){await reader.cancel();return new Response(null,{status:413})}chunks.push(value)}
 return new Response(new Blob(chunks),{headers:{'Content-Type':mime,'Cache-Control':'public,max-age=86400','Vary':'Origin','Access-Control-Allow-Origin':origin||'https://localhost','X-Content-Type-Options':'nosniff'}});
}
