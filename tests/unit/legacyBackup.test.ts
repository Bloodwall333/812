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
