import {exercises,type Equipamento} from '../../data/exercises.pt';
import type {Levels,Objective} from './rotina';
export type TrainingProfile={levels:Levels;test:number[];equipment:Equipamento[];days:number;minutes:number;objective:Objective};
export function levelFromTest(test:number[]):Levels{
 const n=(i:number)=>Number.isFinite(test[i])?Math.max(0,test[i]):0;
 const score=(x:number,div:number)=>Math.min(2,Math.floor(x/div));
 return {empurrada:score(n(0)+n(2),12),puxada:score(n(1),4),pernas:score(n(3),15),core:score(n(4),30)};
}
const chains=[['Incline_Push-Up','Pushups','Push-Ups_-_Close_Triceps_Position','Decline_Push-Up'],['Scapular_Pull-Up','Chin-Up','Pullups'],['Sit_Squats','Bodyweight_Squat','Split_Squats'],['Crunches','3_4_Sit-Up','Sit-Up','Jackknife_Sit-Up'],['Dead_Bug','Plank','Side_Bridge'],['Butt_Lift_Bridge','Single_Leg_Glute_Bridge']];
export function exerciseVariations(id:string):{easier?:string;harder?:string}{
 const chain=chains.find(c=>c.includes(id));if(!chain)return {};const i=chain.indexOf(id);const exists=(v?:string)=>exercises.some(e=>e.id===v)?v:undefined;return {easier:exists(chain[i-1]),harder:exists(chain[i+1])};
}
