import {it,expect,vi} from 'vitest';
import worker from '../src/index.js';
import {catalogue} from '../src/catalogue.js';
import {retryAfter} from '../src/limit.js';
const req=(path,ip='127.0.0.1')=>new Request('https://edge.example'+path,{headers:{Origin:'https://localhost','CF-Connecting-IP':ip}});
it('exige origem, flag e chave',async()=>{
 const path='/tmdb/trending';
 expect((await worker.fetch(new Request('https://edge.example'+path),{})).status).toBe(403);
 expect(await (await worker.fetch(req(path),{})).json()).toEqual({error:'disabled'});
 const env={EDGE_KV:{get:async()=>({cinema:true})}};
 expect(await (await worker.fetch(req(path),env)).json()).toEqual({error:'key_missing'});
 expect((await worker.fetch(req('/imgs/yt/a'),env)).status).toBe(404);
});
it('limita buscas e chamadas por IP',async()=>{
 for(const [ip,max,search] of [['1.2.3.4',20,true],['1.2.3.5',60,false]]){
  for(let i=0;i<max;i++)expect(await retryAfter(req('/',ip),search)).toBe(0);
  expect(await retryAfter(req('/',ip),search)).toBeGreaterThan(0);
 }
});
it('normaliza busca e só acessa provedores de catálogo conhecidos',async()=>{
 const memory=new Map(),cache={match:async k=>memory.get(k.url)?.clone(),put:async(k,v)=>memory.set(k.url,v)};
 const env={YT_KEY:'youtube-test',TMDB_TOKEN:'tmdb-test',LASTFM_KEY:'fm-test'};
 const fetcher=vi.fn(async()=>Response.json({items:[]}));
 for(const p of ['/yt/search?q=São%20Paulo','/yt/search?q=sao%20%20paulo','/tmdb/trending','/lastfm/br'])expect((await catalogue(req(p),env,cache,fetcher)).status).toBe(200);
 expect(fetcher.mock.calls.map(([url])=>new URL(url).hostname)).toEqual(['www.googleapis.com','api.themoviedb.org','ws.audioscrobbler.com']);
 expect([...memory.keys()].join('')).not.toContain('fm-test');
});
it('classifica a cota',async()=>{
 const r=await catalogue(req('/yt/trending'),{YT_KEY:'fake-key'},null,async()=>Response.json({error:{errors:[{reason:'quotaExceeded'}]}},{status:403}));
 expect(await r.json()).toEqual({error:'provider_quota'});
});
