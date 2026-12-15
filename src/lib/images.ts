import {EDGE_URL} from './edge';
export type ImageKind='tmdb'|'yt'|'avatar'|'external';
const TTL=86400000;
const failures=new Map<ImageKind,number>();
const widths=['w92','w185','w342','w500','w780','w1280','original'];
const cdn='https://image.tmdb.org/t/p/';
export function directFailed(kind:ImageKind,now=Date.now()){
 let at=failures.get(kind)||0;
 try{at=Math.max(at,Number(localStorage.getItem('812.image.failure.'+kind))||0)}catch{}
 return at>0&&at<=now&&now-at<TTL;
}
export function rememberDirectFailure(kind:ImageKind,now=Date.now()){
 failures.set(kind,now);
 try{localStorage.setItem('812.image.failure.'+kind,String(now))}catch{}
}
export function imageSources(kind:ImageKind,path?:string,width='w342',now=Date.now()):string[]{
 if(!path)return [];
 if(kind==='external'){try{const u=new URL(path);return u.protocol==='https:'&&!u.username&&!u.password?[u.href]:[]}catch{return []}}
 let pairs:[string,string][]=[];
 if(kind==='tmdb'){
  const p=path.replace(/^\/+/,'');
  if(!/^[\w-]{1,100}\.(jpg|jpeg|png|webp|avif|gif)$/.test(p)||!widths.includes(width))return [];
  const fallback=({w1280:'w780',w780:'w500',w500:'w342',w342:'w185',original:'w500'} as Record<string,string>)[width];
  pairs=[width,...fallback?[fallback]:[]].map(w=>[cdn+w+'/'+p,EDGE_URL+'/imgs/tmdb/'+w+'/'+p]);
 }else if(kind==='yt'){
  if(!/^[\w-]{11}$/.test(path))return [];
  pairs=['maxresdefault','hqdefault'].map(w=>['https://i.ytimg.com/vi/'+path+'/'+w+'.jpg',EDGE_URL+'/imgs/yt/'+path+'/'+w+'.jpg']);
 }else{
  const p=path.replace(/^https:\/\/yt3\.ggpht\.com\//,'');
  if(!/^[\w.=-]{1,240}$/.test(p))return [];
  pairs=[['https://yt3.ggpht.com/'+p,EDGE_URL+'/imgs/avatar/'+p]];
 }
 return pairs.flatMap(([direct,proxy])=>directFailed(kind,now)?[proxy,direct]:[direct,proxy]);
}
export function picture(path?:string,width='w342'){
 if(!path||!/^\/[\w-]{1,100}\.(jpg|jpeg|png|webp|avif|gif)$/.test(path)||!widths.includes(width))return undefined;
 return cdn+width+path;
}
export function imageKind(url:string):{kind:ImageKind;path:string;width?:string}{
 const m=/^https:\/\/image\.tmdb\.org\/t\/p\/([^/]+)(\/[\w-]+\.\w+)$/.exec(url);
 if(m)return {kind:'tmdb',path:m[2],width:m[1]};
 const yt=/^https:\/\/i\.ytimg\.com\/vi\/([\w-]{11})\/(?:hqdefault|maxresdefault)\.jpg$/.exec(url);
 if(yt)return {kind:'yt',path:yt[1]};
 if(url.startsWith('https://yt3.ggpht.com/'))return {kind:'avatar',path:url};
 return {kind:'external',path:url};
}
export const imageDiagnostic:{cdnDireto?:{ok:boolean;ms:number};proxy?:{ok:boolean;ms:number}}={};
