import {expect,it,vi,afterEach} from 'vitest';
import {edge,edgeMessage,EdgeError,quotaReset} from '../../src/lib/edge';
afterEach(()=>vi.unstubAllGlobals());
it('usa a meia-noite do Pacífico mesmo no horário de verão',()=>{
 expect(quotaReset(Date.parse('2026-07-03T17:00Z'))).toBe('04:00');
 expect(quotaReset(Date.parse('2026-12-03T17:00Z'))).toBe('05:00');
});
it('não repete erro de cota',async()=>{
 const f=vi.fn(async()=>Response.json({error:'provider_quota'},{status:429}));vi.stubGlobal('fetch',f);
 await expect(edge('/yt/trending')).rejects.toMatchObject({kind:'provider_quota'});
 expect(f).toHaveBeenCalledTimes(1);
});
it('repete uma vez o GET com falha temporária',async()=>{
 const f=vi.fn().mockResolvedValueOnce(Response.json({error:'provider_unavailable'},{status:502})).mockResolvedValueOnce(Response.json({ok:true}));
 vi.stubGlobal('fetch',f);expect(await edge('/health')).toEqual({ok:true});expect(f).toHaveBeenCalledTimes(2);
});
it('respeita cancelamento',async()=>{
 const c=new AbortController();c.abort();await expect(edge('/health',c.signal)).rejects.toMatchObject({name:'AbortError'});
});
it('explica os erros em português',()=>{
 for(const kind of ['offline','timeout','unreachable','disabled','key_missing','provider_unavailable','provider_quota','rate_limited','origin_denied','not_found','bad_request'] as const)expect(edgeMessage(new EdgeError(kind))).toMatch(/[áãéíóúç]|agora|encontrado|busca|responder|servidor|aplicativo/i);
});
