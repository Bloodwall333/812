import {Capacitor} from '@capacitor/core';
import {connectGitHub,disconnectGitHub,githubConnected,deviceRepos,deviceDetail} from '../lib/githubDevice';
import {RepoSections} from '../components/RepoSections';
import {SmartImage} from '../components/SmartImage';
import {ghStatus} from '../lib/ghStatus';
import {useJump} from '../lib/useJump';
import {useState,useEffect,useRef} from 'react';
import {motion,useReducedMotion} from 'motion/react';
import {edge} from '../lib/edge';
import {createRepository} from '../lib/localRecords';
import {openUrl,shareText} from '../lib/native';
import {DesignState} from '../components/DesignSystem';
import {resources,review} from '../data/dev-recursos';
import './dev052.css';
declare const __APP_BUILD__:number;
export type Repo={id:number;full_name:string;description:string;avatar:string;stars:number;language:string;note?:string};
type Run={commit?:string;url?:string;state?:string};
type Release={tag:string;beta:boolean;apk?:string};
type Mine={name:string;full_name?:string;default_branch:string;run?:Run;description?:string;language?:string;stars?:number;fork?:boolean;archived?:boolean;pushed_at?:string;private?:boolean};
type PublicDetail={full_name:string;description?:string;language?:string;stars:number;forks:number;issues:number;default_branch:string;pushed_at:string;topics?:string[];fork:boolean;archived:boolean;private?:boolean;languages:Record<string,number>};
const tabs=['Meus repos','Em alta','Salvos','Bots','Prompts','Recursos'];
const initialTab=()=>{try{const t=localStorage.getItem('812.dev.tab');if(t&&tabs.includes(t))return t}catch{}return 'Meus repos'};
function botState(b:Bot){const age=Date.now()-(b.time||0);return !b.time?'Sem sinal ainda':age<180000?'Online':age<300000?'Atrasado':'Offline'}
const botOrder=['Offline','Atrasado','Online','Sem sinal ainda'];
const botErrors:Record<string,string>={network:'Rede',timeout:'Tempo esgotado',storage:'Armazenamento',runtime:'Execução'};

type Bot={name:string;time?:number;uptime?:number;memory?:number;version?:string;error?:string;history?:number[][]};
export type Prompt={title:string;body:string;tags:string;favorite:boolean};
const repos=createRepository<Repo>('repos'),prompts=createRepository<Prompt>('prompts');
const blank={title:'',body:'',tags:'',favorite:false};
const templates=[
 ['Revisar alteração','Revise as mudanças, identifique regressões e proponha um teste reproduzível para cada falha. Indique o arquivo e o impacto.'],
 ['Corrigir CI','Leia o primeiro erro real do job. Reproduza o comando, aplique a menor correção e rode o mesmo teste sem desativar verificações.'],
 ['Planejar fase','Defina o problema, as telas afetadas, as migrações e o critério de aceite. Separe o que exige conectividade e mostre como testar offline.']
];
const colors:Record<string,string>={TypeScript:'#3178c6',Python:'#3572a5',JavaScript:'#f1e05a',Kotlin:'#a97bff',Rust:'#dea584',Go:'#00add8',HTML:'#e34c26',CSS:'#563d7c',Shell:'#89e051',Java:'#b07219',C:'#555555','C++':'#f34b7d','C#':'#178600',PHP:'#4f5d95',Ruby:'#701516',Swift:'#f05138',Dart:'#00b4ab',Lua:'#000080'};
export default function Dev(){
 const [tab,choose]=useState(initialTab),[topic,filter]=useState(''),[language,lang]=useState(''),[days,period]=useState(7),[index,at]=useState(0),[seq,refresh]=useState(0),[busy,setBusy]=useState(true),[error,fail]=useState('');
 const [deck,fill]=useState<Repo[]>([]),[saved,fav]=useState<Repo[]>([]),[mine,own]=useState<Mine[]>([]),[releases,versions]=useState<Release[]>([]),[bots,monitor]=useState<Bot[]>([]),[usage,report]=useState(''),[notes,change]=useState<{id:string;payload:Prompt}[]>([]),[edit,write]=useState(blank),[q,search]=useState('');
 const reduce=useReducedMotion(),touch=useRef(0);
 const [repoQuery,setRepoQuery]=useState(''),[repoFilter,setRepoFilter]=useState('Todos'),[repoSort,setRepoSort]=useState('Recentes');
 const [selected,selectRepo]=useState(''),[detail,setDetail]=useState<PublicDetail>(),[detailError,setDetailError]=useState(false),[detailSeq,retryDetail]=useState(0);
 const [connected,setConnected]=useState(false),[connectOpen,setConnectOpen]=useState(false),[inputToken,setInputToken]=useState(''),[connectError,setConnectError]=useState(''),[connecting,setConnecting]=useState(false);
 useEffect(()=>{let live=true;void githubConnected().then(x=>{if(live)setConnected(x)}).catch(()=>{});return()=>{live=false}},[]);
 async function connect(){setConnecting(true);setConnectError('');try{await connectGitHub(inputToken);setConnected(true);setConnectOpen(false);refresh(x=>x+1)}catch(e){setConnectError(e instanceof Error?e.message:'Não foi possível conectar')}finally{setInputToken('');setConnecting(false)}}
 async function disconnect(){try{await disconnectGitHub();setConnected(false);own([]);selectRepo('');setDetail(undefined);refresh(x=>x+1)}catch{setConnectError('Não foi possível remover o acesso')}}
 const chip=useRef<HTMLButtonElement>(null),scroll=useRef<HTMLDivElement>(null),previousScroll=useRef(0);
 useEffect(()=>{try{localStorage.setItem('812.dev.tab',tab)}catch{}chip.current?.scrollIntoView({inline:'nearest',block:'nearest'})},[tab]);
 useEffect(()=>{if(!selected)return;const c=new AbortController();setDetail(undefined);setDetailError(false);void (connected?deviceDetail(selected,c.signal):edge<PublicDetail>('/gh/repo?full='+encodeURIComponent(selected),c.signal)).then(x=>{if(!c.signal.aborted)setDetail(x)}).catch(()=>{if(!c.signal.aborted)setDetailError(true)});return()=>c.abort()},[selected,detailSeq,connected]);
 function showRepo(full:string){previousScroll.current=scroll.current?.scrollTop||0;selectRepo(full);scroll.current?.scrollTo(0,0)}
 function closeRepo(){selectRepo('');requestAnimationFrame(()=>scroll.current?.scrollTo(0,previousScroll.current))}

 useJump(true,'dev',id=>choose(id==='repos'?'Salvos':'Prompts'));
 useEffect(()=>{
  const c=new AbortController(),s=c.signal;setBusy(true);fail('');at(0);
  async function run(){
   if(tab==='Em alta'){const r=await edge<Repo[]>('/gh/search?days='+days+'&topic='+topic+'&language='+language,s);if(!s.aborted)fill(r)}
   if(tab==='Salvos')fav((await repos.list({limit:100})).map(x=>x.payload));
   if(tab==='Meus repos'){
    const [list,rel]=await Promise.all([connected?deviceRepos(s):edge<Mine[]>('/gh/repos',s),edge<Release[]>('/gh/releases',s)]);
    if(s.aborted)return;versions(rel);
    const rows:Mine[]=list.sort((a,b)=>Number(b.name==='812')-Number(a.name==='812'));own([...rows]);
    for(let i=0;!connected&&i<rows.length&&!s.aborted;i+=3){
     await Promise.all(rows.slice(i,i+3).map(async r=>{r.run=await edge<Run>('/gh/ci?repo='+encodeURIComponent(r.name),s).catch(()=>({}))}));
     if(!s.aborted)own([...rows])
    }
   }
   if(tab==='Bots')monitor(await edge<Bot[]>('/bots',s));
   if(tab==='Recursos')report((await edge<{heartbeat:string}>('/usage',s)).heartbeat);
   if(tab==='Prompts'){
    if(!(await prompts.list()).length)for(const [i,[title,body]] of templates.entries())await prompts.put('modelo-'+i,{...blank,title,body,tags:'812'});
    change(await prompts.list({limit:100}))
   }
  }
  run().catch(()=>{if(!s.aborted)fail('Não foi possível atualizar. Verifique a conexão.')}).finally(()=>{if(!s.aborted)setBusy(false)});
  return()=>c.abort()
 },[tab,topic,language,days,seq,connected]);
 const r=deck[index],reload=()=>refresh(x=>x+1);
 const next=()=>at(i=>deck.length?(i+1)%deck.length:0);
 async function keep(item:Repo){try{const old=(await repos.list({limit:100})).find(x=>x.id===String(item.id));await repos.put(String(item.id),{...item,note:old?.payload.note||''});next()}catch{fail('Não foi possível salvar.')}}
 const go=(repo:Repo)=>showRepo(repo.full_name);
 const visibleRepos=mine.filter(x=>(x.full_name||x.name).toLowerCase().includes(repoQuery.toLowerCase())&&(repoFilter==='Todos'||repoFilter==='Públicos'&&!x.private||repoFilter==='Privados'&&x.private||repoFilter==='Forks'&&x.fork||repoFilter==='Arquivados'&&x.archived)).sort((a,b)=>repoSort==='Nome'?a.name.localeCompare(b.name):repoSort==='Estrelas'?(b.stars||0)-(a.stars||0):(b.pushed_at||'').localeCompare(a.pushed_at||''));
 return <div ref={scroll} className="vd screen dev052" onTouchStart={e=>{touch.current=e.currentTarget.scrollTop===0?e.touches[0].clientY:-1}} onTouchEnd={e=>{if(touch.current>=0&&e.changedTouches[0].clientY-touch.current>85)reload()}}>
 <h1>Dev</h1><div className="vd-chips dev-tabs">{tabs.map(x=><button key={x} ref={x===tab?chip:undefined} aria-pressed={x===tab} className={'vd-chip '+(x===tab?'on':'')} onClick={()=>{selectRepo('');choose(x)}}>{x}</button>)}</div>
 {selected?<section className="card"><button className="pill" onClick={closeRepo}>Voltar</button><h2>{selected}</h2>{detailError?<><DesignState kind="error" description="Não foi possível abrir o repositório."/><button className="pill" onClick={()=>retryDetail(x=>x+1)}>Tentar de novo</button></>:!detail?<DesignState kind="loading" compact/>:<>{detail.private&&<span className="pill">Privado</span>}<p>{detail.description||'Sem descrição'}</p><p>{detail.language||'Linguagem não informada'} · ★ {detail.stars} · {detail.forks} forks · {detail.issues} issues</p><small>Branch padrão: {detail.default_branch}</small><div className="vd-chips">{detail.topics?.map(t=><span className="pill" key={t}>{t}</span>)}</div><h3>Linguagens</h3>{Object.entries(detail.languages||{}).map(([name,n])=><p key={name}>{name} · {Math.round(100*n/Math.max(1,...[Object.values(detail.languages).reduce((a,b)=>a+b,0)]))}%</p>)}<button className="pill" onClick={()=>openUrl('https://github.com/'+selected)}>Abrir no GitHub</button><RepoSections key={selected} full={selected}/></>}</section>:<>
 {error&&<><DesignState kind="error" description={error}/><button className="pill" onClick={reload}>Atualizar</button></>}
 {busy&&<DesignState kind="loading" compact/>}
 {tab==='Em alta'&&<><div className="devfilters"><select value={days} onChange={e=>period(+e.target.value)}><option value={7}>7 dias</option><option value={30}>30 dias</option></select>
 <select value={topic} onChange={e=>filter(e.target.value)}>{['','android','react','typescript','telegram-bot','ai','cli'].map(v=><option key={v} value={v}>{v||'Tópico'}</option>)}</select>
 <select value={language} onChange={e=>lang(e.target.value)}>{['',...Object.keys(colors)].map(v=><option key={v} value={v}>{v||'Linguagem'}</option>)}</select></div>
 {!busy&&!error&&(r?<><motion.article className="card devDeck" key={r.id} drag dragConstraints={{left:0,right:0,top:0,bottom:0}} dragElastic={.45} onDragEnd={(_,d)=>{if(d.offset.y< -75)void keep(r);else if(Math.abs(d.offset.x)>60)next()}} onTap={()=>go(r)} initial={reduce?false:{opacity:.4,rotate:3,scale:.97}} animate={{opacity:1,rotate:0,scale:1}} transition={{type:'spring',damping:22,stiffness:280}}>
 <SmartImage className="dev-cover" src={'https://opengraph.githubassets.com/812/'+r.full_name} title={r.full_name} width={320} height={160}/><SmartImage className="devAvatar" src={r.avatar} title={r.full_name} width={52} height={52} circle/><h2 translate="no">{r.full_name}</h2><p translate="no">{r.description}</p><small><span style={{color:colors[r.language]}}>●</span> {r.language} · ★ {r.stars.toLocaleString('pt-BR')} desde a criação</small></motion.article>
 <div className="vd-chips"><button className="pill" onClick={()=>keep(r)}>Salvar</button><button className="pill" onClick={next}>Próximo</button><button className="pill" onClick={()=>go(r)}>Detalhes</button></div><small>Arraste para o lado para trocar ou para cima para salvar.</small></>:<DesignState kind="empty" title="Nenhum projeto encontrado"/>)}</>}
 {tab==='Salvos'&&<>{!saved.length&&!busy&&<DesignState kind="empty" title="Nenhum projeto salvo"/>}{saved.map(x=><section className="card" key={x.id}><button onClick={()=>go(x)}>{x.full_name}</button><textarea translate="no" className="field" placeholder="Minha nota" defaultValue={x.note} onBlur={e=>repos.put(String(x.id),{...x,note:e.target.value})}/><button className="pill" onClick={()=>repos.remove(String(x.id)).then(reload)}>Remover</button></section>)}</>}
 {tab==='Meus repos'&&<><h2>Bloodwall333 / 812</h2>{[false,true].map(beta=>{const v=releases.find(x=>x.beta===beta);return v&&<button key={v.tag} className="pill" onClick={()=>{if(v.apk?.startsWith('https://github.com/Bloodwall333/812/releases/download/'))void openUrl(v.apk)}}>{beta?'Beta':'Estável'} {v.tag}{Number(v.tag.split('.').pop())>__APP_BUILD__?' · Nova versão':''}</button>})}
 <p>{connected?'GitHub conectado · acesso direto do aparelho':'Mostrando apenas repositórios públicos.'}</p>
 {Capacitor.getPlatform()==='android'&&<button className="pill" onClick={()=>{setConnectOpen(!connectOpen);setInputToken('');setConnectError('')}}>{connected?'Gerenciar conexão':'Conectar GitHub'}</button>}
 {connectOpen&&<section className="card"><h3>Conectar GitHub</h3><p>Use um token fine-grained com acesso somente de leitura. Ele fica no cofre do Android e não passa pelo Worker.</p>{connected?<button className="pill" onClick={()=>void disconnect()}>Desconectar</button>:<><input className="field" type="password" autoComplete="off" spellCheck={false} value={inputToken} onChange={e=>setInputToken(e.target.value)} placeholder="Token fine-grained"/><button className="pill" disabled={connecting||!inputToken.trim()} onClick={()=>void connect()}>{connecting?'Conectando…':'Conectar'}</button></>}{connectError&&<p role="alert">{connectError}</p>}<button className="pill" onClick={()=>{setConnectOpen(false);setInputToken('')}}>Fechar</button></section>}<input className="field" placeholder="Buscar repositório" value={repoQuery} onChange={e=>setRepoQuery(e.target.value)}/><div className="vd-chips dev-tabs">{['Todos',...(connected?['Privados']:[]),'Públicos','Forks','Arquivados'].map(t=><button className={'vd-chip '+(t===repoFilter?'on':'')} key={t} onClick={()=>setRepoFilter(t)}>{t}</button>)}</div><select value={repoSort} onChange={e=>setRepoSort(e.target.value)}>{['Recentes','Nome','Estrelas'].map(t=><option key={t}>{t}</option>)}</select>
 {visibleRepos.map(x=><section key={x.full_name||x.name} className="card"><button onClick={()=>showRepo(x.full_name||'Bloodwall333/'+x.name)}><b>{x.full_name||x.name}</b>{x.private&&<span className="pill">Privado</span>}<small> · {x.default_branch}</small></button><p>{x.description||'Sem descrição'}</p>{x.language&&<small><span style={{color:colors[x.language]}}>●</span> {x.language} · ★ {x.stars||0}</small>}<p translate="no">{x.run?.commit}</p>{x.run?.state?<span className={'pill gh-state '+ghStatus(x.run.state).tone}>{ghStatus(x.run.state).label}</span>:<small>{connected?'Consulte a aba Actions':'Sem Actions neste repositório'}</small>}</section>)}</>}
 {tab==='Bots'&&[...bots].sort((a,b)=>botOrder.indexOf(botState(a))-botOrder.indexOf(botState(b))).map(b=>{const h=b.history||[];return <section className="card" key={b.name}><h2>{b.name}</h2><p>{botState(b)}</p>{!b.time&&<small>Este bot ainda não está enviando sinal para o servidor novo.</small>}{b.time&&<><small>{Math.floor((b.uptime||0)/60)} min · {b.memory??0} MB · v{b.version||'não informada'} · {b.error?botErrors[b.error]||'Erro não identificado':'Sem erro informado'}</small><svg viewBox="0 0 300 54" aria-label="Memória nas últimas 24 horas"><polyline stroke="#bbc6dc" fill="none" points={h.map(([t,n])=>(300-300*(Date.now()-t)/86400000)+','+(51-47*n/Math.max(1,...h.map(x=>x[1])))).join(' ')}/></svg></>}</section>})}
 {tab==='Recursos'&&<><small>Revisão de {review} · planos gratuitos</small>{usage&&<p>812-edge · último sinal {new Date(usage).toLocaleString('pt-BR')}</p>}{resources.map(([name,scope,limit,url])=><button className="card" key={name} onClick={()=>openUrl(url)}><b>{name}</b><p>{scope}</p><small>{limit}</small></button>)}</>}
 {tab==='Prompts'&&<><input className="field" value={q} translate="no" placeholder="Filtrar prompts" onChange={e=>search(e.target.value)}/><details><summary>Novo prompt</summary>{(['title','body','tags'] as const).map((k,i)=><textarea key={k} className="field" translate="no" value={edit[k]} placeholder={['Título','Texto','Tags'][i]} onChange={e=>write({...edit,[k]:e.target.value})}/>)}<button className="pill" disabled={!edit.title.trim()||!edit.body.trim()} onClick={()=>prompts.put(crypto.randomUUID(),edit).then(()=>{write(blank);reload()})}>Salvar</button></details>
 {notes.filter(x=>[x.payload.title,x.payload.body,x.payload.tags].join(' ').toLowerCase().includes(q.toLowerCase())).sort((a,b)=>Number(b.payload.favorite)-Number(a.payload.favorite)).map(({id,payload:x})=><section className="card" translate="no" key={id}><h3>{x.title}</h3><p>{x.body}</p><small>{x.tags}</small><div className="vd-chips"><button className="pill" onClick={()=>prompts.put(id,{...x,favorite:!x.favorite}).then(reload)}>{x.favorite?'Desfavoritar':'Favoritar'}</button><button className="pill" onClick={()=>navigator.clipboard.writeText(x.body)}>Copiar</button><button className="pill" onClick={()=>shareText(x.title,x.body)}>Compartilhar</button></div></section>)}</>}
 </>}
 </div>
}
