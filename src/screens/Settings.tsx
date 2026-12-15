import {ServiceStatus} from '../components/ServiceStatus';
import {storageCapabilities,vault} from '../lib/localRecords';
import {snapshotLegacy,encodeLegacy,decodeLegacy,restoreLegacy} from '../lib/legacyBackup';
import {diagnostics} from '../lib/monitor';
import { getReports } from '../lib/errors';
import { Archive } from '@phosphor-icons/react/Archive';
import { BellRinging } from '@phosphor-icons/react/BellRinging';
import { PaperPlaneTilt } from '@phosphor-icons/react/PaperPlaneTilt';
import { Translate } from '@phosphor-icons/react/Translate';
import { Bug } from '@phosphor-icons/react/Bug';
import { Database } from '@phosphor-icons/react/Database';
import { DownloadSimple } from '@phosphor-icons/react/DownloadSimple';
import { Drop } from '@phosphor-icons/react/Drop';
import { Gauge } from '@phosphor-icons/react/Gauge';
import { Info } from '@phosphor-icons/react/Info';
import { ArrowsClockwise } from '@phosphor-icons/react/ArrowsClockwise';
import { Sword } from '@phosphor-icons/react/Sword';
import { UploadSimple } from '@phosphor-icons/react/UploadSimple';
import { Vibrate } from '@phosphor-icons/react/Vibrate';
import { useEffect, useRef, useState } from 'react';
import { GlassSlider, GlassSwitch, IconTile, Sheet, Stepper, useConfirm, useToast } from '../glass/ui';
import { exportBackup, exportArchive, haptic, isNative } from '../lib/native';
import { listBackups, readBackup, type BackupInfo } from '../lib/persist';
import { askNotifications, notificationsAllowed } from '../lib/reminders';
import { fullDate } from '../lib/date';
import type { Reminders as RemindersT } from '../lib/store';
import { perfStats, perfTier, setTier } from '../lib/perf';
import { currentVersion,updateChannel,setUpdateChannel,type Channel } from '../lib/updater';
import { VersionNews } from '../components/VersionNews';
import { getState, replaceState, update, useSaveError, useStore } from '../lib/store';
import { pl } from '../lib/text';
import { ActivityBotSheet } from '../components/ActivityBot';
import { LOC, langPref, setLang, type LangPref } from '../lib/i18n';
import { GlassLab } from '../components/DesignSystem';

declare const __APP_VERSION__: string;

export function Settings({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useStore((x) => x.settings);
  // a string selector: Settings no longer re-renders on every water tap / keystroke elsewhere
  const counts = useStore((x) => `${x.sessions.length}|${x.water.length}|${x.notes.length}|${x.protocols.length}`).split('|').map(Number);
  const saveError = useSaveError();
  const toast = useToast();
  const confirm = useConfirm();
  const file = useRef<HTMLInputElement>(null);

  return (
    <Sheet open={open} onClose={onClose} height="full" title="Ajustes">
      <label className="lbl">Perfil</label>
      <input className="field" value={s.name} maxLength={40} placeholder="Para a saudação"
        onChange={(e) => update((x) => { x.settings.name = e.target.value; })} />

      <label className="lbl">Meta de água</label>
      <div className="card" style={{ padding: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <IconTile color="#0A84FF"><Drop size={18} color="#fff" /></IconTile>
          <span style={{ flex: 1, fontWeight: 500 }}>Meta diária</span>
          <span className="mono" style={{ fontWeight: 700 }}>{(s.waterGoal / 1000).toFixed(2).replace('.', LOC === 'pt-BR' ? ',' : '.')} L</span>
        </div>
        <GlassSlider label="Meta diária de água" value={s.waterGoal} min={1000} max={6000} step={250} accent="#64D2FF"
          onValueChange={(v) => update((x) => { x.settings.waterGoal = v; })} />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span className="footnote">Copo padrão (botão grande)</span>
          <Stepper value={s.cupSize} min={50} max={2000} step={50} suffix=" ml" onChange={(v) => update((x) => { x.settings.cupSize = v; })} />
        </div>
        <div className="footnote" style={{ marginTop: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}><span>Atalhos: {s.presets.join(' · ')} ml</span>
          <button className="pill" style={{ height: 30, fontSize: 13, flex: 'none' }} onClick={() => update((x) => { x.settings.presets = [150, 250, 350, 500]; })}>Restaurar</button>
        </div>
      </div>

      <label className="lbl">Meta de treino</label>
      <div className="group">
        <div className="row">
          <IconTile color="#30D158"><Sword size={18} color="#fff" /></IconTile>
          <span className="grow title wrap">Dias por semana</span>
          <Stepper value={s.trainingGoalWeek} min={1} max={7} onChange={(v) => update((x) => { x.settings.trainingGoalWeek = v; })} />
        </div>
      </div>

      <label className="lbl">Notificações e lembretes</label>
      <Reminders />

      <label className="lbl">Aparência e conforto</label>
      <div className="group">
        <div className="row">
          <IconTile color="#FF9F0A"><Vibrate size={18} color="#fff" /></IconTile>
          <span className="grow title">Vibração (háptico)</span>
          <GlassSwitch label="Vibração" checked={s.haptics} onCheckedChange={(v) => update((x) => { x.settings.haptics = v; })} />
        </div>
        <div className="row" style={{ flexWrap: 'wrap', rowGap: 10 }}>
          <IconTile color="#0A84FF"><Translate size={18} color="#fff" /></IconTile>
          <span className="grow"><div className="title">Idioma</div><div className="sub">{langPref() === 'en' ? 'English' : 'Português'}</div></span>
          <div style={{ display: 'flex', gap: 6, width: '100%' }} role="radiogroup" aria-label="Idioma">
            {([['pt', 'Português'], ['en', 'English']] as [LangPref, string][]).map(([v, l]) => {
              const on = (langPref() === 'en' ? 'en' : 'pt') === v;
              return <button key={v} role="radio" aria-checked={on} className={'pill' + (on ? ' on' : '')} style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => { if (!on) { haptic.light(); setLang(v); } }}>{l}</button>;
            })}
          </div>
        </div>
      </div>
      <GlassLab />
      <label className="lbl">Desempenho e versão</label>
      <div className="group">
        <PerfRow />
        <button className="row" onClick={async()=>{
         const name='selftest_'+crypto.randomUUID(),value=crypto.randomUUID();
         try{
          const cap=await storageCapabilities();
          if(!isNative){toast('Diagnóstico nativo disponível no Android');return}
          await vault.set(name,value);
          if(await vault.get(name)!==value)throw Error();
          await vault.remove(name);
          if(await vault.get(name)!==null)throw Error();
          toast('SQLite '+cap.version+' · '+(cap.fts5?'FTS5':cap.fts4?'FTS4':'sem FTS')+(cap.trigram?' · trigram':'')+' · Cofre verificado');
         }catch{toast('Não foi possível confirmar o banco e o cofre.')}finally{if(isNative)await vault.remove(name).catch(()=>{})}
        }}>Diagnóstico do banco e do cofre</button>
        <details className="row" style={{display:'block'}}><summary>Sobre o Cinema</summary><p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p><small>Dados de onde assistir: JustWatch</small></details>
        <VersionRow />
        <ChannelRow />
        <VersionNews manual />
      </div>

      <label className="lbl">Integrações</label>
      <BotRow />

      <label className="lbl">Backup e dados</label>
      <div className="group">
        <button className="row" onClick={async () => {
          try {
            const name = await exportArchive(encodeLegacy(snapshotLegacy({...getState()})));
            haptic.success(); toast('Backup gerado: ' + name);
          } catch (e) { toast('Falha ao exportar: ' + (e instanceof Error ? e.message : '')); }
        }}>
          <IconTile color="#0A84FF"><DownloadSimple size={18} color="#fff" /></IconTile>
          <span className="grow title">Exportar backup (.812bak)</span>
        </button>
        <button className="row" onClick={() => file.current?.click()}>
          <IconTile color="#30D158"><UploadSimple size={18} color="#fff" /></IconTile>
          <span className="grow title">Importar backup</span>
        </button>
        <ServiceStatus/>
        <button className="row" onClick={() => window.dispatchEvent(new Event('app:errors'))}>
          <IconTile color="#FF453A"><Bug size={18} color="#fff" /></IconTile>
          <span className="grow title">Diagnóstico de erros</span>
          <span className="sub">{getReports().length || 'nenhum'}</span>
        </button>
        <button className="row" onClick={async()=>{
          try {await exportBackup(await diagnostics(),true);toast('Relatório gerado');}
          catch {toast('Falha ao gerar diagnóstico');}
        }}>
          <IconTile color="#53535b"><DownloadSimple size={18} color="#fff"/></IconTile>
          <span className="grow"><div className="title">Baixar diagnóstico</div><div className="sub">Rede, envios, falhas e recuperações · sem mensagens</div></span>
        </button>
        {isNative && <AutoBackups open={open} />}
        <div className="row">
          <IconTile color="#8E8E93"><Database size={18} color="#fff" /></IconTile>
          <span className="grow sub" style={{ whiteSpace: 'normal' }}>
            {pl(counts[0], 'treino', 'treinos')} · {pl(counts[1], 'registro', 'registros')} de água · {pl(counts[2], 'nota', 'notas')} · {pl(counts[3], 'protocolo', 'protocolos')}
            {saveError ? ` · ERRO AO SALVAR: ${saveError}` : ' · salvo no aparelho'}
          </span>
        </div>
      </div>
      <input ref={file} type="file" accept="application/json,.json,.812bak,application/zip" hidden onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        try {
          const archived=f.name.toLowerCase().endsWith('.812bak')?decodeLegacy(await f.arrayBuffer()):null;
          const data = archived?.state??JSON.parse(await f.text());
          if (typeof data !== 'object' || data === null || data.v !== 1) throw new Error('arquivo não é um backup do Misanthropy');
          if (await confirm({ title: 'Substituir dados?', message: archived?`O backup contém ${Object.keys(archived.legacy).length} conjuntos de dados legados. Os dados atuais serão trocados pelos do backup; credenciais não são importadas.`:'Os dados atuais serão trocados pelos do backup.', confirm: 'Importar', destructive: true })) {
            if(archived)restoreLegacy(archived);
            replaceState(data);
            haptic.success(); toast('Backup restaurado');
          }
        } catch (err) { toast('Backup inválido: ' + (err instanceof Error ? err.message : '')); }
      }} />

      <button className="pill big wide danger" style={{ marginTop: 22 }} onClick={async () => {
        if (await confirm({ title: 'Apagar TUDO?', message: 'Treinos, água, notas, protocolos e ajustes. Sem volta. Exporte um backup antes.', confirm: 'Apagar tudo', destructive: true })) {
          replaceState({});
          toast('Dados apagados');
        }
      }}>Apagar todos os dados</button>

      <div className="card" style={{ marginTop: 22, display: 'flex', gap: 12 }}>
        <Info size={20} color="var(--label2)" />
        <div className="footnote">
          Misanthropy · v{__APP_VERSION__}. Ícones Lucide (ISC). Fontes Inter e Source Serif 4 (OFL).
          Tudo fica salvo só no seu aparelho; a pesquisa consulta Reddit, Google, Yahoo, Brave, Mojeek, DuckDuckGo, Europe PMC, PubMed, Wikipedia e YouTube diretamente.
        </div>
      </div>
    </Sheet>
  );
}

const LBL = { color: 'var(--label2)', fontSize: 13.5, whiteSpace: 'nowrap' } as const;
const TIME_FIELD = { background: 'var(--fill)', border: 0, borderRadius: 12, height: 36, padding: '0 8px', minWidth: 0, fontWeight: 600, fontVariantNumeric: 'tabular-nums' } as const;

/** Local reminders: water (smart interval, stops at the goal), training, protocol times. */
function Reminders() {
  const r = useStore((x) => x.settings.reminders);
  const toast = useToast();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  useEffect(() => { notificationsAllowed().then(setAllowed); }, []);
  const set = async (p: Partial<RemindersT>) => {
    const turningOn = Object.values(p).some((v) => v === true);
    if (turningOn && isNative && !(await notificationsAllowed())) {
      const ok = await askNotifications();
      setAllowed(ok);
      if (!ok) { toast('Permita notificações do Misanthropy nas configurações do Android'); return; }
    }
    update((x) => { Object.assign(x.settings.reminders, p); });
  };
  const time = (v: string, on: (v: string) => void, label: string) => (
    <input type="time" aria-label={label} value={v} style={TIME_FIELD}
      onChange={(e) => /^\d{2}:\d{2}$/.test(e.target.value) && on(e.target.value)} />
  );
  return (
    <div className="group">
      <div className="row">
        <IconTile color="#0A84FF"><Drop size={18} color="#fff" /></IconTile>
        <span className="grow"><div className="title">Beber água</div><div className="sub">Para sozinho quando bate a meta</div></span>
        <GlassSwitch label="Lembrete de água" checked={r.water} onCheckedChange={(v) => set({ water: v })} />
      </div>
      {r.water && (
        <div className="row plain" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 8 }}>
          <span style={LBL}>Horário</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {time(r.waterStart, (v) => set({ waterStart: v }), 'Início dos lembretes de água')}
            <span style={LBL}>às</span>
            {time(r.waterEnd, (v) => set({ waterEnd: v }), 'Fim dos lembretes de água')}
          </span>
          <span style={LBL}>Intervalo</span>
          <span style={{ display: 'flex' }}>
            <Stepper value={r.waterEvery} min={30} max={240} step={15} suffix=" min" onChange={(v) => set({ waterEvery: v })} />
          </span>
        </div>
      )}
      <div className="row">
        <IconTile color="#30D158"><Sword size={18} color="#fff" /></IconTile>
        <span className="grow"><div className="title">Treino do dia</div><div className="sub">Só se você ainda não registrou</div></span>
        <GlassSwitch label="Lembrete de treino" checked={r.training} onCheckedChange={(v) => set({ training: v })} />
      </div>
      {r.training && (
        <div className="row plain" style={{ justifyContent: 'space-between' }}>
          <span style={LBL}>Avisar às</span>
          {time(r.trainingAt, (v) => set({ trainingAt: v }), 'Horário do lembrete de treino')}
        </div>
      )}
      <div className="row">
        <IconTile color="#BF5AF2"><BellRinging size={18} color="#fff" /></IconTile>
        <span className="grow"><div className="title">Protocolos</div><div className="sub">Horários definidos em cada protocolo</div></span>
        <GlassSwitch label="Lembretes de protocolos" checked={r.protocols} onCheckedChange={(v) => set({ protocols: v })} />
      </div>
      {isNative && allowed === false && (r.water || r.training || r.protocols) && (
        <button className="row" onClick={async () => setAllowed(await askNotifications())}>
          <span className="grow sub" style={{ color: 'var(--orange)', whiteSpace: 'normal' }}>Notificações bloqueadas no Android. Toque para permitir.</span>
        </button>
      )}
    </div>
  );
}

/** The last 14 daily snapshots kept on the device; any of them can be restored. */
function AutoBackups({ open }: { open: boolean }) {
  const [list, setList] = useState<BackupInfo[]>([]);
  const [show, setShow] = useState(false);
  const confirm = useConfirm();
  const toast = useToast();
  useEffect(() => { if (open) listBackups().then(setList); }, [open]);
  return (
    <>
      <button className="row" onClick={() => setShow((v) => !v)}>
        <IconTile color="#FF9F0A"><Archive size={18} color="#fff" /></IconTile>
        <span className="grow"><div className="title">Backups automáticos</div>
          <div className="sub">{list.length ? `${pl(list.length, 'cópia diária', 'cópias diárias')} · última ${fullDate(list[0].date).toLowerCase()}` : 'uma cópia por dia, últimos 14 dias'}</div></span>
      </button>
      {show && list.map((b) => (
        <button key={b.name} className="row plain" onClick={async () => {
          if (!(await confirm({ title: `Restaurar ${fullDate(b.date)}?`, message: 'Os dados atuais serão trocados por essa cópia.', confirm: 'Restaurar', destructive: true }))) return;
          try { replaceState(await readBackup(b.name)); haptic.success(); toast('Backup restaurado'); }
          catch { toast('Não consegui ler essa cópia'); }
        }}>
          <span className="grow title mono" style={{ fontSize: 15 }}>{fullDate(b.date)}</span>
          <span className="caption">{b.size ? `${Math.max(1, Math.round(b.size / 1024))} KB` : ''}</span>
        </button>
      ))}
    </>
  );
}

/** Automatic diagnosis: what the frame watchdog measured on this phone and which glass tier it picked. */
function BotRow() {
  const [open, setOpen] = useState(false);
  return (
    <div className="group">
      <button className="row" style={{ width: '100%', textAlign: 'left' }} onClick={() => setOpen(true)}>
        <IconTile color="#2AABEE"><PaperPlaneTilt size={18} color="#fff" /></IconTile>
        <span className="grow"><div className="title">Telegram ao vivo</div><div className="sub">Seu bot conta o que você faz no app, em inglês</div></span>
      </button>
      <ActivityBotSheet open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

function PerfRow() {
  const [, force] = useState(0);
  const st = perfStats();
  const tier = perfTier();
  return (
    <div className="row">
      <IconTile color="#30D158"><Gauge size={18} color="#fff" /></IconTile>
      <span className="grow">
        <div className="title">Fluidez · {tier === 'full' ? 'completa' : 'leve'}</div>
        <div className="sub">{st ? `quadro típico ${st.p50} ms · pior 5% ${st.p95} ms${st.reason ? ' · ' + st.reason : ''}` : 'medindo enquanto você rola a tela'}</div>
      </span>
      {tier === 'lite' && <button className="pill" onClick={() => { setTier('full'); force((n) => n + 1); }}>Refazer</button>}
    </div>
  );
}

function VersionRow() {
  const [v, setV] = useState('');
  useEffect(() => { currentVersion().then((c) => setV(c.version)); }, []);
  return (
    <button className="row" onClick={() => window.dispatchEvent(new Event('update:check'))}>
      <IconTile color="#8E8E93"><ArrowsClockwise size={18} color="#fff" /></IconTile>
      <span className="grow"><div className="title">Procurar atualização</div><div className="sub">Misanthropy v{v || '…'}</div></span>
    </button>
  );
}

function ChannelRow(){
 const [channel,setChannel]=useState(updateChannel);
 return <div className="row" style={{display:'block'}}><div className="title">Canal de atualização</div><div role="radiogroup" aria-label="Canal de atualização" style={{display:'flex',gap:6,margin:'10px 0'}}>{(['stable','beta'] as Channel[]).map(c=><button key={c} role="radio" aria-checked={channel===c} className={'pill'+(channel===c?' on':'')} onClick={()=>{setUpdateChannel(c);setChannel(c);}}>{c==='stable'?'Estável':'Beta'}</button>)}</div><p className="footnote">Beta recebe a versão após os testes automáticos; Estável só depois de promovida.</p></div>;
}
