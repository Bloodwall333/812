import {Star} from '@phosphor-icons/react/Star';
import {CopySimple} from '@phosphor-icons/react/CopySimple';
import {ShareNetwork} from '@phosphor-icons/react/ShareNetwork';
import {CaretRight} from '@phosphor-icons/react/CaretRight';
import {useEffect,useState} from 'react';
import {Sheet} from '../glass/ui';
import {createRepository} from '../lib/localRecords';
import {shareText} from '../lib/native';
import {categories,promptCatalog,normalizePrompt,promptVariables,fillPrompt,type PromptSource} from '../data/promptCatalog';
export type Prompt={title:string;body:string;tags:string;favorite:boolean;category?:string;source?:PromptSource;libraryId?:string};
type Row={id:string;payload:Prompt};
const records=createRepository<Prompt>('prompts');
const blank:Prompt={title:'',body:'',tags:'',favorite:false,category:'Outros'};
const seeds=[['Revisar alteração','Revise as mudanças, identifique regressões e proponha um teste reproduzível para cada falha. Indique o arquivo e o impacto.','Revisão'],['Corrigir CI','Leia o primeiro erro real da execução. Reproduza o comando, aplique a menor correção e rode o mesmo teste sem desativar verificações.','CI e DevOps'],['Planejar fase','Defina o problema, as telas afetadas, as migrações e o critério de aceite. Separe o que exige conectividade e mostre como testar offline.','Produtividade']];
const library=promptCatalog.map(({id,...p})=>({id,payload:{...p,favorite:false}}));
async function all(){const result:Row[]=[];for(let offset=0;offset<1000;offset+=100){const page=await records.list({limit:100,offset});result.push(...page);if(page.length<100)break}return result}
export function PromptLibrary({refresh}:{refresh:number}){
 const [rows,setRows]=useState<Row[]>([]),[query,search]=useState(''),[category,filter]=useState('Todos'),[error,fail]=useState(''),[loading,setLoading]=useState(true);
 const [editor,edit]=useState<Prompt>(),[editing,setEditing]=useState(''),[selected,select]=useState<Row>(),[values,setValues]=useState<Record<string,string>>({});
 const [confirmDelete,setConfirmDelete]=useState(false);
 const reload=async()=>{setRows(await all())};
 useEffect(()=>{let active=true;setLoading(true);void (async()=>{let data=await all();if(!data.length){for(const [i,[title,body,category]] of seeds.entries())await records.put('modelo-'+i,{...blank,title,body,category,tags:'812'});data=await all()}if(active)setRows(data)})().catch(()=>{if(active)fail('Não foi possível ler os prompts locais.')}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[refresh]);
 const mine=rows.filter(x=>!x.payload.libraryId);
 const favoriteIds=new Set(rows.filter(x=>x.payload.libraryId&&x.payload.favorite).map(x=>x.payload.libraryId));
 const catalog=library.map(r=>({...r,payload:{...r.payload,favorite:favoriteIds.has(r.id)}}));
 const matches=(r:Row)=>{const p=r.payload;return (category==='Todos'||(p.category||'Outros')===category)&&normalizePrompt([p.title,p.body,p.tags,p.category,p.source?.repo].join(' ')).includes(normalizePrompt(query.trim()))};
 const favorites=[...mine.filter(x=>x.payload.favorite),...catalog.filter(x=>x.payload.favorite)].filter(matches);
 function open(r:Row){setValues({});setConfirmDelete(false);select(r)}
 function newPrompt(){setEditing('');edit({...blank})}
 async function save(){if(!editor?.title.trim()||!editor.body.trim())return;try{await records.put(editing||crypto.randomUUID(),{...editor,title:editor.title.trim(),body:editor.body.trim()});edit(undefined);await reload()}catch{fail('Não foi possível salvar o prompt.')}}
 async function star(r:Row){try{
  const p=r.payload;if(r.id.startsWith('cc0-')){if(p.favorite)await records.remove('favorito-'+r.id);else await records.put('favorito-'+r.id,{...p,libraryId:r.id,favorite:true})}
  else await records.put(r.id,{...p,favorite:!p.favorite});
  await reload();if(selected?.id===r.id)select({...r,payload:{...p,favorite:!p.favorite}});
 }catch{fail('Não foi possível alterar os favoritos.')}}
 async function copy(body:string){try{await navigator.clipboard.writeText(body);fail('')}catch{fail('Não foi possível copiar. Use Compartilhar.')}} 
 async function duplicate(r:Row){try{await records.put(crypto.randomUUID(),{...r.payload,libraryId:undefined,favorite:false});select(undefined);await reload()}catch{fail('Não foi possível duplicar o prompt.')}}
 async function remove(r:Row){try{await records.remove(r.id);select(undefined);await reload()}catch{fail('Não foi possível excluir o prompt.')}}
 function card(r:Row,section:string){const p=r.payload;return <article key={section+r.id} className="card prompt-card"><button className="prompt-open" onClick={()=>open(r)}><div className="prompt-card-head"><small>{p.category||'Outros'}</small><CaretRight size={16} aria-hidden/></div><h3>{p.title}</h3><p className="prompt-excerpt">{p.body}</p></button><footer className="prompt-footer">{p.source?<small className="prompt-attribution" title={p.source.repo+' · '+p.source.license+' · '+p.source.author}>{p.source.repo} · {p.source.license}</small>:<small>Local</small>}<div className="prompt-actions"><button className={'prompt-icon'+(p.favorite?' active':'')} aria-label={p.favorite?'Desfavoritar':'Favoritar'} title={p.favorite?'Desfavoritar':'Favoritar'} onClick={()=>void star(r)}><Star size={19} weight={p.favorite?'fill':'regular'}/></button><button className="prompt-icon" aria-label="Copiar" title="Copiar" onClick={()=>void copy(p.body)}><CopySimple size={19}/></button><button className="prompt-icon" aria-label="Compartilhar" title="Compartilhar" onClick={()=>void shareText(p.title,p.body)}><ShareNetwork size={19}/></button></div></footer></article>}
 const vars=selected?promptVariables(selected.payload.body):[];
 return <div className="prompt-library"><div className="vd-chips"><button className="pill on" onClick={newPrompt}>Novo prompt</button></div><input className="field" value={query} onChange={e=>search(e.target.value)} placeholder="Buscar título, texto ou tags"/><div className="vd-chips dev-tabs">{['Todos',...categories].map(c=><button key={c} className={'vd-chip '+(c===category?'on':'')} onClick={()=>filter(c)}>{c}</button>)}</div>
 {error&&<p role="alert">{error}</p>}{loading&&<p>Carregando seus prompts…</p>}
 <h2>Favoritos ({favorites.length})</h2>{favorites.length?favorites.map(r=>card(r,'fav')):<p className="prompt-empty">Nenhum favorito encontrado.</p>}
 <h2>Meus prompts ({mine.filter(matches).length})</h2>{mine.filter(matches).map(r=>card(r,'mine'))}
 <h2>Biblioteca ({catalog.filter(matches).length})</h2><small>Adaptações em português · coleção CC0 · disponível sem internet.</small>{catalog.filter(matches).map(r=>card(r,'library'))}
 <Sheet open={!!editor} title={editing?'Editar prompt':'Novo prompt'} onClose={()=>edit(undefined)} solid>
 {editor&&<div className="prompt-editor"><input className="field" value={editor.title} onChange={e=>edit({...editor,title:e.target.value})} placeholder="Título" maxLength={160}/><div className="vd-chips dev-tabs">{categories.map(c=><button className={'vd-chip '+(editor.category===c?'on':'')} key={c} onClick={()=>edit({...editor,category:c})}>{c}</button>)}</div><input className="field" value={editor.tags} onChange={e=>edit({...editor,tags:e.target.value})} placeholder="Tags"/><textarea className="field" rows={8} value={editor.body} onChange={e=>edit({...editor,body:e.target.value})} placeholder="Texto do prompt" maxLength={20000}/><small>{editor.body.length.toLocaleString('pt-BR')} / 20.000 caracteres</small><button className="pill on" disabled={!editor.title.trim()||!editor.body.trim()} onClick={()=>void save()}>Salvar</button><button className="pill" onClick={()=>edit(undefined)}>Cancelar</button></div>}
 </Sheet>
 <Sheet open={!!selected} title={selected?.payload.title||'Prompt'} onClose={()=>select(undefined)} solid>
 {selected&&<div className="prompt-editor"><small>{selected.payload.category||'Outros'}</small><p style={{whiteSpace:'pre-wrap'}}>{selected.payload.body}</p>{selected.payload.source&&<p><small>Adaptado de {selected.payload.source.repo}, {selected.payload.source.originalTitle}, por {selected.payload.source.author}. Licença: {selected.payload.source.license}.</small></p>}
 {vars.map(name=><label key={name}>{name}<input className="field" value={values[name]||''} onChange={e=>setValues({...values,[name]:e.target.value})} placeholder={'Valor de '+name}/></label>)}
 <div className="vd-chips"><button className="pill on" onClick={()=>void copy(fillPrompt(selected.payload.body,values))}>{vars.length?'Copiar com variáveis':'Copiar'}</button><button className="pill" onClick={()=>void star(selected)}>{selected.payload.favorite?'Desfavoritar':'Favoritar'}</button><button className="pill" onClick={()=>void shareText(selected.payload.title,fillPrompt(selected.payload.body,values))}>Compartilhar</button>{selected.id.startsWith('cc0-')?<button className="pill" onClick={()=>void duplicate(selected)}>Duplicar para meus prompts</button>:<><button className="pill" onClick={()=>{setEditing(selected.id);edit({...selected.payload,category:selected.payload.category||'Outros'});select(undefined)}}>Editar</button><button className="pill" onClick={()=>confirmDelete?void remove(selected):setConfirmDelete(true)}>{confirmDelete?'Confirmar exclusão':'Excluir'}</button></>}</div></div>}
 </Sheet></div>
}
