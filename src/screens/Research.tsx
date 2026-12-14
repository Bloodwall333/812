import { motion } from 'motion/react';
import { Warning } from '@phosphor-icons/react/Warning';
import { ArrowUpRight } from '@phosphor-icons/react/ArrowUpRight';
import { DropHalf } from '@phosphor-icons/react/DropHalf';
import { Eye } from '@phosphor-icons/react/Eye';
import { Flame } from '@phosphor-icons/react/Flame';
import { Scan } from '@phosphor-icons/react/Scan';
import { Plant } from '@phosphor-icons/react/Plant';
import { Waves } from '@phosphor-icons/react/Waves';
import { BellRinging } from '@phosphor-icons/react/BellRinging';
import { Bookmark } from '@phosphor-icons/react/Bookmark';
import { BookmarkSimple } from '@phosphor-icons/react/BookmarkSimple';
import { CaretLeft } from '@phosphor-icons/react/CaretLeft';
import { CaretRight } from '@phosphor-icons/react/CaretRight';
import { Clock } from '@phosphor-icons/react/Clock';
import { Flask } from '@phosphor-icons/react/Flask';
import { SpinnerGap } from '@phosphor-icons/react/SpinnerGap';
import { NotePencil } from '@phosphor-icons/react/NotePencil';
import { Plus } from '@phosphor-icons/react/Plus';
import { MagnifyingGlass } from '@phosphor-icons/react/MagnifyingGlass';
import { SlidersHorizontal } from '@phosphor-icons/react/SlidersHorizontal';
import { Trash } from '@phosphor-icons/react/Trash';
import { X } from '@phosphor-icons/react/X';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Screen, useFab } from '../components/Screen';
import { Glass } from '../glass/Glass';
import { GlassSwitch, Segmented, Sheet, useBackHandler, useConfirm, useToast } from '../glass/ui';
import { daysBetween, relTime, shortDate, todayKey } from '../lib/date';
import { haptic, openUrl, shareText } from '../lib/native';
import {
  expand, externalSearches, favicon, norm, fetchPreview, host, PROVIDERS, runSearch, SUGGESTIONS, type ProviderId, type ProviderState, type Result,
} from '../lib/search';
import { uid, update, useStore, type Protocol } from '../lib/store';
import { adherence } from './Home';
import { pl } from '../lib/text';
import { useToday } from '../lib/useToday';
import { askNotifications, notificationsAllowed } from '../lib/reminders';

type Tab = 'busca' | 'protocolos' | 'salvos';

export function Research({ active }: { active: boolean }) {
  const [tab, setTab] = useState<Tab>('busca');
  const [protocolSheet, setProtocolSheet] = useState<Protocol | 'new' | null>(null);
  const [pendingQuery, setPendingQuery] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useFab('pesquisa', () => {
    if (tab === 'protocolos') setProtocolSheet('new');
    else { setTab('busca'); setTimeout(() => searchRef.current?.focus(), 250); }
  });

  return (
    <Screen active={active} title="Looksmax" glow="#BF5AF2" subtitle={<LooksSubtitle />}>
      <Segmented label="Seção" value={tab} onChange={setTab}
        options={[{ id: 'busca', label: 'Pesquisa' }, { id: 'protocolos', label: 'Protocolos' }, { id: 'salvos', label: 'Salvos' }]} />
      <div style={{ height: 14 }} />
      {/* All three panes stay mounted: switching sections used to unmount the search pane, which
          cancelled the running search and threw away its results. */}
      {(['busca', 'protocolos', 'salvos'] as const).map((id) => (
        <motion.div key={id} hidden={tab !== id} initial={false}
          animate={tab === id ? { opacity: 1, y: 0 } : { opacity: 0, y: 8 }} transition={{ duration: 0.16 }}>
          {id === 'busca' && <SearchPane inputRef={searchRef} pendingQuery={pendingQuery} clearPending={() => setPendingQuery(null)} />}
          {id === 'protocolos' && <Protocols onOpen={setProtocolSheet} />}
          {id === 'salvos' && <SavedPane />}
        </motion.div>
      ))}
      <ProtocolSheet value={protocolSheet} onClose={() => setProtocolSheet(null)}
        onResearch={(q) => { setProtocolSheet(null); setPendingQuery(q); setTab('busca'); }} />
    </Screen>
  );
}

function LooksSubtitle() {
  const n = useStore((s) => s.protocols.filter((p) => p.active).length);
  const done = useStore((s) => { const t = todayKey(); return s.protocols.filter((p) => p.active && p.doses.includes(t)).length; });
  return <>{n ? `${pl(n, 'protocolo ativo', 'protocolos ativos')} · ${done} de ${n} feitos hoje` : 'Pesquisa em fóruns, estudos e vídeos'}</>;
}

/* ───────────────────────── Search ───────────────────────── */

function SearchPane({ inputRef, pendingQuery, clearPending }: {
  inputRef: React.RefObject<HTMLInputElement | null>; pendingQuery: string | null; clearPending: () => void;
}) {
  const enabled = useStore((s) => s.settings.providers) as ProviderId[];
  const history = useStore((s) => s.history);
  const [q, setQ] = useState('');
  const [ran, setRan] = useState('');
  const [state, setState] = useState<Partial<Record<ProviderId, ProviderState>>>({});
  const [filter, setFilter] = useState<ProviderId | 'all'>('all');
  const [showSources, setShowSources] = useState(false);
  const cancel = useRef<() => void>(() => {});

  const go = (raw: string) => {
    const query = raw.trim();
    if (!query) return;
    inputRef.current?.blur();
    haptic.light();
    setQ(query);
    setRan(query);
    setFilter('all');
    setState({});
    cancel.current();
    cancel.current = runSearch(query, enabled, (p, s) => setState((prev) => ({ ...prev, [p]: s })));
    update((s) => { s.history = [query, ...s.history.filter((h) => h.toLowerCase() !== query.toLowerCase())].slice(0, 20); });
  };
  useEffect(() => () => cancel.current(), []);
  // results are a layer over the landing: the back gesture, the arrow and clearing the field all return
  const back = () => { cancel.current(); cancel.current = () => {}; setRan(''); setQ(''); setState({}); setFilter('all'); haptic.select(); };
  useBackHandler(!!ran, back);
  useEffect(() => {
    if (pendingQuery) { go(pendingQuery); clearPending(); }
  }, [pendingQuery]); // eslint-disable-line react-hooks/exhaustive-deps

  const merged = useMemo(() => {
    const lists = enabled.map((p) => state[p]?.results ?? []);
    if (filter !== 'all') return state[filter]?.results ?? [];
    const out: Result[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) for (const l of lists) {
      const r = l[i];
      if (r && !seen.has(r.url)) { seen.add(r.url); out.push(r); }
    }
    return out;
  }, [state, filter, enabled]);

  const loading = enabled.some((p) => state[p]?.status === 'loading');
  const allFailed = ran && enabled.length > 0 && enabled.every((p) => state[p]?.status === 'error');

  return (
    <div>
      {/* glass search field */}
      <form onSubmit={(e) => { e.preventDefault(); go(q); }}>
        <Glass borderRadius="999px" height="48px" strong
          style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 8px 0 18px' }}>
          <MagnifyingGlass size={19} color="var(--label2)" style={{ position: 'relative', zIndex: 2 }} />
          <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="minoxidil, bimatoprosta, hidrocortisona…"
            enterKeyHint="search" autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-label="Pesquisar"
            style={{ position: 'relative', zIndex: 2, flex: 1, minWidth: 0, background: 'transparent', border: 0, outline: 0, fontSize: 17, height: '100%' }} />
          {q && (
            <button type="button" aria-label="Limpar" onClick={() => { if (ran) back(); else { setQ(''); inputRef.current?.focus(); } }}
              style={{ position: 'relative', zIndex: 2, width: 40, height: 40, display: 'grid', placeItems: 'center', color: 'var(--label2)' }}>
              <X size={18} />
            </button>
          )}
          <button type="button" aria-label="Fontes" onClick={() => { haptic.select(); setShowSources((v) => !v); }}
            style={{ position: 'relative', zIndex: 2, width: 40, height: 40, borderRadius: 99, display: 'grid', placeItems: 'center',
              color: showSources ? '#000' : 'var(--label2)', background: showSources ? 'var(--glass-white)' : 'transparent', transition: 'all .2s' }}>
            <SlidersHorizontal size={17} />
          </button>
        </Glass>
      </form>

      {/* provider toggles (hidden by default) */}
      {showSources && <div className="chips" style={{ marginTop: 10 }}>
        {PROVIDERS.map((p) => {
          const on = enabled.includes(p.id);
          return (
            <button key={p.id} className="pill" style={on ? { background: p.color + '30', color: '#fff', boxShadow: `inset 0 0 0 1px ${p.color}90` } : { color: 'var(--label3)' }}
              onClick={() => {
                haptic.select();
                update((s) => {
                  const cur = s.settings.providers;
                  s.settings.providers = on ? (cur.length > 1 ? cur.filter((x) => x !== p.id) : cur) : [...cur, p.id];
                });
              }}>
              <span style={{ width: 7, height: 7, borderRadius: 9, background: on ? p.color : 'var(--label3)' }} />{p.label}
            </button>
          );
        })}
      </div>}

      {!ran && (
        <>
          <Atlas onGo={go} />
          <div className="section-title" style={{ fontSize: 17 }}>Em alta</div>
          <div className="trend-row">
            {SUGGESTIONS.map((x, i) => <button key={x} className="trend" onClick={() => go(x)}><span className="mono">{String(i + 1).padStart(2, '0')}</span>{x}</button>)}
          </div>
          {history.length > 0 && (
            <>
              <div className="section-title" style={{ fontSize: 17 }}>Recentes
                <small role="button" onClick={() => update((s) => { s.history = []; })}>Limpar</small>
              </div>
              <div className="group">
                {history.slice(0, 8).map((h) => (
                  <button key={h} className="row plain" onClick={() => go(h)}>
                    <Clock size={17} color="var(--label3)" />
                    <span className="grow title">{h}</span>
                    <CaretRight size={17} color="var(--label3)" />
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {ran && (
        <>
          <motion.div className="res-head" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 34 }}>
            <button className="res-back" aria-label="Voltar" onClick={back}><CaretLeft size={20} /></button>
            <div className="grow">
              <small>Resultados para</small><b>{ran}</b>
              {expand(ran).en && norm(expand(ran).en) !== norm(ran) && <em className="res-also">também em inglês: {expand(ran).en}</em>}
            </div>
          </motion.div>
          <div className="chips" style={{ marginTop: 10 }}>
            <button className={'pill ' + (filter === 'all' ? 'on' : '')} onClick={() => setFilter('all')}>
              Tudo {loading && <SpinnerGap size={14} className="spin" />}
            </button>
            {PROVIDERS.filter((p) => enabled.includes(p.id)).map((p) => {
              const s = state[p.id];
              return (
                <button key={p.id} className={'pill ' + (filter === p.id ? 'on' : '')} onClick={() => { haptic.select(); setFilter(p.id); }}>
                  {p.label}
                  {s?.status === 'loading' && <SpinnerGap size={14} className="spin" />}
                  {s?.status === 'done' && <span style={{ opacity: 0.6 }}>{s.results.length}</span>}
                  {s?.status === 'error' && <Warning size={14} color="#FF9F0A" />}
                </button>
              );
            })}
          </div>
          {filter !== 'all' && state[filter]?.status === 'error' && (
            <div className="card footnote" style={{ marginTop: 10 }}>
              {PROVIDERS.find((p) => p.id === filter)?.label} falhou ({state[filter]?.error}). Os outros provedores seguem funcionando.
              <button className="pill tinted" style={{ marginLeft: 8 }} onClick={() => go(ran)}>Tentar de novo</button>
            </div>
          )}
          {allFailed && (
            <div className="card empty" style={{ marginTop: 12 }}>
              <Warning size={30} />
              <div>Nenhum provedor respondeu. Verifique a conexão.</div>
              <button className="pill on" style={{ marginTop: 12 }} onClick={() => go(ran)}>Tentar de novo</button>
            </div>
          )}
          <div style={{ marginTop: 10, display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 8 }}>
            {merged.map((r, i) => <ResultRow key={r.id} r={r} index={i} />)}
            {loading && merged.length === 0 && Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="card" style={{ display: 'flex', gap: 12, padding: 12 }}>
                <div className="skeleton" style={{ width: 84, height: 84, borderRadius: 16 }} />
                <div style={{ flex: 1, display: 'grid', gap: 8, alignContent: 'start' }}>
                  <div className="skeleton" style={{ height: 14, borderRadius: 7, width: '90%' }} />
                  <div className="skeleton" style={{ height: 14, borderRadius: 7, width: '60%' }} />
                  <div className="skeleton" style={{ height: 11, borderRadius: 7, width: '40%' }} />
                </div>
              </div>
            ))}
            {!loading && !allFailed && merged.length === 0 && <div className="empty">Nada encontrado. Tente o termo em inglês ou abra direto:</div>}
          </div>
          {!loading && (
            <div className="chips" style={{ marginTop: 12 }}>
              {externalSearches(ran).map((e) => (
                <button key={e.label} className="pill" onClick={() => openUrl(e.url)}>{e.label} <ArrowUpRight size={14} /></button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Left cover = the link's own preview image (og:image), fetched natively and cached. */
/* ───────── atlas: the landing of the search pane ───────── */
const AREAS: { id: string; title: string; line: string; hue: string; icon: React.ReactNode; q: string; tags: string[] }[] = [
  { id: 'cabelo', title: 'Cabelo', line: 'Queda, densidade e linha frontal', hue: '#FF9F0A', icon: <Waves size={20} />, q: 'queda de cabelo tratamento', tags: ['minoxidil', 'finasterida', 'dutasterida', 'ketoconazol', 'dermaroller'] },
  { id: 'pele', title: 'Pele', line: 'Acne, textura, manchas', hue: '#64D2FF', icon: <DropHalf size={20} />, q: 'skincare acne textura', tags: ['tretinoína', 'retinol', 'protetor solar'] },
  { id: 'rosto', title: 'Rosto', line: 'Mandíbula e estrutura', hue: '#BF5AF2', icon: <Scan size={20} />, q: 'jawline estrutura facial', tags: ['mewing', 'jawline', 'canthal tilt'] },
  { id: 'olhos', title: 'Olhos', line: 'Cílios, sobrancelha, olheiras', hue: '#FF7AE0', icon: <Eye size={20} />, q: 'sobrancelha cílios crescimento', tags: ['bimatoprosta', 'olheiras'] },
  { id: 'barba', title: 'Barba', line: 'Falhas e densidade', hue: '#30D158', icon: <Plant size={20} />, q: 'barba minoxidil resultados', tags: ['minoxidil barba', 'microagulhamento'] },
  { id: 'corpo', title: 'Corpo', line: 'Composição, sono, postura', hue: '#FF453A', icon: <Flame size={20} />, q: 'body recomposition sono hormônios', tags: ['creatina', 'body fat', 'postura', 'sono'] },
];

function Atlas({ onGo }: { onGo: (q: string) => void }) {
  return (
    <>
      <div className="atlas">
        {AREAS.map((a, i) => (
          <motion.div key={a.id} role="button" tabIndex={0} className={'atlas-card' + (i === 0 || i === AREAS.length - 1 ? ' wide' : '')} style={{ ['--hue' as string]: a.hue }}
            initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 32, delay: i * 0.035 }}
            whileTap={{ scale: 0.975 }}
            onClick={() => { haptic.light(); onGo(a.q); }} onKeyDown={(e) => { if (e.key === 'Enter') onGo(a.q); }}>
            <span className="atlas-n mono">{String(i + 1).padStart(2, '0')}</span>
            <span className="atlas-ico">{a.icon}</span>
            <div className="atlas-title serif">{a.title}</div>
            <div className="atlas-line">{a.line}</div>
            <div className="atlas-tags">
              {a.tags.slice(0, i === 0 || i === AREAS.length - 1 ? 5 : 2).map((t) => (
                <button key={t} onClick={(e) => { e.stopPropagation(); haptic.select(); onGo(t); }}>{t}</button>
              ))}
            </div>
          </motion.div>
        ))}
      </div>
    </>
  );
}

function Cover({ r, size = 62 }: { r: { url: string; image?: string; provider?: ProviderId; site: string }; size?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  // undefined = still resolving, null = page has no usable image, string = cover url
  const [img, setImg] = useState<string | null | undefined>(r.image);
  const tried = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const scrape = () => {
    if (tried.current) { setImg(null); return; }
    tried.current = true;
    fetchPreview(r.url).then((u) => { if (mounted.current) setImg(u); });
  };

  useEffect(() => {
    if (img !== undefined || tried.current) return;
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      scrape();
    }, { rootMargin: '300px' });
    io.observe(el);
    return () => io.disconnect();
  }, [img, r.url]); // eslint-disable-line react-hooks/exhaustive-deps

  const color = PROVIDERS.find((p) => p.id === r.provider)?.color ?? '#555';
  return (
    <div ref={ref} style={{ width: size, height: size, borderRadius: 14, overflow: 'hidden', flexShrink: 0, position: 'relative',
      background: `linear-gradient(140deg, ${color}55, #111 75%)`, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.1)' }}>
      {img ? (
        <img src={img} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer"
          // a broken provider thumbnail falls back to the page's own og:image, then to the site icon
          onError={() => { setImg(undefined); scrape(); }}
          style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : img === undefined ? (
        <div className="skeleton" style={{ position: 'absolute', inset: 0 }} />
      ) : (
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
          <img src={favicon(r.url)} alt="" referrerPolicy="no-referrer" style={{ width: size * 0.42, height: size * 0.42, borderRadius: 10 }}
            onError={(e) => { e.currentTarget.style.display = 'none'; }} />
          <span className="caption" style={{ position: 'absolute', bottom: 6, left: 6, right: 6, textAlign: 'center', fontSize: 9.5, color: 'rgba(255,255,255,.6)',
            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.site || host(r.url)}</span>
        </div>
      )}
    </div>
  );
}

function ResultRow({ r, index }: { r: Result; index: number }) {
  const savedList = useStore((s) => s.saved);
  const saved = savedList.some((x) => x.url === r.url);
  const toast = useToast();
  const p = PROVIDERS.find((x) => x.id === r.provider)!;
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, delay: Math.min(index, 6) * 0.02 }}
      className="card result" style={{ display: 'flex', gap: 10, padding: 10, marginTop: 0, minWidth: 0 }}>
      <button onClick={() => openUrl(r.url)} aria-label={'Abrir ' + r.title} style={{ display: 'flex', gap: 10, flex: 1, minWidth: 0, textAlign: 'left' }}>
        <Cover r={r} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: p.color, textTransform: 'uppercase', letterSpacing: '.04em' }}>{p.label}</span>
            <span className="caption" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.site}</span>
          </div>
          <div className="clamp2" style={{ fontWeight: 600, fontSize: 14.5, lineHeight: 1.25 }}>{r.title}</div>
          {r.snippet && <div className="clamp2 footnote" style={{ marginTop: 2, fontSize: 12.5 }}>{r.snippet}</div>}
          {(r.meta || r.date) && (
            <div className="caption" style={{ marginTop: 4 }}>{[r.meta, r.date ? relTime(r.date) : ''].filter(Boolean).join(' · ')}</div>
          )}
        </div>
      </button>
      <button aria-label={saved ? 'Remover dos salvos' : 'Salvar'} style={{ alignSelf: 'flex-start', padding: 4, color: saved ? '#FFD60A' : 'var(--label3)' }}
        onClick={() => {
          haptic.light();
          update((s) => {
            if (saved) s.saved = s.saved.filter((x) => x.url !== r.url);
            else s.saved.unshift({ id: uid(), title: r.title, url: r.url, image: r.image, source: p.label, savedAt: Date.now() });
          });
          if (!saved) toast('Salvo');
        }}>
        {saved ? <BookmarkSimple size={21} /> : <Bookmark size={21} />}
      </button>
    </motion.div>
  );
}

/* ───────────────────────── Saved ───────────────────────── */

function SavedPane() {
  const saved = useStore((s) => s.saved);
  const toast = useToast();
  if (!saved.length) return <div className="card empty"><Bookmark size={32} /><div>Toque no marcador de um resultado para guardar aqui.</div></div>;
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      {saved.map((s) => (
        <div key={s.id} className="card" style={{ display: 'flex', gap: 12, padding: 12, marginTop: 0 }}>
          <button onClick={() => openUrl(s.url)} style={{ display: 'flex', gap: 12, flex: 1, minWidth: 0, textAlign: 'left' }}>
            <Cover r={{ url: s.url, image: s.image, site: host(s.url) }} size={72} />
            <div style={{ minWidth: 0 }}>
              <div className="clamp2" style={{ fontWeight: 600, fontSize: 15 }}>{s.title}</div>
              <div className="caption" style={{ marginTop: 4 }}>{s.source} · {host(s.url)} · {relTime(s.savedAt)}</div>
            </div>
          </button>
          <div style={{ display: 'grid', gap: 4, alignContent: 'start' }}>
            <button aria-label="Enviar para notas" style={{ padding: 4, color: 'var(--label2)' }} onClick={() => {
              update((st) => {
                st.notes.unshift({ id: uid(), book: 'geral', title: s.title, body: `${s.url}\n\n`, pinned: false, createdAt: Date.now(), updatedAt: Date.now() });
              });
              haptic.success();
              toast('Criado no bloco Geral');
            }}><NotePencil size={19} /></button>
            <button aria-label="Remover" style={{ padding: 4, color: 'var(--label3)' }}
              onClick={() => update((st) => { st.saved = st.saved.filter((x) => x.id !== s.id); })}><Trash size={18} /></button>
          </div>
        </div>
      ))}
      <button className="pill wide" onClick={() => shareText('Links salvos · Misanthropy', saved.map((s) => `• ${s.title}\n  ${s.url}`).join('\n'))}>Compartilhar lista</button>
    </div>
  );
}

/* ───────────────────────── Protocols ───────────────────────── */

const TEMPLATES: { name: string; area: string; dose: string; frequency: string; note: string }[] = [
  { name: 'Minoxidil 5%', area: 'Couro cabeludo', dose: '1 ml', frequency: '2x ao dia', note: 'Shedding nas primeiras 2–8 semanas é comum. Avaliação real a partir de 4–6 meses.' },
  { name: 'Minoxidil (barba)', area: 'Barba', dose: '1 ml', frequency: '1–2x ao dia', note: 'Fios velus viram terminais em meses; foto mensal com a mesma luz.' },
  { name: 'Bimatoprosta 0,03%', area: 'Sobrancelha', dose: '1 gota', frequency: '1x à noite', note: 'Uso off-label. Pode escurecer pele/íris se escorrer: aplique com cotonete e pouca quantidade.' },
  { name: 'Hidrocortisona 1%', area: 'Pele', dose: 'Camada fina', frequency: '1–2x ao dia', note: 'Corticoide: uso curto (dias). Uso prolongado no rosto afina a pele e causa rebote.' },
  { name: 'Finasterida 1 mg', area: 'Couro cabeludo', dose: '1 comprimido', frequency: '1x ao dia', note: 'Medicamento de prescrição: acompanhe com médico e anote efeitos colaterais.' },
  { name: 'Tretinoína 0,025%', area: 'Rosto', dose: 'Ervilha', frequency: 'Noites alternadas', note: 'Comece devagar; protetor solar obrigatório.' },
  { name: 'Dermaroller 1,5 mm', area: 'Couro cabeludo', dose: '—', frequency: '1x por semana', note: 'Não aplique minoxidil logo após: espere ~24 h.' },
  { name: 'Cetoconazol 2% shampoo', area: 'Couro cabeludo', dose: 'Deixar 3–5 min', frequency: '2–3x por semana', note: '' },
  { name: 'Creatina', area: 'Suplemento', dose: '5 g', frequency: '1x ao dia', note: '' },
  { name: 'Protetor solar FPS 50', area: 'Rosto', dose: '2 dedos', frequency: 'Toda manhã', note: '' },
];

const RATING = ['Piorou', 'Nada', 'Leve', 'Bom', 'Excelente'];
const RATING_COLOR = ['#FF453A', '#8E8E93', '#FFD60A', '#30D158', '#64D2FF'];

function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const w = 80, h = 26;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - ((v - 1) / 4) * (h - 4) - 2}`).join(' ');
  return (
    <svg width={w} height={h} aria-hidden>
      <polyline points={pts} fill="none" stroke="#64D2FF" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function Protocols({ onOpen }: { onOpen: (p: Protocol | 'new') => void }) {
  const protocols = useStore((s) => s.protocols);
  const today = useToday();
  const sorted = useMemo(() => [...protocols].sort((a, b) => Number(b.active) - Number(a.active) || b.createdAt - a.createdAt), [protocols]);
  return (
    <div>
      {sorted.length === 0 && (
        <div className="card empty">
          <Flask size={34} />
          <div>Registre o que você usa (dose, frequência, início) e faça check-ins de eficácia. O app calcula adesão e a evolução.</div>
        </div>
      )}
      <div style={{ display: 'grid', gap: 10 }}>
        {sorted.map((p) => {
          const day = daysBetween(p.startDate, today) + 1;
          const last = p.checkins[p.checkins.length - 1];
          const adh = adherence(p.doses, p.startDate);
          return (
            <motion.button layout key={p.id} className="card" onClick={() => onOpen(p)} style={{ textAlign: 'left', width: '100%', marginTop: 0, opacity: p.active ? 1 : 0.55 }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 17 }}>{p.name}</div>
                  <div className="footnote">{[p.dose, p.frequency, p.area].filter(Boolean).join(' · ')}</div>
                  {p.times.length > 0 && <div className="caption" style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 3, color: '#BF5AF2' }}><BellRinging size={12} /> {p.times.join(' · ')}</div>}
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="mono" style={{ fontWeight: 700, fontSize: 20 }}>Dia {Math.max(1, day)}</div>
                  <div className="caption">{p.active ? 'ativo' : 'pausado'}</div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 12 }}>
                <div style={{ flex: 1 }}>
                  <div className="caption" style={{ marginBottom: 4 }}>Adesão {adh}% · {pl(p.doses.length, 'aplicação', 'aplicações')}</div>
                  <div style={{ height: 5, borderRadius: 4, background: 'rgba(255,255,255,.1)', overflow: 'hidden' }}>
                    <div style={{ width: `${adh}%`, height: '100%', background: adh > 80 ? '#30D158' : adh > 50 ? '#FFD60A' : '#FF9F0A' }} />
                  </div>
                </div>
                <Spark values={p.checkins.map((c) => c.rating)} />
                {last && <span className="pill" style={{ height: 28, fontSize: 12, padding: '0 10px', color: RATING_COLOR[last.rating - 1] }}>{RATING[last.rating - 1]}</span>}
              </div>
            </motion.button>
          );
        })}
      </div>
      <button className="pill big wide on" style={{ marginTop: 14 }} onClick={() => onOpen('new')}><Plus size={18} /> Novo protocolo</button>
    </div>
  );
}

function ProtocolSheet({ value, onClose, onResearch }: { value: Protocol | 'new' | null; onClose: () => void; onResearch: (q: string) => void }) {
  const live = useStore((s) => (value && value !== 'new' ? s.protocols.find((p) => p.id === value.id) : undefined));
  const editing = value && value !== 'new' ? live ?? null : null;
  const [form, setForm] = useState({ name: '', area: '', dose: '', frequency: '', startDate: todayKey(), notes: '', active: true, times: [] as string[] });
  const [rating, setRating] = useState(0);
  const [side, setSide] = useState('');
  const [cnote, setCnote] = useState('');
  const [prev, setPrev] = useState<typeof value>(null);
  const confirm = useConfirm();
  const toast = useToast();
  if (value !== prev) {
    setPrev(value);
    if (value) {
      const e = value !== 'new' ? value : null;
      setForm({ name: e?.name ?? '', area: e?.area ?? '', dose: e?.dose ?? '', frequency: e?.frequency ?? '', startDate: e?.startDate ?? todayKey(), notes: e?.notes ?? '', active: e?.active ?? true, times: e?.times ?? [] });
      setRating(0); setSide(''); setCnote('');
    }
  }
  const set = (k: Exclude<keyof typeof form, 'times' | 'active'>) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const save = () => {
    const name = form.name.trim();
    if (!name) { toast('Dê um nome ao protocolo'); return; }
    update((s) => {
      if (editing) {
        const x = s.protocols.find((p) => p.id === editing.id);
        if (x) Object.assign(x, { ...form, name });
      } else {
        s.protocols.push({ id: uid(), ...form, name, doses: [], checkins: [], createdAt: Date.now() });
      }
    });
    haptic.success();
    onClose();
  };
  const addCheckin = () => {
    if (!editing || !rating) return;
    update((s) => {
      const x = s.protocols.find((p) => p.id === editing.id);
      x?.checkins.push({ id: uid(), date: todayKey(), rating, side: side.trim(), note: cnote.trim() });
    });
    haptic.success();
    toast('Check-in registrado');
    setRating(0); setSide(''); setCnote('');
  };
  return (
    <Sheet open={!!value} onClose={onClose} height="full" title={editing ? editing.name : 'Novo protocolo'}
      right={<button className="pill on" onClick={save}>Salvar</button>}>
      {!editing && (
        <>
          <label className="lbl">Modelos</label>
          <div className="chips">
            {TEMPLATES.map((t) => (
              <button key={t.name} className={'pill ' + (form.name === t.name ? 'on' : '')}
                onClick={() => setForm((f) => ({ ...f, name: t.name, area: t.area, dose: t.dose, frequency: t.frequency, notes: t.note }))}>{t.name}</button>
            ))}
          </div>
        </>
      )}
      <label className="lbl">Nome</label>
      <input className="field" value={form.name} onChange={set('name')} placeholder="Ex.: Minoxidil 5%" maxLength={60} />
      <div className="grid2">
        <div><label className="lbl">Dose</label><input className="field" value={form.dose} onChange={set('dose')} placeholder="1 ml" maxLength={80} /></div>
        <div><label className="lbl">Frequência</label><input className="field" value={form.frequency} onChange={set('frequency')} placeholder="2x ao dia" maxLength={80} /></div>
        <div><label className="lbl">Área</label><input className="field" value={form.area} onChange={set('area')} placeholder="Couro cabeludo" maxLength={40} /></div>
        <div><label className="lbl">Início</label><input className="field" type="date" value={form.startDate} max={todayKey()} onChange={(e) => e.target.value && setForm((f) => ({ ...f, startDate: e.target.value }))} /></div>
      </div>
      <div className="row plain" style={{ padding: '14px 2px 0', minHeight: 0 }}>
        <span className="grow"><div className="title">Ativo</div><div className="sub">Aparece na rotina de hoje</div></span>
        <GlassSwitch label="Protocolo ativo" checked={form.active} onCheckedChange={(v) => setForm((f) => ({ ...f, active: v }))} />
      </div>
      <label className="lbl">Lembrar às</label>
      <div className="chips" style={{ alignItems: 'center' }}>
        {form.times.map((t) => (
          <button key={t} className="pill on" aria-label={`Remover lembrete das ${t}`}
            onClick={() => { haptic.select(); setForm((f) => ({ ...f, times: f.times.filter((x) => x !== t) })); }}>
            <BellRinging size={15} /> {t} <X size={14} style={{ opacity: 0.6 }} />
          </button>
        ))}
        {form.times.length < 6 && (
          <label className="pill" style={{ position: 'relative', overflow: 'hidden' }}>
            <Plus size={15} /> Horário
            <input type="time" aria-label="Adicionar horário de lembrete" style={{ position: 'absolute', inset: 0, opacity: 0 }}
              onChange={async (e) => {
                const v = e.target.value;
                e.target.value = '';
                if (!/^\d{2}:\d{2}$/.test(v)) return;
                setForm((f) => (f.times.includes(v) ? f : { ...f, times: [...f.times, v].sort() }));
                if (!(await notificationsAllowed()) && !(await askNotifications())) toast('Permita notificações do Misanthropy para receber o lembrete');
              }} />
          </label>
        )}
      </div>
      <label className="lbl">Observações</label>
      <textarea className="field" value={form.notes} onChange={set('notes')} rows={3} placeholder="Marca, concentração, como aplica…" />

      {editing && (
        <>
          <div className="section-title" style={{ fontSize: 18 }}>Check-in de eficácia</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 6 }}>
            {RATING.map((l, i) => (
              <button key={l} className="pill" onClick={() => { haptic.select(); setRating(i + 1); }}
                style={{ height: 44, padding: 0, fontSize: 12.5, ...(rating === i + 1 ? { background: `radial-gradient(120% 100% at 50% 0%, rgba(255,255,255,.35), transparent 65%), ${RATING_COLOR[i]}d9`, color: '#000' } : {}) }}>{l}</button>
            ))}
          </div>
          <input className="field" style={{ marginTop: 8 }} value={side} onChange={(e) => setSide(e.target.value)} placeholder="Efeitos colaterais (opcional)" maxLength={500} />
          <input className="field" style={{ marginTop: 8 }} value={cnote} onChange={(e) => setCnote(e.target.value)} placeholder="O que mudou? (opcional)" maxLength={2000} />
          <button className="pill big wide on" style={{ marginTop: 10 }} disabled={!rating} onClick={addCheckin}>Registrar check-in</button>

          {editing.checkins.length > 0 && (
            <div className="group" style={{ marginTop: 14 }}>
              {[...editing.checkins].reverse().map((c) => (
                <div key={c.id} className="row plain" style={{ alignItems: 'flex-start' }}>
                  <span style={{ width: 10, height: 10, borderRadius: 9, background: RATING_COLOR[c.rating - 1], marginTop: 6 }} />
                  <span className="grow">
                    <div style={{ fontWeight: 600 }}>{RATING[c.rating - 1]} <span className="caption">· {shortDate(c.date)} · dia {daysBetween(editing.startDate, c.date) + 1}</span></div>
                    {c.side && <div className="footnote" style={{ color: '#FF9F0A' }}>Efeitos: {c.side}</div>}
                    {c.note && <div className="footnote">{c.note}</div>}
                  </span>
                  <button aria-label="Apagar check-in" style={{ color: 'var(--label3)', padding: 4 }}
                    onClick={() => update((s) => { const x = s.protocols.find((p) => p.id === editing.id); if (x) x.checkins = x.checkins.filter((y) => y.id !== c.id); })}>
                    <X size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div style={{ display: 'grid', gap: 10, marginTop: 22 }}>
            <button className="pill big wide tinted" onClick={() => onResearch(editing.name.replace(/\d+([,.]\d+)?\s*(%|mg|ml)/gi, '').trim())}>
              <MagnifyingGlass size={18} /> Pesquisar relatos sobre {editing.name}
            </button>
            <button className="pill big wide danger" onClick={async () => {
              if (await confirm({ title: `Apagar ${editing.name}?`, message: 'Check-ins e histórico de aplicações serão perdidos.', confirm: 'Apagar', destructive: true })) {
                update((s) => { s.protocols = s.protocols.filter((p) => p.id !== editing.id); });
                onClose();
              }
            }}><Trash size={18} /> Apagar protocolo</button>
          </div>
        </>
      )}
      <div className="caption" style={{ marginTop: 16 }}>
        Registro pessoal, não é orientação médica. Medicamentos de prescrição (finasterida, dutasterida, corticoides) pedem acompanhamento.
      </div>
    </Sheet>
  );
}
