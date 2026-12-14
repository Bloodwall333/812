import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Search, FileText, BookOpen, Clock, Layers } from 'lucide-react';
import { research, SOURCES, validateTopic, type Research, type Source } from '../lib/intelligence';
import { catalogue } from '../lib/intelligenceCatalog';
import { exportReport } from '../lib/intelligencePdf';
import './intelligence.css';

const KEY='misanthropy.intelligence.v1';
type Saved={report:Research|null;notes:string};
function restore():Saved{
 try{const x=JSON.parse(localStorage.getItem(KEY)||'null');if(x&&typeof x.notes==='string'&&(!x.report||(typeof x.report.query==='string'&&Array.isArray(x.report.items)&&Array.isArray(x.report.statuses))))return x;}catch{/* first use */}
 return {report:null,notes:''};
}
export default function Intelligence({onClose}:{onClose:()=>void}){
 const [initial]=useState(restore);
 const [report,setReport]=useState<Research|null>(initial.report),[notes,setNotes]=useState(initial.notes);
 const [topic,setTopic]=useState(initial.report?.query||''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [tab,setTab]=useState<'results'|'timeline'|'catalogue'>('results'),[filter,setFilter]=useState<Source|'all'>('all'),[catalogFilter,setCatalogFilter]=useState(''),[asc,setAsc]=useState(false),[expanded,setExpanded]=useState<string|null>(null);
 const alive=useRef(true),running=useRef(false);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[]);
 useEffect(()=>{try{localStorage.setItem(KEY,JSON.stringify({report,notes}));}catch{setMessage('Não foi possível salvar localmente. Exporte o relatório.');}},[report,notes]);
 const items=useMemo(()=>{const list=(report?.items||[]).filter(e=>filter==='all'||e.references.some(r=>r.source===filter));return asc?[...list].sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')):list;},[report,filter,asc]);
 const tools=useMemo(()=>catalogue.filter(e=>(e.name+' '+e.host+' '+e.category).toLowerCase().includes(catalogFilter.toLowerCase())),[catalogFilter]);
 async function search(){
  if(running.current)return;
  try{validateTopic(topic);}catch(e){setMessage((e as Error).message);return;}
  running.current=true;setBusy(true);setMessage('Consultando quatro fontes documentais…');setTab('results');
  try{const result=await research(topic);if(alive.current){setReport(result);setFilter('all');setExpanded(null);setMessage(result.statuses.every(s=>s.state==='error')?'Nenhuma fonte respondeu. Tente novamente.':'Consulta concluída.');}}
  catch(e){if(alive.current)setMessage((e as Error).message);}
  finally{running.current=false;if(alive.current)setBusy(false);}
 }
 async function save(){
  try{const current=report||{query:topic.trim()||'Sem tema',retrievedAt:new Date().toISOString(),items:[],statuses:[]};setMessage(await exportReport(current,notes));}
  catch{setMessage('Não foi possível exportar o PDF. Verifique o armazenamento.');}
 }
 return <section className="intel-shell" aria-label="Intelligence">
  <header className="intel-header"><button className="intel-icon" aria-label="Voltar aos cartões" onClick={onClose}><ArrowLeft size={20}/></button><div><small>MISANTHROPY / RESEARCH</small><h1>Intelligence</h1></div><button className="intel-icon" aria-label="Exportar PDF" onClick={()=>void save()}><FileText size={20}/><span>PDF</span></button></header>
  <div className="intel-scroll">
   <div className="intel-panel"><small>CONSULTA DOCUMENTAL</small><form onSubmit={e=>{e.preventDefault();void search();}}><input aria-label="Tema documental" maxLength={120} value={topic} onChange={e=>setTopic(e.target.value)} placeholder="Ex.: energia solar, história econômica"/><button disabled={busy} className="intel-action" type="submit"><Search size={17}/>{busy?'Consultando…':'Consultar fontes'}</button></form>
   <p>Pesquisa bibliográfica por tema. O termo será enviado às quatro fontes abaixo. Não use dados pessoais, contas ou credenciais.</p>
   <div className="intel-badges">{SOURCES.map(s=><span key={s}>{s}</span>)}</div></div>
   <div className="intel-metrics"><div><b>{report?.items.length||0}</b><small>Documentos</small></div><div><b>{report?.statuses.filter(s=>s.state==='ok').length||0}/4</b><small>Fontes</small></div><div><b>{catalogue.length}</b><small>Referências</small></div></div>
   {message&&<p className="intel-status" role="status">{message}</p>}
   {report&&<div className="intel-panel intel-source-status"><small>ÚLTIMA CONSULTA · {report.query}</small><p>{new Date(report.retrievedAt).toLocaleString('pt-BR')}</p>{report.statuses.map(s=><div key={s.source}><span>{s.source}</span><span>{s.state==='ok'?s.count+' registros':'Indisponível'}</span></div>)}</div>}
   <nav className="intel-tabs" aria-label="Seções Intelligence"><button aria-pressed={tab==='results'} onClick={()=>setTab('results')}><Layers size={16}/>Resultados</button><button aria-pressed={tab==='timeline'} onClick={()=>setTab('timeline')}><Clock size={16}/>Cronologia</button><button aria-pressed={tab==='catalogue'} onClick={()=>setTab('catalogue')}><BookOpen size={16}/>Catálogo</button></nav>
   {tab==='catalogue'?<><div className="intel-panel"><h2>Catálogo de referência</h2><p>Ferramentas de produtividade fornecidas pelo usuário. Disponibilidade não verificada; não são conectores ativos.</p><input aria-label="Filtrar catálogo" placeholder="Filtrar ferramenta ou categoria" value={catalogFilter} onChange={e=>setCatalogFilter(e.target.value)}/></div><div className="intel-list">{tools.map(t=><article key={t.host}><small>{t.category}</small><h3>{t.name}</h3><p className="intel-url">{t.host}</p></article>)}</div></>:<>
    <div className="intel-controls"><select aria-label="Filtrar fonte" value={filter} onChange={e=>setFilter(e.target.value as Source|'all')}><option value="all">Todas as fontes</option>{SOURCES.map(s=><option key={s}>{s}</option>)}</select><button onClick={()=>setAsc(v=>!v)}>{asc?'Mais antigos':'Mais recentes'}</button></div>
    {tab==='timeline'&&<p className="intel-status">Cronologia por data de publicação. Datas ausentes ficam sem classificação; publicação não equivale à data do evento.</p>}
    {!items.length&&<div className="intel-panel"><p>{report?'Nenhum documento neste filtro.':'Escolha um tema para iniciar a pesquisa.'}</p></div>}
    <div className={'intel-list'+(tab==='timeline'?' timeline':'')}>{items.map((e,i)=>{const key=e.references[0].url;return <article key={key}><div className="intel-meta"><small>{e.date||'Data não informada'}</small><small>{e.references.map(r=>r.source).join(' · ')}</small></div><h3>{e.title}</h3><p>{e.summary||'Resumo não fornecido pela fonte.'}</p><button className="intel-ref-toggle" onClick={()=>setExpanded(expanded===key?null:key)}>{expanded===key?'Ocultar referências':'Referências ('+e.references.length+')'} · {i+1}</button>{expanded===key&&e.references.map(r=><p className="intel-url" key={r.source+r.url}>{r.source}: {r.url}</p>)}</article>})}</div>
    <div className="intel-panel"><h2>Notas de análise</h2><textarea aria-label="Notas de análise" maxLength={8000} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Registre observações, lacunas e hipóteses separadamente das fontes."/><p>Salvo localmente; incluído no PDF. Os resultados são metadados de fontes externas, não conclusões verificadas.</p></div>
   </>}
  </div>
 </section>;
}
