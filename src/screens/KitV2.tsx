import {useEffect,useRef,useState} from 'react';
import {Wrench} from '@phosphor-icons/react/Wrench';
import {SearchField,DesignState} from '../components/DesignSystem';
import {shareText} from '../lib/native';
import {findKit,registry,type Category,type Tool,type ToolResult} from '../lib/kit/registry';
const cats: {id:Category|'todas';label:string}[]=[{id:'todas',label:'Todas'},{id:'seguranca',label:'Segurança'},{id:'rede',label:'Rede'},{id:'utilidade',label:'Utilidades'}];
const historyKey='812.kit.v2.recent';
const favoriteKey='812.kit.v2.favorites';
function read(key:string):string[]{try{const data:unknown=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(data)?data.filter((v):v is string=>typeof v==='string'&&registry.some(t=>t.id===v)):[];}catch{return[];}}
function save(key:string,value:string[]){localStorage.setItem(key,JSON.stringify(value));}
export default function KitV2({active}:{active:boolean}){
 const [q,setQ]=useState(''),[cat,setCat]=useState<Category|'todas'>('todas'),[selected,setSelected]=useState<Tool|null>(null),[input,setInput]=useState(''),[result,setResult]=useState<ToolResult|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [recent,setRecent]=useState(()=>read(historyKey)),[favorites,setFavorites]=useState(()=>read(favoriteKey));
 const controller=useRef<AbortController|null>(null);
 useEffect(()=>()=>controller.current?.abort(),[]);
 useEffect(()=>{if(!active){controller.current?.abort();setBusy(false);setInput('');setResult(null);setSelected(null);}},[active]);
 function open(t:Tool){controller.current?.abort();setBusy(false);setSelected(t);setInput(t.exemplo);setResult(null);setError('');const next=[t.id,...recent.filter(x=>x!==t.id)].slice(0,8);setRecent(next);try{save(historyKey,next);}catch{setError('Não foi possível salvar os recentes.');}}
 function toggle(t:Tool){const next=favorites.includes(t.id)?favorites.filter(x=>x!==t.id):[...favorites,t.id];setFavorites(next);try{save(favoriteKey,next);}catch{setError('Não foi possível salvar favoritos.');}}
 async function run(){if(!selected)return;controller.current?.abort();const c=new AbortController();controller.current=c;setBusy(true);setResult(null);setError('');try{const value=await selected.run(input,c.signal);if(!c.signal.aborted)setResult(value);}catch(e){if(!c.signal.aborted)setError(e instanceof Error?e.message:'Não foi possível executar.');}finally{if(controller.current===c)setBusy(false);}}
 const tools=findKit(q,cat);
 return <div className="vd screen"><header className="vd-head"><div><h1>Kit</h1><p>{registry.length} ferramentas · processamento local</p></div></header>
 {selected?<><button className="pill" onClick={()=>{controller.current?.abort();setBusy(false);setSelected(null);setInput('');setResult(null);setError('');}}>Voltar</button><section className="card" style={{marginTop:12}}><h2>{selected.titulo}</h2><p className="footnote">{selected.descricao}</p><textarea className="field" translate="no" autoComplete="off" spellCheck={false} aria-label="Entrada" value={input} onChange={e=>{controller.current?.abort();setBusy(false);setInput(e.target.value);setResult(null);setError('');}} rows={4} maxLength={100000}/><div className="vd-chips"><button className="pill on" disabled={busy} onClick={()=>void run()}>Executar</button><button className="pill" onClick={()=>toggle(selected)}>{favorites.includes(selected.id)?'Remover favorito':'Favoritar'}</button></div></section>
 {busy&&<DesignState kind="loading" compact/>}{error&&<DesignState kind="error" title="Não foi possível concluir" description={error}/>}
 {result&&<><div translate="no">{result.secoes.map((s,i)=><section className="card" key={i} style={{marginTop:12}}><h3>{s.titulo}</h3>{s.itens.map((v,j)=><div key={j} style={{padding:'8px 0'}}><small>{v.rotulo}</small><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{v.valor}</pre></div>)}</section>)}</div><div className="vd-chips"><button className="pill" onClick={()=>void navigator.clipboard.writeText(JSON.stringify(result,null,2)).catch(()=>setError('Não foi possível copiar.'))}>Copiar JSON</button>{!selected.sensitive&&<button className="pill" onClick={()=>void shareText(selected.titulo,JSON.stringify(result,null,2))}>Compartilhar</button>}</div></>}
 </>:<><SearchField label="Buscar ferramentas" value={q} onChange={setQ}/><div className="vd-chips">{cats.map(c=><button key={c.id} className={'vd-chip'+(cat===c.id?' on':'')} onClick={()=>setCat(c.id)} aria-pressed={cat===c.id}>{c.label}</button>)}</div>
 {!q&&cat==='todas'&&[ ['Favoritas',favorites],['Recentes',recent] ].map(([label,ids])=>typeof label==='string'&&Array.isArray(ids)&&ids.length>0?<div key={label}><h2 className="vd-sec">{label}</h2><div className="vd-chips">{ids.map(id=>{const t=registry.find(t=>t.id===id);return t?<button className="vd-chip" key={id} onClick={()=>open(t)}>{t.titulo}</button>:null;})}</div></div>:null)}
 <div className="vd-list">{tools.map(t=><button className="vd-row" key={t.id} onClick={()=>open(t)}><Wrench size={24}/><span className="vd-row-t"><b>{t.titulo}</b><small>{t.descricao}</small></span></button>)}</div>{!tools.length&&<DesignState kind="empty" title="Nenhuma ferramenta encontrada"/>}<button className="pill" onClick={()=>{try{save(historyKey,[]);setRecent([]);}catch{setError('Não foi possível limpar.');}}}>Limpar recentes</button>{error&&<p role="alert">{error}</p>}</>}
 </div>;
}
