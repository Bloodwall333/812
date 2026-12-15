import { Catalogue } from './Catalogue';
import { AnimatePresence, motion, Reorder, useDragControls } from 'motion/react';
import { Check } from '@phosphor-icons/react/Check';
import { CaretDown } from '@phosphor-icons/react/CaretDown';
import { CloudSlash } from '@phosphor-icons/react/CloudSlash';
import { DownloadSimple } from '@phosphor-icons/react/DownloadSimple';
import { DotsSixVertical } from '@phosphor-icons/react/DotsSixVertical';
import { Heart } from '@phosphor-icons/react/Heart';
import { HardDrive } from '@phosphor-icons/react/HardDrive';
import { ListBullets } from '@phosphor-icons/react/ListBullets';
import { ListPlus } from '@phosphor-icons/react/ListPlus';
import { SpinnerGap } from '@phosphor-icons/react/SpinnerGap';
import { DotsThree } from '@phosphor-icons/react/DotsThree';
import { Pause } from '@phosphor-icons/react/Pause';
import { Play } from '@phosphor-icons/react/Play';
import { Plus } from '@phosphor-icons/react/Plus';
import { Repeat } from '@phosphor-icons/react/Repeat';
import { RepeatOnce } from '@phosphor-icons/react/RepeatOnce';
import { Shuffle } from '@phosphor-icons/react/Shuffle';
import { SkipBack } from '@phosphor-icons/react/SkipBack';
import { SkipForward } from '@phosphor-icons/react/SkipForward';
import { DeviceMobile } from '@phosphor-icons/react/DeviceMobile';
import { Sparkle } from '@phosphor-icons/react/Sparkle';
import { Trash } from '@phosphor-icons/react/Trash';
import { UploadSimple } from '@phosphor-icons/react/UploadSimple';
import { X } from '@phosphor-icons/react/X';
import { memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { GlassSlider, GlassSwitch, Segmented, Sheet, spring, useToast } from '../glass/ui';
import {MusicOptions, LibraryList, QueueTools, PlaybackTools} from './MusicTools';
import {square, metric} from '../lib/monitor';
import { haptic, isNative } from '../lib/native';
import * as M from '../lib/music';
import type { Playlist, Track } from '../lib/music';
import { lineAt, lyricsFor, type Lyrics } from '../lib/lyrics';
import './music.css';
import { SearchField, DesignState } from '../components/DesignSystem';

/* ───────── shared bits ───────── */
const Art = memo(({ t, size, className = '' }: { t?: Track; size: number; className?: string }) => (
  t?.art ? <img className={'mu-art ' + className} src={t.art} alt="" width={size} height={size} loading="lazy" decoding="async" style={{ width: size, height: size }} />
    : <span className={'mu-art ph ' + className} style={{ width: size, height: size }}>{t?.local ? <DeviceMobile size={size / 2.8} /> : <ListBullets size={size / 2.6} />}</span>
));

/** one place that opens the track menu (Row ⋯, long press, Now Playing) */
const menu = { t: null as Track | null, subs: new Set<() => void>() };
const openMenu = (t: Track | null) => { menu.t = t; menu.subs.forEach((f) => f()); };
const useMenu = () => useSyncExternalStore((f) => { menu.subs.add(f); return () => { menu.subs.delete(f); }; }, () => menu.t);

function OfflineMark({ id }: { id: string }) {
  const off = M.useLib((s) => s.offline[id]?.kind);
  const p = M.useLib((s) => s.dl[id]);
  if (p !== undefined) return <span className="mu-dlp" style={{ '--p': `${Math.round(p * 100)}%` } as React.CSSProperties} aria-label={`Baixando ${Math.round(p * 100)}%`} />;
  if (off === 'download') return <DownloadSimple className="mu-off" size={13} aria-label="Baixada" />;
  if (off === 'local') return <DeviceMobile className="mu-off" size={13} aria-label="Do celular" />;
  return null;
}

const Row = memo(({ t, list, i }: { t: Track; list: Track[]; i: number }) => {
  const cur = M.usePlayer((s) => s.queue[s.index]?.id === t.id);
  const playing = M.usePlayer((s) => s.playing && s.queue[s.index]?.id === t.id);
  return (
    <div className={'mu-row' + (cur ? ' on' : '')}>
      <button className="mu-row-main" onClick={() => { haptic.light(); M.playList(list, i); }} onContextMenu={(e) => { e.preventDefault(); haptic.medium(); openMenu(t); }}>
        <Art t={t} size={48} />
        <span className="mu-row-t"><b translate="no">{t.title}</b><small translate="no"><OfflineMark id={t.id} />{t.artist}{t.genre ? ` · ${t.genre}` : ''}</small></span>
        {cur ? <span className={'mu-eq' + (playing ? ' go' : '')}><i /><i /><i /></span> : <span className="mu-dur">{t.duration ? M.fmt(t.duration) : ''}</span>}
      </button>
      <button className="mu-row-more" aria-label="Mais opções" onClick={() => { haptic.light(); openMenu(t); }}><DotsThree size={18} /></button>
    </div>
  );
});

function List({ tracks }: { tracks: Track[] }) {
  const [limit,more] = useState(60);
  return <div className="mu-list">{tracks.slice(0,limit).map((t, i) => <Row key={t.id} t={t} list={tracks} i={i} />)}{limit<tracks.length && <button className="pill" onClick={()=>more(limit+60)}>Mostrar mais</button>}</div>;
}

function Shelf({ title, sub, tracks, loading }: { title: string; sub?: string; tracks: Track[] | null; loading?: boolean }) {
  if (!loading && tracks && !tracks.length) return null;
  return (
    <section className="mu-shelf">
      <h2>{title}{sub && <small>{sub}</small>}</h2>
      <div className="mu-rail">
        {(tracks ?? Array.from({ length: 6 }, () => null)).slice(0, 20).map((t, i) => t ? (
          <motion.button key={t.id} className="mu-tile" whileTap={{ scale: 0.95 }} onClick={() => { haptic.light(); M.playList(tracks!, i); }} onContextMenu={(e) => { e.preventDefault(); openMenu(t); }}>
            <Art t={t} size={140} /><b translate="no">{t.title}</b><small translate="no">{t.artist}</small>
          </motion.button>
        ) : <span key={i} className="mu-tile sk"><span className="mu-art ph" style={{ width: 140, height: 140 }} /><b /><small /></span>)}
      </div>
    </section>
  );
}

function OfflineBanner() {
  const online = M.useLib((s) => s.online);
  return (
    <AnimatePresence>
      {!online && (
        <motion.p className="mu-banner" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
          <CloudSlash size={15} /> Sem internet — tocando só faixas baixadas e do celular
        </motion.p>
      )}
    </AnimatePresence>
  );
}

/* ───────── screen ───────── */
export function Music({ active }: { active: boolean }) {
  const prefs = M.preferences();
  const [options, showOptions] = useState(false);
  const [retry, refresh] = useState(0);
  const toast = useToast();
  const [mode, setMode] = useState<'explore' | 'lib'>(()=>prefs.libraryFirst?'lib':'explore');
  const [q, setQ] = useState('');
  const [res, setRes] = useState<Awaited<ReturnType<typeof M.search>> | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [mix, setMix] = useState<Track[] | null>(null);
  const [forYou, setForYou] = useState<Track[] | null>(null);
  const [genre, setGenre] = useState<string | null>(null);
  const [hot, setHot] = useState<Track[] | null>(null);
  const [artist, setArtist] = useState<{ name: string; tracks: Track[] | null } | null>(null);
  const [tick, setTick] = useState(0);
  const queries = useMemo(()=>M.recentQueries(),[tick,q]);
  const likeIds = M.useLib((s) => s.likes);
  const offline = M.useLib((s) => s.offline);
  const localHits=useMemo(()=>M.searchOffline(q),[q,offline]);
  const online = M.useLib((s) => s.online);
  const recent = useMemo(() => {
    const seen = new Set<string>(), result: Track[] = [];
    for (const {id} of M.history()) {
      if (seen.has(id)) continue;
      seen.add(id);
      const track = M.known(id);
      if (track) result.push(track);
      if (result.length === 20) break;
    }
    return result;
  }, [tick, offline]); // eslint-disable-line react-hooks/exhaustive-deps
  const liked = useMemo(() => likeIds.map(M.known).filter(Boolean) as Track[], [likeIds, offline]);
  const saved = useMemo(() => M.offlineTracks('download'), [offline]); // eslint-disable-line react-hooks/exhaustive-deps
  const mine = useMemo(() => M.offlineTracks('local'), [offline]); // eslint-disable-line react-hooks/exhaustive-deps
  const playingId = M.usePlayer((s) => s.queue[s.index]?.id);
  useEffect(() => { if (active) setTick((x) => x + 1); }, [active, playingId]);
  const loaded = useRef(false);
  const [mixFailed,setMixFailed] = useState(false);
  useEffect(() => {
    if (!active || loaded.current || mode !== 'explore' || !online || q.trim()) return;
    loaded.current = true;
    void M.initLibrary().then(() => {
      M.dailyMix().then((m) => setMix(m.tracks)).catch(() => { setMix([]); setMixFailed(true); });
      M.similar().then(setForYou).catch(() => setForYou([]));
    });
  }, [active,mode,online,q]);
  useEffect(()=>{if(active)void M.initLibrary()},[active]);
  useEffect(() => {
    if(!active || mode!=='explore' || !online || q.trim()) return;
    let stale = false;
    setHot(null);
    M.trending(genre ?? undefined).catch(()=>[]).then(rows=>{if(!stale)setHot(rows)});
    return ()=>{stale=true};
  }, [genre, online, active, mode, !!q.trim()]);
  useEffect(() => {
    const t = q.trim();
    let stale = false;
    setBusy(false); setRes(null); setErr('');
    if (!active || !online || prefs.localOnly || t.length<2) return;
    if (/^(https?:|spotify:)/i.test(t)) return;
    const h = setTimeout(async () => {
      setBusy(true);
      try { const result=await M.search(t); if(!stale)setRes(result); }
      catch { if(!stale){setRes({local:M.searchOffline(t), artists:[], tracks:[]}); setErr('Audius indisponível.')} }
      finally { if(!stale)setBusy(false); }
    }, 350);
    return () => {stale=true;clearTimeout(h)};
  }, [q,active,online,prefs.localOnly,retry]);
  const openArtist = async (id: string, name: string) => {
    const request = { name, tracks: null };
    setArtist(request);
    const tracks = await M.artistTracks(id).catch(()=>[]);
    setArtist(old=>old===request?{name,tracks}:old);
  };
  async function openSquare() {
    M.pause();
    metric('square',100);
    try { await square.open(); metric('square',200); }
    catch { metric('square',500); toast('Não foi possível abrir o Square. Sua biblioteca continua disponível.'); }
  }
  return (
    <div className={'vd screen mu'+(prefs.compact?' dense':'')}>
      <header className="vd-head"><h1>Música</h1><div className="music-actions">
        {isNative && <button onClick={openSquare}>Square</button>}
        <button aria-label="Preferências de música" onClick={()=>showOptions(true)}><DotsThree size={22}/></button>
      </div></header>
      <Sheet open={options} onClose={()=>showOptions(false)} title="Preferências de música">
        <MusicOptions refresh={()=>setTick(v=>v+1)}/>
      </Sheet>
      <OfflineBanner />
      <SearchField label="Pesquisar músicas" placeholder="Músicas, artistas, suas faixas…" value={q} onChange={setQ}/>
      {busy&&<DesignState kind="loading" compact/>}
      {localHits.length>0 && <section className="mu-sec"><h3><HardDrive size={14}/> No aparelho</h3><List tracks={localHits}/></section>}
      {q.trim() && (!online || prefs.localOnly) && !localHits.length && <p className="vd-empty">Nenhuma faixa no aparelho.</p>}
      {q.trim() && active && online && !prefs.localOnly && <Catalogue key={q.trim()} query={q.trim()} active={active} />}
      {err && <DesignState kind={online?'error':'offline'} description={err} action={()=>{setErr('');refresh(n=>n+1)}}/>}
      {q.trim() ? (
        res && (
          <>
            {res.artists.length > 0 && (
              <div className="mu-artists">{res.artists.map((a) => (
                <button key={a.id} onClick={() => openArtist(a.id, a.name)}>
                  {a.art ? <img src={a.art} alt="" loading="lazy" /> : <span className="mu-art ph" />}<b translate="no">{a.name}</b><small>{a.followers.toLocaleString('pt-BR')} seguidores</small>
                </button>))}</div>
            )}
            {res.tracks.length > 0 && <List tracks={res.tracks} />}
            {!res.tracks.length && !res.local.length && <p className="vd-empty">Sem resultados adicionais no Audius.</p>}
          </>
        )
      ) : (
        <>
          <div className="mu-mode"><Segmented label="Seção" value={mode} onChange={setMode} options={[{ id: 'explore', label: 'Explorar' }, { id: 'lib', label: 'Biblioteca' }]} /></div>
          {mode === 'explore' ? (
            <>
              {queries.length > 0 && <div className="vd-chips">{queries.slice(0, 8).map((x) => <span key={x} className="music-query"><button onClick={()=>setQ(x)}>{x}</button><button aria-label={`Esquecer ${x}`} onClick={()=>{M.forgetSearch(x);setTick(v=>v+1)}}><X size={14}/></button></span>)}</div>}
              {recent.length>0 && <Shelf title="Continue ouvindo" tracks={recent} />}
              {mine.length>0 && <Shelf title="No aparelho" tracks={mine.slice(0,20)} />}
              {online && <motion.button className="mu-mix" whileTap={{ scale: 0.98 }} disabled={!mix?.length && !mixFailed} onClick={() => {
                haptic.medium();
                if (mixFailed) {
                  setMixFailed(false); setMix(null);
                  void M.dailyMix().then(m=>setMix(m.tracks)).catch(()=>{setMix([]);setMixFailed(true)});
                } else if (mix) M.playList(mix, 0);
              }}
                initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
                <div className="mu-mix-art">{(mix ?? []).slice(0, 4).map((t) => t.art ? <img key={t.id} src={t.art} alt="" /> : <span key={t.id} />)}</div>
                <div className="mu-mix-t">
                  <span><Sparkle size={14} /> Mix do dia</span>
                  <b>{mix ? mix.length ? `${mix.length} faixas para você` : "Mix indisponível" : 'Montando seu mix…'}</b>
                  <small>{mixFailed?'Tentar novamente':'Seleção diária'}</small>
                </div>
                <span className="mu-mix-play">{mix ? <Play size={22} weight="fill" /> : <SpinnerGap className="spin" size={20} />}</span>
              </motion.button>}
              {online && <Shelf title="Para você" sub="combina com o que você ouve" tracks={forYou} loading={!forYou} />}
              {saved.length > 0 && <Shelf title="Baixadas" sub="tocam sem internet" tracks={saved} />}

              {liked.length > 0 && <Shelf title="Curtidas" tracks={liked} />}
              {online && <section className="mu-shelf">
                <h2>Em alta</h2>
                <div className="vd-chips">{[null, ...M.GENRES].map((g) => <button key={g ?? 'all'} className={'vd-chip' + (genre === g ? ' on' : '')} onClick={() => setGenre(g)}>{g ?? 'Tudo'}</button>)}</div>
                {hot ? <List tracks={hot.slice(0, 25)} /> : <p className="vd-empty"><SpinnerGap className="spin" size={20} /></p>}
              </section>}
              <p className="vd-hint">Catálogo do Audius: música independente, completa e liberada pelos próprios artistas. Letras: LRCLIB.</p>
            </>
          ) : (
            <Library liked={liked} saved={saved} mine={mine} recent={recent} />
          )}
        </>
      )}
      <Sheet open={!!artist} onClose={() => setArtist(null)} title={artist?.name} height="full" solid>
        {artist && (artist.tracks ? <List tracks={artist.tracks} /> : <p className="vd-empty"><SpinnerGap className="spin" size={20} /></p>)}
      </Sheet>
    </div>
  );
}

/* ───────── library ───────── */
function Library({ liked, saved, mine, recent }: { liked: Track[]; saved: Track[]; mine: Track[]; recent: Track[] }) {
  const toast = useToast();
  const playlists = M.useLib((s) => s.playlists);
  const offline = M.useLib((s) => s.offline);
  const [usage, setUsage] = useState<Awaited<ReturnType<typeof M.storageUsage>> | null>(null);
  const [importing, setImporting] = useState<{ done: number; total: number } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const [section, setSection] = useState<'pl' | 'liked' | 'saved' | 'mine' | 'hist'>('pl');
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => { void M.storageUsage().then(setUsage); }, [offline]);
  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const list = [...files];
    setImporting({ done: 0, total: list.length });
    const r = await M.importFiles(list, (done) => setImporting({ done, total: list.length }));
    setImporting(null);
    if (file.current) file.current.value = '';
    haptic.success();
    toast(r.added ? `${r.added} ${r.added === 1 ? 'faixa importada' : 'faixas importadas'}${r.failed ? ` · ${r.failed} ignoradas` : ''}` : 'Nenhum arquivo de áudio reconhecido');
    setSection('mine');
  };
  const pl = playlists.find((p) => p.id === open) ?? null;
  const lists: Record<typeof section, Track[]> = { pl: [], liked, saved, mine, hist: recent };
  return (
    <>
      <div className="mu-lib-top">
        <motion.button whileTap={{ scale: 0.97 }} className="mu-import" onClick={() => file.current?.click()} disabled={!!importing}>
          <span className="mu-import-ic">{importing ? <SpinnerGap className="spin" size={20} /> : <UploadSimple size={20} />}</span>
          <span><b>Importar do celular</b><small>{importing ? `Lendo ${importing.done}/${importing.total}…` : 'MP3, M4A, FLAC, OGG — capa e nome lidos do arquivo'}</small></span>
        </motion.button>
        <input ref={file} type="file" accept="audio/*,.mp3,.m4a,.flac,.ogg,.opus,.wav" multiple hidden onChange={(e) => void onFiles(e.target.files)} />
        {usage && <p className="mu-usage"><HardDrive size={13} /> {M.fmtBytes(usage.mine)} em músicas{usage.quota ? ` · ${M.fmtBytes(usage.quota - usage.used)} livres` : ''}</p>}
      </div>
      <div className="vd-chips mu-lib-tabs">
        {([['pl', `Playlists ${playlists.length || ''}`], ['liked', `Curtidas ${liked.length || ''}`], ['saved', `Baixadas ${saved.length || ''}`], ['mine', `Do celular ${mine.length || ''}`], ['hist', 'Histórico']] as const).map(([k, l]) => (
          <button key={k} className={'vd-chip' + (section === k ? ' on' : '')} onClick={() => setSection(k)}>{l.trim()}</button>
        ))}
      </div>
      {section === 'pl' ? (
        <div className="mu-pls">
          {naming ? (
            <form className="mu-pl-new" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { M.createPlaylist(name); haptic.success(); } setNaming(false); setName(''); }}>
              <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome da playlist" aria-label="Nome da playlist" maxLength={60} />
              <button type="submit" aria-label="Criar"><Check size={18} /></button>
            </form>
          ) : (
            <button className="mu-pl-row add" onClick={() => setNaming(true)}><span className="mu-pl-cover"><Plus size={22} /></span><b>Nova playlist</b></button>
          )}
          {playlists.map((p) => <PlaylistRow key={p.id} p={p} onOpen={() => setOpen(p.id)} />)}
          {!playlists.length && !naming && <p className="vd-empty">Crie uma playlist ou use “Adicionar à playlist” no menu ⋯ de qualquer faixa.</p>}
        </div>
      ) : lists[section].length ? (
        <LibraryList key={section} tracks={lists[section]} render={items=><>
          <div className="mu-play-all">
            <button onClick={()=>{M.setShuffle(false);M.playList(items)}}><Play size={16} weight="fill"/> Tocar</button>
            <button onClick={()=>{M.setShuffle(true);M.playList(items, Math.floor(Math.random()*items.length))}}><Shuffle size={16}/> Aleatório</button>
          </div>
          <List tracks={items}/>
        </>}/>
      ) : (
        <p className="vd-empty">{section === 'saved' ? 'Toque em ⋯ › Baixar em qualquer faixa para ouvir sem internet.' : section === 'mine' ? 'Importe músicas do celular para tocá-las aqui, nos mixes e nas buscas.' : section === 'liked' ? 'Curta faixas com o coração no player.' : 'Nada tocado ainda.'}</p>
      )}
      <Sheet open={!!pl} onClose={() => setOpen(null)} title={pl?.name} height="full" solid
        right={pl ? <button className="mu-icon-btn" aria-label="Apagar playlist" onClick={() => { M.deletePlaylist(pl.id); setOpen(null); toast('Playlist apagada'); }}><Trash size={18} /></button> : undefined}>
        {pl && <PlaylistBody p={pl} />}
      </Sheet>
    </>
  );
}

const PlaylistRow = memo(({ p, onOpen }: { p: Playlist; onOpen: () => void }) => {
  M.useLib((s) => s.offline); // covers of local tracks
  const ts = M.playlistTracks(p);
  return (
    <button className="mu-pl-row" onClick={onOpen}>
      <span className="mu-pl-cover">{ts.slice(0, 4).map((t) => (t.art ? <img key={t.id} src={t.art} alt="" loading="lazy" /> : <i key={t.id} />))}{!ts.length && <ListBullets size={22} />}</span>
      <span className="mu-row-t"><b>{p.name}</b><small>{ts.length} {ts.length === 1 ? 'faixa' : 'faixas'} · {M.fmt(ts.reduce((a, t) => a + t.duration, 0)).replace(/:\d+$/, ' min')}</small></span>
    </button>
  );
});

function PlaylistBody({ p }: { p: Playlist }) {
  const [ids, setIds] = useState(p.ids);
  useEffect(() => setIds(p.ids), [p.ids]);
  const tracks = useMemo(() => new Map(M.playlistTracks(p).map((t) => [t.id, t])), [p]);
  const list = ids.map((id) => tracks.get(id)).filter(Boolean) as Track[];
  if (!list.length) return <p className="vd-empty">Playlist vazia. Use ⋯ › Adicionar à playlist nas faixas.</p>;
  return (
    <>
      <div className="mu-play-all"><button onClick={() => M.playList(list)}><Play size={16} weight="fill" /> Tocar</button><button onClick={() => { M.setShuffle(true); M.playList(list, Math.floor(Math.random() * list.length)); }}><Shuffle size={16} /> Aleatório</button></div>
      <Reorder.Group axis="y" values={ids} onReorder={setIds} className="mu-reorder" as="div">
        {list.map((t) => (
          <DragRow key={t.id} id={t.id} t={t} onCommit={() => M.reorderPlaylist(p.id, ids)} onRemove={() => M.removeFromPlaylist(p.id, t.id)} onPlay={() => M.playList(list, list.indexOf(t))} />
        ))}
      </Reorder.Group>
    </>
  );
}

/** a row you can drag by its handle (playlists, "A seguir") */
const DragRow = memo(({ id, t, onCommit, onRemove, onPlay }: { id: string; t: Track; onCommit: () => void; onRemove: () => void; onPlay: () => void }) => {
  const controls = useDragControls();
  return (
    <Reorder.Item value={id} as="div" className="mu-drag" dragListener={false} dragControls={controls} onDragEnd={onCommit}
      whileDrag={{ scale: 1.03, boxShadow: '0 12px 30px rgba(0,0,0,.5)', zIndex: 3 }}>
      <button className="mu-row-main" onClick={onPlay}>
        <Art t={t} size={44} />
        <span className="mu-row-t"><b translate="no">{t.title}</b><small translate="no"><OfflineMark id={t.id} />{t.artist}</small></span>
      </button>
      <button className="mu-row-more" aria-label="Remover" onClick={() => { haptic.light(); onRemove(); }}><X size={17} /></button>
      <span className="mu-handle" aria-label="Arrastar para reordenar" onPointerDown={(e) => { e.preventDefault(); controls.start(e); haptic.select(); }}><DotsSixVertical size={18} /></span>
    </Reorder.Item>
  );
});

/* ───────── track menu ───────── */
function TrackMenu() {
  const t = useMenu();
  const toast = useToast();
  const playlists = M.useLib((s) => s.playlists);
  const off = M.useLib((s) => (t ? s.offline[t.id] : undefined));
  const dl = M.useLib((s) => (t ? s.dl[t.id] : undefined));
  const liked = M.useLib((s) => !!t && s.likes.includes(t.id));
  const [pick, setPick] = useState(false);
  const [name, setName] = useState('');
  useEffect(() => { setPick(false); setName(''); }, [t?.id]);
  const close = () => openMenu(null);
  const run = (f: () => void, msg?: string) => { haptic.light(); f(); if (msg) toast(msg); close(); };
  return (
    <Sheet open={!!t} onClose={close} solid>
      {t && (
        <div className="mu-menu">
          <div className="mu-menu-head"><Art t={t} size={52} /><span className="mu-row-t"><b translate="no">{t.title}</b><small translate="no">{t.artist}</small></span></div>
          {!pick ? (
            <>
              <button onClick={()=>{void navigator.clipboard.writeText(t.title+' — '+t.artist).then(()=>toast('Nome copiado')).catch(()=>toast('Não foi possível copiar'));close()}}>Copiar faixa e artista</button>
              <button onClick={() => run(() => M.playNext(t), 'Toca em seguida')}><ListPlus size={20} /> Tocar em seguida</button>
              <button onClick={() => run(() => M.addToQueue(t), 'Adicionada à fila')}><ListBullets size={20} /> Adicionar à fila</button>
              <button onClick={() => setPick(true)}><Plus size={20} /> Adicionar à playlist…</button>
              <button onClick={() => run(() => M.toggleLike(t))}><Heart size={20} weight={liked ? 'fill' : 'regular'} /> {liked ? 'Descurtir' : 'Curtir'}</button>
              {!t.local && !off && (
                <button disabled={dl !== undefined} onClick={() => { haptic.light(); close(); toast('Baixando “' + t.title + '”…'); M.download(t).then(() => toast('Baixada: ouve sem internet')).catch((e) => toast('Download falhou: ' + (e as Error).message)); }}>
                  <DownloadSimple size={20} /> {dl !== undefined ? `Baixando ${Math.round(dl * 100)}%` : 'Baixar para ouvir offline'}
                </button>
              )}
              {off && <button className="danger" onClick={() => run(() => void M.removeOffline(t.id), off.kind === 'local' ? 'Removida do app' : 'Download apagado')}><Trash size={20} /> {off.kind === 'local' ? 'Remover do app' : `Apagar download (${M.fmtBytes(off.size)})`}</button>}
            </>
          ) : (
            <>
              <form className="mu-pl-new" onSubmit={(e) => { e.preventDefault(); if (name.trim()) run(() => M.createPlaylist(name, t), `Criada “${name.trim()}”`); }}>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nova playlist…" aria-label="Nova playlist" maxLength={60} />
                <button type="submit" aria-label="Criar" disabled={!name.trim()}><Check size={18} /></button>
              </form>
              {playlists.map((p) => (
                <button key={p.id} onClick={() => run(() => M.addToPlaylist(p.id, t), p.ids.includes(t.id) ? 'Já estava em “' + p.name + '”' : 'Adicionada a “' + p.name + '”')}>
                  <ListBullets size={20} /> {p.name}{p.ids.includes(t.id) && <Check size={16} className="mu-menu-check" />}
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}

/* ───────── mini player ───────── */
const VOID_TABS = new Set(['kit', 'music', 'files', 'studio', 'osint']);
/**
 * Mini player above the dock, only inside the Void space (music keeps playing elsewhere, the lock
 * screen keeps its controls). Swipe it down to hide; it hides itself after 2 min paused; hold it for
 * "Parar e fechar". Tap opens Now Playing.
 */
export function MiniPlayer({ hidden, space, tab }: { hidden: boolean; space?: string; tab?: string }) {
  const t = M.usePlayer((s) => s.queue[s.index]);
  const playing = M.usePlayer((s) => s.playing);
  const loading = M.usePlayer((s) => s.loading);
  const [full, setFull] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [hold, setHold] = useState(false);
  const bar = useRef<HTMLElement>(null);
  const press = useRef<{ timer: ReturnType<typeof setTimeout> | null; fired: boolean }>({ timer: null, fired: false });
  const inVoid = tab ? VOID_TABS.has(tab) : space ? space === 'void' : true;
  // a new track or pressing play brings it back
  useEffect(() => { if (playing) setDismissed(false); }, [playing, t?.id]);
  useEffect(() => { if (playing || !t) return; const h = setTimeout(() => setDismissed(true), 120_000); return () => clearTimeout(h); }, [playing, t?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const show = !!t && !hidden && inVoid && !dismissed;
  useEffect(() => {
    if (!show || tab !== 'music') return;
    const frame = requestAnimationFrame(() => {
      const row = document.querySelector<HTMLElement>('#pane-music .mu-row.on');
      if (row && row.getBoundingClientRect().bottom > window.innerHeight - 160)
        row.scrollIntoView({block:'nearest'});
    });
    return () => cancelAnimationFrame(frame);
  }, [show,tab,t?.id]);
  useEffect(() => {
    if (!show) return;
    const paint = (x: number) => { const d = M.duration(); if (bar.current) bar.current.style.transform = `scaleX(${d ? Math.min(1, x / d) : 0})`; };
    paint(M.position());
    return M.onTime(paint);
  }, [show, t?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const cancelPress = () => { if (press.current.timer) clearTimeout(press.current.timer); press.current.timer = null; };
  return (
    <>
      <AnimatePresence>
        {show && (
          <motion.div key="mini" className="mu-mini" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={spring}
            drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0.05, bottom: 0.7 }} dragSnapToOrigin
            onDragStart={cancelPress}
            onDragEnd={(_, i) => { if (i.offset.y > 60 || i.velocity.y > 600) { haptic.light(); setDismissed(true); } }}
            onPointerDown={() => { press.current.fired = false; cancelPress(); press.current.timer = setTimeout(() => { press.current.fired = true; haptic.medium(); setHold(true); }, 520); }}
            onPointerUp={cancelPress} onPointerCancel={cancelPress}
            onTap={() => { if (!press.current.fired) setFull(true); }}>
            <Art t={t} size={38} />
            <span className="mu-row-t"><b translate="no">{t.title}</b><small translate="no">{t.artist}</small></span>
            <button aria-label={playing ? 'Pausar' : 'Tocar'} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); haptic.light(); M.toggle(); }}>{loading ? <SpinnerGap className="spin" size={20} /> : playing ? <Pause size={22} weight="fill" /> : <Play size={22} weight="fill" />}</button>
            <button aria-label="Próxima" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); haptic.light(); void M.next(); }}><SkipForward size={21} weight="fill" /></button>
            <i ref={bar} className="mu-mini-bar" />
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {hold && show && (
          <>
            <motion.div key="scrim" className="mu-hold-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setHold(false)} />
            <motion.div key="hold" className="mu-hold" initial={{ opacity: 0, y: 10, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: 0.96 }} transition={spring}>
              <button onClick={() => { setHold(false); setFull(true); }}><CaretDown size={18} style={{ transform: 'rotate(180deg)' }} /> Abrir player</button>
              <button onClick={() => { setHold(false); setDismissed(true); }}><CaretDown size={18} /> Ocultar (continua tocando)</button>
              <button className="danger" onClick={() => { haptic.medium(); setHold(false); M.stopAll(); }}><X size={18} /> Parar e fechar</button>
            </motion.div>
          </>
        )}
      </AnimatePresence>
      <NowPlaying open={full} onClose={() => setFull(false)} />
      <TrackMenu />
    </>
  );
}

/* ───────── Now Playing ───────── */
/** the cover's average colour, saturated a little; null when the image cannot be read (no CORS) */
function useAccent(src?: string) {
  const [c, setC] = useState<string | null>(null);
  useEffect(() => {
    setC(null);
    if (!src) return;
    let live = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      try {
        const n = 20, cv = document.createElement('canvas');
        cv.width = cv.height = n;
        const g = cv.getContext('2d', { willReadFrequently: true })!;
        g.drawImage(img, 0, 0, n, n);
        const d = g.getImageData(0, 0, n, n).data;
        let r = 0, gg = 0, b = 0, w = 0;
        for (let i = 0; i < d.length; i += 4) {
          const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
          const wt = 0.15 + (mx - mn) / 255 + (mx > 40 && mx < 235 ? 0.3 : 0); // colourful, mid-bright pixels count most
          r += d[i] * wt; gg += d[i + 1] * wt; b += d[i + 2] * wt; w += wt;
        }
        r /= w; gg /= w; b /= w;
        // to HSL, then into a range that reads on black with white text
        const R = r / 255, G = gg / 255, B = b / 255, mx = Math.max(R, G, B), mn = Math.min(R, G, B), l = (mx + mn) / 2;
        let h = 0, s = 0;
        if (mx !== mn) { const dd = mx - mn; s = l > 0.5 ? dd / (2 - mx - mn) : dd / (mx + mn); h = mx === R ? (G - B) / dd + (G < B ? 6 : 0) : mx === G ? (B - R) / dd + 2 : (R - G) / dd + 4; h *= 60; }
        if (live) setC(`hsl(${Math.round(h)} ${Math.round(Math.min(0.85, Math.max(s, s > 0.08 ? 0.45 : 0)) * 100)}% ${Math.round(Math.min(0.6, Math.max(0.42, l)) * 100)}%)`);
      } catch { /* tainted canvas: keep the default */ }
    };
    img.src = src;
    return () => { live = false; };
  }, [src]);
  return c;
}

type View = 'art' | 'lyrics' | 'queue' | 'match' | 'fx';
function NowPlaying({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = M.usePlayer((s) => s.queue[s.index]);
  const playing = M.usePlayer((s) => s.playing);
  const loading = M.usePlayer((s) => s.loading);
  const shuffle = M.usePlayer((s) => s.shuffle);
  const repeat = M.usePlayer((s) => s.repeat);
  const error = M.usePlayer((s) => s.error);
  const liked = M.useLib((s) => !!t && s.likes.includes(t.id));
  const [view, setView] = useState<View>('art');
  const [match, setMatch] = useState<Track[] | null>(null);
  const accent = useAccent(open ? t?.art : undefined);
  useEffect(() => { setMatch(null); }, [t?.id]);
  useEffect(() => {
    let live = true;
    if (open && view === 'match' && t && !match) {
      M.similar(t,25).catch(()=>[]).then(rows=>{if(live)setMatch(rows)});
    }
    return ()=>{live=false};
  }, [open, view, t, match]);
  if (!t) return null;
  const like = () => { M.toggleLike(t); haptic.medium(); };
  return (
    <Sheet open={open} onClose={onClose} height="full" solid>
      <div className={'mu-np' + (view === 'art' ? '' : ' compact')} style={accent ? ({ '--acc': accent } as React.CSSProperties) : undefined}>

        <i className="mu-np-tint" aria-hidden />
        <button className="mu-np-close" onClick={onClose} aria-label="Fechar"><CaretDown size={26} /></button>
        {view === 'art' ? (
          <div className={'mu-np-cover' + (playing ? ' go' : '')}>
            <AnimatePresence mode="popLayout" initial={false}>
              {t.artBig || t.art ? <motion.img key={t.id} src={t.artBig ?? t.art} alt="" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }} />
                : <motion.span key={t.id} className="mu-art vinyl" aria-hidden><i>{t.title.slice(0,1)}</i></motion.span>}
            </AnimatePresence>
          </div>
        ) : (
          <div className="mu-np-mini">
            <Art t={t} size={52} />
            <span className="mu-row-t"><b translate="no">{t.title}</b><small translate="no">{t.artist}</small></span>
            <motion.button whileTap={{ scale: 0.8 }} className={'mu-like' + (liked ? ' on' : '')} aria-label="Curtir" onClick={like}><Heart size={22} weight={liked ? 'fill' : 'regular'} /></motion.button>
            <button className="mu-like" aria-label="Mais opções" onClick={() => openMenu(t)}><DotsThree size={22} /></button>
          </div>
        )}
        {view !== 'art' && (
          <div className={M.preferences().largeLyrics?"mu-np-panel large-lyrics":"mu-np-panel"}>
            {view === 'lyrics' ? <LyricsView key={t.id} t={t} />
              : view === 'queue' ? <QueueView />
                : view === 'fx' ? <><PlaybackTools key={t.id} track={t}/><FxPanel /></>
                  : match ? <List tracks={match} /> : <p className="vd-empty"><SpinnerGap className="spin" size={20} /></p>}
          </div>
        )}
        {view === 'art' && (
          <div className="mu-np-meta">
            <div><b translate="no">{t.title}</b><small translate="no">{t.artist}</small></div>
            <button aria-label="Mais opções" onClick={() => openMenu(t)}><DotsThree size={24} /></button>
            <motion.button whileTap={{ scale: 0.8 }} className={liked ? 'on' : ''} aria-label="Curtir" onClick={like}><Heart size={24} weight={liked ? 'fill' : 'regular'} /></motion.button>
          </div>
        )}
        <Scrubber id={t.id} fallback={t.duration} />
        {error && <p className="vd-err">{error}</p>}
        <div className="mu-ctl">
          <button className={shuffle ? 'on' : ''} onClick={() => M.setShuffle(!shuffle)} aria-label="Aleatório"><Shuffle size={20} /></button>
          <motion.button whileTap={{ scale: 0.85 }} onClick={() => { haptic.light(); void M.prev(); }} aria-label="Anterior"><SkipBack size={32} weight="fill" /></motion.button>
          <motion.button whileTap={{ scale: 0.88 }} className="mu-big" onClick={() => { haptic.medium(); M.toggle(); }} aria-label={playing ? 'Pausar' : 'Tocar'}>
            {loading && !playing ? <SpinnerGap className="spin" size={34} /> : playing ? <Pause size={40} weight="fill" /> : <Play size={40} weight="fill" />}
          </motion.button>
          <motion.button whileTap={{ scale: 0.85 }} onClick={() => { haptic.light(); void M.next(); }} aria-label="Próxima"><SkipForward size={32} weight="fill" /></motion.button>
          <button className={repeat !== 'off' ? 'on' : ''} onClick={M.cycleRepeat} aria-label="Repetir">{repeat === 'one' ? <RepeatOnce size={20} /> : <Repeat size={20} />}</button>
        </div>
        <div className="mu-np-tabs" role="tablist">
          {([['art', 'Capa'], ['lyrics', 'Letra'], ['queue', 'A seguir'], ['match', 'Combina'], ['fx', 'Ajustes']] as const).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={view === k} className={view === k ? 'on' : ''} onClick={() => { haptic.select(); setView(k); }}>{l}</button>
          ))}
        </div>
      </div>
    </Sheet>
  );
}

/** Keep the playhead in sync with the audio clock without a perpetual frame loop. */
function Scrubber({ id, fallback }: { id: string; fallback: number }) {
  const input = useRef<HTMLInputElement>(null);
  const a = useRef<HTMLSpanElement>(null);
  const b = useRef<HTMLSpanElement>(null);
  const dragging = useRef(false);
  const paint = useCallback((t: number) => {
    const d = M.duration() || fallback || 1;
    const el = input.current;
    if (!el) return;
    if (Number(el.max) !== d) el.max = String(d);
    el.value = String(t);
    el.style.setProperty('--p', `${(Math.min(t, d) / d) * 100}%`);
    const s1 = M.fmt(t), s2 = '-' + M.fmt(Math.max(0, d - t));
    if (a.current && a.current.textContent !== s1) a.current.textContent = s1;
    if (b.current && b.current.textContent !== s2) b.current.textContent = s2;
  }, [fallback]);
  useEffect(() => {
    dragging.current = false;
    paint(M.position());
    return M.onTime(time=>{if(!dragging.current)paint(time)});
  }, [paint, id]);
  const commit = () => { if (!dragging.current || !input.current) return; dragging.current = false; M.seek(Number(input.current.value)); };
  return (
    <>
      <input ref={input} className="mu-scrub" type="range" min={0} max={fallback || 1} step={0.25} defaultValue={0} aria-label="Posição"
        onPointerDown={() => { dragging.current = true; }} onInput={(e) => { dragging.current = true; paint(Number(e.currentTarget.value)); }}
        onPointerUp={commit} onPointerCancel={commit} onKeyUp={commit} onBlur={commit} />
      <div className="mu-times"><span ref={a}>0:00</span><span ref={b} /></div>
    </>
  );
}

/* ───────── lyrics: karaoke view ───────── */
function LyricsView({ t }: { t: Track }) {
  const [ly, setLy] = useState<Lyrics | null | undefined>(undefined);
  const [retry, setRetry] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const manual = useRef<{ until: number; y: number; start?: { py: number; y: number; moved: boolean } }>({ until: 0, y: 0 });
  useEffect(() => {
    let live = true;
    setLy(undefined);
    lyricsFor(t, retry > 0).then((v) => { if (live) setLy(v); }).catch(() => { if (live) setLy(null); });
    return () => { live = false; };
  }, [t.id, retry]); // eslint-disable-line react-hooks/exhaustive-deps

  const synced = !!ly?.synced;
  useEffect(() => {
    if (!synced || !ly) return;
    const lines = ly.lines;
    let last = -2, lastY = NaN;
    const place = (i: number, instant = false) => {
      const bx = box.current, inn = inner.current;
      if (!bx || !inn) return;
      const el = inn.children[Math.max(0, i)] as HTMLElement | undefined;
      const y = el ? -(el.offsetTop - bx.clientHeight * 0.3) : 0;
      if (y === lastY) return;
      lastY = y; manual.current.y = y;
      inn.style.transition = instant ? 'none' : '';
      inn.style.transform = `translate3d(0, ${y}px, 0)`;
    };
    const loop = () => {
      // a little ahead: a line lights as it starts, not after
      const i = lineAt(lines, M.position() + 0.25);
      const inn = inner.current;
      if (inn && i !== last) {
        const kids = inn.children;
        for (let k = 0; k < kids.length; k++) kids[k].className = 'ly-l' + (k === i ? ' on' : k < i ? ' past' : '') + (lines[k].text ? '' : ' gap');
        const jump = last === -2 || Math.abs(i - last) > 3;
        last = i;
        if (performance.now() > manual.current.until) place(i, jump);
      } else if (performance.now() > manual.current.until && manual.current.until) { manual.current.until = 0; place(i); }
    };
    loop();
    const unsubscribe = M.onTime(loop);
    const onResize = () => { lastY = NaN; place(last); };
    window.addEventListener('resize', onResize);
    return () => { unsubscribe(); window.removeEventListener('resize', onResize); };
  }, [ly, synced]);

  // drag to look around; the view returns to the sung line 3 s after you let go; a tap on a line seeks
  const onDown = (e: React.PointerEvent) => { manual.current.start = { py: e.clientY, y: manual.current.y, moved: false }; };
  const onMove = (e: React.PointerEvent) => {
    const s = manual.current.start;
    if (!s || !inner.current) return;
    const dy = e.clientY - s.py;
    if (!s.moved && Math.abs(dy) < 8) return;
    s.moved = true;
    manual.current.until = performance.now() + 3000;
    const max = 0, min = -(inner.current.scrollHeight - 80);
    manual.current.y = Math.min(max + 120, Math.max(min, s.y + dy));
    inner.current.style.transition = 'none';
    inner.current.style.transform = `translate3d(0, ${manual.current.y}px, 0)`;
  };
  const onUp = (e: React.PointerEvent) => {
    const s = manual.current.start;
    manual.current.start = undefined;
    if (inner.current) inner.current.style.transition = '';
    if (s?.moved) { manual.current.until = performance.now() + 3000; return; }
    const el = (e.target as HTMLElement).closest('.ly-l') as HTMLElement | null;
    if (el && ly?.synced) { const i = Number(el.dataset.i); haptic.light(); M.seek(ly.lines[i].t); manual.current.until = 0; if (!M.playerState().playing) void M.resume(); }
  };

  if (ly === undefined) return <div className="ly-empty"><SpinnerGap className="spin" size={22} /><span>Procurando a letra…</span></div>;
  if (!ly || (!ly.lines.length && !ly.instrumental)) return <div className="ly-empty"><span>Sem letra para esta faixa no LRCLIB.</span><button className="vd-chip" onClick={() => setRetry((x) => x + 1)}>Tentar de novo</button></div>;
  if (ly.instrumental) return <div className="ly-empty"><span className="ly-inst">♪ Instrumental</span></div>;
  if (!ly.synced) return <div className="ly-plain"><p className="ly-note">Letra sem sincronia</p>{ly.lines.map((l, i) => <p key={i}>{l.text || ' '}</p>)}<p className="ly-src">Letra: LRCLIB</p></div>;
  return (
    <div className="ly" ref={box} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { manual.current.start = undefined; }}>
      <div className="ly-in" ref={inner}>
        {ly.lines.map((l, i) => <p key={i} data-i={i} className={'ly-l' + (l.text ? '' : ' gap')}>{l.text || '• • •'}</p>)}
      </div>
      <p className="ly-src">Letra: LRCLIB</p>
    </div>
  );
}

/* ───────── up next ───────── */
function QueueView() {
  const queue = M.usePlayer((s) => s.queue);
  const index = M.usePlayer((s) => s.index);
  const upcoming = useMemo(() => queue.slice(index + 1, index + 61), [queue, index]);
  const [ids, setIds] = useState(() => upcoming.map((t) => t.id));
  useEffect(() => setIds(upcoming.map((t) => t.id)), [upcoming]);
  const map = useMemo(() => new Map(upcoming.map((t) => [t.id, t])), [upcoming]);
  if (!upcoming.length) return <><QueueTools/><p className="vd-empty">Nada na fila.</p></>;
  return (
    <>
      <QueueTools/>
      <p className="mu-q-head">A seguir · arraste para reordenar</p>
      <Reorder.Group axis="y" values={ids} onReorder={setIds} className="mu-reorder" as="div">
        {ids.map((id) => { const t = map.get(id); return t ? <DragRow key={id} id={id} t={t} onCommit={() => M.reorderUpcoming(ids)} onRemove={() => M.removeFromQueue(id)} onPlay={() => M.playList(queue, queue.indexOf(t))} /> : null; })}
      </Reorder.Group>
    </>
  );
}

/* ───────── effects ───────── */
function FxPanel() {
  const fx = M.useLib((s) => s.fx);
  const note = M.useLib((s) => s.fxNote);
  return (
    <div className="fx">
      <div className="fx-row">
        <span><b>Efeitos de áudio</b><small>Equalizador, graves, ambiente e volume por Web Audio</small></span>
        <GlassSwitch label="Efeitos" checked={fx.on} onCheckedChange={(v) => M.setFx({ on: v })} />
      </div>
      {note && <p className="fx-note">{note}</p>}
      <div className={'fx-block' + (fx.on ? '' : ' off')}>
        <h4>Equalizador</h4>
        <div className="vd-chips">{M.EQ_PRESETS.map((p) => <button key={p.id} className={'vd-chip' + (fx.on && fx.preset === p.id ? ' on' : '')} onClick={() => { haptic.select(); M.setPreset(p.id); }}>{p.name}</button>)}</div>
        <div className="fx-eq">
          {M.EQ_FREQS.map((f, i) => (
            <label key={f}>
              <span className="fx-db">{fx.eq[i] > 0 ? '+' : ''}{Math.round(fx.eq[i])}</span>
              <input type="range" min={-12} max={12} step={0.5} value={fx.eq[i]} aria-label={`${f} Hz`} onChange={(e) => M.setBand(i, Number(e.target.value))} />
              <small>{f >= 1000 ? f / 1000 + 'k' : f}</small>
            </label>
          ))}
        </div>
        <h4>Graves <small>{fx.bass ? `+${fx.bass} dB` : 'desligado'}</small></h4>
        <GlassSlider label="Reforço de graves" value={fx.bass} min={0} max={12} step={1} accent="var(--acc, #ff375f)" onValueChange={(v) => M.setFx({ bass: v, on: true })} />
        <h4>Ambiente <small>{fx.room ? `${Math.round(fx.room * 100)}%` : 'seco'}</small></h4>
        <GlassSlider label="Ambiente (reverb)" value={Math.round(fx.room * 100)} min={0} max={100} step={5} accent="var(--acc, #ff375f)" onValueChange={(v) => M.setFx({ room: v / 100, on: true })} />
        <div className="fx-row">
          <span><b>Normalizar volume</b><small>Faixas altas e baixas soam parecidas</small></span>
          <GlassSwitch label="Normalizar volume" checked={fx.norm} onCheckedChange={(v) => M.setFx({ norm: v, on: true })} />
        </div>
      </div>
      <div className="fx-block">
        <h4>Velocidade <small>{fx.speed.toFixed(2)}×</small></h4>
        <div className="vd-chips">{M.SPEED_PRESETS.map((p) => (
          <button key={p.id} className={'vd-chip' + (Math.abs(fx.speed - p.speed) < 0.01 && fx.keepPitch === p.keepPitch ? ' on' : '')}
            onClick={() => { haptic.select(); M.setFx({ speed: p.speed, keepPitch: p.keepPitch, room: p.room, ...(p.room ? { on: true } : {}) }); }}>{p.name}</button>
        ))}</div>
        <GlassSlider label="Velocidade" value={fx.speed} min={0.5} max={1.5} step={0.05} accent="var(--acc, #ff375f)" onValueChange={(v) => M.setFx({ speed: Math.round(v * 100) / 100 })} />
        <div className="fx-row">
          <span><b>Manter o tom</b><small>Desligado, o tom acompanha a velocidade (efeito “slowed”)</small></span>
          <GlassSwitch label="Manter o tom" checked={fx.keepPitch} onCheckedChange={(v) => M.setFx({ keepPitch: v })} />
        </div>
      </div>
      <div className="fx-block">
        <h4>Crossfade <small>{fx.xfade ? `${fx.xfade} s` : 'desligado'}</small></h4>
        <div className="vd-chips">{[0, 3, 6, 9, 12].map((s) => <button key={s} className={'vd-chip' + (fx.xfade === s ? ' on' : '')} onClick={() => { haptic.select(); M.setFx({ xfade: s }); }}>{s ? `${s} s` : 'Sem'}</button>)}</div>
        <GlassSlider label="Crossfade" value={fx.xfade} min={0} max={12} step={1} accent="var(--acc, #ff375f)" onValueChange={(v) => M.setFx({ xfade: v })} />
        <p className="fx-help">Uma faixa se dissolve na próxima. Velocidade e crossfade funcionam mesmo com os efeitos desligados.</p>
      </div>
    </div>
  );
}
