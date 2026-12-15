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
// Fixed windows per isolate. No raw IPs or counters in KV.
const counts=new Map();
export async function retryAfter(req,search=false,scope='api',maximum=60){
 const now=Date.now(),ip=req.headers.get('CF-Connecting-IP')||'local';
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(Math.floor(now/3600000)+':'+ip));
 const id=Array.from(new Uint8Array(hash).slice(0,12)).join('-');
 for(const [span,max] of search?[[60000,60],[3600000,20]]:[[60000,maximum]]){
  const key=scope+':'+span+':'+id,until=(Math.floor(now/span)+1)*span;
  let counter=counts.get(key);
  if(!counter||counter.until<=now){
   if(counts.size>=10000)for(const [k,v] of counts)if(v.until<=now)counts.delete(k);
   if(counts.size>=10000)return 60;
   counts.set(key,counter={until,count:0});
  }
  if(++counter.count>max)return Math.max(1,Math.ceil((until-now)/1000));
 }
 return 0;
}
export async function admit(req,_env,search=false){return !await retryAfter(req,search)}
