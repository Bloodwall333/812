import { http } from './native';

export interface Recording {
  id:string; title:string; artist:string; image?:string;
  provider:'YouTube'|'Spotify'|'Apple'|'SoundCloud'; preview?:string;
}
export interface MusicBackend {
  search(query:string):Promise<Recording[]>;
  player(track:Recording):string;
}
const featured:Recording[]=[
 {id:'0bV0LtjtZH76gD0ujPYS3n',title:'Gorilla Roxo',artist:'Matuê',provider:'Spotify',image:'https://i.ytimg.com/vi/BUL7zecHZjA/hqdefault.jpg'},
 {id:'BUL7zecHZjA',title:'Gorilla Roxo',artist:'Matuê',provider:'YouTube',image:'https://i.ytimg.com/vi/BUL7zecHZjA/hqdefault.jpg'}
];
const fold=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/([a-z])\1+/g,'$1').replace(/[^a-z0-9]+/g,' ').trim();
export function matches(query:string,track:Recording) {
 const title=fold(track.title+' '+track.artist);
 return !!fold(query) && fold(query).split(' ').every(w=>title.includes(w));
}
export const picks=(q:string)=>featured.filter(t=>matches(q,t));
export function canonical(q:string){
 const t=picks(q)[0];
 return t && fold(q).split(' ').length>=2 ? t.title+' '+t.artist : q.trim();
}
export const backends:Record<Recording['provider'],MusicBackend>={
 Spotify:{
  async search(q){
   const id=q.match(/^(?:spotify:track:|https:\/\/open\.spotify\.com\/(?:intl-[a-z]+\/)?track\/)([a-zA-Z0-9]{22})(?:\?.*)?$/)?.[1];
   if(id)return [{id,provider:'Spotify',title:'Spotify',artist:'Faixa compartilhada'}];
   return picks(q).filter(t=>t.provider==='Spotify');
  },
  player:t=>'https://open.spotify.com/embed/track/'+t.id+'?theme=0'
 },
 YouTube:{
  async search(q){
   const {ytSearch}=await import('./search');
   return (await ytSearch(canonical(q),[])).filter(v=>!v.vertical).flatMap((v):Recording[]=>{
    const id=new URL(v.url).searchParams.get('v');
    return id && /^[\w-]{11}$/.test(id)?[{id,title:v.title,artist:v.site,provider:'YouTube',image:v.image}]:[];
   }).slice(0,10);
  },
  player:t=>'https://www.youtube.com/embed/'+t.id+'?playsinline=1&autoplay=1'
 },
 SoundCloud:{
  async search(q){
   const term=canonical(q);
   if(!term || term.length<2)return [];
   // SoundCloud's public web client id is not an OAuth secret; it is used by its public read-only web API.
   const clientId='EsIST4DWFy7hEa8mvPoVwdjZ4NTZqmei';
   const url='https://api-v2.soundcloud.com/search/tracks?q='+encodeURIComponent(term)+'&client_id='+clientId+'&limit=12&offset=0';
   const r=await http(url,{json:true,timeout:9000});
   if(r.status===401||r.status===403)throw new Error('SoundCloud recusou a chave pública atual');
   if(r.status>=300)throw new Error('SoundCloud respondeu '+r.status);
   type SoundCloudTrack={id:number;urn?:string;title:string;permalink_url:string;duration?:number;artwork_url?:string|null;user?:{username?:string};publisher_metadata?:{artist?:string};streamable?:boolean;policy?:string};
   const data=(r.data as {collection?:SoundCloudTrack[]}).collection??[];
   return data.filter(t=>t&&t.id&&t.title&&t.permalink_url&&t.policy!=='BLOCK').slice(0,12).map((t):Recording=>({
    id:String(t.id),provider:'SoundCloud',title:t.title,artist:t.publisher_metadata?.artist||t.user?.username||'SoundCloud',
    image:t.artwork_url?.replace('-large','-t500x500')||undefined
   }));
  },
  player:t=>'https://w.soundcloud.com/player/?url='+encodeURIComponent('https://api.soundcloud.com/tracks/'+t.id)+'&auto_play=true&visual=false&show_artwork=true&show_comments=false&show_user=true&hide_related=true&color=%23b8b8b8'
 },
 Apple:{
  async search(q){
   const r=await http('https://itunes.apple.com/search?country=BR&entity=song&limit=12&term='+encodeURIComponent(canonical(q)),{json:true,timeout:7000});
   type Song={trackId:number;artistName:string;trackName:string;previewUrl?:string;artworkUrl100?:string};
   return ((r.data as {results:Song[]}).results??[]).flatMap((s):Recording[]=>s.previewUrl?.startsWith('https://')?[{id:String(s.trackId),provider:'Apple',title:s.trackName,artist:s.artistName,preview:s.previewUrl,image:s.artworkUrl100}]:[]);
  },player:t=>t.preview??''
 }
};
export function combine(rows:Recording[],q:string){
 const unique=Array.from(new Map(rows.map(t=>[t.provider+t.id,t])).values());
 return unique.sort((a,b)=>Number(matches(q,b))-Number(matches(q,a)));
}
