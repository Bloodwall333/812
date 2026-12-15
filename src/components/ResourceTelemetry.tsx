import {useEffect,useState} from 'react';
import {getUsageSnapshot} from '../lib/usageMetrics';
import {githubRate} from '../lib/githubDevice';
import {edgeStatus,health} from '../lib/edge';
import {resources,review} from '../data/dev-recursos';
import {openUrl} from '../lib/native';
const format=(n:number)=>n.toLocaleString('pt-BR');
export function ResourceTelemetry({heartbeat,connected}:{heartbeat:string;connected:boolean}){
 const [tick,setTick]=useState(0);
 const [reachable,setReachable]=useState<boolean>();
 useEffect(()=>{
  const c=new AbortController();
  const update=()=>setTick(x=>x+1);
  window.addEventListener('812:usage',update);
  const timer=setInterval(update,5000);
  void health(c.signal).then(h=>{if(!c.signal.aborted)setReachable(h.ok)}).catch(()=>{if(!c.signal.aborted)setReachable(false)});
  return()=>{c.abort();clearInterval(timer);window.removeEventListener('812:usage',update)};
 },[]);
 void tick;
 const usage=getUsageSnapshot(),rate=githubRate(),stamp=Date.parse(heartbeat||'');
 const age=Number.isFinite(stamp)?Math.max(0,Math.floor((Date.now()-stamp)/60000)):null;
 const fresh=rate&&Date.now()-rate.at<3600000&&rate.reset>Date.now();
 return <section className="resource-telemetry">
 <small>Revisão de {review} · limites dos planos gratuitos</small>
 <article className="card"><h3>812-edge</h3><p>{reachable===undefined?'Verificando serviço':reachable?'Serviço acessível':'Serviço indisponível ou degradado'}</p><p>Último sinal: {age===null?'Não informado':'há '+age+' min'}{age!==null&&' · '+(age<=15?'Online':'Offline')}</p>{edgeStatus.health?.sha&&<small>Revisão {edgeStatus.health.sha.slice(0,7)}</small>}</article>
 <article className="card"><h3>Requisições deste aparelho</h3><small>Dia UTC · {usage.day.split('-').reverse().join('/')}. Não representa o consumo global da conta.</small><p>{format(usage.total)} respostas ou tentativas · {format(usage.success)} concluídas · {format(usage.failed)} falhas</p><p>Tempo médio: {usage.total?format(Math.round(usage.latencySum/usage.total))+' ms':'Sem medições'}</p>
 {Object.entries(usage.routes).sort((a,b)=>b[1].total-a[1].total).map(([name,row])=><div key={name} className="resource-route"><span>{name}</span><b>{format(row.total)}</b><progress aria-label={'Proporção de chamadas: '+name} max={Math.max(1,usage.total)} value={row.total}/></div>)}</article>
 <article className="card"><h3>GitHub API</h3><p>Repositórios privados: {connected?'conectado':'não conectado'}</p>{fresh&&rate?<><p>{format(rate.remaining)} de {format(rate.limit)} consultas restantes</p><progress aria-label="Uso do limite informado pelo GitHub" className={rate.remaining/rate.limit<.1?'critical':rate.remaining/rate.limit<.3?'warning':''} max={rate.limit} value={rate.limit-rate.remaining}/><small>Renova às {new Date(rate.reset).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</small></>:<small>Limite ainda não informado por uma consulta direta recente.</small>}</article>
 {resources.map(([name,scope,limit,url])=><button className="card" key={name} onClick={()=>void openUrl(url)}><b>{name}</b><p>{scope}</p><small>{limit}</small><p className="footnote">Consumo global: não disponibilizado nesta conexão.</p></button>)}
 </section>;
}
