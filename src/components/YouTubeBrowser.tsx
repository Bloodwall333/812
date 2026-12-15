import {useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import {useBackHandler} from '../glass/ui';
import {validVideoId,youtubeEmbedUrl,youtubeWatchUrl} from '../lib/youtubeLinks';
export function YouTubeBrowser(){
 const [id,select]=useState('');
 const [visible,show]=useState(!document.hidden);
 useEffect(()=>{
  const open=(e:Event)=>{const value=(e as CustomEvent<string>).detail;if(typeof value==='string'&&validVideoId(value))select(value)};
  const visibility=()=>show(!document.hidden);
  window.addEventListener('812:youtube',open);
  document.addEventListener('visibilitychange',visibility);
  return()=>{window.removeEventListener('812:youtube',open);document.removeEventListener('visibilitychange',visibility)};
 },[]);
 useBackHandler(!!id,()=>select(''));
 if(!id)return null;
 return createPortal(<section role="dialog" aria-modal="true" aria-label="Player do YouTube" style={{position:'fixed',inset:0,zIndex:180,background:'#000',color:'#fff',overflow:'auto',padding:'max(20px,env(safe-area-inset-top)) 16px max(24px,env(safe-area-inset-bottom))'}}>
  <button className="pill" onClick={()=>select('')}>Voltar</button><h2>YouTube</h2>
  {visible&&<iframe title="Reprodutor oficial do YouTube" src={youtubeEmbedUrl(id)} style={{border:0,width:'100%',minHeight:200,aspectRatio:'16/9'}} allow="accelerometer; autoplay; encrypted-media; gyroscope; fullscreen" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/>}
  {!visible&&<p>Reprodução pausada.</p>}
  <p>Vídeo disponibilizado pelo YouTube.</p><a href={youtubeWatchUrl(id)} target="_blank" rel="noopener" className="pill">Abrir no YouTube</a>
 </section>,document.body)
}
