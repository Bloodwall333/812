import {it,expect,vi} from 'vitest';
import {catalogue,catalogueRoute} from '../src/catalogue.js';
const req=p=>new Request('https://edge.example'+p);
it('restringe os dados do player a rotas oficiais e identificadores válidos',()=>{
 expect(catalogueRoute(req('/yt/comments?id=abcdefghijk&page=CAUQAA').url)).toMatchObject({path:'/commentThreads',params:{videoId:'abcdefghijk',order:'relevance',pageToken:'CAUQAA'}});
 expect(catalogueRoute(req('/yt/uploads?playlist=UU'+'a'.repeat(22)).url)).toMatchObject({path:'/playlistItems'});
 for(const path of ['/yt/comments?id=bad','/yt/comments?id=abcdefghijk&url=https://example.com','/yt/uploads?playlist=bad','/yt/comments?id=abcdefghijk&page=a%2Fb'])expect(catalogueRoute(req(path).url)).toBeNull();
});
it('rotaciona a chave somente ao esgotar a cota e preserva o cache sem credenciais',async()=>{
 const quota=()=>new Response(JSON.stringify({error:{errors:[{reason:'quotaExceeded'}]}}),{status:403});
 const fetcher=vi.fn().mockImplementationOnce(async()=>quota()).mockImplementationOnce(async()=>new Response('{"items":[]}'));
 const cache={match:vi.fn(async()=>undefined),put:vi.fn(async()=>{})};
 const result=await catalogue(req('/yt/comments?id=abcdefghijk'),{YT_KEY:'fixture-primary-key',YT_KEY_2:'fixture-secondary-key'},cache,fetcher);
 expect(result.status).toBe(200);
 expect(fetcher.mock.calls[0][1].headers['X-Goog-Api-Key']).toBe('fixture-primary-key');
 expect(fetcher.mock.calls[1][1].headers['X-Goog-Api-Key']).toBe('fixture-secondary-key');
 expect(cache.match.mock.calls[0][0].url).not.toContain('fixture');
 expect(cache.put.mock.calls[0][0].url).not.toContain('fixture');
 const denied=vi.fn(async()=>new Response('{"error":{"errors":[{"reason":"forbidden"}]}}',{status:403}));
 expect((await catalogue(req('/yt/comments?id=abcdefghijk'),{YT_KEY:'fixture-primary-key',YT_KEY_2:'fixture-secondary-key'},undefined,denied)).status).toBe(502);
 expect(denied).toHaveBeenCalledTimes(1);
});
