import {mkdirSync,copyFileSync,readFileSync,existsSync,renameSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const dir='public/pose',model=dir+'/lite.task';
mkdirSync(dir,{recursive:true});
for(const ext of ['wasm','js']){
 const name='vision_wasm_internal.'+ext;
 copyFileSync('node_modules/@mediapipe/tasks-vision/wasm/'+name,dir+'/'+name)
}
if(!existsSync(model)){
 execFileSync('curl',['-fsSL','--retry','3','--max-time','90','https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task','-o',model+'.part']);
 renameSync(model+'.part',model)
}
if(createHash('sha256').update(readFileSync(model)).digest('hex')!=='59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a')throw Error('Modelo de pose inválido');
