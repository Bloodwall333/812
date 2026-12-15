import {edge} from './edge';
export type Kind='movie'|'tv';
export type Item={id:number;media_type?:Kind;title?:string;name?:string;poster_path?:string;backdrop_path?:string;overview?:string;vote_average?:number;release_date?:string;first_air_date?:string};
type Provider={provider_id:number;provider_name:string;logo_path:string};
export type Details=Item&{
 genres?:{id:number;name:string}[];
 images?:{logos:{iso_639_1:string|null;vote_average:number;file_path:string}[]};
 release_dates?:{results:{iso_3166_1:string;release_dates:{certification:string}[]}[]};
 content_ratings?:{results:{iso_3166_1:string;rating:string}[]};
 'watch/providers'?:{results:{BR?:Partial<Record<'flatrate'|'rent'|'buy'|'free'|'ads',Provider[]>>&{link:string}}};
 videos?:{results:{site:string;type:string;key:string;iso_639_1:string}[]};
 credits?:{cast:{id:number;name:string;character:string;profile_path?:string}[]};
 recommendations?:{results:Item[]};
};
export const label=(i:Item)=>i.title||i.name||'Sem título';
import {picture} from './images';
export {picture} from './images';
export const videoURL=(id:string)=>/^[\w-]{11}$/.test(id)?'https://www.youtube.com/watch?v='+id:'';
export const thumb=(id:string,max=false)=>videoURL(id)?'https://i.ytimg.com/vi/'+id+'/'+(max?'maxresdefault':'hqdefault')+'.jpg':'';
export function details(d:Details){
 const priority=(s:string|null)=>s==='pt'?0:s==='en'?1:s===null?2:3;
 const logo=[...d.images?.logos||[]].filter(l=>priority(l.iso_639_1)<3&&picture(l.file_path)).sort((a,b)=>priority(a.iso_639_1)-priority(b.iso_639_1)||b.vote_average-a.vote_average)[0];
 const rating=d.release_dates?.results.find(r=>r.iso_3166_1==='BR')?.release_dates.find(r=>r.certification.trim())?.certification.trim()||d.content_ratings?.results.find(r=>r.iso_3166_1==='BR')?.rating;
 const provider=d['watch/providers']?.results.BR;
 const link=provider&&/^https:\/\/(www\.)?(themoviedb\.org|justwatch\.com)\//.test(provider.link)?provider.link:'';
 const trailer=d.videos?.results.filter(v=>v.site==='YouTube'&&v.type==='Trailer'&&videoURL(v.key)&&priority(v.iso_639_1)<2).sort((a,b)=>priority(a.iso_639_1)-priority(b.iso_639_1))[0];
 return {rating,link,provider,logo:picture(logo?.file_path,'w500'),trailer:videoURL(trailer?.key||'')};
}
export function seconds(iso:string){
 const m=/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
 return m?Number(m[1]||0)*3600+Number(m[2]||0)*60+Number(m[3]||0):0;
}
export function duration(n:number){return [n>=3600?Math.floor(n/3600):null,Math.floor(n/60)%60,n%60].filter(x=>x!==null).map((x,i)=>String(x).padStart(i?2:1,'0')).join(':')}
export type Video={status?:{embeddable?:boolean};player?:{embedHeight?:number;embedWidth?:number};id:string;snippet:{channelId:string;title:string;channelTitle:string;description:string};contentDetails:{duration:string};avatar?:string};
export const canEmbedVideo=(v:Video)=>v.status?.embeddable!==false;
export async function videosFor(query:string,signal?:AbortSignal){
 let path='/yt/trending';
 if(query){
  const found=await edge<{items:{id:{videoId:string}}[];enabled?:boolean}>('/yt/search?q='+encodeURIComponent(query),signal);
  if(found.enabled===false||!Array.isArray(found.items))throw Error('YouTube indisponível agora');
  const ids=found.items.map(x=>x.id.videoId).filter(videoURL).slice(0,50);
  if(!ids.length)return [];
  path='/yt/videos?ids='+ids.join(',');
 }
 const {items,enabled}=await edge<{items:Video[];enabled?:boolean}>(path,signal);
 if(enabled===false||!Array.isArray(items))throw Error('YouTube indisponível agora');
 const playable=items.filter(v=>videoURL(v.id)&&canEmbedVideo(v));
 const ids=[...new Set(playable.map(v=>v.snippet.channelId))].slice(0,50);
 if(ids.length)try{
  const channels=await edge<{items:{id:string;snippet:{thumbnails:{default:{url:string}}}}[]}>('/yt/channels?ids='+ids.join(','),signal);
  for(const v of playable){const u=channels.items.find(c=>c.id===v.snippet.channelId)?.snippet.thumbnails.default.url;if(u&&/^https:\/\/yt3\.ggpht\.com\/[\w.=-]+$/.test(u))v.avatar=u}
 }catch{/* avatars are optional */}
 return playable;
}
