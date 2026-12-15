import {useEffect,useState,useRef,type CSSProperties} from 'react';
import {imageSources,imageKind,rememberDirectFailure,imageDiagnostic,type ImageKind} from '../lib/images';
import './smartImage.css';
type Props={kind?:ImageKind;path?:string;src?:string;size?:string;title?:string;width:number;height:number;className?:string;priority?:boolean;circle?:boolean;logo?:boolean;style?:CSSProperties};
export function SmartImage(props:Props){
 const {kind,path,width,height,size,src}=props;
 const resolved=kind?{kind,path:path||'',width:size}:imageKind(src||'');
 return <Attempt key={[resolved.kind,resolved.path,resolved.width].join(':')} {...props} kind={resolved.kind} path={resolved.path} size={resolved.width||size}/>;
}
function Attempt({kind='external',path,size,title='',width,height,className='',priority=false,circle=false,logo=false,style}:Props){
 const [sources]=useState(()=>imageSources(kind,path,size));
 const [index,next]=useState(0),[loaded,ready]=useState(false);
 const [visible,show]=useState(priority);
 const root=useRef<HTMLSpanElement>(null);
 const url=sources[index];
 const start=useRef(0);
 const proxy=url?.includes('/imgs/');
 useEffect(()=>{
  if(priority||typeof IntersectionObserver==='undefined'){show(true);return}
  const node=root.current;if(!node)return;
  const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){show(true);observer.disconnect()}},{rootMargin:'300px'});
  observer.observe(node);return()=>observer.disconnect();
 },[priority]);
 function failed(){
  if(kind!=='external'&&url){
   const info={ok:false,ms:Math.round(performance.now()-start.current)};
   if(proxy)imageDiagnostic.proxy=info;else imageDiagnostic.cdnDireto=info;
  }
  ready(false);next(n=>n===index?n+1:n);
 }
 useEffect(()=>{
  if(!url||!visible||loaded)return;
  start.current=performance.now();
  const timer=setTimeout(failed,6000);return()=>clearTimeout(timer);
 },[url,visible,loaded]);
 const initials=title.trim().split(/\s+/).slice(0,2).map(s=>Array.from(s)[0]?.toLocaleUpperCase('pt-BR')).join('')||'—';
 return <span ref={root} className={'smart-image '+className+(circle?' smart-circle':'')+(logo?' smart-logo':'')} style={{width,height,aspectRatio:width+'/'+height,...style}} data-image-state={loaded?'loaded':url?'loading':'placeholder'}>
  {!loaded&&<span className="smart-fallback" aria-hidden={!!url}>{url?'':logo?title:initials}</span>}
  {url&&visible&&<img key={url} src={url} width={width} height={height} alt="" aria-hidden="true" decoding="async" loading={priority?'eager':'lazy'} fetchPriority={priority?'high':'auto'} referrerPolicy="no-referrer" style={{visibility:loaded?'visible':'hidden'}} onError={failed} onLoad={()=>{
   if(kind!=='external'){
    const info={ok:true,ms:Math.round(performance.now()-start.current)};
    if(proxy){imageDiagnostic.proxy=info;if(sources.slice(0,index).some(s=>!s.includes('/imgs/')))rememberDirectFailure(kind)}
    else imageDiagnostic.cdnDireto=info;
   }
   ready(true);
  }}/>}
 </span>;
}
