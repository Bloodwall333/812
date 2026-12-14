import {Capacitor} from '@capacitor/core';
import {getState} from './store';
import {records as native,createRepository,type Collection} from './localRecords';
import {registry} from './kit/registry';
import {exercises,photoURL} from '../data/exercises.pt';
import {tracks} from './calistenia/rotina';
import {picture} from './catalogue';
import type {TabId} from '../components/TabBar';
export type Doc={kind:string;id:string;title:string;body:string;tags:string;image:string;tab:TabId;stamp:string;url?:string};
export const fold=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
let documents:Doc[]=[],ready=false;
const byId=new Map<string,Doc>();
async function rows(c:Collection){
 const r=createRepository<Record<string,unknown>>(c),all=[];
 for(let offset=0;;offset+=100){const page=await r.list({limit:100,offset});all.push(...page);if(page.length<100)return all}
}
function hash(s:string){let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return String(h>>>0)}
let running:Promise<void>|undefined;
export function indexAll(){
 if(!running)running=build().finally(()=>{running=undefined});
 return running
}
async function build(){
 const s=getState(),docs:Doc[]=[];
 function add(kind:string,tab:TabId,id:string,title:string,body='',tags='',image=''){
  if(!title)return;
  const d={kind,tab,id:kind+':'+id,title,body:body.slice(0,8000),tags,image,stamp:hash(title+body+tags+image)};
  docs.push(d)
 }
 for(const x of s.notes)add('Notas','notas',x.id,x.title||x.body.slice(0,60),x.body,x.book);
 for(const x of s.sessions)add('Treinos','treino',x.id,x.type,x.notes,x.date);
 for(const x of exercises)add('Exercícios','treino',x.id,x.nome,x.musculos.join(' '),x.aliases.join(' '),photoURL(x.fotos[0]));
 for(const t of tracks)for(const x of t.nodes)add('Skills','treino',x.id,t.nome+' · '+x.nome,x.sets+' × '+x.target+' '+x.unit);
 for(const x of registry)add('Kit','kit',x.id,x.titulo,x.descricao,x.categoria);
 for(const title of ['Backup e dados','Diagnóstico do banco e do cofre','Canal de atualização','Idioma','Desempenho e versão','Notificações'])add('Ajustes','home',title,title,'','configurações');
 for(const {payload:x,id} of await rows('prompts'))add('Prompts','dev',id,String(x.title),String(x.body),String(x.tags));
 for(const {payload:x,id} of await rows('repos'))add('Repositórios','dev',id,String(x.full_name),String(x.note||x.description||''),'github',String(x.avatar||''));
 for(const {payload:x,id} of await rows('cinema'))add('Cinema','cinema',id,String(x.title||x.name),'','filme série',picture(String(x.poster_path),'w185'));
 documents=docs;byId.clear();docs.forEach(x=>byId.set(x.id,x));
 if(Capacitor.getPlatform()==='android'){
  ready=false;
  for(let i=0;i<docs.length;i+=64)await native.indexDocuments({documents:docs.slice(i,i+64),begin:i===0,end:i+64>=docs.length});
  ready=true
 }
}
function near(a:string,b:string){
 if(a.length<4||Math.abs(a.length-b.length)>1)return false;
 let i=0,j=0,n=0;
 while(i<a.length&&j<b.length){
  if(a[i]===b[j]){i++;j++;continue}
  if(++n>1)return false;
  if(a.length===b.length&&a[i]===b[j+1]&&a[i+1]===b[j]){i+=2;j+=2;continue}
  if(a.length>=b.length)i++;if(b.length>=a.length)j++;
 }
 return n+a.length-i+b.length-j<=1
}
export function score(d:Pick<Doc,'title'|'body'|'tags'>,q:string){
 const title=fold(d.title);if(title===q)return 1000;
 if(title.startsWith(q))return 820;
 if(title.includes(q))return 720;
 if(fold(d.tags).includes(q))return 620;
 if(title.split(' ').some(w=>near(w,q)))return 500;
 if(fold(d.body).includes(q))return 400;
 const tokens=fold(title+' '+d.tags+' '+d.body).split(' ');
 return q.split(' ').every(k=>tokens.some(w=>w.startsWith(k)))?250:0
}
export async function findLocal(text:string){
 const q=fold(text).slice(0,100).trim();if(!q)return [];
 if(!documents.length)await indexAll();
 let source=documents;
 if(ready){
  try{const {ids}=await native.lookup({query:q});if(ids.length)source=Array.from(new Set(ids)).map(id=>byId.get(id)).filter(d=>d!==undefined)}catch{ready=false}
 }
 return source.map(d=>({d,n:score(d,q)})).filter(x=>x.n>0).sort((a,b)=>b.n-a.n).slice(0,35).map(x=>x.d)
}
