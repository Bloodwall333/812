import { Capacitor, registerPlugin } from '@capacitor/core';

export type Collection = 'kit-history' | 'kit-favorites' | 'workouts' | 'routines' | 'parks' | 'skills' | 'cinema' | 'videos' | 'repos' | 'prompts' | 'pain';
export type RecordValue = Record<string, unknown>;
export interface LocalRecord<T extends RecordValue> { id: string; payload: T; updated: number }
export interface Page { limit?: number; offset?: number }
export interface StorageCapabilities { version: string; fts5: boolean; fts4: boolean; trigram: boolean }
export interface RecordRepository<T extends RecordValue> {
  put(id: string, payload: T): Promise<void>;
  list(page?: Page): Promise<LocalRecord<T>[]>;
  remove(id: string): Promise<void>;
  clear(): Promise<void>;
}
interface NativeRecords {
  restoreTraining(options:{data:unknown}):Promise<void>;
  refreshTraining(options:{titles:string[];streak:number}):Promise<void>;
  indexDocuments(o:{documents:unknown[];begin:boolean;end:boolean}):Promise<void>;
  lookup(o:{query:string}):Promise<{ids:string[]}>;
  capabilities(): Promise<StorageCapabilities>;
  put(options: { collection: Collection; id: string; payload: string }): Promise<void>;
  list(options: { collection: Collection; limit: number; offset: number }): Promise<{rows: {id: string; payload: string; updated: number}[]}>;
  remove(options: {collection: Collection; id: string}): Promise<void>;
  clear(options: {collection: Collection}): Promise<void>;
}
interface NativeSecrets {
  set(options: { name: string; value: string }): Promise<void>;
  get(options: { name: string }): Promise<{ found: boolean; value?: string }>;
  remove(options: { name: string }): Promise<void>;
}
export const records = registerPlugin<NativeRecords>('LocalRecords');
const secrets = registerPlugin<NativeSecrets>('Secrets');
const native = () => Capacitor.getPlatform() === 'android';
const memory = new Map<Collection, Map<string, {id: string; payload: string; updated: number}>>();
function validId(id: string) {
  if (!/^[A-Za-z0-9_.:-]{1,128}$/.test(id)) throw new Error('Identificador inválido');
}
function encode(value: RecordValue): string {
  const payload = JSON.stringify(value);
  if (!payload || payload.length > 262144 || !payload.startsWith('{')) throw new Error('Registro inválido');
  return payload;
}
function pageOf(page: Page = {}) {
  const limit = Number.isFinite(page.limit) ? Math.max(1, Math.min(100, Math.trunc(page.limit!))) : 50;
  const offset = Number.isFinite(page.offset) ? Math.max(0, Math.min(2147483647, Math.trunc(page.offset!))) : 0;
  return {limit, offset};
}
export async function storageCapabilities(): Promise<StorageCapabilities> {
  if (native()) return records.capabilities();
  return {version: 'memory', fts5: false, fts4: false, trigram: false};
}
/** Browser fallback is deliberately ephemeral. Native errors are never silently downgraded. */
export function createRepository<T extends RecordValue>(collection: Collection): RecordRepository<T> {
  if (!memory.has(collection)) memory.set(collection, new Map());
  const local = memory.get(collection)!;
  const notify=()=>{if(typeof window==='undefined')return;
    if(['prompts','repos','cinema'].includes(collection))window.dispatchEvent(new Event('812:records'));
    if(['routines','workouts','parks'].includes(collection))window.dispatchEvent(new Event('812:training'))
  };
  return {
    async put(id, value) {
      validId(id);
      const payload = encode(value);
      if (native()) {await records.put({collection,id,payload});notify();return}notify();
      local.set(id, {id,payload,updated:Date.now()});
    },
    async list(page) {
      const {limit, offset} = pageOf(page);
      const rows = native() ? (await records.list({collection,limit,offset})).rows :
        [...local.values()].sort((a,b) => b.updated-a.updated || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).slice(offset,offset+limit);
      return rows.map(row => {
        if (typeof row.payload !== 'string') throw new Error('Registro inválido');
        return {id:row.id,updated:row.updated,payload:JSON.parse(row.payload) as T};
      });
    },
    async remove(id) {
      validId(id);
      if (native()) {await records.remove({collection,id});notify();return}notify();
      local.delete(id);
    },
    async clear() {
      if (native()) {await records.clear({collection});notify();return}notify();
      local.clear();
    }
  };
}
function requireVault(name: string) {
  if (!native()) throw new Error('Cofre disponível somente no Android');
  if (!/^[A-Za-z0-9_-]{1,96}$/.test(name)) throw new Error('Identificador inválido');
}
export const vault = {
  async set(name: string, value: string): Promise<void> {
    requireVault(name);
    if (new TextEncoder().encode(value).length > 65536) throw new Error('Valor excede o limite');
    await secrets.set({name,value});
  },
  async get(name: string): Promise<string | null> {
    requireVault(name);
    const result = await secrets.get({name});
    if (!result.found) return null;
    if (typeof result.value !== 'string') throw new Error('Registro do cofre inválido');
    return result.value;
  },
  async remove(name: string): Promise<void> {
    requireVault(name);
    await secrets.remove({name});
  }
};
