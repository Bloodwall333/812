import {it,expect} from 'vitest';
// @ts-expect-error JavaScript client is intentionally standalone
import {signHeartbeat} from '../../tools/heartbeat/heartbeat.js';
// @ts-expect-error Worker uses standalone JavaScript
import {heartbeat} from '../../workers/edge/src/services.js';
it('cliente assina o corpo que o Worker verifica',async()=>{
 const stamp='1800000000',body=JSON.stringify({uptime:42,memory:48,version:'1.0',error:null});
 const rows=new Map<string,string>();
 const cfg={HB_SECRET_PIX:'fixture',EDGE_KV:{get:async(k:string)=>JSON.parse(rows.get(k)||'null'),put:async(k:string,v:string)=>{rows.set(k,v)}}};
 const request=(sig:string)=>new Request('https://example.test/hb/pix',{method:'POST',body,headers:{'X-812-Time':stamp,'X-812-Signature':sig}});
 const sig=signHeartbeat('pix',stamp,body,'fixture');
 expect((await heartbeat(request(sig),cfg,'pix',+stamp*1000)).status).toBe(200);
 expect((await heartbeat(request('0'.repeat(64)),cfg,'pix',+stamp*1000)).status).toBe(401);
 expect((await heartbeat(request(sig),cfg,'pix',+stamp*1000+91000)).status).toBe(401);
});
