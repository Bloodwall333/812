import {expect,it,vi,afterEach} from 'vitest';
import {cinemaAvailable,refreshFlags} from '../../src/lib/flags';
afterEach(()=>vi.unstubAllGlobals());
it('exige saúde e títulos mesmo com flag ativa ou cache positivo',async()=>{
 for(const [health,catalog,expected] of [
  [{ok:true},{results:[{id:1,title:'Teste'}]},true],
  [{ok:false},{results:[{id:1,title:'Teste'}]},false],
  [{ok:true},{enabled:false},false],
  [{ok:true},{results:[]},false],
  [{ok:true},{results:[{}]},false]
 ] as const){
  vi.stubGlobal('fetch',async(url:string)=>Response.json(url.endsWith('/flags')?{flags:{cinema:true}}:url.endsWith('/health')?{service:'812-edge',tmdb:true,...health}:catalog));
  await refreshFlags();
  expect(cinemaAvailable()).toBe(expected);
 }
});
