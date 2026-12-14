import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
const pattern=/eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[\w-]{30,}|AIza[\w-]{35}/g;
const publicFirebase=new Set();
try{for(const client of JSON.parse(readFileSync('android/app/google-services.json','utf8')).client) for(const key of client.api_key)publicFirebase.add(key.current_key)}catch{}
function walk(path){
 for(const entry of readdirSync(path,{withFileTypes:true})){
  const file=join(path,entry.name);
  if(entry.isDirectory()){walk(file);continue}
  const buf=readFileSync(file);
  for(const enc of ['latin1','utf16le']){
   for(const [key] of buf.toString(enc).matchAll(pattern)){
    if(file.endsWith('resources.arsc')&&publicFirebase.has(key))continue;
    if(key.startsWith('eyJ')&&!Buffer.from(key.split('.')[1],'base64url').toString().includes('api_read'))continue;
    throw Error('Credencial de mídia detectada. Publicação interrompida.');
   }
  }
 }
}
walk(process.argv[2]);
