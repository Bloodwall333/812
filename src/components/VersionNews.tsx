import {useEffect,useState} from 'react';
import {Sheet} from '../glass/ui';
import {currentVersion,parseNotes} from '../lib/updater';
import {isNative} from '../lib/native';
import notes from '../../RELEASE_NOTES.md?raw';
const KEY='812.update.news';
export function VersionNews({manual=false}:{manual?:boolean}){
 const [open,setOpen]=useState(false),[version,setVersion]=useState('');
 useEffect(()=>{let live=true;void currentVersion().then(v=>{if(!live)return;setVersion(v.version);if(!manual&&isNative){try{if(localStorage.getItem(KEY)!==v.version){localStorage.setItem(KEY,v.version);setOpen(true);}}catch{/* storage unavailable */}}});return()=>{live=false};},[manual]);
 return <>{manual&&<button className="row" onClick={()=>setOpen(true)}><span className="grow title">Novidades da versão</span></button>}<Sheet title={'Novidades · v'+version} open={open} onClose={()=>setOpen(false)}><div className="card" style={{padding:18}}>{parseNotes(notes).map((n,i)=><p key={i} className="footnote">{n}</p>)}<button className="pill big on" onClick={()=>setOpen(false)}>Continuar</button></div></Sheet></>;
}
