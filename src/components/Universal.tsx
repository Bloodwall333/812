import {useEffect,useRef,useState} from 'react';
import {Sheet} from '../glass/ui';
import {edge} from '../lib/edge';
import {label,picture,type Item} from '../lib/catalogue';
import {useFlags} from '../lib/flags';
import {useOnline} from '../lib/useOnline';
import {haptic,openUrl} from '../lib/native';
import {subscribe} from '../lib/store';
import {findLocal,fold,indexAll,type Doc} from '../lib/finder';
import {DesignState,OfflineNotice} from './DesignSystem';
import type {TabId} from './TabBar';
import type {Repo} from '../screens/Dev';
import './universal.css';

function marked(value:string,q:string){
 const term=fold(q),at=fold(value).indexOf(term);
 if(!term||at<0)return value.slice(0,110);
 return <>{at>32?'…':''}{value.slice(Math.max(0,at-32),at)}<mark>{value.slice(at,at+term.length)}</mark>{value.slice(at+term.length,at+term.length+68)}</>
}
function gestures(show:()=>void,drag:(n:number)=>void){
 let y=-1,x=0;
 function start(e:TouchEvent){
  const t=e.touches[0];
  y=e.touches.length===1&&t.clientY<=32?t.clientY:-1;x=t.clientX;
 }
 function end(){y=-1;drag(0)}
 function move(e:TouchEvent){
  if(y<0)return;
  const t=e.touches[0],dy=t.clientY-y;
  if(e.touches.length>1||Math.abs(x-t.clientX)>45||dy<0)return end();
  if(e.cancelable)e.preventDefault();
  if(dy>=72){end();show()}else if(!matchMedia('(prefers-reduced-motion: reduce)').matches)drag(dy)
 }
 window.addEventListener('812:find',show);
 window.addEventListener('touchstart',start,{passive:true});
 window.addEventListener('touchmove',move,{passive:false});
 window.addEventListener('touchend',end);window.addEventListener('touchcancel',end);
 return ()=>{window.removeEventListener('812:find',show);window.removeEventListener('touchstart',start);window.removeEventListener('touchmove',move);window.removeEventListener('touchend',end);window.removeEventListener('touchcancel',end)}
}
const keys:Record<string,string>={Notas:'note',Treinos:'session','Exercícios':'exercise',Skills:'skill',Kit:'tool',Cinema:'cinema',Prompts:'dev','Repositórios':'dev'};
export default function Universal({go,settings}:{go:(t:TabId)=>void;settings:()=>void}){
 const [open,toggle]=useState(false),[height,drop]=useState(0),[text,type]=useState(''),[local,set]=useState<Doc[]>([]),[online,remote]=useState<Doc[]>([]),[allow,setAllow]=useState(false),[error,fail]=useState(''),[busy,load]=useState(false);
 const q=text.trim(),net=useOnline(),flags=useFlags(),input=useRef<HTMLInputElement>(null);
 useEffect(()=>gestures(()=>{haptic.medium();toggle(true)},drop),[]);
 useEffect(()=>{
  let timer=0,idle=0;
  const cancel=()=>{clearTimeout(timer);window.cancelIdleCallback?.(idle)};
  const update=()=>{cancel();timer=window.setTimeout(()=>{
   const build=()=>{void indexAll().catch(()=>fail('Índice local indisponível'))};
   if(typeof window.requestIdleCallback==='function')idle=requestIdleCallback(build,{timeout:1500});else build()
  },500)};
  update();const off=subscribe(update);window.addEventListener('812:records',update);
  return ()=>{cancel();off();window.removeEventListener('812:records',update)}
 },[]);
 useEffect(()=>{if(open){const id=setTimeout(()=>input.current?.focus(),180);return()=>clearTimeout(id)}},[open]);
 useEffect(()=>{
  let active=true;fail('');set([]);
  if(q)void findLocal(q).then(ds=>{if(active)set(ds.filter(d=>(flags.cinema||d.tab!=='cinema')&&(flags.dev||d.tab!=='dev')&&(flags.kit_v2||d.tab!=='kit')&&(flags.calistenia||!['Exercícios','Skills'].includes(d.kind))))}).catch(()=>{if(active)fail('Falha na busca local')});
  return()=>{active=false}
 },[q,flags]);
 useEffect(()=>{
  remote([]);load(false);
  if(!net||!allow||q.length<2||!open)return;
  const c=new AbortController(),term=encodeURIComponent(q.slice(0,60)),base={body:'',tags:'',stamp:'',image:''};
  const timer=setTimeout(async()=>{
   load(true);const jobs:Promise<Doc[]>[]=[];
   if(flags.cinema)jobs.push(edge<{results:Item[]}>('/tmdb/search?q='+term,c.signal).then(r=>r.results.filter(m=>m.media_type==='movie'||m.media_type==='tv').slice(0,5).map(m=>({...base,id:'Cinema:'+m.media_type+':'+m.id,tab:'cinema',kind:'Cinema',title:label(m),image:picture(m.poster_path,'w185')||''}))));
   if(flags.dev)jobs.push(edge<Repo[]>('/gh/search?q='+term,c.signal).then(rs=>rs.filter(r=>/^[\w.-]+\/[\w.-]+$/.test(r.full_name)).slice(0,5).map(r=>({...base,id:'gh:'+r.id,tab:'dev',kind:'GitHub',title:r.full_name,url:'https://github.com/'+r.full_name,body:r.description||'',image:r.avatar}))));
   const results=await Promise.allSettled(jobs);
   if(c.signal.aborted)return;
   load(false);remote(results.flatMap(r=>r.status==='fulfilled'?r.value:[]));
   if(results.some(r=>r.status==='rejected'))fail('Parte da busca online está indisponível')
  },300);
  return()=>{clearTimeout(timer);c.abort()}
 },[net,allow,q,open,flags]);
 function close(){toggle(false);type('');setAllow(false);fail('')}
 function pick(d:Doc){
  close();if(d.url){void openUrl(d.url);return}
  if(d.kind==='Ajustes'){settings();return}
  const id=d.id.slice(d.id.indexOf(':')+1);
  sessionStorage.setItem('812.'+keys[d.kind],d.tab==='dev'?(d.kind==='Prompts'?'prompts':'repos'):id);
  go(d.tab);window.dispatchEvent(new Event('812:jump'))
 }
 function groups(rows:Doc[]){
  return Array.from(new Set(rows.map(r=>r.kind))).map(k=><section key={k}><h3>{k}</h3>{rows.filter(d=>d.kind===k).map(d=><button key={d.id} onClick={()=>pick(d)} translate="no">{d.image?<img loading="lazy" alt="" referrerPolicy="no-referrer" src={d.image}/>:<b>{d.title.slice(0,2).toUpperCase()}</b>}<span>{marked(d.title,q)}<small>{marked(d.body,q)}</small></span></button>)}</section>)
 }
 return <>{height>0&&<svg className="find-drop" width="130" height="115" aria-hidden><defs><filter id="find-glass"><feGaussianBlur stdDeviation="6"/><feColorMatrix values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 19 -8"/></filter></defs><g filter="url(#find-glass)" fill="#ebeffabb"><ellipse cx="65" rx="50" ry="14"/><ellipse cx="65" cy={height*.41} rx="10" ry={height*.5}/><circle cx="65" cy={height} r={9+height*.17}/></g></svg>}
 <Sheet open={open} onClose={close} title="Busca universal" height="86dvh"><div className="universal">
 <input ref={input} className="field" type="text" inputMode="search" autoComplete="off" autoCorrect="off" maxLength={100} aria-label="Buscar no aparelho" placeholder="Buscar no aparelho" value={text} onChange={e=>type(e.target.value)}/>
 <OfflineNotice/>{!q&&<DesignState kind="empty" title="O que você procura?" description="Notas, exercícios, ferramentas e mais."/>}
 {groups(local)}{q&&!local.length&&!error&&<p className="footnote">Nenhum resultado local</p>}
 {net&&(flags.dev||flags.cinema)&&<label><input type="checkbox" checked={allow} onChange={e=>{setAllow(e.target.checked);fail('')}}/> Enviar busca online via 812-edge</label>}
 {busy&&<DesignState kind="loading" compact/>}{online.length>0&&<><h2>Online</h2>{groups(online)}</>}{error&&<DesignState kind="error" title={error}/>}
 </div></Sheet></>
}
