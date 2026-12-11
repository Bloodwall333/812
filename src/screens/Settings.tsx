import { Database, Download, Droplet, Gauge, Info, RefreshCw, Sparkles, Swords, Upload, Vibrate } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { GlassSlider, GlassSwitch, IconTile, Sheet, Stepper, useConfirm, useToast } from '../glass/ui';
import { exportBackup, haptic } from '../lib/native';
import { perfStats, perfTier, setTier } from '../lib/perf';
import { currentVersion } from '../lib/updater';
import { getState, replaceState, update, useSaveError, useStore } from '../lib/store';
import { pl } from '../lib/text';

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
      <label className="lbl">Seu nome</label>
      <input className="field" value={s.name} maxLength={40} placeholder="Para a saudação"
        onChange={(e) => update((x) => { x.settings.name = e.target.value; })} />

      <label className="lbl">Água</label>
      <div className="card" style={{ padding: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <IconTile color="#0A84FF"><Droplet size={18} color="#fff" /></IconTile>
          <span style={{ flex: 1, fontWeight: 500 }}>Meta diária</span>
          <span className="mono" style={{ fontWeight: 700 }}>{(s.waterGoal / 1000).toFixed(2).replace('.', ',')} L</span>
        </div>
        <GlassSlider label="Meta diária de água" value={s.waterGoal} min={1000} max={6000} step={250} accent="#64D2FF"
          onValueChange={(v) => update((x) => { x.settings.waterGoal = v; })} />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span className="footnote">Copo padrão (botão grande)</span>
          <Stepper value={s.cupSize} min={50} max={2000} step={50} suffix=" ml" onChange={(v) => update((x) => { x.settings.cupSize = v; })} />
        </div>
        <div className="footnote" style={{ marginTop: 12 }}>Atalhos: {s.presets.join(' · ')} ml
          <button className="pill" style={{ height: 28, marginLeft: 8, fontSize: 13 }} onClick={() => update((x) => { x.settings.presets = [150, 250, 350, 500]; })}>Restaurar</button>
        </div>
      </div>

      <label className="lbl">Treino</label>
      <div className="group">
        <div className="row">
          <IconTile color="#30D158"><Swords size={18} color="#fff" /></IconTile>
          <span className="grow title">Dias por semana</span>
          <Stepper value={s.trainingGoalWeek} min={1} max={7} onChange={(v) => update((x) => { x.settings.trainingGoalWeek = v; })} />
        </div>
      </div>

      <label className="lbl">Experiência</label>
      <div className="group">
        <div className="row">
          <IconTile color="#BF5AF2"><Sparkles size={18} color="#fff" /></IconTile>
          <span className="grow"><div className="title">Refração Liquid Glass</div><div className="sub">Desligue se o aparelho esquentar</div></span>
          <GlassSwitch label="Refração Liquid Glass" checked={s.glass === 'max'} onCheckedChange={(v) => update((x) => { x.settings.glass = v ? 'max' : 'balanced'; })} />
        </div>
        <div className="row">
          <IconTile color="#FF9F0A"><Vibrate size={18} color="#fff" /></IconTile>
          <span className="grow title">Vibração (háptico)</span>
          <GlassSwitch label="Vibração" checked={s.haptics} onCheckedChange={(v) => update((x) => { x.settings.haptics = v; })} />
        </div>
        <PerfRow />
        <VersionRow />
      </div>

      <label className="lbl">Dados</label>
      <div className="group">
        <button className="row" onClick={async () => {
          try {
            const name = await exportBackup(JSON.stringify(getState(), null, 1));
            haptic.success(); toast('Backup gerado: ' + name);
          } catch (e) { toast('Falha ao exportar: ' + (e instanceof Error ? e.message : '')); }
        }}>
          <IconTile color="#0A84FF"><Download size={18} color="#fff" /></IconTile>
          <span className="grow title">Exportar backup (.json)</span>
        </button>
        <button className="row" onClick={() => file.current?.click()}>
          <IconTile color="#30D158"><Upload size={18} color="#fff" /></IconTile>
          <span className="grow title">Importar backup</span>
        </button>
        <div className="row">
          <IconTile color="#8E8E93"><Database size={18} color="#fff" /></IconTile>
          <span className="grow sub" style={{ whiteSpace: 'normal' }}>
            {pl(counts[0], 'treino', 'treinos')} · {pl(counts[1], 'registro', 'registros')} de água · {pl(counts[2], 'nota', 'notas')} · {pl(counts[3], 'protocolo', 'protocolos')}
            {saveError ? ` · ERRO AO SALVAR: ${saveError}` : ' · salvo no aparelho'}
          </span>
        </div>
      </div>
      <input ref={file} type="file" accept="application/json,.json" hidden onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        try {
          const data = JSON.parse(await f.text());
          if (typeof data !== 'object' || data === null || data.v !== 1) throw new Error('arquivo não é um backup do 812');
          if (await confirm({ title: 'Substituir dados?', message: 'Os dados atuais serão trocados pelos do backup.', confirm: 'Importar', destructive: true })) {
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
          812 · v{__APP_VERSION__}. Liquid Glass baseado em ui-layouts/uilayouts (licença MIT). Ícones Lucide (ISC). Fontes Inter e Source Serif 4 (OFL).
          Tudo fica salvo só no seu aparelho; a pesquisa consulta Reddit, Google, Yahoo, Brave, Mojeek, DuckDuckGo, Europe PMC, PubMed, Wikipedia e YouTube diretamente.
        </div>
      </div>
    </Sheet>
  );
}

/** Automatic diagnosis: what the frame watchdog measured on this phone and which glass tier it picked. */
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
      <IconTile color="#8E8E93"><RefreshCw size={18} color="#fff" /></IconTile>
      <span className="grow"><div className="title">Procurar atualização</div><div className="sub">812 v{v || '…'}</div></span>
    </button>
  );
}
