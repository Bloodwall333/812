import {square} from '../lib/monitor';
import {Screen} from '../components/Screen';
import {useFlags} from '../lib/flags';
import {EdgeError,edgeMessage} from '../lib/edge';
import {useRef} from 'react';
type Row={name:string;items:Item[];pending?:boolean;error?:EdgeError};
function ChannelAvatar({video}:{video:Video}){
 const [failed,setFailed]=useState('');
 if(video.avatar&&video.avatar!==failed)return <img className="channel" referrerPolicy="no-referrer" src={video.avatar} alt="" onError={()=>setFailed(video.avatar??'')}/>;
 return <span aria-hidden="true" style={{display:'inline-grid',placeItems:'center',width:24,height:24,borderRadius:'50%',background:'#29292c',color:'white',marginRight:6}}>{Array.from(video.snippet.channelTitle.trim())[0]?.toLocaleUpperCase('pt-BR')||'•'}</span>;
}
function Failure({error,retry,provider}:{error:EdgeError;retry:()=>void;provider:string}){
 const [wait,tick]=useState(error.kind==='rate_limited'?error.retryAfter||60:0);
 useEffect(()=>{if(!wait)return;const timer=setTimeout(()=>tick(wait-1),1000);return()=>clearTimeout(timer)},[wait]);
 return <div role="alert"><p>{edgeMessage(new EdgeError(error.kind,error.status,wait),provider)}</p>
 {error.kind==='unreachable'&&<small>Código de diagnóstico · servidor inacessível</small>}
 {!['disabled','key_missing','provider_quota','origin_denied'].includes(error.kind)&&<button className="pill" disabled={wait>0} onClick={retry}>Tentar de novo</button>}</div>
}
import {useJump} from '../lib/useJump';
import {useEffect,useState} from 'react';
import {edge} from '../lib/edge';
import {details,duration,label,picture,seconds,thumb,videoURL,videosFor,type Details,type Item,type Kind,type Video} from '../lib/catalogue';
import {createRepository} from '../lib/localRecords';
import {openUrl} from '../lib/native';
import {DesignState} from '../components/DesignSystem';
import './cinema.css';
type Saved=Item&{media_type:Kind;seen:boolean;score:number};
const movies=createRepository<Saved>('cinema'),history=createRepository<Video>('videos');
const shelves=[['Filmes da semana','trending','movie'],['Séries da semana','trending?type=tv','tv'],['Nos cinemas','now-playing','movie'],...['Netflix','Prime Video','Disney+','Max','Globoplay','Apple TV+'].map((name,i)=>[name,'discover?provider='+[8,119,337,1899,307,350][i],'movie'])] as const;
const badges:Record<string,string>={L:'#248b48','10':'#126ac8','12':'#ffd134','14':'#fb7d16','16':'#cb2028','18':'#050505'};
const offers={flatrate:'Assinatura',rent:'Aluguel',buy:'Compra',free:'Grátis',ads:'Com anúncios'};
const key=(d:Item)=>d.media_type+':'+d.id;
export default function Cinema({active}:{active:boolean}){
 const {youtube}=useFlags();
 const [recent,setRecent]=useState<Video[]>([]),[problem,setProblem]=useState<EdgeError>(),[old,setOld]=useState(false);
 const reload=useRef<(i:number)=>void>(()=>{});
 const [tab,select]=useState('Cinema'),[shelf,setShelf]=useState<Row[]>([]),[query,type]=useState(''),[q,search]=useState(''),[busy,load]=useState(true),[error,fail]=useState(''),[current,show]=useState<Item>(),[detail,set]=useState<Details>(),[videos,watch]=useState<Video[]>([]),[list,save]=useState<Saved[]>([]),[retry,again]=useState(0);
 useEffect(()=>{if(!youtube&&tab==='YouTube')select('Cinema')},[youtube,tab]);
 useJump(true,'cinema',key=>{const [media_type,id]=key.split(':');if((media_type==='tv'||media_type==='movie')&&/^\d+$/.test(id)){select('Cinema');show({media_type,id:Number(id)})}});
 useEffect(()=>{const c=new AbortController(),signal=c.signal;fail('');load(true);set(undefined);
 setProblem(undefined);setOld(false);
 async function run(){
  const saved=await movies.list({limit:100});if(signal.aborted)return;save(saved.map(r=>r.payload));
  if(current){const d=await edge<Details&{enabled?:boolean}>('/tmdb/'+current.media_type+'/'+current.id,signal);if(d.enabled===false)throw new EdgeError('disabled');if(!signal.aborted)set(d);return}
  if(tab==='YouTube'){
   if(!youtube)return;
   const seen=await history.list({limit:12});
   if(signal.aborted)return;
   setRecent(seen.map(r=>r.payload));watch([]);
   const cache='812.yt.last';
   try{
    const v=await videosFor(q,signal);
    if(!signal.aborted){watch(v);try{localStorage.setItem(cache,JSON.stringify({q,v,at:Date.now()}))}catch{}}
   }catch(e){
    if(signal.aborted)return;
    if(e instanceof EdgeError&&e.kind==='provider_quota'){
     try{const saved=JSON.parse(localStorage.getItem(cache)||'null');if(saved?.q===q&&Date.now()-saved.at<86400000&&Array.isArray(saved.v)){watch(saved.v);setOld(true);setProblem(e);return}}catch{}
    }
    throw e;
   }
   return;
  }
  if(tab==='Minha lista')return;
  const routes=q?[['Busca','search?q='+encodeURIComponent(q),'movie']]:shelves;
  const next:Row[]=routes.map(([name])=>({name,items:[],pending:true}));
  setShelf([...next]);load(false);
  async function one(i:number){
   const [name,path,t]=routes[i];
   next[i]={name,items:[],pending:true};setShelf([...next]);
   try{
    const data=await edge<{results:Item[];enabled?:boolean}>('/tmdb/'+path,signal);
    if(data.enabled===false)throw new EdgeError('disabled');
    if(!Array.isArray(data.results))throw new EdgeError('provider_unavailable');
    next[i]={name,items:data.results.filter(x=>!x.media_type||['movie','tv'].includes(x.media_type)).map(x=>({...x,media_type:x.media_type||t as Kind}))};
   }catch(e){next[i]={name,items:[],error:e instanceof EdgeError?e:new EdgeError('provider_unavailable')}}
   if(!signal.aborted){
    setShelf([...next]);
    if(next.every(x=>x.error))setProblem(next[0].error);
   }
  }
  reload.current=i=>{void one(i)};
  await Promise.all(next.map((_,i)=>one(i)));
 }
 run().catch(e=>{if(!signal.aborted)setProblem(e instanceof EdgeError?e:new EdgeError('provider_unavailable'))}).finally(()=>{if(!signal.aborted)load(false)});
 return()=>c.abort();
 },[q,current,tab,retry,youtube]);
 const parsed=detail&&details(detail),entry=list.find(x=>current&&key(x)===key(current));
 async function change(seen:boolean,score:number,remove=false){
  if(!current?.media_type)return;
  const {id,media_type,title,name,poster_path}=current;
  const row={id,media_type,title,name,poster_path,seen,score};
  try{if(remove)await movies.remove(key(row));else await movies.put(key(row),row);save(prev=>[...remove?[]:[row],...prev.filter(x=>key(x)!==key(row))])}catch{fail('Falha ao salvar a lista.')}
 }
 function open(i?:Item){show(i);document.querySelector('#pane-cinema .screen')?.scrollTo(0,0)}
 function rail(name:string,items:Item[]){return <section key={name}><h2>{name}</h2><div className="filmRail">{items.map(i=><button key={key(i)} onClick={()=>open(i)}><img width="133" height="200" src={picture(i.poster_path)} srcSet={picture(i.poster_path)?picture(i.poster_path,'w185')+' 1x, '+picture(i.poster_path)+' 2x':undefined} loading="lazy" decoding="async" alt=""/><b>{label(i)}</b></button>)}</div></section>}
 const rows:Row[]=tab==='Minha lista'?[{name:'Quero ver',items:list.filter(x=>!x.seen)},{name:'Já vi',items:list.filter(x=>x.seen)}]:shelf;
 const hero=rows.find(r=>r.items.length)?.items[0];
 const [featured,setFeatured]=useState<Details>();
 useEffect(()=>{
  setFeatured(undefined);
  if(!hero||current||tab!=='Cinema')return;
  const c=new AbortController();
  void edge<Details>('/tmdb/'+hero.media_type+'/'+hero.id,c.signal).then(d=>{if(!c.signal.aborted)setFeatured(d)}).catch(()=>{});
  return()=>c.abort();
 },[hero,current,tab]);
 const top=featured&&details(featured);
 const heroSaved=hero&&list.some(x=>key(x)===key(hero));
 const yt=(v:Video)=><button key={v.id} onClick={()=>{setRecent(r=>[v,...r.filter(x=>x.id!==v.id)].slice(0,12));void history.put(v.id,v).catch(()=>fail('Histórico indisponível'));void square.officialVideo({id:v.id}).catch(()=>openUrl(videoURL(v.id)))}}><div className="frame"><img src={thumb(v.id,true)} loading="lazy" alt="" onError={e=>{if(e.currentTarget.src!==thumb(v.id))e.currentTarget.src=thumb(v.id)}}/><small>{duration(seconds(v.contentDetails.duration))}</small></div><b>{v.snippet.title}</b><p><ChannelAvatar video={v}/>{v.snippet.channelTitle}</p></button>;
 const shorts=videos.filter(v=>Number(v.player?.embedHeight)>Number(v.player?.embedWidth)&&seconds(v.contentDetails.duration)>0&&seconds(v.contentDetails.duration)<=180);
 return <Screen title="Cinema" active={active}><div className="cine">
 {current?<button className="pill" onClick={()=>open()}>Voltar</button>:<><div className="cineSegments">{['Cinema','Minha lista',...(youtube?['YouTube']:[])].map(t=><button key={t} aria-pressed={t===tab} className={'vd-chip '+(tab===t?'on':'')} onClick={()=>{select(t);search('');type('')}}>{t==='Cinema'?'Filmes e séries':t}</button>)}</div>
 {['Cinema','YouTube'].includes(tab)&&<form onSubmit={e=>{e.preventDefault();if(!query||query.trim().length>=2)search(query.trim())}}><input className="field" translate="no" maxLength={100} placeholder={tab==='Cinema'?'Filmes e séries':'Buscar no YouTube'} value={query} onChange={e=>type(e.target.value)}/><button className="pill">Buscar</button></form>}</>}
 {busy?<DesignState kind="loading" compact/>:problem&&!old?<Failure error={problem} provider={tab==='YouTube'?'YouTube':'TMDB'} retry={()=>again(x=>x+1)}/>:error?<><DesignState kind="error" description={error}/><button className="pill" onClick={()=>again(x=>x+1)}>Tentar novamente</button></>:current&&detail&&parsed?<article>
 <div className="feature"><img className="backdrop" src={picture(detail.backdrop_path||detail.poster_path,'w780')} alt=""/>{parsed.logo?<img className="filmlogo" src={parsed.logo} alt={label(detail)}/>:<h1>{label(detail)}</h1>}</div>
 <div className="vd-chips"><span className="pill" style={{background:badges[parsed.rating||''],color:['12','14'].includes(parsed.rating||'')?'black':'white'}}>{parsed.rating&&badges[parsed.rating]?parsed.rating:'Sem classificação BR'}</span>{parsed.trailer&&<button className="pill on" onClick={()=>openUrl(parsed.trailer)}>Ver trailer</button>}<button className="pill" onClick={()=>change(false,0,!!entry)}>{entry?'Remover da lista':'Quero ver'}</button><button className="pill" onClick={()=>change(true,entry?.score||0)}>Já vi</button></div>
 {entry?.seen&&<label>Minha nota <select value={entry.score} onChange={e=>change(true,+e.target.value)}>{Array.from({length:11},(_,n)=><option key={n} value={n}>{n||'Sem nota'}</option>)}</select></label>}
 <p>{detail.overview}</p><h2>Onde assistir no Brasil</h2>
 {parsed.provider?Object.entries(offers).map(([k,title])=>{const items=parsed.provider?.[k as keyof typeof offers];return items?.length?<section key={k}><h3>{title}</h3><div className="filmRail">{items.map(v=><button key={v.provider_id} disabled={!parsed.link} onClick={()=>openUrl(parsed.link)}><img src={picture(v.logo_path,'w92')} width="54" height="54" alt={v.provider_name}/></button>)}</div></section>:null}):<p>Sem oferta informada.</p>}
 <small>Dados de onde assistir: JustWatch</small>
 <h2>Elenco</h2><div className="filmRail">{detail.credits?.cast.slice(0,16).map(c=><div key={c.id}><img width="96" height="132" loading="lazy" src={picture(c.profile_path,'w185')} alt=""/><b>{c.name}</b><small>{c.character}</small></div>)}</div>
 {rail('Recomendações',(detail.recommendations?.results||[]).map(x=>({...x,media_type:current.media_type})))}</article>:tab==='YouTube'?<>{recent.length>0&&<><h2>Vistos recentemente</h2><div className="filmRail">{recent.map(yt)}</div></>}{old&&problem&&<p>{edgeMessage(problem,'YouTube')} · de mais cedo</p>}{!videos.length&&<DesignState kind="empty" title="Nenhum vídeo"/>}{shorts.length>0&&<><h2>Shorts</h2><div className="filmRail shorts">{shorts.map(yt)}</div></>}<section className="videoGrid">{videos.filter(v=>!shorts.includes(v)).map(yt)}</section></>:<>
 {hero&&<div className="feature cineHero"><img className="backdrop" src={picture(hero.backdrop_path||hero.poster_path,'w780')} alt=""/>
 {top?.logo?<img className="filmlogo" src={top.logo} alt={label(hero)}/>:<strong>{label(hero)}</strong>}
 {top?.rating&&badges[top.rating]&&<span className="pill" style={{background:badges[top.rating],color:['12','14'].includes(top.rating)?'black':'white'}}>{top.rating}</span>}
 <div className="heroActions"><button className="pill on" onClick={()=>open(hero)}>Ver detalhes</button>
 <button className="pill" disabled={!!heroSaved} onClick={async()=>{
 if(!hero.media_type)return;
 const row={...hero,media_type:hero.media_type,score:0,seen:false};
 try{await movies.put(key(row),row);save(prev=>[row,...prev])}catch{fail('Falha ao salvar a lista.')}
 }}>{heroSaved?'Na lista':'Quero ver'}</button></div></div>}
 {!rows.some(x=>x.items.length||x.pending||x.error)&&<DesignState kind="empty" title="Nenhum título encontrado"/>}
 {rows.map((r,i)=>r.pending?<section key={r.name} aria-busy="true"><h2>{r.name}</h2><div className="filmRail placeholders"><i/><i/><i/></div></section>:r.error?<section key={r.name}><h2>{r.name}</h2><Failure provider="TMDB" error={r.error} retry={()=>reload.current(i)}/></section>:r.items.length?rail(r.name,r.items):null)}</>}
 </div></Screen>
}
