import {useId} from 'react';
export function NumberStepper({label,value,min,max,step=1,onChange}:{label:string;value:number;min:number;max:number;step?:number;onChange:(n:number)=>void}){
 const id=useId();
 const safe=Number.isFinite(value)?Math.max(min,Math.min(max,Math.round(value))):min;
 const change=(n:number)=>onChange(Math.max(min,Math.min(max,n)));
 return <div className="number-field"><span id={id}>{label}</span><div className="number-stepper" role="group" aria-labelledby={id}><button type="button" className="pill" aria-label={'Diminuir '+label} disabled={safe<=min} onClick={()=>change(safe-step)}>−</button><output aria-live="polite">{safe}</output><button type="button" className="pill" aria-label={'Aumentar '+label} disabled={safe>=max} onClick={()=>change(safe+step)}>+</button></div></div>
}
