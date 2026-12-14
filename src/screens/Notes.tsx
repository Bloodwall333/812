import {useJump} from '../lib/useJump';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowsLeftRight } from '@phosphor-icons/react/ArrowsLeftRight';
import { NotePencil } from '@phosphor-icons/react/NotePencil';
import { PushPin } from '@phosphor-icons/react/PushPin';
import { PushPinSlash } from '@phosphor-icons/react/PushPinSlash';
import { ShareNetwork } from '@phosphor-icons/react/ShareNetwork';
import { Trash } from '@phosphor-icons/react/Trash';
import { useEffect, useMemo, useRef, useState } from 'react';
import { SearchField, DesignState } from '../components/DesignSystem';
import { coverAccent } from '../lib/design';
import { Screen, useFab } from '../components/Screen';
import { Glass } from '../glass/Glass';
import { Segmented, Sheet, spring, useConfirm, useToast } from '../glass/ui';
import { relTime } from '../lib/date';
import { haptic, shareText } from '../lib/native';
import { uid, update, useStore, type Book } from '../lib/store';
import { pl } from '../lib/text';

const TEMPLATES: Record<Book, { label: string; title: string; body: string }[]> = {
  treino: [
    { label: 'Técnica aprendida', title: 'Técnica: ', body: 'Posição inicial:\nDetalhes-chave:\n1.\n2.\n3.\nErros que cometi:\nDrill (reps):\n' },
    { label: 'Plano da semana', title: 'Plano da semana', body: 'Seg:\nTer:\nQua:\nQui:\nSex:\nSáb:\nDom:\n\nFoco técnico:\nMeta de carga:\n' },
    { label: 'Ficha de musculação', title: 'Treino A', body: 'Exercício — séries x reps — carga\n\n' },
    { label: 'Calistenia', title: 'Progressão calistenia', body: 'Barra:\nParalela:\nFlexão:\nPrancha:\nSkill do mês:\n' },
    { label: 'Competição', title: 'Campeonato', body: 'Data:\nCategoria/peso:\nCorte de peso:\nGame plan:\n' },
  ],
  geral: [
    { label: 'Lista', title: 'Lista', body: '• \n• \n• \n' },
    { label: 'Rotina skincare', title: 'Rotina skincare', body: 'Manhã:\n1. Limpeza\n2. \n3. Protetor solar\n\nNoite:\n1. Limpeza\n2. \n' },
    { label: 'Pesquisa', title: 'Resumo de pesquisa: ', body: 'Fontes:\n\nO que os fóruns dizem:\n\nO que os estudos dizem:\n\nConclusão:\n' },
  ],
};

export function Notes({ active }: { active: boolean }) {
  const notes = useStore((s) => s.notes);
  const [book, setBook] = useState<Book>('geral');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  useJump(active,'note',setOpenId);

  const create = (b: Book = book, tpl?: { title: string; body: string }) => {
    const id = uid();
    update((s) => { s.notes.unshift({ id, book: b, title: tpl?.title ?? '', body: tpl?.body ?? '', pinned: false, createdAt: Date.now(), updatedAt: Date.now() }); });
    haptic.light();
    setOpenId(id);
  };
  useFab('notas', () => create());

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes
      .filter((n) => n.book === book && (!q || n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q)))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
  }, [notes, book, query]);
  const counts = useMemo(() => ({ geral: notes.filter((n) => n.book === 'geral').length, treino: notes.filter((n) => n.book === 'treino').length }), [notes]);

  return (
    <Screen active={active} title="Notas" glow="#FFD9A0"
      subtitle={notes.length ? `${pl(notes.length, 'nota', 'notas')} · editada ${relTime(Math.max(...notes.map((n) => n.updatedAt)))} atrás`.replace('agora atrás', 'agora') : 'Geral e Treino, salvas no aparelho'}>
      <Segmented label="Bloco" value={book} onChange={setBook}
        options={[{ id: 'geral', label: <>Geral <span className="seg-n">{counts.geral}</span></> }, { id: 'treino', label: <>Treino <span className="seg-n">{counts.treino}</span></> }]} />

      <SearchField label="Buscar nas notas" value={query} onChange={setQuery} />

      <div className="chips" style={{ marginTop: 12 }}>
        {TEMPLATES[book].map((t) => <button key={t.label} className="pill" onClick={() => create(book, t)}>{t.label}</button>)}
      </div>

      <AnimatePresence mode="popLayout" initial={false}>
        {list.length === 0 ? (
          <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="card empty" style={{ marginTop: 14 }}>
            <DesignState kind="empty" title={query?'Nada encontrado.':'Bloco vazio.'} description={query?'Tente outro termo.':'Crie a primeira nota deste bloco.'} action={query?undefined:()=>create()} actionLabel="Escrever"/>
          </motion.div>
        ) : (
          <motion.div key={book} initial={{ opacity: 0, x: book === 'treino' ? 30 : -30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}
            transition={spring} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 8, marginTop: 12 }}>
            {list.map((n) => (
              <motion.button key={n.id} onClick={() => setOpenId(n.id)} whileTap={{ scale: 1.04 }} transition={spring}
                className="card note-card" style={{ background: `linear-gradient(155deg,${coverAccent(n.id)},var(--ds-raised) 62%,var(--ds-surface))`, textAlign: 'left', minHeight: 128, minWidth: 0, marginTop: 0, padding: 12, display: 'flex', flexDirection: 'column', gridColumn: n.pinned && n.body.length > 120 ? 'span 2' : undefined }}>
                <div style={{ position: 'relative', zIndex: 2, display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
                  <div translate="no" className="clamp2 serif" style={{ fontWeight: 600, fontSize: 15.5, flex: 1 }}>{n.title || firstLine(n.body) || 'Sem título'}</div>
                  {n.pinned && <PushPin size={14} color="#FFD60A" fill="#FFD60A" />}
                </div>
                <div translate="no" className="footnote" style={{ marginTop: 6, flex: 1, overflow: 'hidden', whiteSpace: 'pre-wrap', display: '-webkit-box', WebkitLineClamp: 5, WebkitBoxOrient: 'vertical' }}>
                  {n.title ? n.body : n.body.split('\n').slice(1).join('\n')}
                </div>
                <div className="caption" style={{ marginTop: 8 }}>{relTime(n.updatedAt)}</div>
                </div>
              </motion.button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <Editor id={openId} onClose={() => setOpenId(null)} />
    </Screen>
  );
}

const firstLine = (s: string) => s.split('\n').find((l) => l.trim())?.slice(0, 80) ?? '';

function Editor({ id, onClose }: { id: string | null; onClose: () => void }) {
  const note = useStore((s) => (id ? s.notes.find((n) => n.id === id) : undefined));
  const confirm = useConfirm();
  const toast = useToast();
  const body = useRef<HTMLTextAreaElement>(null);
  const [lastId, setLastId] = useState<string | null>(null);

  const close = () => {
    // Empty notes are discarded so the list never fills with blanks.
    if (note && !note.title.trim() && !note.body.trim()) update((s) => { s.notes = s.notes.filter((n) => n.id !== note.id); });
    onClose();
  };
  useEffect(() => {
    if (id && id !== lastId) {
      setLastId(id);
      if (note && !note.title && !note.body) setTimeout(() => body.current?.focus(), 380);
    }
    if (!id) setLastId(null);
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = body.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.max(240, el.scrollHeight) + 'px';
  }, [note?.body, id]);

  const patch = (p: Partial<{ title: string; body: string; pinned: boolean; book: Book }>) =>
    update((s) => { const n = s.notes.find((x) => x.id === id); if (n) Object.assign(n, p, { updatedAt: Date.now() }); });

  const words = note ? (note.body.trim().match(/\S+/g)?.length ?? 0) : 0;

  return (
    <Sheet open={!!id && !!note} onClose={close} height="full" title=""
      right={<button className="pill on" onClick={close}>OK</button>}>
      {note && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            {/* monochrome notebook mark */}
            <span style={{ width: 34, height: 34, borderRadius: 10, background: '#fff', display: 'grid', placeItems: 'center' }}>
              <NotePencil size={19} color="#000" weight="bold" />
            </span>
            <span className="footnote" style={{ flex: 1 }}>Bloco {note.book === 'treino' ? 'Treino' : 'Geral'} · editado {relTime(note.updatedAt)}</span>
            <button className="circle-btn" style={{ width: 38, height: 38 }} aria-label={note.pinned ? 'Desafixar' : 'Fixar'}
              onClick={() => { haptic.light(); patch({ pinned: !note.pinned }); }}>
              {note.pinned ? <PushPinSlash size={17} /> : <PushPin size={17} />}
            </button>
            <button className="circle-btn" style={{ width: 38, height: 38 }} aria-label="Compartilhar"
              onClick={() => shareText(note.title || 'Nota', [note.title, note.body].filter(Boolean).join('\n\n'))}>
              <ShareNetwork size={17} />
            </button>
          </div>

          {/* the document: a sheet of frosted glass paper */}
          <Glass borderRadius="26px" tint="linear-gradient(165deg, rgba(255,255,255,.11), rgba(255,255,255,.035) 45%, rgba(255,255,255,.06))" style={{ padding: '18px 16px 16px', overflow: 'visible' }}>
            <div style={{ position: 'relative', zIndex: 2 }}>
              <input value={note.title} onChange={(e) => patch({ title: e.target.value })} placeholder="Título" maxLength={200}
                className="serif" style={{ width: '100%', background: 'transparent', border: 0, outline: 0, fontSize: 24, fontWeight: 600, letterSpacing: '-.02em', padding: 0 }} />
              <div style={{ height: 1, background: 'rgba(255,255,255,.1)', margin: '12px 0' }} />
              <textarea ref={body} value={note.body} onChange={(e) => patch({ body: e.target.value })} placeholder="Comece a escrever…"
                style={{ width: '100%', minHeight: 240, background: 'transparent', border: 0, outline: 0, resize: 'none', fontSize: 16, lineHeight: 1.55, padding: 0, overflow: 'hidden' }} />
            </div>
          </Glass>
          <div className="caption" style={{ textAlign: 'center', marginTop: 10 }}>{pl(words, 'palavra', 'palavras')} · {pl(note.body.length, 'caractere', 'caracteres')} · salvo automaticamente</div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 18 }}>
            <button className="pill big" onClick={() => {
              const to: Book = note.book === 'treino' ? 'geral' : 'treino';
              patch({ book: to });
              toast(`Movida para ${to === 'treino' ? 'Treino' : 'Geral'}`);
            }}><ArrowsLeftRight size={17} /> Mover</button>
            <button className="pill big danger" onClick={async () => {
              if (await confirm({ title: 'Apagar nota?', message: note.title || firstLine(note.body) || undefined, confirm: 'Apagar', destructive: true })) {
                update((s) => { s.notes = s.notes.filter((n) => n.id !== note.id); });
                onClose();
              }
            }}><Trash size={17} /> Apagar</button>
          </div>
        </>
      )}
    </Sheet>
  );
}
