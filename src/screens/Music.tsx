import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, Heart, ListMusic, Loader2, Pause, Play, Repeat, Repeat1, Search, Shuffle, SkipBack, SkipForward, Sparkles, X } from 'lucide-react';
import { memo, useEffect, useMemo, useState } from 'react';
import { Sheet, spring } from '../glass/ui';
import { haptic } from '../lib/native';
import * as M from '../lib/music';
import type { Track } from '../lib/music';

const Art = memo(({ t, size }: { t?: Track; size: number }) => (
  t?.art ? <img className="mu-art" src={t.art} alt="" width={size} height={size} loading="lazy" decoding="async" style={{ width: size, height: size }} />
    : <span className="mu-art ph" style={{ width: size, height: size }}><ListMusic size={size / 2.6} /></span>
));

const Row = memo(({ t, list, i, onMore }: { t: Track; list: Track[]; i: number; onMore?: (t: Track) => void }) => {
  const cur = M.usePlayer((s) => s.queue[s.index]?.id === t.id);
  const playing = M.usePlayer((s) => s.playing);
  return (
    <button className={'mu-row' + (cur ? ' on' : '')} onClick={() => { haptic.light(); M.playList(list, i); }} onContextMenu={(e) => { e.preventDefault(); onMore?.(t); }}>
      <Art t={t} size={48} />
      <span className="mu-row-t"><b translate="no">{t.title}</b><small translate="no">{t.artist}{t.genre ? ` · ${t.genre}` : ''}</small></span>
      {cur ? <span className={'mu-eq' + (playing ? ' go' : '')}><i /><i /><i /></span> : <span className="mu-dur">{M.fmt(t.duration)}</span>}
    </button>
  );
});

function Shelf({ title, sub, tracks, loading }: { title: string; sub?: string; tracks: Track[] | null; loading?: boolean }) {
  if (!loading && tracks && !tracks.length) return null;
  return (
    <section className="mu-shelf">
      <h2>{title}{sub && <small>{sub}</small>}</h2>
      <div className="mu-rail">
        {(tracks ?? Array.from({ length: 6 }, () => null)).slice(0, 20).map((t, i) => t ? (
          <motion.button key={t.id} className="mu-tile" whileTap={{ scale: 0.95 }} onClick={() => { haptic.light(); M.playList(tracks!, i); }}>
            <Art t={t} size={140} /><b translate="no">{t.title}</b><small translate="no">{t.artist}</small>
          </motion.button>
        ) : <span key={i} className="mu-tile sk"><span className="mu-art ph" style={{ width: 140, height: 140 }} /><b /><small /></span>)}
      </div>
    </section>
  );
}

export function Music({ active }: { active: boolean }) {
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
  const recent = useMemo(() => { const seen = new Set<string>(); return M.history().filter((p) => !seen.has(p.id) && seen.add(p.id)).map((p) => M.known(p.id)).filter(Boolean).slice(0, 20) as Track[]; }, [tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const liked = useMemo(() => M.likes().map(M.known).filter(Boolean) as Track[], [tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const playingId = M.usePlayer((s) => s.queue[s.index]?.id);
  useEffect(() => { if (active) setTick((x) => x + 1); }, [active, playingId]);
  const loaded = useState(false);
  useEffect(() => {
    if (!active || loaded[0]) return;
    loaded[1](true);
    M.dailyMix().then((m) => setMix(m.tracks)).catch((e) => { setMix([]); setErr((e as Error).message); });
    M.similar().then(setForYou).catch(() => setForYou([]));
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setHot(null); M.trending(genre ?? undefined).then(setHot).catch(() => setHot([])); }, [genre]);
  useEffect(() => {
    const t = q.trim();
    if (!t) { setRes(null); return; }
    const h = setTimeout(async () => { setBusy(true); try { setRes(await M.search(t)); setErr(''); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } }, 350);
    return () => clearTimeout(h);
  }, [q]);
  const openArtist = async (id: string, name: string) => { setArtist({ name, tracks: null }); setArtist({ name, tracks: await M.artistTracks(id).catch(() => []) }); };

  return (
    <div className="vd screen mu">
      <header className="vd-head"><div><h1>Música</h1><p>Faixas completas, capas reais, tocando com a tela desligada</p></div></header>
      <label className="vd-search"><Search size={17} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Músicas, artistas, gêneros…" enterKeyHint="search" aria-label="Pesquisar músicas" />
        {busy ? <Loader2 className="spin" size={16} /> : q && <button onClick={() => setQ('')} aria-label="Limpar"><X size={15} /></button>}</label>
      {!q && M.recentQueries().length > 0 && <div className="vd-chips">{M.recentQueries().slice(0, 8).map((x) => <button key={x} className="vd-chip" onClick={() => setQ(x)}>{x}</button>)}</div>}
      {err && <p className="vd-err">{err}</p>}
      {q ? (
        res && (
          <>
            {res.artists.length > 0 && (
              <div className="mu-artists">{res.artists.map((a) => (
                <button key={a.id} onClick={() => openArtist(a.id, a.name)}>
                  {a.art ? <img src={a.art} alt="" loading="lazy" /> : <span className="mu-art ph" />}<b translate="no">{a.name}</b><small>{a.followers.toLocaleString('pt-BR')} seguidores</small>
                </button>))}</div>
            )}
            <div className="mu-list">{res.tracks.map((t, i) => <Row key={t.id} t={t} list={res.tracks} i={i} />)}</div>
            {!res.tracks.length && <p className="vd-empty">Nada encontrado para “{q}”.</p>}
          </>
        )
      ) : (
        <>
          <motion.button className="mu-mix" whileTap={{ scale: 0.98 }} disabled={!mix?.length} onClick={() => { haptic.medium(); if (mix) M.playList(mix, 0); }}
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
            <div className="mu-mix-art">{(mix ?? []).slice(0, 4).map((t) => <img key={t.id} src={t.art} alt="" />)}</div>
            <div className="mu-mix-t">
              <span><Sparkles size={14} /> Mix do dia</span>
              <b>{mix ? `${mix.length} faixas no seu gosto` : 'Montando seu mix…'}</b>
              <small>Muda todo dia · aprende com o que você ouve, pula e curte</small>
            </div>
            <span className="mu-mix-play">{mix ? <Play size={22} fill="currentColor" /> : <Loader2 className="spin" size={20} />}</span>
          </motion.button>
          <Shelf title="Para você" sub="combina com o que você ouve" tracks={forYou} loading={!forYou} />
          {recent.length > 0 && <Shelf title="Tocadas recentemente" tracks={recent} />}
          {liked.length > 0 && <Shelf title="Curtidas" tracks={liked} />}
          <section className="mu-shelf">
            <h2>Em alta</h2>
            <div className="vd-chips">{[null, ...M.GENRES].map((g) => <button key={g ?? 'all'} className={'vd-chip' + (genre === g ? ' on' : '')} onClick={() => setGenre(g)}>{g ?? 'Tudo'}</button>)}</div>
            <div className="mu-list">{hot ? hot.slice(0, 25).map((t, i) => <Row key={t.id} t={t} list={hot} i={i} />) : <p className="vd-empty"><Loader2 className="spin" size={20} /></p>}</div>
          </section>
          <p className="vd-hint">Catálogo do Audius: música independente, completa e liberada pelos próprios artistas.</p>
        </>
      )}
      <Sheet open={!!artist} onClose={() => setArtist(null)} title={artist?.name} height="full" solid>
        {artist && (artist.tracks ? <div className="mu-list">{artist.tracks.map((t, i) => <Row key={t.id} t={t} list={artist.tracks!} i={i} />)}</div> : <p className="vd-empty"><Loader2 className="spin" size={20} /></p>)}
      </Sheet>
    </div>
  );
}

/** mini player above the dock on every screen; tap opens Now Playing */
export function MiniPlayer({ hidden }: { hidden: boolean }) {
  const t = M.usePlayer((s) => s.queue[s.index]);
  const playing = M.usePlayer((s) => s.playing);
  const loading = M.usePlayer((s) => s.loading);
  const pct = M.usePlayer((s) => (s.dur ? s.time / s.dur : 0));
  const [full, setFull] = useState(false);
  return (
    <>
      <AnimatePresence>
        {t && !hidden && (
          <motion.div className="mu-mini" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }} transition={spring} onClick={() => setFull(true)}>
            <Art t={t} size={38} />
            <span className="mu-row-t"><b translate="no">{t.title}</b><small translate="no">{t.artist}</small></span>
            <button aria-label={playing ? 'Pausar' : 'Tocar'} onClick={(e) => { e.stopPropagation(); haptic.light(); M.toggle(); }}>{loading ? <Loader2 className="spin" size={20} /> : playing ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" />}</button>
            <button aria-label="Próxima" onClick={(e) => { e.stopPropagation(); haptic.light(); void M.next(); }}><SkipForward size={21} fill="currentColor" /></button>
            <i className="mu-mini-bar" style={{ transform: `scaleX(${pct})` }} />
          </motion.div>
        )}
      </AnimatePresence>
      <NowPlaying open={full} onClose={() => setFull(false)} />
    </>
  );
}

function NowPlaying({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = M.usePlayer((s) => s.queue[s.index]);
  const st = M.usePlayer((s) => s);
  const [liked, setLiked] = useState(false);
  const [view, setView] = useState<'art' | 'queue' | 'match'>('art');
  const [match, setMatch] = useState<Track[] | null>(null);
  const [scrub, setScrub] = useState<number | null>(null);
  useEffect(() => { setLiked(!!t && M.likes().includes(t.id)); setMatch(null); }, [t?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (view === 'match' && t && !match) M.similar(t, 25).then(setMatch).catch(() => setMatch([])); }, [view, t, match]);
  if (!t) return null;
  const time = scrub ?? st.time;
  return (
    <Sheet open={open} onClose={onClose} height="full" solid>
      <div className="mu-np">
        {t.artBig && <img className="mu-np-bg" src={t.artBig} alt="" aria-hidden />}
        <button className="mu-np-close" onClick={onClose} aria-label="Fechar"><ChevronDown size={26} /></button>
        <AnimatePresence mode="wait">
          {view === 'art' ? (
            <motion.img key={t.id} className="mu-np-art" src={t.artBig ?? t.art} alt="" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: st.playing ? 1 : 0.86 }} exit={{ opacity: 0, scale: 0.9 }} transition={spring} />
          ) : (
            <motion.div key={view} className="mu-np-list" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              {view === 'queue' ? st.queue.slice(st.index, st.index + 40).map((x, i) => <Row key={x.id + i} t={x} list={st.queue} i={st.index + i} />)
                : match ? match.map((x, i) => <Row key={x.id} t={x} list={match} i={i} />) : <p className="vd-empty"><Loader2 className="spin" size={20} /></p>}
            </motion.div>
          )}
        </AnimatePresence>
        <div className="mu-np-meta">
          <div><b translate="no">{t.title}</b><small translate="no">{t.artist}</small></div>
          <motion.button whileTap={{ scale: 0.8 }} className={liked ? 'on' : ''} aria-label="Curtir" onClick={() => { M.toggleLike(t); setLiked(!liked); haptic.medium(); }}><Heart size={24} fill={liked ? 'currentColor' : 'none'} /></motion.button>
        </div>
        <input className="mu-scrub" type="range" min={0} max={st.dur || t.duration || 1} step={0.5} value={time} aria-label="Posição"
          style={{ '--p': `${(time / (st.dur || t.duration || 1)) * 100}%` } as React.CSSProperties}
          onChange={(e) => setScrub(Number(e.target.value))} onPointerUp={() => { if (scrub !== null) { M.seek(scrub); setScrub(null); } }} onKeyUp={() => { if (scrub !== null) { M.seek(scrub); setScrub(null); } }} />
        <div className="mu-times"><span>{M.fmt(time)}</span><span>-{M.fmt(Math.max(0, (st.dur || t.duration) - time))}</span></div>
        {st.error && <p className="vd-err">{st.error}</p>}
        <div className="mu-ctl">
          <button className={st.shuffle ? 'on' : ''} onClick={() => M.setShuffle(!st.shuffle)} aria-label="Aleatório"><Shuffle size={20} /></button>
          <motion.button whileTap={{ scale: 0.85 }} onClick={() => { haptic.light(); void M.prev(); }} aria-label="Anterior"><SkipBack size={32} fill="currentColor" /></motion.button>
          <motion.button whileTap={{ scale: 0.88 }} className="mu-big" onClick={() => { haptic.medium(); M.toggle(); }} aria-label={st.playing ? 'Pausar' : 'Tocar'}>
            {st.loading ? <Loader2 className="spin" size={34} /> : st.playing ? <Pause size={40} fill="currentColor" /> : <Play size={40} fill="currentColor" />}
          </motion.button>
          <motion.button whileTap={{ scale: 0.85 }} onClick={() => { haptic.light(); void M.next(); }} aria-label="Próxima"><SkipForward size={32} fill="currentColor" /></motion.button>
          <button className={st.repeat !== 'off' ? 'on' : ''} onClick={M.cycleRepeat} aria-label="Repetir">{st.repeat === 'one' ? <Repeat1 size={20} /> : <Repeat size={20} />}</button>
        </div>
        <div className="mu-np-tabs">
          {([['art', 'Capa'], ['queue', 'A seguir'], ['match', 'Combina']] as const).map(([k, l]) => <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>{l}</button>)}
        </div>
      </div>
    </Sheet>
  );
}
