import {useEffect, useState, useMemo} from 'react';
import { BookOpen } from '@phosphor-icons/react/BookOpen';
import { CaretRight } from '@phosphor-icons/react/CaretRight';
import {http} from '../lib/native';

type Entry = [string,string,string];
const fold = (s:string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();

export function Academic(){
 const [current,select]=useState<Entry|null>(null);
 const [rows,setRows]=useState<Entry[]>([]);
 const [query,search]=useState('');
 const [country,filter]=useState('');
 const [limit,page]=useState(12);
 const [error,fail]=useState(false);
 useEffect(()=>{ const ac=new AbortController();
 fetch('./academic.json',{signal:ac.signal}).then(r=>r.json()).then(setRows).catch(()=>{if(!ac.signal.aborted)fail(true)});
 return ()=>ac.abort() },[]);
 const countries=useMemo(()=>Array.from(new Set(rows.map(r=>r[1]))).sort(),[rows]);
 const hits=useMemo(()=>rows.filter(([name,c,site])=>(!country||country===c)&&fold(name+' '+site).includes(fold(query.trim()))),[query,country,rows]);
 return <details className="acad">
 <summary><BookOpen size={20}/><div>Fontes acadêmicas<small>{error?'Catálogo indisponível':rows.length+' instituições · '+countries.length+' países e territórios'}</small></div></summary>
 {current ? <Publications key={current[2]} entry={current} close={()=>select(null)}/> : <>
 <div className="os-bar"><input aria-label="Buscar instituição" placeholder="Nome ou site" value={query} onChange={e=>{search(e.target.value);page(12)}}/>
 <select aria-label="País" value={country} onChange={e=>{filter(e.target.value);page(12)}}><option value="">Todos</option>{countries.map(c=><option key={c}>{c}</option>)}</select></div>
 <small>{hits.length} resultados · Diretório Hipo · pesquisa integrada</small>
 {hits.slice(0,limit).map(([name,c,site])=><button key={site} onClick={()=>select([name,c,site])}><div>{name}<small>{c} · {site}</small></div><CaretRight size={17}/></button>)}
 {hits.length>limit&&<button onClick={()=>page(limit+20)}>Mostrar mais</button>}
 </>}
 </details>
}

type Paper={id:string;title:string;authorString?:string;pubYear?:string;abstractText?:string;journalTitle?:string}
function Publications({entry:[name,c,site],close}:{entry:Entry;close:()=>void}){
 const [list,set]=useState<Paper[]|null>(null);
 const [failed,fail]=useState(false);
 const [attempt,retry]=useState(0);
 useEffect(()=>{
  let alive=true;
  const query=encodeURIComponent('AFF:"'+name.replaceAll('"','')+'"');
  http('https://www.ebi.ac.uk/europepmc/webservices/rest/search?format=json&resultType=core&pageSize=10&query='+query,{json:true,timeout:9000}).then(r=>{
    const papers=(r.data as {resultList?:{result?:Paper[]}})?.resultList?.result;
    if(!Array.isArray(papers)) throw Error();
    if(alive)set(papers);
  }).catch(()=>{if(alive)fail(true)});
  return ()=>{alive=false};
 },[name,attempt]);
 return <div style={{paddingBottom:18}}><button onClick={close}>‹ Todas as instituições</button>
 <b>{name}</b><small>{c} · {site}</small>
 <p className="vd-sec">Publicações · Europe PMC</p>
 {failed?<button onClick={()=>{fail(false);retry(attempt+1)}}>Falha na consulta. Tentar novamente</button>:!list?<small>Buscando publicações…</small>:!list.length?<small>Nenhuma publicação encontrada com essa afiliação.</small>:list.map((p,i)=><details key={i} style={{borderTop:'1px solid #fff2',overflowWrap:'anywhere'}}>
 <summary>{p.title}</summary><small>{p.journalTitle} · {p.pubYear}</small><small>{p.authorString}</small>
 <p style={{fontSize:14,lineHeight:1.55}}>{p.abstractText?.replace(/<[^>]+>/g,' ')||'Resumo indisponível'}</p></details>)}
 </div>
}
