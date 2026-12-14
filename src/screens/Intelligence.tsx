import {useOnline} from '../lib/useOnline';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft } from '@phosphor-icons/react/ArrowLeft';
import { MagnifyingGlass } from '@phosphor-icons/react/MagnifyingGlass';
import { FileText } from '@phosphor-icons/react/FileText';
import { BookOpen } from '@phosphor-icons/react/BookOpen';
import { Clock } from '@phosphor-icons/react/Clock';
import { Stack } from '@phosphor-icons/react/Stack';
import { FolderOpen } from '@phosphor-icons/react/FolderOpen';
import { CaretDown } from '@phosphor-icons/react/CaretDown';
import { CaretUp } from '@phosphor-icons/react/CaretUp';
import { X } from '@phosphor-icons/react/X';
import { research, SOURCES, validateTopic, type Research, type Source } from '../lib/intelligence';
import { catalogue } from '../lib/intelligenceCatalog';
import { exportReport } from '../lib/intelligencePdf';
import { lang } from '../lib/i18n';
import './intelligence.css';
import { SearchField, DesignState } from '../components/DesignSystem';

const KEY='misanthropy.intelligence.v1';
const ARCHIVE='misanthropy.intelligence.projects.v1';
type Saved={report:Research|null;notes:string};
type Project={id:string;report:Research;notes:string};
type View='results'|'timeline'|'catalogue'|'projects'|'notes';
const tr=(pt:string,en:string)=>lang==='en'?en:pt;
function restore():Saved{
 try{const x=JSON.parse(localStorage.getItem(KEY)||'null');if(x&&typeof x.notes==='string'&&(!x.report||(typeof x.report.query==='string'&&Array.isArray(x.report.items)&&Array.isArray(x.report.statuses))))return x;}catch{/* first use */}
 return {report:null,notes:''};
}
function loadProjects():Project[]{
 try{const rows=JSON.parse(localStorage.getItem(ARCHIVE)||'[]');return Array.isArray(rows)?rows.filter(p=>p&&typeof p.id==='string'&&typeof p.notes==='string'&&p.report&&Array.isArray(p.report.items)&&Array.isArray(p.report.statuses)).slice(0,16):[];}catch{return [];}
}
const projectId=(r:Research)=>r.retrievedAt+'|'+r.query;
const views: {id:View;pt:string;en:string;Icon:typeof Layers}[]=[
 {id:'results',pt:'Resultados',en:'Results',Icon:Layers},
 {id:'timeline',pt:'Cronologia',en:'Timeline',Icon:Clock},
 {id:'projects',pt:'Projetos',en:'Projects',Icon:FolderOpen},
 {id:'catalogue',pt:'Catálogo',en:'Catalogue',Icon:BookOpen},
 {id:'notes',pt:'Notas',en:'Notes',Icon:FileText}
];
export default function Intelligence({onClose}:{onClose:()=>void}){
  const online=useOnline();
 const [initial]=useState(restore);
 const [report,setReport]=useState<Research|null>(initial.report),[notes,setNotes]=useState(initial.notes);
 const [projects,setProjects]=useState(loadProjects);
 const [topic,setTopic]=useState(initial.report?.query||''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [tab,setTab]=useState<View>('results'),[filter,setFilter]=useState<Source|'all'>('all'),[catalogFilter,setCatalogFilter]=useState(''),[asc,setAsc]=useState(false),[expanded,setExpanded]=useState<string|null>(null),[details,setDetails]=useState(false);
 const [limit,setLimit]=useState(20),[resultFilter,setResultFilter]=useState('');
 const alive=useRef(true),generation=useRef(0),running=useRef(false),scroll=useRef<HTMLDivElement>(null);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;generation.current++;}},[]);
 useEffect(()=>{try{localStorage.setItem(KEY,JSON.stringify({report,notes}));}catch{setMessage(tr('Falha ao salvar. Exporte o relatório.','Save failed. Export the report.'));}},[report,notes]);
 useEffect(()=>{try{localStorage.setItem(ARCHIVE,JSON.stringify(projects));}catch{setMessage(tr('Histórico sem espaço. Exporte o relatório.','History storage full. Export the report.'));}},[projects]);
 useEffect(()=>{setLimit(20);setExpanded(null);},[tab,filter,asc,resultFilter,catalogFilter]);
 const items=useMemo(()=>{const q=resultFilter.toLocaleLowerCase().trim();const list=(report?.items||[]).filter(e=>(filter==='all'||e.references.some(r=>r.source===filter))&&(!q||(e.title+' '+e.summary).toLocaleLowerCase().includes(q)));return asc?[...list].sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')):list;},[report,filter,asc,resultFilter]);
 const tools=useMemo(()=>catalogue.filter(e=>(e.name+' '+e.host+' '+e.category).toLowerCase().includes(catalogFilter.toLowerCase())),[catalogFilter]);
 const refs=report?.items.reduce((n,e)=>n+e.references.length,0)||0;
 function archive(r:Research|null,n:string){if(!r)return;setProjects(old=>[{id:projectId(r),report:r,notes:n},...old.filter(p=>p.id!==projectId(r))].slice(0,16));}
 function selectView(v:View){setTab(v);scroll.current?.scrollTo({top:0,behavior:'instant'});}
 function cancel(){generation.current++;running.current=false;setBusy(false);setMessage(tr('Consulta interrompida. Resultados recebidos preservados.','Search stopped. Received results preserved.'));}
 async function search(){
  if(running.current)return;
  try{validateTopic(topic);}catch(e){setMessage((e as Error).message);return;}
  archive(report,notes);setNotes('');setReport(null);setFilter('all');setResultFilter('');setLimit(20);setExpanded(null);setDetails(false);
  const id=++generation.current;running.current=true;setBusy(true);setMessage(tr('Consultando fontes…','Searching sources…'));selectView('results');
  const valid=()=>alive.current&&generation.current===id;
  try{const result=await research(topic,partial=>{if(valid())setReport(partial);});if(valid()){setReport(result);archive(result,'');setMessage(result.statuses.every(s=>s.state==='error')?tr('Nenhuma fonte respondeu.','No source responded.'):tr('Consulta concluída.','Search complete.'));}}
  catch(e){if(valid())setMessage((e as Error).message);}
  finally{if(valid()){running.current=false;setBusy(false);}}
 }
 function openProject(p:Project){if(busy)cancel();archive(report,notes);setReport(p.report);setTopic(p.report.query);setNotes(p.notes);setFilter('all');setResultFilter('');setMessage('');selectView('results');}
 async function save(){
  try{const current=report||{query:topic.trim()||'Sem tema',retrievedAt:new Date().toISOString(),items:[],statuses:[]};setMessage(await exportReport(current,notes));}
  catch{setMessage(tr('Não foi possível exportar o PDF.','Could not export PDF.'));}
 }
 const empty=tr('Pesquise um tema documental para começar.','Search a documentary topic to begin.');
 return <section className="intel-shell" aria-label="Intelligence" translate="no">
  <header className="intel-header">
   <button className="intel-icon" aria-label={tr('Voltar aos cartões','Back to cards')} onClick={()=>{archive(report,notes);onClose();}}><ArrowLeft size={19}/></button>
   <div className="intel-heading"><h1>Intelligence</h1><small>MISANTHROPY</small></div>
   <button className="intel-icon intel-pdf" aria-label={tr('Exportar PDF','Export PDF')} onClick={()=>void save()}><FileText size={18}/><span>PDF</span></button>
  </header>
  <nav className="intel-tabs" aria-label="Intelligence">{views.map(({id,pt,en,Icon})=><button key={id} aria-pressed={tab===id} onClick={()=>selectView(id)}><Icon size={14}/>{tr(pt,en)}</button>)}</nav>
  <div className="intel-scroll" ref={scroll}>
   {(tab==='results'||tab==='timeline')&&<>
    <form className="intel-search" onSubmit={e=>{e.preventDefault();void search();}}>
      <MagnifyingGlass size={19}/><input aria-label={tr('Tema documental','Research topic')} maxLength={120} value={topic} onChange={e=>setTopic(e.target.value)} placeholder={tr('Pesquisar um tema','Search a topic')}/>
      {busy?<button type="button" className="intel-submit" aria-label={tr('Interromper consulta','Stop search')} onClick={cancel}><X size={19}/></button>:<button className="intel-submit" type="submit" aria-label={tr('Consultar fontes','Search sources')}><ArrowLeft className="intel-go" size={19}/></button>}
    </form>
    {!report&&!busy&&<p className="intel-description">{tr('Pesquisa bibliográfica por tema em quatro fontes públicas. Não envie dados pessoais ou credenciais.','Topic research across four public scholarly sources. Do not submit personal information or credentials.')}</p>}
    {message&&<p className="intel-status" role="status">{message}</p>}
    <div className="intel-metrics"><div><b>{report?.items.length||0}</b><small>{tr('Documentos','Documents')}</small></div><div><b>{report?.statuses.filter(s=>s.state==='ok').length||0}/{SOURCES.length}</b><small>{tr('Fontes','Sources')}</small></div><div><b>{refs}</b><small>{tr('Referências','References')}</small></div></div>
    <button className="intel-source-toggle" aria-expanded={details} onClick={()=>setDetails(v=>!v)}><span>{tr('Fontes consultadas','Sources consulted')}</span><span>{report?report.statuses.length:SOURCES.length} {details?<CaretUp size={15}/>:<CaretDown size={15}/>}</span></button>
    {details&&<div className="intel-source-status">{SOURCES.map(source=>{const s=report?.statuses.find(x=>x.source===source);return <div key={source}><span>{source}</span><span>{s?s.state==='ok'?s.count+' '+tr('registros','records'):tr('Indisponível','Unavailable'):busy?tr('Consultando','Searching'):tr('Não consultada','Not searched')}</span></div>;})}<p>{tr('Datas de publicação não são datas de eventos.','Publication dates are not event dates.')}</p></div>}
    {report&&<div className="intel-context"><h2>{report.query}</h2><small>{new Date(report.retrievedAt).toLocaleString(lang==='en'?'en-US':'pt-BR')}</small></div>}
    <div className="intel-controls"><select aria-label={tr('Filtrar fonte','Filter source')} value={filter} onChange={e=>setFilter(e.target.value as Source|'all')}><option value="all">{tr('Todas as fontes','All sources')}</option>{SOURCES.map(s=><option key={s}>{s}</option>)}</select><button onClick={()=>setAsc(v=>!v)}>{asc?tr('Mais antigos','Oldest first'):tr('Mais recentes','Newest first')}</button></div>
    {report&&<SearchField label="Filtrar resultados" placeholder="Filtrar documentos" value={resultFilter} onChange={setResultFilter}/>}
    {tab==='timeline'&&<p className="intel-description">{tr('Cronologia por data de publicação, não por data de evento.','Timeline by publication date, not event date.')}</p>}
    {!items.length&&(busy?<DesignState kind="loading" compact/>:!online?<DesignState kind="offline" description="Conecte-se para consultar as fontes." action={()=>void search()}/>:report?.statuses.length===SOURCES.length&&report.statuses.every(s=>s.state==='error')?<DesignState kind="error" description="Nenhuma fonte respondeu." action={()=>void search()}/>:<DesignState kind="empty" title={report?'Nenhum documento neste filtro':empty} description="Os resultados aparecerão aqui."/>)}
    <div className={'intel-list'+(tab==='timeline'?' timeline':'')}>{items.slice(0,limit).map((e,i)=>{const key=e.references[0].url;return <article key={key}><div className="intel-meta"><small>{e.date||tr('Sem data','Undated')}</small><small>{e.references.map(r=>r.source).join(' · ')}</small></div><h3>{e.title}</h3><p>{e.summary||tr('Resumo não fornecido pela fonte.','No abstract supplied.')}</p><button className="intel-ref-toggle" onClick={()=>setExpanded(expanded===key?null:key)}>{tr('Referências','References')} ({e.references.length}) · {String(i+1).padStart(2,'0')} {expanded===key?<CaretUp size={13}/>:<CaretDown size={13}/>}</button>{expanded===key&&e.references.map(r=><p className="intel-url" key={r.source+r.url}>{r.source}: {r.url}</p>)}</article>})}</div>
    {items.length>limit&&<button className="intel-more" onClick={()=>setLimit(v=>v+20)}>{tr('Mostrar mais','Show more')} ({items.length-limit})</button>}
   </>}
   {tab==='catalogue'&&<><div className="intel-context"><h2>{tr('Catálogo de referência','Reference catalogue')}</h2><small>{catalogue.length} {tr('ferramentas · não são integrações ativas','tools · not active integrations')}</small></div><input className="intel-filter" aria-label={tr('Filtrar catálogo','Filter catalogue')} placeholder={tr('Ferramenta ou categoria','Tool or category')} value={catalogFilter} onChange={e=>setCatalogFilter(e.target.value)}/><div className="intel-list">{tools.slice(0,limit).map(t=><article key={t.host}><small>{t.category}</small><h3>{t.name}</h3><p className="intel-url">{t.host}</p></article>)}</div>{tools.length>limit&&<button className="intel-more" onClick={()=>setLimit(v=>v+20)}>{tr('Mostrar mais','Show more')} ({tools.length-limit})</button>}</>}
   {tab==='projects'&&<><div className="intel-context"><h2>{tr('Projetos de pesquisa','Research projects')}</h2><small>{tr('Histórico local das últimas 16 consultas','Local history of the last 16 searches')}</small></div><div className="intel-list">{projects.map(p=><article key={p.id}><small>{new Date(p.report.retrievedAt).toLocaleString()}</small><h3>{p.report.query}</h3><p>{p.report.items.length} {tr('documentos','documents')}</p><button className="intel-ref-toggle" onClick={()=>openProject(p)}>{tr('Abrir projeto','Open project')}</button></article>)}</div>{!projects.length&&<p className="intel-empty">{empty}</p>}</>}
   {tab==='notes'&&<div className="intel-panel"><h2>{tr('Notas de análise','Research notes')}</h2><textarea aria-label={tr('Notas de análise','Research notes')} maxLength={8000} value={notes} onChange={e=>setNotes(e.target.value)} placeholder={tr('Observações, lacunas e hipóteses','Observations, gaps and hypotheses')}/><p>{tr('As notas ficam no aparelho e são incluídas no PDF. Metadados não são conclusões verificadas.','Notes stay on the device and are included in the PDF. Metadata is not a verified conclusion.')}</p></div>}
  </div>
 </section>;
}
