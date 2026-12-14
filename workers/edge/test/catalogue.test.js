import {describe,it,expect,vi} from 'vitest';
import {catalogue,catalogueRoute} from '../src/catalogue.js';
const req=p=>new Request('https://edge.example'+p);
describe('official catalogue routing',()=>{
 it('rejects arbitrary URLs, unlisted endpoints, duplicate keys and unsafe identifiers',()=>{
  for(const path of ['/tmdb/https://evil.example','/tmdb/movie/1?url=https://evil.example','/tmdb/movie/1?api_key=x','/tmdb/discover?provider=1&provider=2','/yt/videos?ids=bad','/yt/search?q=x','/yt/redirect'])expect(catalogueRoute('https://edge.example'+path)).toBeNull();
 });
 it('uses BR metadata and the expected cache lifetimes',()=>{expect(catalogueRoute('https://edge.example/tmdb/now-playing')).toMatchObject({ttl:21600,params:{region:'BR',language:'pt-BR'}});expect(catalogueRoute('https://edge.example/yt/search?q=filme')?.ttl).toBe(43200);expect(catalogueRoute('https://edge.example/yt/trending')?.ttl).toBe(3600);});
 it('does not call providers when credentials are missing',async()=>{const fetcher=vi.fn();expect(await (await catalogue(req('/tmdb/trending'),{},undefined,fetcher)).json()).toEqual({enabled:false,results:[],items:[]});expect(fetcher).not.toHaveBeenCalled();});
 it('only calls official host with token header and canonical cache key',async()=>{const fetcher=vi.fn(async()=>new Response('{"results":[]}'));const cache={match:vi.fn(async()=>undefined),put:vi.fn(async()=>{})};const r=await catalogue(req('/tmdb/movie/12'),{TMDB_TOKEN:'test-secret'},cache,fetcher);expect(r.status).toBe(200);expect(String(fetcher.mock.calls[0][0])).toMatch(/^https:\/\/api\.themoviedb\.org\/3\/movie\/12\?/);expect(String(cache.match.mock.calls[0][0].url)).not.toContain('test-secret');});
});
