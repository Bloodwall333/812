import {useEffect,useState} from 'react';
import {MagnifyingGlass} from '@phosphor-icons/react/MagnifyingGlass';
import {X} from '@phosphor-icons/react/X';
import {WifiSlash} from '@phosphor-icons/react/WifiSlash';
import {FolderOpen} from '@phosphor-icons/react/FolderOpen';
import {WarningCircle} from '@phosphor-icons/react/WarningCircle';
import {DEFAULT_GLASS,readGlass,saveGlass,type GlassConfig} from '../lib/design';
export function SearchField({value,onChange,label,placeholder=label}:{value:string;onChange:(s:string)=>void;label:string;placeholder?:string}){
 return <div className="ds-search"><MagnifyingGlass size={20} aria-hidden/><input aria-label={label} placeholder={placeholder} value={value} onChange={e=>onChange(e.target.value)} enterKeyHint="search"/>{value&&<button type="button" aria-label="Limpar busca" onClick={()=>onChange('')}><X size={18} aria-hidden/></button>}</div>;
}
export function DesignState({kind,title,description,action}:{kind:'loading'|'empty'|'error'|'offline';title?:string;description?:string;action?:()=>void}){
 if(kind==='loading')return <div className="ds-skeleton" role="status" aria-label="Carregando"><div/><div/><div/></div>;
 const Icon=kind==='offline'?WifiSlash:kind==='error'?WarningCircle:FolderOpen;
 return <div className="ds-state" role={kind==='error'?'alert':'status'}><Icon size={42} aria-hidden/><h2>{title||(kind==='offline'?'Sem conexão':kind==='error'?'Não foi possível carregar':'Nada por aqui')}</h2>{description&&<p>{description}</p>}{action&&<button className="pill big on" onClick={action}>{kind==='empty'?'Começar':'Tentar de novo'}</button>}</div>;
}
export function OfflineNotice(){const [online,setOnline]=useState(navigator.onLine);useEffect(()=>{const update=()=>setOnline(navigator.onLine);window.addEventListener('online',update);window.addEventListener('offline',update);return()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update);};},[]);return online?null:<div className="ds-offline" role="status"><WifiSlash size={16} aria-hidden/> Sem internet · conteúdo local disponível</div>;}
const sliders:{key:Exclude<keyof GlassConfig,'level'>;label:string;min:number;max:number;step:number}[]=[{key:'blur',label:'Desfoque',min:0,max:24,step:1},{key:'tint',label:'Opacidade',min:65,max:100,step:1},{key:'light',label:'Ângulo da luz',min:0,max:360,step:5},{key:'strength',label:'Refração SVG',min:0,max:48,step:1},{key:'chroma',label:'Dispersão cromática',min:0,max:8,step:1},{key:'zoom',label:'Ampliação no modo compatível',min:1,max:1.22,step:.01}];
export function GlassLab(){const [v,setV]=useState(readGlass);const change=(x:GlassConfig)=>{setV(x);saveGlass(x)};return <details className="ds-lab"><summary>Laboratório de vidro · experimental</summary><p className="footnote">Controles da WebView; não é o shader nativo AGSL.</p><div className="ds-preview"><span>Vidro</span><b>28</b></div><label className="lbl" htmlFor="ds-level">Nível</label><select className="field" id="ds-level" value={v.level} onChange={e=>change({...v,level:e.target.value as GlassConfig['level']})}><option value="auto">Automático</option><option value="blur">Desfoque</option><option value="solid">Sem desfoque</option></select>{sliders.map(s=><label className="ds-slider" key={s.key}><span>{s.label}</span><output>{v[s.key]}</output><input type="range" min={s.min} max={s.max} step={s.step} value={v[s.key]} onChange={e=>change({...v,[s.key]:Number(e.target.value)})}/></label>)}<button className="pill" onClick={()=>change(DEFAULT_GLASS)}>Restaurar padrão</button></details>;}
