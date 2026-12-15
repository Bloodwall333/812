import {limitedBody} from './limit.js';
// Public catalogue metadata only. Fixed endpoints, no arbitrary upstream URLs or proxy parameters.
const TMDB='https://api.themoviedb.org/3';
const YT='https://www.googleapis.com/youtube/v3';
const safeId=/^[1-9]\d{0,8}$/;
const youtubeId=/^[A-Za-z0-9_-]{11}$/;
const providerId=/^[1-9]\d{0,5}$/;
const pageOf=v=>v===null?'1':/^[1-9]\d?$/.test(v)?v:null;
function route(url){
 const p=url.pathname,q=url.searchParams;
 if([...q.keys()].some(k=>q.getAll(k).length!==1))return null;
 const only=(...keys)=>[...q.keys()].every(k=>keys.includes(k));
 const fm=(method,params)=>({kind:'lastfm',path:'',params:{method,format:'json',limit:'20',...params},ttl:21600});
 if(p==='/lastfm/br'&&only())return fm('geo.getTopTracks',{country:'brazil'});
 const valid=k=>/^[\p{L}\p{N} .&'_-]{1,80}$/u.test(q.get(k)||'');
 if(p==='/lastfm/tag'&&only('tag')&&valid('tag'))return fm('tag.getTopTracks',{tag:q.get('tag')});
 if(p==='/lastfm/artist'&&only('artist')&&valid('artist'))return fm('artist.getSimilar',{artist:q.get('artist')});
 if(p==='/lastfm/track'&&only('track','artist')&&valid('artist')&&valid('track'))return fm('track.getSimilar',{artist:q.get('artist'),track:q.get('track')});
 const tm=(path,params={},ttl=21600)=>({kind:'tmdb',path,params:{language:'pt-BR',...params},ttl});
 const yt=(path,params,ttl=86400)=>({kind:'yt',path,params,ttl});
 if(p==='/tmdb/trending'&&only('type')&&['movie','tv'].includes(q.get('type')||'movie'))return tm('/trending/'+(q.get('type')||'movie')+'/week',{},3600);
 if(p==='/tmdb/search'&&only('q')&&q.get('q')?.trim().length>=2&&q.get('q').length<=100)return tm('/search/multi',{query:q.get('q').trim(),include_adult:'false'});
 if(p==='/tmdb/now-playing'&&only('page')&&pageOf(q.get('page')))return tm('/movie/now_playing',{region:'BR',page:pageOf(q.get('page'))});
 if(p==='/tmdb/providers'&&only())return tm('/watch/providers/movie',{watch_region:'BR'});
 if(p==='/tmdb/discover'&&only('provider','page')&&providerId.test(q.get('provider')??'')&&pageOf(q.get('page')))return tm('/discover/movie',{watch_region:'BR',with_watch_providers:q.get('provider'),with_watch_monetization_types:'flatrate',include_adult:'false',sort_by:'popularity.desc',page:pageOf(q.get('page'))});
 const detail=/^\/tmdb\/(movie|tv)\/([^/]+)$/.exec(p);
 if(detail&&safeId.test(detail[2])&&only())return tm(p.slice(5),{append_to_response:'images,'+(detail[1]==='tv'?'content_ratings':'release_dates')+',watch/providers,videos,credits,recommendations',include_image_language:'pt,en,null'});
 if(p==='/yt/trending'&&only())return yt('/videos',{part:'snippet,contentDetails,status,player',maxWidth:'480',hl:'pt',chart:'mostPopular',regionCode:'BR',maxResults:'50'},3600);
 if(p==='/yt/search'&&only('q')){
  const query=(q.get('q')??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim().replace(/\s+/g,' ');
  if(query.length<2||query.length>100||/[\x00-\x1f]/.test(query))return null;
  return yt('/search',{part:'snippet',type:'video',regionCode:'BR',relevanceLanguage:'pt',safeSearch:'moderate',videoEmbeddable:'true',q:query,maxResults:'25'},21600);
 }
 if(p==='/yt/videos'&&only('ids')){
  const ids=(q.get('ids')??'').split(',');if(ids.length>50||!ids.every(id=>youtubeId.test(id)))return null;
  return yt('/videos',{part:'snippet,contentDetails,status,player',maxWidth:'480',hl:'pt',id:[...new Set(ids)].sort().join(',')});
 }
 if(p==='/yt/channels'&&only('ids')){
  const ids=(q.get('ids')??'').split(',');if(ids.length>50||!ids.every(id=>/^UC[A-Za-z0-9_-]{22}$/.test(id)))return null;
  return yt('/channels',{part:'snippet,statistics,contentDetails',id:[...new Set(ids)].sort().join(',')});
 }
 const page=q.get('page');
 const validPage=page===null||/^[A-Za-z0-9_=-]{1,512}$/.test(page);
 const pagination=page?{pageToken:page}:{};
 if(p==='/yt/uploads'&&only('playlist','page')&&/^UU[A-Za-z0-9_-]{22}$/.test(q.get('playlist')||'')&&validPage)return yt('/playlistItems',{part:'snippet,contentDetails',playlistId:q.get('playlist'),maxResults:'20',...pagination});
 if(p==='/yt/comments'&&only('id','page')&&youtubeId.test(q.get('id')||'')&&validPage)return yt('/commentThreads',{part:'snippet',videoId:q.get('id'),textFormat:'plainText',order:'relevance',maxResults:'20',...pagination},21600);
 return null;
}
export function catalogueRoute(url){return route(new URL(url));}
export async function catalogue(request,env,cache=globalThis.caches?.default,fetcher=(url,options)=>fetch(url,options)){
 const url=new URL(request.url),r=route(url);
 const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 if(request.method!=='GET'||!r)return reply(404,{error:'not_found'});
 let key=r.kind==='tmdb'?env.TMDB_TOKEN:r.kind==='yt'?(env.YT_KEY||env.YT_KEY_2):env.LASTFM_KEY;
 if(!key)return reply(503,{error:'key_missing'});
 const upstream=new URL((r.kind==='tmdb'?TMDB:r.kind==='yt'?YT:'https://ws.audioscrobbler.com/2.0/')+r.path);
 for(const [k,v] of Object.entries(r.params))upstream.searchParams.set(k,v);
 // Canonical cache key contains only public parameters, never a token.
 const cacheKey=new Request(new URL('/catalogue-cache/'+r.kind+r.path+'?'+upstream.searchParams.toString(),request.url));
 let stage='cache';
 try{
  try{const hit=await cache?.match(cacheKey);if(hit)return hit}catch{}
  if(r.kind==='lastfm')upstream.searchParams.set('api_key',key);
  // Only official Google API credential header; no key in URL or diagnostic output.
  const headers=r.kind==='tmdb'?{Authorization:'Bearer '+key,Accept:'application/json'}:r.kind==='yt'?{'X-Goog-Api-Key':key,Accept:'application/json'}:{Accept:'application/json'};
  headers['User-Agent']='812-edge/'+(env.SHA||'local');
  stage='request';
  const signal=AbortSignal.timeout(6000);
  stage='network';
  let res=await fetcher(upstream.href,{headers,redirect:'manual',signal});
  const quota=async response=>response.status===403&&(await response.clone().json().catch(()=>null))?.error?.errors?.some(e=>['quotaExceeded','dailyLimitExceeded'].includes(e.reason));
  if(r.kind==='yt'&&!res.ok&&await quota(res)&&env.YT_KEY_2&&env.YT_KEY_2!==key){
   key=env.YT_KEY_2;
   res=await fetcher(upstream.href,{headers:{...headers,'X-Goog-Api-Key':key},redirect:'manual',signal});
  }
  if(!res.ok){
   if(r.kind==='yt'&&await quota(res))return reply(429,{error:'provider_quota'});
   const failure=reply(502,{error:'provider_unavailable'});failure.headers.set('X-Edge-Stage','upstream-'+res.status);return failure;
  }
  stage='body';
  const body=await limitedBody(res);if([key,r.kind==='yt'?env.YT_KEY:undefined,r.kind==='yt'?env.YT_KEY_2:undefined].some(secret=>secret&&body.includes(secret)))return reply(502,{error:'provider_unavailable'});
  stage='json';
  const data=JSON.parse(body);
  const out=new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'public, max-age=60, s-maxage='+r.ttl,'X-Content-Type-Options':'nosniff'}});
  try{await cache?.put(cacheKey,out.clone());}catch{/* cache failure is not upstream failure */}
  return out;
 }catch(e){const r=reply(503,{error:'provider_unavailable'});r.headers.set('X-Edge-Stage',stage+'-'+(e?.name==='TimeoutError'?'timeout':e?.name==='TypeError'?'type':'unavailable'));return r;}
}
