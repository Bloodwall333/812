import {Accordion,DesignState} from '../components/DesignSystem';
import {useEffect,useRef,useState} from 'react';
import {edge} from '../lib/edge';
import {createRepository} from '../lib/localRecords';
import {exercises,photoURL} from '../data/exercises.pt';
import type {Day} from '../lib/calistenia/rotina';
type Position={lat:number;lon:number};
type Place=Position&{name:string;id:string};
type Snapshot=Position&{places:Place[];summary:string;time:number;days:Day[]};
type Weather={hourly:Record<string,number[]>};
export function forecast({hourly:h}:Weather){
 const hours=h.time.slice(0,12).map((t,i)=>({t,uv:h.uv_index[i],rain:h.precipitation_probability[i],temp:h.apparent_temperature[i],wind:h.wind_speed_10m[i]}));
 const best=hours.filter(x=>x.rain<=20&&x.uv<=5&&x.temp>=15&&x.temp<=28).sort((a,b)=>a.rain-b.rain||Math.abs(22-a.temp)-Math.abs(22-b.temp))[0];
 return (best?new Date(best.t*1000).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+' · '+best.temp+' °C · chuva '+best.rain+'% · UV '+best.uv+' · vento '+best.wind+' km/h':'Sem janela favorável nas próximas 12 h')+(hours.some(x=>x.uv>=6)?' · UV alto':'')+(hours.some(x=>x.temp>=32)?' · calor forte':'')
}
const cache=createRepository<Snapshot>('parks');
function MapView({data}:{data:Snapshot}){
 const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{let closed=false,map:import('leaflet').Map|undefined;
 void Promise.all([import('leaflet'),import('leaflet/dist/leaflet.css')]).then(([L])=>{
 if(closed||!ref.current)return;
 map=L.map(ref.current).setView([data.lat,data.lon],14);
 L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap contributors',maxZoom:18}).addTo(map);
 for(const p of data.places){const text=document.createElement('span');text.textContent=p.name;L.circleMarker([p.lat,p.lon],{radius:7,color:'#27283c'}).addTo(map).bindPopup(text)}
 });return()=>{closed=true;map?.remove()}},[data]);
 return <div ref={ref} style={{height:220,borderRadius:20,zIndex:0}}/>
}
export default function Park({days}:{days:Day[]}){
 const [data,set]=useState<Snapshot>(),[msg,say]=useState(''),[problem,fail]=useState(''),[busy,setBusy]=useState(false),[notes,edit]=useState<Record<string,string>>({});
 const saved=createRepository<{notes:Record<string,string>}>('parks');
 useEffect(()=>{void cache.list().then(rows=>set(rows.find(r=>r.id==='snapshot')?.payload));void saved.list().then(rows=>edit(rows.find(r=>r.id==='favorites')?.payload.notes||{}))},[]);
 async function prepare(){
  if(busy)return;setBusy(true);fail('');say('');
  let stage='localização';
  try{
   const {Geolocation}=await import('@capacitor/geolocation');
   let permissions=await Geolocation.checkPermissions();
   if(permissions.location==='prompt'||permissions.location==='prompt-with-rationale')permissions=await Geolocation.requestPermissions();
   if(permissions.location==='denied'){fail('Permita a localização nas configurações do Android para encontrar praças próximas.');return;}
   const {coords}=await Geolocation.getCurrentPosition({enableHighAccuracy:false,timeout:10000});
   const lat=coords.latitude.toFixed(2),lon=coords.longitude.toFixed(2),params='?lat='+lat+'&lon='+lon;
   stage='rede';
   if(!navigator.onLine){fail('Sem conexão. Os dados salvos continuam disponíveis.');return;}
   const [weather,geo]=await Promise.all([edge<Weather>('/meteo'+params),edge<{elements:(Position&{id:number;type:string;center?:Position;tags?:{name:string}})[]}>('/overpass'+params)]);
   const places=geo.elements.map(p=>({id:p.type+p.id,name:p.tags?.name||'Praça',lat:(p.center||p).lat,lon:(p.center||p).lon}));
   const snap={lat:+lat,lon:+lon,places,summary:forecast(weather),time:Date.now(),days};
   await cache.put('snapshot',snap);set(snap);
   const photos=await caches.open('812-workout');
   const urls=new Set(days.flatMap(d=>d.blocks.flatMap(b=>exercises.find(e=>e.id===b.exercise)?.fotos.map(photoURL)||[])));
   for(const u of urls)if(!await photos.match(u))await photos.add(u);
   say('Rotina, fotos e previsão salvas. O mapa detalhado precisa de conexão.')
  }catch{fail(stage==='localização'?'Não foi possível obter a localização. Confira a permissão e o GPS.':'Clima, praças ou fotos indisponíveis. Os dados salvos continuam disponíveis.')}finally{setBusy(false)}
 }
 return <div><p className="footnote">Usamos sua localização aproximada para encontrar praças próximas e preparar o treino.</p><button className="pill on" disabled={busy} onClick={prepare}>Vou pra praça</button>{busy&&<DesignState kind="loading" compact/>}{problem&&<DesignState kind="error" description={problem} action={()=>void prepare()} actionLabel="Tentar de novo"/>}{msg&&<p role="status">{msg}</p>}{data&&<><small>Atualizado em {new Date(data.time).toLocaleString('pt-BR')}</small><p>{data.summary}</p>{navigator.onLine&&<MapView data={data}/>}
 {data.places.map(p=><Accordion key={p.id} title={`${p.id in notes?"★ ":""}${p.name} · ${Math.round(111000*Math.hypot((p.lat-data.lat),(p.lon-data.lon)*Math.cos(p.lat*Math.PI/180)))} m aprox.`}>
 <input className="field" translate="no" placeholder="Barra, paralela, argolas…" value={notes[p.id]||''} onChange={e=>edit({...notes,[p.id]:e.target.value})}/><button className="pill" onClick={()=>{const n={...notes,[p.id]:notes[p.id]||''};void saved.put('favorites',{notes:n}).then(()=>{edit(n);say('Praça salva.')})}}>Salvar praça</button></Accordion>)}</>}</div>
}
