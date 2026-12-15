import {useState, useMemo} from 'react';
import {GlassSwitch, useToast} from '../glass/ui';
import * as M from '../lib/music';
import type {Track} from '../lib/music';

const labels = {
  libraryFirst:'Abrir na biblioteca', localOnly:'Pesquisar só no aparelho',
  privateSearch:'Não salvar pesquisas', compact:'Lista compacta',
  largeLyrics:'Letras ampliadas', autoplay:'Completar a fila com sugestões'
};
export function MusicOptions({refresh}:{refresh:()=>void}) {
  const prefs = M.preferences();
  const toast = useToast();
  return <div className="group">
    {(Object.keys(labels) as (keyof typeof labels)[]).map(key=>
      <div className="row" key={key}><span className="grow">{labels[key]}</span>
        <GlassSwitch label={labels[key]} checked={prefs[key]} onCheckedChange={v=>{M.changePreference(key,v);refresh()}}/>
      </div>)}
    <button className="row" onClick={()=>{M.forgetSearch();refresh();toast('Pesquisas apagadas')}}>Limpar pesquisas</button>
    <button className="row" onClick={()=>{M.clearHistory();refresh();toast('Histórico apagado')}}>Limpar histórico de reprodução</button>
  </div>;
}

export function QueueTools() {
  const queue = M.usePlayer(s=>s.queue);
  const index = M.usePlayer(s=>s.index);
  const [name,setName] = useState('');
  const [query,setQuery] = useState('');
  const [saving,show] = useState(false);
  const toast = useToast();
  const tail = queue.slice(index+1);
  return <>
    <div className="music-actions">
      <button onClick={()=>show(!saving)}>Salvar fila</button>
      {tail.length>1 && <button onClick={M.mixUpcoming}>Misturar próximas</button>}
      {!!tail.length && <button onClick={M.clearUpcoming}>Limpar próximas</button>}
    </div>
    {saving && <form className="music-actions" onSubmit={e=>{
      e.preventDefault();
      if (!name.trim()) return;
      M.saveQueue(name);setName('');show(false);toast('Playlist salva');
    }}><input className="field" placeholder="Nome da playlist" value={name} maxLength={60} onChange={e=>setName(e.target.value)}/><button>Salvar</button></form>}
    {!!tail.length && <p className="mu-q-head">{tail.length} a seguir · {M.fmt(tail.reduce((n,t)=>n+t.duration,0))}</p>}
    {!!tail.length && <input className="field" placeholder="Buscar na fila" value={query} onChange={e=>setQuery(e.target.value)}/>}
    {query.trim() && tail.filter(t=>matches(t,query)).slice(0,15).map(t=>
      <button key={t.id} className="mu-row-main" onClick={()=>{M.playList(queue,queue.indexOf(t));setQuery('')}}>{t.title} · {t.artist}</button>)}
  </>;
}

const matches = (t:Track,q:string) => (t.title+' '+t.artist).toLowerCase().includes(q.trim().toLowerCase());
export function LibraryList({tracks,render}:{tracks:Track[];render:(items:Track[])=>React.ReactNode}) {
  const [query,search] = useState('');
  const [order,sort] = useState('');
  const [length,filter] = useState('');
  const items = useMemo(()=>{
    const result=tracks.filter(t=>matches(t,query) && (!length || (length==='short' ? t.duration<180 : t.duration>=180)));
    if(order==='duration') result.sort((a,b)=>a.duration-b.duration);
    if(order==='artist'||order==='title') result.sort((a,b)=>a[order].localeCompare(b[order],'pt-BR'));
    return result;
  },[tracks,query,order,length]);
  return <>
    <input className="field" placeholder="Filtrar esta coleção" value={query} onChange={e=>search(e.target.value)}/>
    <div className="music-actions">
      <select aria-label="Ordenar" value={order} onChange={e=>sort(e.target.value)}>
        <option value="">Ordem original</option><option value="title">Título</option><option value="artist">Artista</option><option value="duration">Duração</option>
      </select>
      <select aria-label="Duração" value={length} onChange={e=>filter(e.target.value)}>
        <option value="">Todas</option><option value="short">Até 2:59</option><option value="long">3 min ou mais</option>
      </select>
    </div>
    {items.length ? render(items) : <p className="vd-empty">Nenhuma faixa com esses filtros.</p>}
  </>;
}

export function PlaybackTools({track}:{track:Track}) {
  const sleep = M.usePlayer(s=>s.sleep);
  const [mark,setMark] = useState(()=>M.bookmark(track.id));
  return <div className="music-actions">
    <select aria-label="Temporizador" value={sleep} onChange={e=>M.setSleep(Number(e.target.value))}>
      <option value="0">Temporizador</option><option value="-1">Fim da faixa</option>
      {[10,15,30,45,60].map(n=><option key={n} value={n}>{n} min</option>)}
    </select>
    <button onClick={()=>M.seek(M.position()-15)}>−15 s</button>
    <button onClick={()=>M.seek(M.position()+15)}>+15 s</button>
    <button onClick={()=>setMark(M.bookmark(track.id,M.position()))}>Marcar posição</button>
    {mark!==null && <button onClick={()=>M.seek(mark)}>Voltar a {M.fmt(mark)}</button>}
  </div>;
}
