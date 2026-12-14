export type Point={x:number;y:number;visibility:number};
export const modes=['Flexão','Barra','Mergulho','Agachamento','Pistol','Prancha','L-sit','Tuck planche'];
export function angle(a:Point,b:Point,c:Point){
 const ax=a.x-b.x,ay=a.y-b.y,cx=c.x-b.x,cy=c.y-b.y;
 const d=Math.hypot(ax,ay)*Math.hypot(cx,cy);
 return d?Math.acos(Math.min(1,Math.max(-1,(ax*cx+ay*cy)/d)))*180/Math.PI:NaN
}
export function counter(mode:number){
 let avg=NaN,reps=0,start=-1,bottom=false,partial=false,last=-1,held=0;
 return (points:Point[],time:number)=>{
  const ids=mode===3||mode===4?[23,25,27]:mode>=5?[11,23,25]:[11,13,15];
  const sides=[0,1].map(side=>ids.map(i=>points[i+side]));
  const p=sides.find(side=>side.every(pt=>pt&&pt.visibility>=.6));
  const value=p?angle(p[0],p[1],p[2]):NaN;
  const result=(hint:string)=>({count:mode>=5?Math.floor(held/1000):reps,hint});
  if(!Number.isFinite(value)||last>=0&&time-last>450){avg=NaN;start=-1;bottom=false;partial=false;last=-1;if(!Number.isFinite(value))return result('Ajuste o enquadramento')}
  avg=Number.isFinite(avg)?avg*.45+value*.55:value;
  const dt=last<0?0:time-last;last=time;
  if(mode>=5){
   const valid=mode===5?avg>=160:mode===6?Math.abs(avg-90)<18:avg<65;
   if(valid)held+=dt;
   return result(valid?'Mantenha a posição':'Ajuste a posição')
  }
  if(avg>160){
   if(bottom&&start>=0&&time-start>=400){reps++;bottom=false;partial=false;start=time;return result('Repetição completa')}
   const short=partial&&!bottom;bottom=false;partial=false;start=time;
   return result(short?'Amplitude parcial':'Posição inicial')
  }
  if(start>=0&&avg<130)partial=true;
  if(start>=0&&avg<(mode===4?105:90))bottom=true;
  return result(bottom?'Volte com controle':'Movimento em curso')
 }
}
