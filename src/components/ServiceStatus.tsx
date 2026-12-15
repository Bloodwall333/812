import {useState,useEffect} from 'react';
import {health,edge,EdgeError,edgeMessage} from '../lib/edge';
type Service={name:string;state:'ok'|'atenção'|'fora';note:string};
export function ServiceStatus(){
 const [open,toggle]=useState(false);
 const [rows,show]=useState<Service[]>([]),[busy,setBusy]=useState(false),[at,setAt]=useState(0),[now,setNow]=useState(Date.now());
 useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),60000);return()=>clearInterval(id)},[]);
 async function verify(){
  setBusy(true);
  try{
   const result:Service[]=[];
   const h=await health().catch(e=>{result.push({name:'Servidor 812-edge',state:'fora',note:e instanceof EdgeError?edgeMessage(e):'Servidor inacessível'});return null});
   if(h)result.push({name:'Servidor 812-edge',state:h.ok?'ok':'atenção',note:h.kv?'Armazenamento disponível':'Armazenamento indisponível'});
   show([...result]);setAt(Date.now());setNow(Date.now());
   const probe=async(name:string,enabled:boolean,path:string):Promise<Service>=>{
    if(!h||!enabled||!h.flags.cinema)return {name,state:'atenção',note:!h?'Servidor inacessível':!enabled?'Chave ausente':'Catálogo desligado'};
    try{
     const d=await edge<{results?:unknown[];items?:unknown[]}>(path);
     return (d.results??d.items)?.length?{name,state:'ok',note:'Catálogo disponível'}:{name,state:'atenção',note:'Sem resultados'};
    }catch(e){return {name,state:'fora',note:e instanceof EdgeError?edgeMessage(e,name):'Falha de rede'}}
   };
   result.push(...await Promise.all([probe('Catálogo (TMDB)',!!h?.tmdb,'/tmdb/trending'),probe('YouTube',!!h?.yt,'/yt/trending')]));
   const live=await import('../lib/social').then(m=>m.getSocial().live).catch(()=>'offline');
   result.push({name:'Chat ao vivo',state:live==='live'?'ok':live==='offline'?'fora':'atenção',note:live==='live'?'Conectado':live==='offline'?'Sem conexão':live==='off'?'Chat inativo':'Reconectando'});
   const ok=await import('../lib/updater').then(async m=>(await fetch('https://api.github.com/repos/'+m.REPO+'/releases?per_page=1',{signal:AbortSignal.timeout(8000)})).ok).catch(()=>false);
   result.push({name:'Atualizações (GitHub)',state:ok?'ok':'fora',note:ok?'Disponível':'Falha ao consultar versões'});
   show(result);setAt(Date.now());setNow(Date.now());
  }finally{setBusy(false)}
 }
 return <section className="serviceStatus" style={{padding:16,display:"block",height:"auto",overflow:"visible"}}><button type="button" aria-expanded={open} style={{minHeight:48,width:'100%',textAlign:'left'}} onClick={()=>{toggle(!open);if(!open&&!busy)void verify()}}>Status dos serviços</button>
 {open&&<div><button type="button" className="pill" disabled={busy} onClick={()=>void verify()}>{busy?'Verificando…':'Verificar agora'}</button>
 {rows.map(r=><div key={r.name} style={{paddingBlock:10}}><b>{r.name}</b><div className="sub"><span aria-hidden style={{color:r.state==='ok'?'white':r.state==='atenção'?'#f5ce78':'#ff8888'}}>● </span>{r.state} · {r.note}</div><small>Verificado há {Math.max(0,Math.floor((now-at)/60000))} min</small></div>)}
 </div>}</section>
}
