// Versioned migration archive. Only non-credential keys are exported; old values remain on-device.
export const LEGACY_DATA_KEYS = [
 'misanthropy.clips.v3','misanthropy.clips.v4','misanthropy.clips.saved','misanthropy.clips.seen','misanthropy.clips.spin','misanthropy.clips.used',
 'misanthropy.ux.threads','misanthropy.ux.replies','misanthropy.ux.seen','misanthropy.ux.tg','misanthropy.ux.order',
] as const;
const keys = new Set<string>(LEGACY_DATA_KEYS);
export interface LegacyBackup { training?:import('./trainingBackup').TrainingBackup; format:'812bak'; schema:1; state:Record<string,unknown>; legacy:Record<string,string> }
type StorageIO=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
export function snapshotLegacy(state:Record<string,unknown>,storage:StorageIO=localStorage):LegacyBackup {
 const legacy:Record<string,string>={};
 for(const k of LEGACY_DATA_KEYS){const value=storage.getItem(k);if(value!==null)legacy[k]=value;}
 return {format:'812bak',schema:1,state,legacy};
}
export function parseLegacy(value:unknown):LegacyBackup{
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Backup inválido');
 const b=value as Partial<LegacyBackup>;
 if(b.format!=='812bak'||b.schema!==1||!b.state||typeof b.state!=='object'||Array.isArray(b.state)||b.state.v!==1||!b.legacy||typeof b.legacy!=='object'||Array.isArray(b.legacy))throw Error('Formato ou versão incompatível');
 for(const [k,v] of Object.entries(b.legacy))if(!keys.has(k)||typeof v!=='string')throw Error('Chave de backup não permitida');
 return b as LegacyBackup;
}
// Only restore explicitly included keys; never delete old data, and roll back if quota is exhausted.
export function restoreLegacy(backup:LegacyBackup,storage:StorageIO=localStorage){
 const valid=parseLegacy(backup);const previous=new Map<string,string|null>();
 try{for(const [k,v] of Object.entries(valid.legacy)){previous.set(k,storage.getItem(k));storage.setItem(k,v);}}
 catch(e){for(const [k,v] of previous)try{v===null?storage.removeItem(k):storage.setItem(k,v);}catch{/* retain readable data */}throw e;}
}
const MAX=20*1024*1024;
const NAME=new TextEncoder().encode('backup.json');
function crc32(bytes:Uint8Array){let c=0xffffffff;for(const byte of bytes){c^=byte;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
// Single-entry ZIP (STORE, no compression), avoids extracting arbitrary paths or zip bombs.
export function encodeLegacy(backup:LegacyBackup):Uint8Array<ArrayBuffer>{
 const data=new TextEncoder().encode(JSON.stringify(parseLegacy(backup)));if(data.length>MAX)throw Error('Backup excede 20 MiB');
 const offset=30+NAME.length,central=offset+data.length,end=central+46+NAME.length;
 const bytes=new Uint8Array(end+22),v=new DataView(bytes.buffer),crc=crc32(data);
 const u16=(p:number,n:number)=>v.setUint16(p,n,true),u32=(p:number,n:number)=>v.setUint32(p,n,true);
 u32(0,0x04034b50);u16(4,20);u32(14,crc);u32(18,data.length);u32(22,data.length);u16(26,NAME.length);bytes.set(NAME,30);bytes.set(data,offset);
 u32(central,0x02014b50);u16(central+4,20);u16(central+6,20);u32(central+16,crc);u32(central+20,data.length);u32(central+24,data.length);u16(central+28,NAME.length);bytes.set(NAME,central+46);
 u32(end,0x06054b50);u16(end+8,1);u16(end+10,1);u32(end+12,end-central);u32(end+16,central);
 return bytes;
}
export function decodeLegacy(buffer:ArrayBuffer):LegacyBackup{
 const bytes=new Uint8Array(buffer),v=new DataView(buffer);
 if(bytes.length<100||bytes.length>MAX+256||v.getUint32(0,true)!==0x04034b50||v.getUint16(6,true)!==0||v.getUint16(8,true)!==0||v.getUint16(26,true)!==NAME.length||v.getUint16(28,true)!==0)throw Error('Arquivo ZIP inválido');
 const len=v.getUint32(18,true),offset=30+NAME.length;
 if(len>MAX||len!==v.getUint32(22,true)||offset+len+46+NAME.length+22!==bytes.length||NAME.some((n,i)=>bytes[30+i]!==n))throw Error('Arquivo ZIP inválido');
 const data=bytes.subarray(offset,offset+len);
 if(crc32(data)!==v.getUint32(14,true))throw Error('Backup danificado');
 const decoded=parseLegacy(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data)));
 const canonical=encodeLegacy(decoded);
 if(canonical.length!==bytes.length||canonical.some((n,i)=>n!==bytes[i]))throw Error('Estrutura ZIP não reconhecida');
 return decoded;
}
