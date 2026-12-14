import {describe,it,expect,afterEach} from 'vitest';
import {snapshotLegacy,encodeLegacy,decodeLegacy,restoreLegacy,parseLegacy} from '../../src/lib/legacyBackup';
afterEach(()=>localStorage.clear());
describe('migration backup',()=>{
 it('round trips old data without exporting credentials or deleting stored data',()=>{
  localStorage.setItem('misanthropy.ux.threads','[{"text":"nota"}]');
  localStorage.setItem('misanthropy.clips.saved','["video"]');
  localStorage.setItem('misanthropy.ux.accounts','{"token":"secret"}');
  localStorage.setItem('misanthropy.oauth.pending','{"verifier":"secret"}');
  const saved=snapshotLegacy({v:1,notes:[]});const bytes=encodeLegacy(saved);
  expect(bytes[0]).toBe(80);expect(bytes[1]).toBe(75);
  expect(decodeLegacy(bytes.buffer)).toEqual(saved);expect(JSON.stringify(saved)).not.toContain('secret');
  expect(localStorage.getItem('misanthropy.ux.accounts')).toContain('secret');
  localStorage.removeItem('misanthropy.ux.threads');restoreLegacy(decodeLegacy(bytes.buffer));
  expect(localStorage.getItem('misanthropy.ux.threads')).toBe('[{"text":"nota"}]');
 });
 it('rejects corruption and unauthorized storage keys',()=>{
  const bytes=encodeLegacy(snapshotLegacy({v:1}));bytes[45]^=1;
  expect(()=>decodeLegacy(bytes.buffer)).toThrow();
  expect(()=>parseLegacy({format:'812bak',schema:1,state:{v:1},legacy:{'misanthropy.ux.accounts':'x'}})).toThrow();
 });
});

import {snapshotAll,restoreAll} from '../../src/lib/trainingBackup';
import {createRepository} from '../../src/lib/localRecords';
it('preserva treino e rejeita coleções não autorizadas antes de escrever',async()=>{
 const db=createRepository('workouts'),hidden=createRepository('kit-history');
 await hidden.put('item',{value:'private-input'});
 const row={skill:'Pushups',date:'2026-12-01',success:true,values:[6,7,8],unit:'reps'};
 await db.put('abc',row);
 const b=decodeLegacy(encodeLegacy(await snapshotAll({v:1})).buffer);
 expect(JSON.stringify(b)).not.toContain('private-input');
 await db.clear();await restoreAll(b);expect((await db.list())[0].payload).toEqual(row);
 await expect(restoreAll({...b,training:Object.assign(b.training!,{vault:[]})})).rejects.toThrow();
 expect((await db.list())[0].payload).toEqual(row)
});
