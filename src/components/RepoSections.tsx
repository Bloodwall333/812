import {useEffect,useState} from 'react';
import {deviceSection,detailTabs,type DetailTab,type DetailRow} from '../lib/githubDevice';
import {DesignState} from './DesignSystem';
export function RepoSections({full}:{full:string}){
 const [tab,select]=useState<DetailTab>('Visão geral'),[rows,setRows]=useState<DetailRow[]>([]),[folder,setFolder]=useState(''),[page,setPage]=useState(1),[more,setMore]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(false),[retry,setRetry]=useState(0);
 useEffect(()=>{
  const c=new AbortController();setLoading(true);setError(false);
  if(page===1)setRows([]);
  void deviceSection(full,tab,c.signal,page,folder).then(x=>{if(!c.signal.aborted){setRows(old=>page===1?x.rows:[...old,...x.rows]);setMore(x.next)}}).catch(()=>{if(!c.signal.aborted)setError(true)}).finally(()=>{if(!c.signal.aborted)setLoading(false)});
  return()=>c.abort();
 },[full,tab,page,folder,retry]);
 return <><div className="vd-chips dev-tabs">{detailTabs.map(t=><button className={'vd-chip '+(tab===t?'on':'')} key={t} onClick={()=>{setPage(1);setFolder('');select(t)}}>{t}</button>)}</div>
 {tab==='Arquivos'&&folder&&<button className="pill" onClick={()=>setFolder(folder.split('/').slice(0,-1).join('/'))}>Pasta anterior</button>}
 {error&&<><DesignState kind="error" description="Não foi possível carregar esta seção."/><button className="pill" onClick={()=>setRetry(x=>x+1)}>Tentar de novo</button></>}
 {rows.map((r,i)=><section className="card" key={i}>{r.path!==undefined?<button className="pill" onClick={()=>setFolder(r.path||'')}>{r.title}</button>:<b>{r.title}</b>}{r.subtitle&&<p>{r.subtitle}</p>}{r.body!==undefined&&<><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',fontSize:13}}>{r.body}</pre><button className="pill" onClick={()=>navigator.clipboard.writeText(r.body||'')}>Copiar</button></>}</section>)}
 {loading&&<DesignState kind="loading" compact/>}{!loading&&!error&&!rows.length&&<DesignState kind="empty" title="Nenhum conteúdo"/>}
 {more&&!loading&&!error&&<button className="pill" onClick={()=>setPage(x=>x+1)}>Carregar mais</button>}</>;
}
