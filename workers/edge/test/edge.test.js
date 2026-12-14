import {describe,it,expect} from 'vitest';
import {env} from 'cloudflare:test';
import worker from '../src/index.js';
const req=(path,init)=>new Request('https://edge.example'+path,init);
describe('edge',()=>{
 it('enforces the KV crash window and validates preflight',async()=>{
  const allowed=await worker.fetch(req('/flags',{method:'OPTIONS',headers:{Origin:'https://localhost','Access-Control-Request-Method':'GET'}}),env);
  expect(allowed.status).toBe(204);expect(allowed.headers.get('Access-Control-Allow-Origin')).toBe('https://localhost');
  const configured={EDGE_KV:env.EDGE_KV,CRASH_TOKEN:'test-secret',TELEGRAM_BOT_TOKEN:'test',TELEGRAM_CHAT_ID:'test'};
  await env.EDGE_KV.put('flags','{"remoteCrash":true}');
  const slot='rate:crash:'+Math.floor(Date.now()/300000);await env.EDGE_KV.put(slot,'1');
  const result=await worker.fetch(req('/crash',{method:'POST',headers:{Authorization:'Bearer test-secret','Content-Type':'application/json'},body:JSON.stringify({version:'1.0.51',screen:'home',code:'render',fingerprint:'b'.repeat(64)})}),configured);
  expect(result.status).toBe(429);expect(result.headers.get('Retry-After')).toBe('300');
 });
 it('health and flags without secrets',async()=>{expect(await (await worker.fetch(req('/health'),env)).json()).toMatchObject({ok:true,kv:true,crashConfigured:false});await env.EDGE_KV.put('flags',JSON.stringify({cinema:true,unknown:true,remoteCrash:true}));expect(await (await worker.fetch(req('/flags'),env)).json()).toEqual({schema:1,flags:{cinema:true,ai:false,dev:false,calistenia:false,kit_v2:false,busca_universal:false,remoteCrash:false}});});
 it('restricts routes and CORS',async()=>{expect((await worker.fetch(req('/anything'),env)).status).toBe(404);expect((await worker.fetch(req('/flags',{headers:{Origin:'https://evil.example'}}),env)).status).toBe(403);const r=await worker.fetch(req('/flags',{headers:{Origin:'https://localhost'}}),env);expect(r.headers.get('Access-Control-Allow-Origin')).toBe('https://localhost');expect((await worker.fetch(req('/flags',{method:'POST'}),env)).status).toBe(405);});
 it('fails closed before crash setup and validates authenticated bodies',async()=>{expect((await worker.fetch(req('/crash',{method:'POST'}),env)).status).toBe(503);const configured={EDGE_KV:env.EDGE_KV,CRASH_TOKEN:'test-secret',TELEGRAM_BOT_TOKEN:'test',TELEGRAM_CHAT_ID:'test'};expect((await worker.fetch(req('/crash',{method:'POST'}),configured)).status).toBe(401);await env.EDGE_KV.put('flags','{"remoteCrash":true}');const headers={Authorization:'Bearer test-secret','Content-Type':'application/json'};expect((await worker.fetch(req('/crash',{method:'POST',headers,body:'x'.repeat(4097)}),configured)).status).toBe(413);expect((await worker.fetch(req('/crash',{method:'POST',headers,body:'{"message":"private"}'}),configured)).status).toBe(400);const fingerprint='a'.repeat(64);await env.EDGE_KV.put('crash:'+fingerprint,'1');const r=await worker.fetch(req('/crash',{method:'POST',headers,body:JSON.stringify({version:'1.0.51',screen:'home',code:'render',fingerprint})}),configured);expect(await r.json()).toEqual({ok:true,duplicate:true});});
});
