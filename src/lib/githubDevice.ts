import {Capacitor} from '@capacitor/core';
import {vault} from './localRecords';
const KEY='github_readonly_token';
const root='https://api.github.com';
export type GitHubRate={limit:number;remaining:number;reset:number;at:number};
let rate:GitHubRate|undefined;
export const githubRate=()=>rate;
function readRate(headers:Headers){
 const values=['X-RateLimit-Limit','X-RateLimit-Remaining','X-RateLimit-Reset'].map(k=>headers.get(k));
 if(values.some(v=>v===null||!/^\d+$/.test(v)))return;
 const [limit,remaining,reset]=values.map(Number);
 if(limit>0&&remaining<=limit&&Number.isSafeInteger(reset))rate={limit,remaining,reset:reset*1000,at:Date.now()};
}

export const validToken=(token:string)=>/^github_pat_[A-Za-z0-9_]{20,250}$/.test(token);
export function repoPath(full:string){
 if(!/^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9_.-]{1,100}$/.test(full)||full.split('/').some(x=>x==='.'||x==='..'))throw Error('Repositório inválido');
 return '/repos/'+full;
}
export function filePath(path:string){
 if(path.length>1000||path.split('/').some(x=>x==='.'||x==='..'||x.includes('\\')))throw Error('Caminho inválido');
 return path.split('/').filter(Boolean).map(encodeURIComponent).join('/');
}
async function token(){return Capacitor.getPlatform()==='android'?vault.get(KEY):null}
export const githubConnected=async()=>!!await token();
async function request<T>(path:string,signal?:AbortSignal,override?:string,raw=false):Promise<{data:T;next:boolean}>{
 if(!/^\/(?:user(?:\/repos)?(?:\?|$)|repos\/)/.test(path))throw Error('Rota inválida');
 const url=new URL(root+path);
 if(url.origin!==root||url.hash||url.username||url.password)throw Error('Rota inválida');
 const auth=override??await token();
 const controller=new AbortController(),stop=()=>controller.abort();
 if(signal?.aborted)stop();else signal?.addEventListener('abort',stop,{once:true});
 const timer=setTimeout(stop,10000);
 try{
  const response=await fetch(url.href,{method:'GET',signal:controller.signal,redirect:'error',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',headers:{Accept:raw?'application/vnd.github.raw+json':'application/vnd.github+json',...(auth?{Authorization:'Bearer '+auth}:{})}});
  readRate(response.headers);
  if(!response.ok)throw Error(response.status===401?'Acesso do GitHub expirado ou inválido':response.status===403||response.status===429?'Acesso negado ou limite do GitHub atingido':response.status===404?'Conteúdo não encontrado':'Não foi possível consultar o GitHub');
  const reader=response.body?.getReader();if(!reader)throw Error('Resposta vazia');
  const chunks:Uint8Array[]=[];let total=0;const max=raw?300000:4000000;
  try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>max){await reader.cancel();throw Error('Conteúdo muito grande')}chunks.push(value)}}finally{reader.releaseLock()}
  const bytes=new Uint8Array(total);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length}
  const body=new TextDecoder().decode(bytes);
  return {data:(raw?body:JSON.parse(body)) as T,next:/rel="next"/.test(response.headers.get('Link')||'')};
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',stop)}
}
export async function connectGitHub(input:string){
 if(Capacitor.getPlatform()!=='android')throw Error('Conexão privada disponível apenas no Android');
 const value=input.trim();if(!validToken(value))throw Error('Use um token fine-grained do GitHub');
 await request('/user',undefined,value);await vault.set(KEY,value);
}
export const disconnectGitHub=async()=>{await vault.remove(KEY);rate=undefined;};
export type DeviceRepo={name:string;full_name:string;default_branch:string;description?:string;language?:string;stars:number;fork:boolean;archived:boolean;private:boolean;pushed_at:string};
type APIRepo={name:string;full_name:string;default_branch:string;description?:string;language?:string;stargazers_count:number;fork:boolean;archived:boolean;private:boolean;pushed_at:string;forks_count:number;open_issues_count:number;topics?:string[]};
export async function deviceRepos(signal?:AbortSignal){
 const auth=await token();if(!auth)throw Error('Conecte o GitHub');
 const rows=new Map<string,DeviceRepo>();
 for(let page=1;page<=10;page++){
  const {data,next}=await request<APIRepo[]>('/user/repos?affiliation=owner,collaborator,organization_member&visibility=all&sort=pushed&per_page=100&page='+page,signal,auth);
  for(const x of data)rows.set(x.full_name,{name:x.name,full_name:x.full_name,default_branch:x.default_branch,description:x.description,language:x.language,stars:x.stargazers_count,fork:x.fork,archived:x.archived,private:x.private,pushed_at:x.pushed_at});
  if(!next||data.length<100)break;
 }
 return [...rows.values()];
}
export async function deviceDetail(full:string,signal?:AbortSignal){
 const path=repoPath(full);
 const [{data:r},{data:languages}]=await Promise.all([request<APIRepo>(path,signal),request<Record<string,number>>(path+'/languages',signal)]);
 return {...r,stars:r.stargazers_count,forks:r.forks_count,issues:r.open_issues_count,languages};
}
export const detailTabs=['Visão geral','Commits','Actions','Releases','PRs','Issues','Arquivos'] as const;
export type DetailTab=typeof detailTabs[number];
export type DetailRow={title:string;subtitle?:string;body?:string;path?:string;directory?:boolean};
export async function deviceSection(full:string,tab:DetailTab,signal?:AbortSignal,page=1,folder=''):Promise<{rows:DetailRow[];next:boolean}>{
 const root=repoPath(full);
 if(tab==='Visão geral'){const {data}=await request<string>(root+'/readme',signal,undefined,true);return {rows:[{title:'README',body:data}],next:false}}
 if(tab==='Arquivos'){
  type Entry={name:string;path:string;type:string;size:number;encoding?:string;content?:string};
  const {data}=await request<Entry[]|Entry>(root+'/contents/'+filePath(folder),signal);
  if(Array.isArray(data))return {rows:data.map(x=>({title:x.name,subtitle:x.type==='dir'?'Pasta':Math.round(x.size/1024)+' KB',path:x.path,directory:x.type==='dir'})),next:false};
  if(data.size>200000||data.encoding!=='base64'||!data.content)throw Error('Arquivo não disponível como texto');
  const bytes=Uint8Array.from(atob(data.content.replace(/\s/g,'')),c=>c.charCodeAt(0));const body=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  if(body.includes('\0'))throw Error('Arquivo binário');
  return {rows:[{title:data.name,body}],next:false};
 }
 if(tab==='Actions'){
  type Run={name:string;head_branch:string;status:string;conclusion?:string;created_at:string;updated_at:string};
  const {data}=await request<{workflow_runs:Run[]}>(root+'/actions/runs?per_page=10',signal);
  const {ghStatus}=await import('./ghStatus');
  return {rows:data.workflow_runs.map(x=>({title:x.name,subtitle:ghStatus(x.status,x.conclusion).label+' · '+x.head_branch+' · '+Math.max(0,Math.round((Date.parse(x.updated_at)-Date.parse(x.created_at))/60000))+' min'})),next:false};
 }
 if(tab==='Commits'){
  type Commit={sha:string;commit:{message:string;author?:{name:string;date:string}}};
  const {data,next}=await request<Commit[]>(root+'/commits?per_page=20&page='+page,signal);
  return {rows:data.map(x=>({title:x.commit.message.split('\n')[0],subtitle:x.sha.slice(0,7)+' · '+(x.commit.author?.name||'Autor não informado')+' · '+(x.commit.author?.date?new Date(x.commit.author.date).toLocaleDateString('pt-BR'):'')})),next};
 }
 if(tab==='Releases'){
  type Release={name?:string;tag_name:string;assets:{name:string;size:number;download_count:number}[]};
  const {data}=await request<Release[]>(root+'/releases?per_page=20',signal);
  return {rows:data.map(x=>({title:x.name||x.tag_name,subtitle:x.tag_name,body:x.assets.map(a=>a.name+' · '+(a.size/1048576).toFixed(1)+' MB · '+a.download_count+' downloads').join('\n')})),next:false};
 }
 type Issue={number:number;title:string;user?:{login:string};draft?:boolean;pull_request?:unknown};
 const {data,next}=await request<Issue[]>(root+(tab==='PRs'?'/pulls':'/issues')+'?state=open&per_page=20&page='+page,signal);
 return {rows:data.filter(x=>tab==='PRs'||!x.pull_request).map(x=>({title:'#'+x.number+' '+x.title,subtitle:(x.user?.login||'Autor não informado')+(x.draft?' · Rascunho':'')})),next};
}
