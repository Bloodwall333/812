import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
it('impede hosts duplicados e referências à conta antiga',()=>{
 const old=['kenedyreich'+'skonkordat','55da'+'5b1b'];
 const files=execFileSync('git',['ls-files','-z'],{encoding:'utf8',maxBuffer:16e6}).split('\0').filter(Boolean);
 const bad=files.filter(p=>{
   const body=readFileSync(p);
   if(body.subarray(0,8192).includes(0))return false;
   const s=body.toString();
   return old.some(x=>s.includes(x))||(p.startsWith('src/')&&p!=='src/lib/edge.ts'&&s.includes('workers.dev'));
 });
 expect(bad).toEqual([]);
});
