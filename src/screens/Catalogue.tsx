import {useState,useEffect} from 'react';
import { X } from '@phosphor-icons/react/X';
import { Play } from '@phosphor-icons/react/Play';
import {backends,combine,picks,type Recording} from '../lib/musicBackend';
import {pause,usePlayer} from '../lib/music';

export function Catalogue({query,active}:{query:string;active:boolean}){
 const [rows,set]=useState<Recording[]>(()=>picks(query));
 const [source,filter]=useState<string>("Todas");
 const [pending,count]=useState(0);
 const [selected,select]=useState<Recording|null>(null);
 const options=Array.from(new Set(rows.map(t=>t.provider)));
 const playing=usePlayer(s=>s.playing);
 useEffect(()=>{if(playing||!active)select(null)},[playing,active]);
 useEffect(()=>{
  if(!active||query.trim().length<2)return;
  let live=true;
  const timer=setTimeout(()=>{
   const link=/^(?:https?:|spotify:)/i.test(query);
   const sources=link?[backends.Spotify]:Object.values(backends);
   count(sources.length);
   for(const source of sources){
    source.search(query).then(hits=>{if(live)set(old=>combine([...old,...hits],query))})
    .catch(()=>{}).finally(()=>{if(live)count(n=>n-1)});
   }
  },420);
  return ()=>{live=false;clearTimeout(timer)};
 },[query,active]);
 if(!query.trim())return null;
 return <section className="mu-sec">
 {selected&&<div className="mu-embed">
 <button className="mu-row" onClick={()=>select(null)}><X size={20}/> Fechar · {selected.provider}</button>
 {selected.preview?<audio controls autoPlay style={{width:'100%'}} src={selected.preview}/>:<iframe key={selected.id} title={selected.title} style={{width:'100%',border:0,borderRadius:16,height:selected.provider==='Spotify'?155:selected.provider==='SoundCloud'?166:220}} referrerPolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture" src={backends[selected.provider].player(selected)}/>}
 </div>}
 {rows.length>0&&<h3>Faixas</h3>}
 {options.length>1&&<div className="vd-chips">{['Todas',...options].map(key=><button key={key} className={'vd-chip'+(source===key?' on':'')} aria-pressed={source===key} onClick={()=>filter(key)}>{key}</button>)}</div>}
 {rows.filter(t=>source==='Todas'||source===t.provider).slice(0,22).map(t=><button key={t.provider+t.id} className="mu-row" onClick={e=>{pause();select(t);e.currentTarget.closest('.screen')?.scrollTo({top:0,behavior:'smooth'})}}>
 {t.image&&<img className="mu-art" src={t.image} alt="" width={46} height={46} loading="lazy" onError={e=>{e.currentTarget.hidden=true}}/>}
 <span className="mu-row-t"><b translate="no">{t.title}</b><small>{t.artist} · {t.provider}{t.provider==='YouTube'?'':' · abrir player'}</small></span><Play size={18}/>
 </button>)}
 {pending>0&&<small className="vd-hint">Consultando catálogos…</small>}
 </section>
}
