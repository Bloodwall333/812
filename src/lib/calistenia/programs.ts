import {generateRoutine,type Day,type Levels,type Objective} from './rotina';
import type {Equipamento} from '../../data/exercises.pt';
export type Program={id:string;title:string;level:string;description:string;weeks:number;days:number;minutes:number;objective:Objective;focus?:string};
export type ProgramRun={programId:string;started:string;completed:string[]};
export const programs:Program[]=[
 {id:'zero',title:'Iniciante do zero',level:'Iniciante',description:'Base de força e controle corporal.',weeks:4,days:3,minutes:25,objective:'força'},
 {id:'barra',title:'Primeira barra',level:'Iniciante',description:'Fortalecimento de puxada e controle escapular.',weeks:6,days:3,minutes:35,objective:'força',focus:'bar-0'},
 {id:'muscle',title:'Primeiro muscle-up',level:'Intermediário',description:'Preparação progressiva de puxada, sem garantir a habilidade em prazo fixo.',weeks:8,days:3,minutes:40,objective:'skill',focus:'bar-0'},
 {id:'push',title:'Força de empurrar',level:'Iniciante',description:'Flexões, estabilidade e progressão de força.',weeks:6,days:4,minutes:35,objective:'força'},
 {id:'core',title:'Core e alavancas',level:'Intermediário',description:'Estabilidade e progressões básicas de tronco.',weeks:6,days:3,minutes:30,objective:'skill',focus:'core-0'}
];
export function programWeek(p:Program,levels:Levels,equipment:Equipamento[],week:number):Day[]{
 return generateRoutine({days:p.days,minutes:p.minutes,objective:p.objective,equipment,levels,week:Math.max(1,Math.min(p.weeks,week)),seed:0,focus:p.focus});
}
export function programProgress(run:ProgramRun,p:Program,now=new Date()){
 const start=Date.parse(run.started+'T00:00:00Z');
 const date=Date.parse(now.toISOString().slice(0,10)+'T00:00:00Z');
 const weeks=Array.from({length:p.weeks},()=>0);
 for(const d of new Set(run.completed)){const n=Math.floor((Date.parse(d+'T00:00:00Z')-start)/604800000);if(n>=0&&n<weeks.length)weeks[n]=Math.min(p.days,weeks[n]+1);}
 return {week:Math.max(1,Math.min(p.weeks,Math.floor((date-start)/604800000)+1)),done:weeks.reduce((a,b)=>a+b,0),total:p.weeks*p.days,weeks};
}
