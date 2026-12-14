import {it,expect} from 'vitest';
import {counter} from '../../src/lib/calistenia/contador';
for(const mode of [0,1,2,3,4])it('dez repetições com ruído, oclusão e parciais '+mode,()=>{
 const run=counter(mode);let t=0,n=0;
 function send(deg:number,visible=1){
  for(let k=0;k<7;k++){
   const a=(deg+Math.sin(k)*2)*Math.PI/180;
   const p=Array.from({length:33},()=>({x:0,y:0,visibility:visible}));
   const i=mode<3?11:23;p[i].x=1;p[i+4].x=Math.cos(a);p[i+4].y=Math.sin(a);
   n=run(p,t+=40).count
  }
 }
 send(175);send(120);send(175);send(65);send(95,0);send(175);expect(n).toBe(0);
 for(let j=0;j<10;j++){send(70);send(175)}expect(n).toBe(10)
})
