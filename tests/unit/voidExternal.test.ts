import { describe,it,expect } from 'vitest';
import { EXTERNAL_SPECS, EXTERNAL_TOOLS } from '../../src/lib/voidExternal';
describe('Vendored Void tools',()=>{
 it('contains over 200 unique operations with upstream provenance',()=>{
  expect(EXTERNAL_TOOLS.length).toBeGreaterThan(200);
  expect(new Set(EXTERNAL_TOOLS.map(t=>t.id)).size).toBe(EXTERNAL_TOOLS.length);
  expect(EXTERNAL_TOOLS.every(t=>t.upstream?.blob.length===40)).toBe(true);
 });
 for(const [i,spec] of EXTERNAL_SPECS.entries()){
  it(spec.lib+' '+spec.id,async()=>{
   const input=Object.fromEntries(spec.fields.map((f,j)=>['a'+j,f[2]]));
   const r=await EXTERNAL_TOOLS[i].run(input);
   expect(r.kind).toBe('text');
  });
 }
 it('converts numeric strings and rejects nonnumeric arrays',async()=>{
  const tool=EXTERNAL_TOOLS.find(t=>t.id==='ext-lodash-tonumber')!;
  expect(await tool.run({a0:'"42.5"'})).toEqual({kind:'text',text:'42.5'});
  await expect(tool.run({a0:'[1,2,3]'})).rejects.toThrow('Entrada não representa um número válido.');
 });
 it('calculates high precision decimal addition',async()=>{
  const t=EXTERNAL_TOOLS.find(t=>t.id==='ext-decimal-add')!;
  expect(await t.run({a0:'0.1',a1:'0.2'})).toEqual({kind:'text',text:'0.3'});
 });
 it('rejects unsafe object keys and oversized sequences',async()=>{
  await expect(EXTERNAL_TOOLS.find(t=>t.id==='ext-lodash-keys')!.run({a0:'{"__proto__":1}'})).rejects.toThrow();
  await expect(EXTERNAL_TOOLS.find(t=>t.id==='ext-lodash-range')!.run({a0:'0',a1:'1000000',a2:'1'})).rejects.toThrow();
 });
});
