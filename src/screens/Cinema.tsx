import {App as NativeApp} from '@capacitor/app';
import {square} from '../lib/monitor';
import {isNative} from '../lib/native';
import {SmartImage} from '../components/SmartImage';
import {Screen} from '../components/Screen';
import {useFlags} from '../lib/flags';
import {EdgeError,edgeMessage} from '../lib/edge';
import {useRef,type CSSProperties} from 'react';
import {ArrowLeft} from '@phosphor-icons/react/ArrowLeft';
import {useBackHandler} from '../glass/ui';
type Row={name:string;items:Item[];pending?:boolean;error?:EdgeError};
function ChannelAvatar({video}:{video:Video}){
 return <SmartImage className="channel" kind="avatar" path={video.avatar} title={video.snippet.channelTitle} width={28} height={28} circle/>;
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
import {details,duration,label,seconds,videosFor,type Details,type Item,type Kind,type Video} from '../lib/catalogue';
import {createRepository} from '../lib/localRecords';
import {openUrl,openYouTubeVideo} from '../lib/native';
import {youtubeVideoId} from '../lib/youtubeLinks';
import {DesignState,GlassSelect} from '../components/DesignSystem';
import './cinema.css';
type Saved=Item&{media_type:Kind;seen:boolean;score:number};
const movies=createRepository<Saved>('cinema'),history=createRepository<Video>('videos');
const shelves=[['Filmes da semana','trending','movie'],['Séries da semana','trending?type=tv','tv'],['Nos cinemas','now-playing','movie'],...['Netflix','Prime Video','Disney+','Max','Globoplay','Apple TV+'].map((name,i)=>[name,'discover?provider='+[8,119,337,1899,307,350][i],'movie'])] as const;
const badges:Record<string,string>={L:'#248b48','10':'#126ac8','12':'#ffd134','14':'#fb7d16','16':'#cb2028','18':'#050505'};
const offers={flatrate:'Assinatura',rent:'Aluguel',buy:'Compra',free:'Grátis',ads:'Com anúncios'};
const key=(d:Item)=>d.media_type+':'+d.id;
export default function Cinema({active}:{active:boolean}){
 const {youtube}=useFlags();
 const [savedVideos,setSavedVideos]=useState<{id:string;title:string}[]>([]),[positions,setPositions]=useState<Record<string,number>>({});
 const [recent,setRecent]=useState<Video[]>([]),[problem,setProblem]=useState<EdgeError>(),[old,setOld]=useState(false);
 useEffect(()=>{
  if(!youtube||!active||!isNative)return;
  let live=true;
  const read=()=>void square.youtubeLibrary({ids:recent.map(v=>v.id)}).then(data=>{if(live){setSavedVideos(data.favorites);setPositions(data.positions)}}).catch(()=>{});
  read();const listener=NativeApp.addListener('resume',read);
  return()=>{live=false;void listener.then(x=>x.remove()).catch(()=>{})};
 },[active,recent,youtube]);
 const [videoLink,setVideoLink]=useState(''),[linkError,setLinkError]=useState('');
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
 useBackHandler(active&&!!current,()=>open());
 const parsed=detail&&details(detail),entry=list.find(x=>current&&key(x)===key(current));
 async function change(seen:boolean,score:number,remove=false){
  if(!current?.media_type)return;
  const {id,media_type,title,name,poster_path}=current;
  const row={id,media_type,title,name,poster_path,seen,score};
  try{if(remove)await movies.remove(key(row));else await movies.put(key(row),row);save(prev=>[...remove?[]:[row],...prev.filter(x=>key(x)!==key(row))])}catch{fail('Falha ao salvar a lista.')}
 }
 function open(i?:Item){show(i);document.querySelector('#pane-cinema .screen')?.scrollTo(0,0)}
 function rail(name:string,items:Item[]){return <section key={name}><h2>{name}</h2><div className="filmRail">{items.map(i=><button key={key(i)} onClick={()=>open(i)}><SmartImage kind="tmdb" path={i.poster_path} size="w342" title={label(i)} width={133} height={200}/><b>{label(i)}</b></button>)}</div></section>}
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
 const yt=(v:Video)=><button className="videoCard" aria-label={"Assistir vídeo: "+v.snippet.title} key={v.id} onClick={()=>{setRecent(r=>[v,...r.filter(x=>x.id!==v.id)].slice(0,12));void history.put(v.id,v).catch(()=>fail('Histórico indisponível'));void openYouTubeVideo(v.id,v.snippet.title)}}><div className="frame"><SmartImage kind="yt" path={v.id} title={v.snippet.title} width={320} height={180}/><small>{duration(seconds(v.contentDetails.duration))}</small>{positions[v.id]>0&&seconds(v.contentDetails.duration)>0&&<progress className="video-progress" aria-label="Progresso assistido" max={seconds(v.contentDetails.duration)} value={Math.min(seconds(v.contentDetails.duration),positions[v.id])}/>}</div><b>{v.snippet.title}</b><p><ChannelAvatar video={v}/>{v.snippet.channelTitle}</p></button>;
 const shorts=videos.filter(v=>Number(v.player?.embedHeight)>Number(v.player?.embedWidth)&&seconds(v.contentDetails.duration)>0&&seconds(v.contentDetails.duration)<=180);
 return <Screen title="Cinema" active={active}><div className="cine">
 {current?(busy||!detail?<button className="cine-back pill" aria-label="Voltar" onClick={()=>open()}><ArrowLeft size={20}/></button>:null):<><div className="cineSegments" style={{'--segment-count':youtube?3:2,'--segment-active':tab==='Cinema'?0:tab==='Minha lista'?1:2} as CSSProperties}>{['Cinema','Minha lista',...(youtube?['YouTube']:[])].map(t=><button key={t} aria-pressed={t===tab} className={'vd-chip '+(tab===t?'on':'')} onClick={()=>{select(t);search('');type('')}}>{t==='Cinema'?'Filmes e séries':t}</button>)}</div>
 {['Cinema','YouTube'].includes(tab)&&<form onSubmit={e=>{e.preventDefault();if(!query||query.trim().length>=2)search(query.trim())}}><input className="field" translate="no" maxLength={100} placeholder={tab==='Cinema'?'Filmes e séries':'Buscar no YouTube'} value={query} onChange={e=>type(e.target.value)}/><button className="pill">Buscar</button></form>}</>}
 {tab==='YouTube'&&!current&&<form className="youtube-link-form" onSubmit={e=>{e.preventDefault();const value=videoLink.trim();if(!youtubeVideoId(value)){setLinkError('Insira um link de vídeo válido do YouTube.');return}setLinkError('');void openUrl(value)}}><label className="youtube-link-label" htmlFor="cinema-video-url">Link do YouTube</label><input id="cinema-video-url" type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} className="field" aria-label="Link do YouTube" placeholder="Cole o endereço do vídeo" value={videoLink} onChange={e=>setVideoLink(e.target.value)} maxLength={2048}/><button type="submit" className="pill">Abrir link</button>{linkError&&<p role="alert">{linkError}</p>}</form>}
 {busy?<DesignState kind="loading" compact/>:problem&&!old?<Failure error={problem} provider={tab==='YouTube'?'YouTube':'TMDB'} retry={()=>again(x=>x+1)}/>:error?<><DesignState kind="error" description={error}/><button className="pill" onClick={()=>again(x=>x+1)}>Tentar novamente</button></>:current&&detail&&parsed?<article>
 <div className="feature detail-feature"><SmartImage className="backdrop" kind="tmdb" path={detail.backdrop_path||detail.poster_path} size="w780" title={label(detail)} width={780} height={439} priority/><button className="cine-back pill" aria-label="Voltar" onClick={()=>open()}><ArrowLeft size={20}/></button></div><div className="detail-heading"><SmartImage kind="tmdb" path={detail.poster_path} size="w342" title={label(detail)} width={100} height={150} priority/><div><h1>{label(detail)}</h1><p>{[detail.release_date?.slice(0,4)||detail.first_air_date?.slice(0,4),detail.genres?.map(g=>g.name).slice(0,2).join(' · '),typeof detail.vote_average==='number'?'Nota '+detail.vote_average.toFixed(1).replace('.',','):null].filter(Boolean).join(' · ')}</p></div></div>
 <div className="vd-chips"><span className="pill" style={{background:badges[parsed.rating||''],color:['12','14'].includes(parsed.rating||'')?'black':'white'}}>{parsed.rating&&badges[parsed.rating]?parsed.rating:'Sem classificação BR'}</span>{youtube&&parsed.trailer&&<button className="pill on" onClick={()=>openUrl(parsed.trailer)}>Ver trailer</button>}<button className="pill" onClick={()=>change(false,0,!!entry)}>{entry?'Remover da lista':'Quero ver'}</button><button className="pill" onClick={()=>change(true,entry?.score||0)}>Já vi</button></div>
 {entry?.seen&&<div className="lbl">Minha nota <GlassSelect value={String(entry.score)} onChange={v=>change(true,+v)} options={Array.from({length:11},(_,n)=>({value:String(n),label:n?String(n):"Sem nota"}))}/></div>}
 <p>{detail.overview}</p><h2>Onde assistir no Brasil</h2>
 {parsed.provider?Object.entries(offers).map(([k,title])=>{const items=parsed.provider?.[k as keyof typeof offers];return items?.length?<section key={k}><h3>{title}</h3><div className="filmRail">{items.map(v=><button key={v.provider_id} disabled={!parsed.link} onClick={()=>openUrl(parsed.link)}><SmartImage kind="tmdb" path={v.logo_path} size="w92" title={v.provider_name} width={54} height={54}/></button>)}</div></section>:null}):<p>Sem oferta informada.</p>}
 <small>Dados de onde assistir: JustWatch</small>
 <h2>Elenco</h2><div className="filmRail">{detail.credits?.cast.slice(0,16).map(c=><div key={c.id}><SmartImage kind="tmdb" path={c.profile_path} size="w185" title={c.name} width={96} height={128}/><b>{c.name}</b><small>{c.character}</small></div>)}</div>
 {rail('Recomendações',(detail.recommendations?.results||[]).map(x=>({...x,media_type:current.media_type})))}</article>:tab==='YouTube'?<>{recent.length>0&&<><h2>Vistos recentemente</h2><div className="recentVideos"><div className="recentTop">{yt(recent[0])}</div>{recent.length>1&&<div className="filmRail recentRail">{recent.slice(1).map(yt)}</div>}</div></>}{old&&problem&&<p>{edgeMessage(problem,'YouTube')} · de mais cedo</p>}{!videos.length&&<DesignState kind="empty" title="Nenhum vídeo"/>}{shorts.length>0&&<><h2>Shorts</h2><div className="filmRail shorts">{shorts.map(yt)}</div></>}<section className="videoGrid">{videos.filter(v=>!shorts.includes(v)).map(yt)}</section></>:<>
 {hero&&<div className="feature cineHero"><SmartImage className="backdrop" kind="tmdb" path={hero.backdrop_path||hero.poster_path} size="w780" title={label(hero)} width={780} height={439} priority/>
 {top?.logo?<SmartImage className="filmlogo" src={top.logo} title={label(hero)} width={280} height={110} logo priority/>:<strong>{label(hero)}</strong>}
 <p className="cine-meta">{[hero.release_date?.slice(0,4)||hero.first_air_date?.slice(0,4),featured?.genres?.map(g=>g.name).slice(0,2).join(" · "),typeof hero.vote_average==="number"?"Nota "+hero.vote_average.toFixed(1).replace(".",","):null].filter(Boolean).join(" · ")}</p>
 {top?.rating&&badges[top.rating]&&<span className="pill" style={{background:badges[top.rating],color:['12','14'].includes(top.rating)?'black':'white'}}>{top.rating}</span>}
 <div className="heroActions"><button className="pill on" onClick={()=>open(hero)}>Ver detalhes</button>
 <button className="pill" disabled={!!heroSaved} onClick={async()=>{
 if(!hero.media_type)return;
 const row={...hero,media_type:hero.media_type,score:0,seen:false};
 try{await movies.put(key(row),row);save(prev=>[row,...prev])}catch{fail('Falha ao salvar a lista.')}
 }}>{heroSaved?'Na lista':'Quero ver'}</button></div></div>}
 {youtube&&tab==='Minha lista'&&savedVideos.length>0&&<section><h2>Vídeos salvos</h2><div className="videoGrid">{savedVideos.map(v=><button className="videoCard" key={v.id} onClick={()=>void openYouTubeVideo(v.id,v.title)}><div className="frame"><SmartImage kind="yt" path={v.id} title={v.title} width={320} height={180}/></div><b>{v.title}</b></button>)}</div></section>}
 {!rows.some(x=>x.items.length||x.pending||x.error)&&!(youtube&&tab==='Minha lista'&&savedVideos.length)&&<DesignState kind="empty" title="Nenhum título encontrado"/>}
 {rows.map((r,i)=>r.pending?<section key={r.name} aria-busy="true"><h2>{r.name}</h2><div className="filmRail placeholders"><i/><i/><i/></div></section>:r.error?<section key={r.name}><h2>{r.name}</h2><Failure provider="TMDB" error={r.error} retry={()=>reload.current(i)}/></section>:r.items.length?rail(r.name,r.items):null)}</>}
 </div></Screen>
}
