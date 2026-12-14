import {expect,it} from 'vitest';
import {generateRoutine,type PlanInput} from '../../src/lib/calistenia/rotina';
import {exercises} from '../../src/data/exercises.pt';
const base:PlanInput={days:3,levels:{core:1,pernas:2,puxada:1,empurrada:2},objective:'força',week:1,equipment:[],minutes:30,seed:0};
it('rotina é determinística, respeita tempo e equipamento',()=>{
 for(const minutes of [15,30,40,60,120])for(const days of [2,3,4,5,6]){
  const input={...base,days,minutes};const routine=generateRoutine(input);expect(routine).toEqual(generateRoutine(input));
  for(const day of routine){expect(day.estimatedSeconds).toBeLessThanOrEqual(minutes*60);for(const b of day.blocks)expect(exercises.find(e=>e.id===b.exercise)?.equipamento).toBe('nenhum')}
 }
});
it('semana 5 reduz volume',()=>{const sets=(week:number)=>generateRoutine({...base,week,minutes:120}).flatMap(d=>d.blocks).reduce((a,b)=>a+b.sets,0);expect(sets(5)).toBeCloseTo(sets(4)*.6)});
