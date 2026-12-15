import {exercises,type Equipamento,type Grupo} from '../../data/exercises.pt';
export type Objective='força'|'hipertrofia'|'skill'|'resistência';
export type Levels=Record<'puxada'|'empurrada'|'pernas'|'core',number>;
export interface PlanInput {days:number;minutes:number;objective:Objective;equipment:Equipamento[];levels:Levels;week:number;seed:number;focus?:string}
export interface Block {exercise:string;sets:number;min:number;max:number;unit:'reps'|'s';rest:number}
export interface Day {title:string;warmup:number;cooldown:number;blocks:Block[];estimatedSeconds:number}
const base:Record<keyof Levels,string[]>={puxada:['Scapular_Pull-Up','Chin-Up','Pullups'],empurrada:['Incline_Push-Up','Pushups','Push-Ups_-_Close_Triceps_Position'],pernas:['Sit_Squats','Bodyweight_Squat','Split_Squats'],core:['Dead_Bug','Plank','Side_Bridge']};
export function generateRoutine(input:PlanInput):Day[]{
 if(!Number.isInteger(input.days)||input.days<2||input.days>6||!Number.isFinite(input.minutes)||input.minutes<15||input.minutes>120||!Number.isInteger(input.week)||input.week<1||!Number.isFinite(input.seed))throw Error('Selecione 2 a 6 dias, 15 a 120 minutos e uma semana válida.');
 const available=new Set<Equipamento>(['nenhum',...input.equipment]);
 const groups: (keyof Levels)[][]=input.days<4?[['pernas','empurrada','puxada','core'],['puxada','pernas','empurrada','core']]:[['empurrada','core'],['puxada','core'],['pernas','core'],['empurrada','puxada']];
 return Array.from({length:input.days},(_,i)=>{
  const group=groups[(i+Math.abs(Math.trunc(input.seed)))%groups.length];const warmup=5,cooldown=3;let estimatedSeconds=(warmup+cooldown)*60;const blocks:Block[]=[];
  const focus=tracks.flatMap(t=>t.nodes).find(n=>n.id===input.focus);
  const setsForDay=input.week%5===0?3:5;
  if(focus&&(!/^(bar|front|back|flag)-/.test(focus.id)||available.has('barra'))){
   const sets=Math.min(3,setsForDay),max=focus.target,cost=sets*(focus.unit==='s'?max:4*max)+(sets-1)*120;
   if(estimatedSeconds+cost<=input.minutes*60){blocks.push({exercise:focus.id,sets,min:Math.max(1,max-2),max,unit:focus.unit,rest:120});estimatedSeconds+=cost}
  }
  for(const g of group){const score=input.levels[g];const stage=Number.isFinite(score)?Math.max(0,Math.min(2,Math.floor(score))):0;const options=base[g].slice(0,stage+1).reverse();const e=options.map(id=>exercises.find(x=>x.id===id)).find(x=>x&&available.has(x.equipamento));if(!e){if(g==='empurrada'&&estimatedSeconds+200<=input.minutes*60){blocks.push({exercise:'Pushups',sets:2,min:1,max:5,unit:'reps',rest:120});estimatedSeconds+=160}continue;}
   const staticHold=e.id==='Plank'||e.id==='Side_Bridge';let sets=setsForDay;const min=staticHold?15:input.objective==='força'?4:input.objective==='resistência'?10:6;const max=staticHold?30:min+4;const rest=input.objective==='força'||input.objective==='skill'?120:90;const repTime=staticHold?max:max*4;sets=Math.min(sets,Math.floor(((input.minutes*60-estimatedSeconds)/(group.length-group.indexOf(g))+rest)/(repTime+rest)));if(sets<1)continue;const cost=sets*repTime+(sets-1)*rest;
   if(estimatedSeconds+cost>input.minutes*60)continue;blocks.push({exercise:e.id,sets,min,max,unit:staticHold?'s':'reps',rest});estimatedSeconds+=cost;
  }
  return {title:input.days<4?'Corpo inteiro '+(i%2===0?'A':'B'):group.join(' + '),warmup,cooldown,blocks,estimatedSeconds};
 });
}
export interface Skill {en?:string;id:string;nome:string;unit:'reps'|'s';target:number;sets:number;previous?:string}
export interface Track {nome:string;nodes:Skill[]}
const track=(nome:string,prefix:string,rows:[string,'reps'|'s',number,string?][]):Track=>({nome,nodes:rows.map(([nome,unit,target,en],i)=>({nome,en,unit,target,sets:3,id:prefix+'-'+i,previous:i?prefix+'-'+(i-1):undefined}))});
export const tracks:Track[]=[
 track('Barra','bar',[['Remada australiana','reps',8],['Negativa controlada','reps',5],['Barra estrita','reps',8,'Pull-up estrito'],['Barra até o peito','reps',5,'Chest-to-bar'],['Barra arqueira','reps',3,'Archer pull-up'],['Muscle-up','reps',3]]),
 track('Planche','planche',[['Inclinação de planche','s',20,'Planche lean'],['Flexão pseudo-planche','reps',8,'Pseudo planche push-up'],['Planche grupada','s',15,'Tuck planche'],['Planche grupada avançada','s',15,'Advanced tuck'],['Planche aberta','s',10,'Straddle'],['Planche completa','s',10,'Full planche']]),
 track('Alavanca frontal','front',[['Posição grupada','s',15,'Tuck'],['Posição grupada avançada','s',15,'Advanced tuck'],['Uma perna','s',10,'One leg'],['Pernas abertas','s',10,'Straddle'],['Posição completa','s',10,'Full']]),
 track('Alavanca dorsal','back',[['Posição grupada','s',15,'Tuck'],['Posição grupada avançada','s',15,'Advanced tuck'],['Uma perna','s',10,'One leg'],['Pernas abertas','s',10,'Straddle'],['Posição completa','s',10,'Full']]),
 track('Parada de mão','hand',[['Costas para parede','s',30],['Frente para parede','s',30],['Livre','s',20],['Flexão invertida na parede','reps',5,'HSPU na parede'],['Flexão invertida livre','reps',3,'HSPU livre']]),
 track('Abdômen','core',[['Sustentação em L','s',15,'L-sit'],['Sustentação em V','s',10,'V-sit'],['Descida da bandeira do dragão','reps',5,'Dragon flag negativa'],['Bandeira do dragão','reps',5,'Dragon flag']]),
 track('Pernas','legs',[['Agachamento','reps',15],['Búlgaro','reps',10],['Agachamento camarão','reps',5,'Shrimp'],['Agachamento unilateral com apoio','reps',5,'Pistol com apoio'],['Agachamento unilateral','reps',5,'Pistol']]),
 track('Bandeira humana','flag',[['Suporte','s',20],['Posição grupada','s',10,'Tuck'],['Pernas abertas','s',10,'Straddle'],['Posição completa','s',10,'Full']])
];
export interface SkillLog {skill:string;date:string;values:number[]}
export function skillStatus(track:Track,logs:SkillLog[]):Record<string,'bloqueado'|'em progresso'|'desbloqueado'>{
 const result:Record<string,'bloqueado'|'em progresso'|'desbloqueado'>={};
 for(const node of track.nodes){const ready=!node.previous||result[node.previous]==='desbloqueado';const achieved=logs.some(l=>l.skill===node.id&&l.values.filter(v=>Number.isFinite(v)&&v>=node.target).length>=node.sets);result[node.id]=!ready?'bloqueado':achieved?'desbloqueado':'em progresso';}
 return result;
}
export function exerciseGroup(id:string):Grupo|undefined{return exercises.find(e=>e.id===id)?.grupo;}
