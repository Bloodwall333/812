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
export default function Cinema(){
 const [tab,select]=useState('Cinema'),[shelf,setShelf]=useState<{name:string;items:Item[]}[]>([]),[query,type]=useState(''),[q,search]=useState(''),[busy,load]=useState(true),[error,fail]=useState(''),[current,show]=useState<Item>(),[detail,set]=useState<Details>(),[videos,watch]=useState<Video[]>([]),[list,save]=useState<Saved[]>([]),[retry,again]=useState(0);
 useJump(true,'cinema',key=>{const [media_type,id]=key.split(':');if((media_type==='tv'||media_type==='movie')&&/^\d+$/.test(id)){select('Cinema');show({media_type,id:Number(id)})}});
 useEffect(()=>{const c=new AbortController(),signal=c.signal;fail('');load(true);set(undefined);
 let disabled=false;
 async function run(){
  const saved=await movies.list({limit:100});if(signal.aborted)return;save(saved.map(r=>r.payload));
  if(current){const d=await edge<Details&{enabled?:boolean}>('/tmdb/'+current.media_type+'/'+current.id,signal);if(d.enabled===false){disabled=true;throw Error('Cinema indisponível agora')}if(!signal.aborted)set(d);return}
  if(tab==='YouTube'||tab==='Histórico'){const v=tab==='YouTube'?await videosFor(q,signal):(await history.list()).map(r=>r.payload);if(!signal.aborted)watch(v);return}
  if(tab==='Minha lista')return;
  const routes=q?[['Busca','search?q='+encodeURIComponent(q),'movie']]:shelves;
  const rows=await Promise.all(routes.map(async ([name,path,t])=>{
   try{const data=await edge<{results:Item[];enabled?:boolean}>('/tmdb/'+path,signal);if(data.enabled===false)disabled=true;if(data.enabled===false||!Array.isArray(data.results))return null;return {name,items:data.results.filter(x=>!x.media_type||['movie','tv'].includes(x.media_type)).map(x=>({...x,media_type:x.media_type||t as Kind}))}}catch{return null}
  }));
  if(!rows.some(Boolean))throw Error('Catálogo indisponível');
  if(!signal.aborted)setShelf(rows.flatMap(r=>r?.items.length?[r]:[]));
 }
 run().catch(()=>{if(!signal.aborted)fail(!navigator.onLine?'Sem conexão com a internet.':disabled?'O serviço de catálogo está desativado.':'O serviço não respondeu. Tente novamente.')}).finally(()=>{if(!signal.aborted)load(false)});
 return()=>c.abort();
 },[q,current,tab,retry]);
 const parsed=detail&&details(detail),entry=list.find(x=>current&&key(x)===key(current));
 async function change(seen:boolean,score:number,remove=false){
  if(!current?.media_type)return;
  const {id,media_type,title,name,poster_path}=current;
  const row={id,media_type,title,name,poster_path,seen,score};
  try{if(remove)await movies.remove(key(row));else await movies.put(key(row),row);save(prev=>[...remove?[]:[row],...prev.filter(x=>key(x)!==key(row))])}catch{fail('Falha ao salvar a lista.')}
 }
 function open(i?:Item){show(i);document.querySelector('#pane-cinema .screen')?.scrollTo(0,0)}
 function rail(name:string,items:Item[]){return <section key={name}><h2>{name}</h2><div className="filmRail">{items.map(i=><button key={key(i)} onClick={()=>open(i)}><img width="133" height="200" src={picture(i.poster_path)} srcSet={picture(i.poster_path)?picture(i.poster_path,'w185')+' 1x, '+picture(i.poster_path)+' 2x':undefined} loading="lazy" decoding="async" alt=""/><b>{label(i)}</b></button>)}</div></section>}
 const rows=tab==='Minha lista'?[{name:'Quero ver',items:list.filter(x=>!x.seen)},{name:'Já vi',items:list.filter(x=>x.seen)}]:shelf;
 const hero=rows[0]?.items[0];
 const yt=(v:Video)=><button key={v.id} onClick={()=>{void history.put(v.id,v).catch(()=>fail('Histórico indisponível'));void openUrl(videoURL(v.id))}}><div className="frame"><img src={thumb(v.id,true)} loading="lazy" alt="" onError={e=>{if(e.currentTarget.src!==thumb(v.id))e.currentTarget.src=thumb(v.id)}}/><small>{duration(seconds(v.contentDetails.duration))}</small></div><b>{v.snippet.title}</b><p>{v.avatar&&<img className="channel" src={v.avatar} alt=""/>}{v.snippet.channelTitle}</p></button>;
 const shorts=videos.filter(v=>/#shorts\b/i.test(v.snippet.title+' '+v.snippet.description)&&seconds(v.contentDetails.duration)<=180);
 return <div className="vd screen cine">
 {current?<button className="pill" onClick={()=>open()}>Voltar</button>:<><h1>{tab}</h1><div className="vd-chips">{['Cinema','Minha lista','YouTube','Histórico'].map(t=><button key={t} className={'vd-chip '+(tab===t?'on':'')} onClick={()=>{select(t);search('');type('')}}>{t}</button>)}</div>
 {['Cinema','YouTube'].includes(tab)&&<form onSubmit={e=>{e.preventDefault();if(!query||query.trim().length>=2)search(query.trim())}}><input className="field" translate="no" maxLength={100} placeholder={tab==='Cinema'?'Filmes e séries':'Buscar no YouTube'} value={query} onChange={e=>type(e.target.value)}/><button className="pill">Buscar</button></form>}</>}
 {busy?<DesignState kind="loading" compact/>:error?<><DesignState kind="error" description={error}/><button className="pill" onClick={()=>again(x=>x+1)}>Tentar novamente</button></>:current&&detail&&parsed?<article>
 <div className="feature"><img className="backdrop" src={picture(detail.backdrop_path||detail.poster_path,'w780')} alt=""/>{parsed.logo?<img className="filmlogo" src={parsed.logo} alt={label(detail)}/>:<h1>{label(detail)}</h1>}</div>
 <div className="vd-chips"><span className="pill" style={{background:badges[parsed.rating||''],color:['12','14'].includes(parsed.rating||'')?'black':'white'}}>{parsed.rating&&badges[parsed.rating]?parsed.rating:'Sem classificação BR'}</span>{parsed.trailer&&<button className="pill on" onClick={()=>openUrl(parsed.trailer)}>Ver trailer</button>}<button className="pill" onClick={()=>change(false,0,!!entry)}>{entry?'Remover da lista':'Quero ver'}</button><button className="pill" onClick={()=>change(true,entry?.score||0)}>Já vi</button></div>
 {entry?.seen&&<label>Minha nota <select value={entry.score} onChange={e=>change(true,+e.target.value)}>{Array.from({length:11},(_,n)=><option key={n} value={n}>{n||'Sem nota'}</option>)}</select></label>}
 <p>{detail.overview}</p><h2>Onde assistir no Brasil</h2>
 {parsed.provider?Object.entries(offers).map(([k,title])=>{const items=parsed.provider?.[k as keyof typeof offers];return items?.length?<section key={k}><h3>{title}</h3><div className="filmRail">{items.map(v=><button key={v.provider_id} disabled={!parsed.link} onClick={()=>openUrl(parsed.link)}><img src={picture(v.logo_path,'w92')} width="54" height="54" alt={v.provider_name}/></button>)}</div></section>:null}):<p>Sem oferta informada.</p>}
 <small>Dados de onde assistir: JustWatch</small>
 <h2>Elenco</h2><div className="filmRail">{detail.credits?.cast.slice(0,16).map(c=><div key={c.id}><img width="96" height="132" loading="lazy" src={picture(c.profile_path,'w185')} alt=""/><b>{c.name}</b><small>{c.character}</small></div>)}</div>
 {rail('Recomendações',(detail.recommendations?.results||[]).map(x=>({...x,media_type:current.media_type})))}</article>:['YouTube','Histórico'].includes(tab)?<>{!videos.length&&<DesignState kind="empty" title="Nenhum vídeo"/>}{shorts.length>0&&<><h2>Shorts</h2><div className="filmRail shorts">{shorts.map(yt)}</div></>}<section className="videoGrid">{videos.filter(v=>!shorts.includes(v)).map(yt)}</section></>:<>
 {hero&&<button className="feature" onClick={()=>open(hero)}><img className="backdrop" src={picture(hero.backdrop_path||hero.poster_path,'w780')} alt=""/><strong>{label(hero)}</strong></button>}
 {!rows.some(x=>x.items.length)&&<DesignState kind="empty" title="Nenhum título encontrado"/>}{rows.map(r=>r.items.length?rail(r.name,r.items):null)}</>}
 </div>
}
