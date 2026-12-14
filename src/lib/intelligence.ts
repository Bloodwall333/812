import { http } from './native';

export type Source = 'Crossref' | 'DataCite' | 'Europe PMC' | 'Open Library';
export type Evidence = { title: string; date: string; summary: string; references: { source: Source; url: string }[]; doi?: string };
export type SourceStatus = { source: Source; state: 'ok' | 'error'; count: number; detail?: string };
export type Research = { query: string; retrievedAt: string; items: Evidence[]; statuses: SourceStatus[] };
export const SOURCES: Source[] = ['Crossref','DataCite','Europe PMC','Open Library'];
type RecordValue = Record<string, unknown>;
const obj = (x: unknown): RecordValue => x && typeof x === 'object' && !Array.isArray(x) ? x as RecordValue : {};
const arr = (x: unknown): unknown[] => Array.isArray(x) ? x : [];
export const clean = (x: unknown, max=1000): string => typeof x === 'string' || typeof x === 'number' ? String(x).replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/\s+/g,' ').trim().slice(0,max) : '';
const first = (x: unknown) => arr(x)[0];
const doi = (x: unknown) => {const d=clean(x,240).toLowerCase();return /^10\.\d{4,9}\/[^\s]+$/.test(d)?d:undefined;};
const date = (x: unknown) => {const d=clean(x,10);return /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(d)?d:'';};
const doiUrl = (d: string) => 'https://doi.org/'+d.split('/').map(encodeURIComponent).join('/');
function item(source: Source, title: unknown, published: unknown, summary: unknown, reference: string, id?: string): Evidence | null {
 const t=clean(title,300);
 return t && reference.startsWith('https://')?{title:t,date:date(published),summary:clean(summary,1000),references:[{source,url:reference}],doi:id}:null;
}
function dateParts(x: unknown): string {
 const a=arr(first(obj(x)['date-parts'])); return a.map((n,i)=>String(n).padStart(i===0?4:2,'0')).join('-');
}
type Connector = { source: Source; url: (q:string)=>string; parse: (data:unknown)=> (Evidence|null)[] };
const query=(base:string,params:Record<string,string>)=>base+'?'+new URLSearchParams(params);
const connectors: Connector[] = [
 {source:'Crossref',url:q=>query('https://api.crossref.org/works',{'query.title':q,rows:'15'}),parse:data=>arr(obj(obj(data).message).items).map(raw=>{
   const x=obj(raw),id=doi(x.DOI);
   return item('Crossref',first(x.title),dateParts(x.published||x.issued),x.publisher,id?doiUrl(id):'',id);
 })},
 {source:'DataCite',url:q=>query('https://api.datacite.org/dois',{query:'titles.title:("'+q+'")','page[size]':'15'}),parse:data=>arr(obj(data).data).map(raw=>{
   const x=obj(obj(raw).attributes),id=doi(x.doi);
   return item('DataCite',obj(first(x.titles)).title,x.publicationYear,obj(first(x.descriptions)).description||x.publisher,id?doiUrl(id):'',id);
 })},
 {source:'Europe PMC',url:q=>query('https://www.ebi.ac.uk/europepmc/webservices/rest/search',{query:'TITLE:"'+q+'"',format:'json',resultType:'core',pageSize:'15'}),parse:data=>arr(obj(obj(data).resultList).result).map(raw=>{
   const x=obj(raw),id=doi(x.doi),pmid=clean(x.id,80),src=clean(x.source,12);
   const url=id?doiUrl(id):/^[A-Z]+$/.test(src)&&/^[A-Za-z0-9.-]+$/.test(pmid)?'https://europepmc.org/article/'+src+'/'+pmid:'';
   return item('Europe PMC',x.title,x.firstPublicationDate||x.pubYear,x.abstractText||x.journalTitle,url,id);
 })},
 {source:'Open Library',url:q=>query('https://openlibrary.org/search.json',{title:q,fields:'key,title,first_publish_year,publisher,subject',limit:'15'}),parse:data=>arr(obj(data).docs).map(raw=>{
   const x=obj(raw),key=clean(x.key,80),id=key.replace(/^\/works\//,'');
   return item('Open Library',x.title,x.first_publish_year,'Editora: '+arr(x.publisher).slice(0,3).map(v=>clean(v,100)).join('; '),/^OL\d+W$/.test(id)?'https://openlibrary.org/works/'+id:'');
 })}
];
export function mergeEvidence(items: Evidence[]): Evidence[] {
 const map=new Map<string,Evidence>();
 for(const e of items){
   const key=e.doi?'doi:'+e.doi:'ref:'+e.references[0].url;
   const old=map.get(key);
   if(!old){map.set(key,{...e,references:[...e.references]});continue;}
   for(const r of e.references)if(!old.references.some(v=>v.source===r.source&&v.url===r.url))old.references.push(r);
   if(e.summary.length>old.summary.length)old.summary=e.summary;
   if(!old.date||e.date.startsWith(old.date+'-'))old.date=e.date;
 }
 return [...map.values()].sort((a,b)=> (b.date||'0000').localeCompare(a.date||'0000')||a.title.localeCompare(b.title));
}
export function validateTopic(input:string):string {
 const q=input.trim().replace(/\s+/g,' ');
 if(q.length<3||q.length>120||!(/^[\p{L}\p{N}][\p{L}\p{N}\s,.'’()–-]*$/u.test(q)))throw Error('Informe um tema documental de 3 a 120 caracteres, sem URLs, contas ou operadores de busca.');
 if(/(?:\bcpf\b|\brg\b|\btelefone\b|\bcelular\b|\bendereço residencial\b|\bsenha\b|\bvazamento\b|\bcredenciais\b|\bexploit\b|\bdoxx?ing\b)/i.test(q)||/\d{6,}/.test(q))throw Error('Use apenas temas de pesquisa documental, não identificadores pessoais ou credenciais.');
 return q;
}
export async function research(input:string,onPartial?:(partial:Research)=>void):Promise<Research>{
 const q=validateTopic(input),retrievedAt=new Date().toISOString();
 // Fixed scholarly endpoints; no URL execution or arbitrary crawling.
 const completed: {items:Evidence[];status:SourceStatus}[]=[];
 const results=await Promise.all(connectors.map(async c=>{
   try {
     const response=await http(c.url(q),{json:true,timeout:8000,headers:{Accept:'application/json'}});
     if(response.status<200||response.status>=300)throw Error('HTTP '+response.status);
     const items=c.parse(response.data).filter((v):v is Evidence=>v!==null);
     return {items,status:{source:c.source,state:'ok',count:items.length} as SourceStatus};
   }catch(e){return {items:[],status:{source:c.source,state:'error',count:0,detail:clean(e instanceof Error?e.message:'Fonte indisponível',160)} as SourceStatus};}
 }).map(task=>task.then(result=>{completed.push(result);onPartial?.({query:q,retrievedAt,items:mergeEvidence(completed.flatMap(x=>x.items)),statuses:completed.map(x=>x.status)});return result;})));
 return {query:q,retrievedAt,items:mergeEvidence(results.flatMap(x=>x.items)),statuses:results.map(x=>x.status)};
}
