const hosts=new Set(['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','youtu.be','www.youtube-nocookie.com','youtube-nocookie.com']);
export const validVideoId=(id:string)=>/^[A-Za-z0-9_-]{11}$/.test(id);
export function youtubeVideoId(input:string):string|null{
 try{
  const u=new URL(input);
  if(u.protocol!=='https:'||u.username||u.password||u.port||!hosts.has(u.hostname))return null;
  const parts=u.pathname.split('/').filter(Boolean);
  const id=u.hostname==='youtu.be'&&parts.length===1?parts[0]:
   u.pathname==='/watch'?u.searchParams.get('v'):
   parts.length===2&&['embed','shorts','live','v'].includes(parts[0])?parts[1]:null;
  return id&&validVideoId(id)?id:null;
 }catch{return null}
}
export const youtubeWatchUrl=(id:string)=>validVideoId(id)?'https://www.youtube.com/watch?v='+id:'';
export const youtubeEmbedUrl=(id:string)=>validVideoId(id)?'https://www.youtube-nocookie.com/embed/'+id+'?playsinline=1&controls=1&hl=pt-BR':'';
