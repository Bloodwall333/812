import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
const manifest=JSON.parse(readFileSync('dist/.vite/manifest.json','utf8'));
const seen=new Set(),files=new Set();
function visit(key){if(seen.has(key))return;seen.add(key);const c=manifest[key];if(!c)throw Error('Chunk ausente: '+key);if(/\.(?:m?js)$/.test(c.file))files.add(c.file);for(const child of c.imports??[])visit(child);}
const entries=Object.keys(manifest).filter(k=>manifest[k].isEntry);
if(!entries.length)throw Error('Nenhuma entrada no manifesto');
for(const k of entries)visit(k);
const size=f=>gzipSync(readFileSync(join('dist',f))).length;
let initial=0;for(const f of files)initial+=size(f);
for(const f of readdirSync('dist/assets').filter(f=>/\.m?js$/.test(f))){const path='assets/'+f;console.log((files.has(path)?'initial ':'lazy    ')+path+' '+(size(path)/1024).toFixed(2)+' KiB gzip');}
const limit=350*1024;
console.log('JS inicial: '+(initial/1024).toFixed(2)+' KiB gzip; limite: 350 KiB');
if(initial>limit){console.error('Orçamento do bundle excedido');process.exit(1);}
