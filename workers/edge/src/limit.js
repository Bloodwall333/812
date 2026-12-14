export async function limitedBody(response){
 if(Number(response.headers.get('Content-Length'))>2000000)throw Error('size');
 const reader=response.body.getReader(), decoder=new TextDecoder();
 let size=0,text='';
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done)return text+decoder.decode();
   if((size+=value.length)>2000000){await reader.cancel();throw Error('size')}
   text+=decoder.decode(value,{stream:true});
  }
 }finally{reader.releaseLock()}
}
// Only the hashed network identifier lives in KV. Batch counters by isolate to limit KV writes.
const counts=new Map();
export async function admit(req,env,search=false){
 const now=Date.now(), slot=Math.floor(now/60000),ip=req.headers.get('CF-Connecting-IP')||'local';
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(slot+':'+ip));
 const id='limit:'+slot+':'+Array.from(new Uint8Array(hash).slice(0,12)).join('-');
 if(counts.size>3000)counts.clear();
 const n=(counts.get(id)||0)+1;counts.set(id,n);
 if(n>90)return false;
 if(n===1&&await env.EDGE_KV.get(id))return false;
 if(n===90)await env.EDGE_KV.put(id,'1',{expirationTtl:120});
 if(search){
  const key='search:'+Math.floor(now/86400000);
  const used=Math.max(counts.get(key)||0,Number(await env.EDGE_KV.get(key)||0));
  if(used>=80)return false;
  counts.set(key,used+1);await env.EDGE_KV.put(key,String(used+1),{expirationTtl:90000});
 }
 return true;
}
