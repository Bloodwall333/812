import {useEffect,useRef,useState} from 'react';
import {Wrench} from '@phosphor-icons/react/Wrench';
import {SearchField,DesignState} from '../components/DesignSystem';
import {shareText,openUrl} from '../lib/native';
import {createRepository} from '../lib/localRecords';
import {findKit,registry,type Category,type Tool,type ToolResult} from '../lib/kit/registry';
import {detect} from '../lib/kit/detect';
import {processFiles,type Output} from '../lib/kit/files';
const cats={todas:'Todas',osint:'Dados públicos',seguranca:'Segurança',rede:'Rede',utilidade:'Utilidades'};
type Row={tool:string;date:number;input:string;summary:string};
const db=createRepository<Row>('kit-history'),fav=createRepository<{id:string}>('kit-favorites');
function Download({file}:{file:Output}){
 const [url,set]=useState('');
 useEffect(()=>{const u=URL.createObjectURL(file.data);set(u);return()=>URL.revokeObjectURL(u)},[file]);
 return <div>{file.data.type.startsWith('image/')&&<img style={{display:'block',maxWidth:'100%'}} src={url} alt="Resultado"/>}<a href={url} download={file.name}>Salvar {file.name}</a><button className="pill" onClick={()=>{const f=new File([file.data],file.name,{type:file.data.type});if(navigator.canShare?.({files:[f]}))void navigator.share({files:[f]}).catch(()=>{});else document.querySelector<HTMLAnchorElement>('#pane-kit a[download]')?.click()}}>Compartilhar</button></div>
}
export default function KitV2({active}:{active:boolean}){
 const [q,query]=useState(''),[cat,filter]=useState<Category|'todas'>('todas'),[selected,select]=useState<Tool>(),[input,type]=useState(''),[result,setResult]=useState<ToolResult>(),[error,fail]=useState(''),[busy,load]=useState(false);
 const [recent,remember]=useState<Row[]>([]),[favorites,star]=useState<string[]>([]),[output,setOutput]=useState<Output>(),files=useRef<HTMLInputElement>(null),controller=useRef<AbortController|null>(null);
 const refresh=async()=>{try{remember((await db.list({limit:20})).map(r=>r.payload));star((await fav.list()).map(r=>r.id))}catch{fail('Histórico indisponível.')}};
 function reset(){controller.current?.abort();load(false);setResult(undefined);setOutput(undefined);fail('')}
 function open(t?:Tool,value?:string){reset();select(t);type(value??t?.exemplo??'');document.querySelector('#pane-kit .screen')?.scrollTo(0,0)}
 useEffect(()=>{if(active){void refresh();const id=sessionStorage.getItem('812.tool');if(id){sessionStorage.removeItem('812.tool');open(registry.find(t=>t.id===id))}}else open();return()=>controller.current?.abort()},[active]);
 const file=selected?.entrada==='arquivo'||selected?.entrada==='imagem';
 async function run(auto=false){
  if(!selected)return;
  if(!auto)reset();const c=new AbortController();controller.current=c;if(!auto)load(true);
  try{
   if(!selected.offline&&!navigator.onLine)throw Error('Sem internet. Escolha uma ferramenta local.');
   const value=file?await processFiles(selected.id,input,Array.from(files.current?.files||[]),o=>{if(!c.signal.aborted)setOutput(o)}):await selected.run(auto?'':input,c.signal);
   if(c.signal.aborted)return;
   setResult(value);
   if(selected.id==='totp')type('');
   if(!selected.sensitive){const row={tool:selected.id,date:Date.now(),input:input.slice(0,250),summary:value.secoes[0]?.itens[0]?.valor.slice(0,80)||''};await db.put(crypto.randomUUID(),row);await refresh()}
  }catch(e){if(!c.signal.aborted){fail(e instanceof Error?e.message:'Não foi possível executar.');setResult(undefined)}}finally{if(controller.current===c)load(false)}
 }
 useEffect(()=>{if(selected?.id!=='totp'||result?.secoes[0].itens[0].rotulo!=='Código')return;const i=setInterval(()=>void run(true),1000);return()=>clearInterval(i)},[selected,result]);
 const tools=findKit(q,cat),hint=detect(q);
 const suggestion=registry.find(t=>t.id===({jwt:'jwt',base64:'base64-decode',url:'url-inspect',dominio:'domain-idn',usuario:'github',sha1:'hash-file',sha256:'hash-file',md5:'hash-file'} as Record<string,string>)[hint]);
 return <div className="vd screen"><header className="vd-head"><div><h1>Kit</h1><p>{registry.length} ferramentas</p></div></header>
 {selected?<><button className="pill" onClick={()=>open()}>Voltar</button><section className="card" style={{marginTop:12}}><h2>{selected.titulo}</h2><p className="footnote">{selected.descricao}</p>
 {file&&selected.id!=='qr'&&<input ref={files} type="file" accept={selected.entrada==='imagem'?'image/*':selected.id.startsWith('pdf')?'application/pdf':undefined} multiple={selected.id==='pdf-join'} onChange={()=>reset()}/>}
 {['totp','check-password'].includes(selected.id)?<input className="field" type="password" autoComplete="off" aria-label="Entrada privada" value={input} onChange={e=>{reset();type(e.target.value)}}/>:(!file||selected.exemplo||selected.id==='hash-file')&&<textarea className="field" translate="no" autoComplete="off" spellCheck={false} aria-label="Entrada" value={input} onChange={e=>{reset();type(e.target.value)}} rows={3} maxLength={100000}/>}
 <div className="vd-chips"><button className="pill on" disabled={busy} onClick={()=>void run()}>Executar</button><button className="pill" onClick={()=>void(favorites.includes(selected.id)?fav.remove(selected.id):fav.put(selected.id,{id:selected.id})).then(refresh).catch(()=>fail('Não foi possível salvar.'))}>{favorites.includes(selected.id)?'Remover favorito':'Favoritar'}</button></div></section>
 {busy&&<DesignState kind="loading" compact/>}
 {output&&<Download file={output}/>}
 {result&&<><div translate="no">{result.secoes.map((s,i)=><section className="card" key={i} style={{marginTop:12}}><h3>{s.titulo}</h3>{s.itens.map((v,j)=><div key={j} style={{padding:'8px 0'}}><small>{v.rotulo}</small><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{v.valor}</pre><button className="pill" onClick={()=>navigator.clipboard.writeText(v.valor).catch(()=>fail('Não foi possível copiar.'))}>Copiar</button></div>)}</section>)}</div>
 {!selected.sensitive&&<div className="vd-chips"><button className="pill" onClick={()=>shareText(selected.titulo,JSON.stringify(result,null,2))}>Compartilhar JSON</button><button className="pill" onClick={()=>window.print()}>Imprimir PDF</button></div>}</>}
 </>:<><SearchField label="Buscar ferramentas" value={q} onChange={query}/><div className="vd-chips">{Object.entries(cats).map(([id,label])=><button key={id} className={'vd-chip'+(cat===id?' on':'')} onClick={()=>filter(id as keyof typeof cats)} aria-pressed={cat===id}>{label}</button>)}</div>
 {suggestion&&<button className="pill" onClick={()=>open(suggestion,q)}>{suggestion.titulo}</button>}
 {!q&&cat==='todas'&&<>{favorites.length>0&&<><h2 className="vd-sec">Favoritas</h2><div className="vd-chips">{registry.filter(t=>favorites.includes(t.id)).map(t=><button className="vd-chip" key={t.id} onClick={()=>open(t)}>{t.titulo}</button>)}</div></>}
 {recent.length>0&&<details><summary>Recentes</summary>{recent.map(r=><button className="vd-row" key={r.date} onClick={()=>open(registry.find(t=>t.id===r.tool),r.input)}><span translate="no">{new Date(r.date).toLocaleDateString()} · {r.tool} · {r.input}<small>{r.summary}</small></span></button>)}<button className="pill" onClick={()=>db.clear().then(refresh)}>Limpar recentes</button></details>}</>}
 <div className="vd-list">{tools.map(t=><button className="vd-row" key={t.id} onClick={()=>open(t)}><Wrench size={24}/><span className="vd-row-t"><b>{t.titulo}</b><small>{t.offline?'Local':'Online'} · {t.descricao}</small></span></button>)}</div>{!tools.length&&<DesignState kind="empty" title="Nenhuma ferramenta encontrada"/>}
 <details><summary>Busca reversa no navegador</summary>{Object.entries({'Google Lens':'https://lens.google.com/','Bing':'https://www.bing.com/visualsearch','Yandex':'https://yandex.com/images/','TinEye':'https://tineye.com/'}).map(([k,u])=><button key={k} className="pill" onClick={()=>openUrl(u)}>{k}</button>)}</details></>}
 {error&&<DesignState kind="error" description={error}/>}</div>
}
