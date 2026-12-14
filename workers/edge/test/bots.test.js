import {it,expect,vi} from 'vitest';
import {env} from 'cloudflare:test';
import {heartbeat,offline} from '../src/services.js';
it('autentica, bloqueia replay e envia um alerta por queda',async()=>{
 const cfg={EDGE_KV:env.EDGE_KV,HB_SECRET_PIX:'fixture',TG_CRASH_CHAT:'fixture',TG_CRASH_TOKEN:'fixture'};
 const t=1800000000,body=JSON.stringify({uptime:42,memory:48,version:'1.0'});
 const req=s=>new Request('https://edge.example/hb/pix',{method:'POST',body,headers:{'X-812-Time':String(t),'X-812-Signature':s}});
 const enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode('fixture'),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const sig=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode('pix.'+t+'.'+body))),x=>x.toString(16).padStart(2,'0')).join('');
 expect((await heartbeat(req('a'.repeat(64)),cfg,'pix',t*1000)).status).toBe(401);
 expect((await heartbeat(req(sig),cfg,'pix',t*1000)).ok).toBe(true);
 expect((await heartbeat(req(sig),cfg,'pix',t*1000)).status).toBe(409);
 const send=vi.fn(async()=>({ok:true}));for(const n of [1,301,600])await offline(cfg,(t+n)*1000,send);
 expect(send).toHaveBeenCalledTimes(1);
})
