import { useEffect, useMemo, useState } from 'react';
import { Robot as Bot } from '@phosphor-icons/react/Robot';
import { ArrowSquareOut as ExternalLink } from '@phosphor-icons/react/ArrowSquareOut';
import { Eye } from '@phosphor-icons/react/Eye';
import { EyeSlash as EyeOff } from '@phosphor-icons/react/EyeSlash';
import { ArrowsClockwise as RefreshCw } from '@phosphor-icons/react/ArrowsClockwise';
import { PaperPlaneTilt as Send } from '@phosphor-icons/react/PaperPlaneTilt';
import { LinkBreak as Unlink } from '@phosphor-icons/react/LinkBreak';
import { GlassSwitch, Sheet, useConfirm, useToast } from '../glass/ui';
import { haptic, openUrl } from '../lib/native';
import { useStore } from '../lib/store';
import { formatDigest, sampleEvents } from '../lib/activityFormat';
import {
  activityErrorText, linkBot, refreshActivityStatus, sendActivityTest, setActivityEnabled, unlinkBot, useActivityStatus, uxTelegram,
} from '../lib/activity';
import './activity.css';

const STEPS: { title: string; body: string }[] = [
  { title: 'Crie um bot', body: 'No Telegram, abra o @BotFather, mande /newbot e escolha um nome. Ele responde com um token.' },
  { title: 'Cole o token', body: 'Copie o token (algo como 123456:ABC…) e cole no campo abaixo.' },
  { title: 'Diga oi ao bot', body: 'Abra o seu bot novo pelo link que o BotFather mandou e envie /start. É assim que ele descobre para quem escrever.' },
  { title: 'Vincule', body: 'Toque em Vincular. Chega um "Void link established ✓" no Telegram.' },
];

/** Settings page for the activity feed bot: link the user's own Telegram bot, toggle, test, preview. */
export function ActivityBotSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const status = useActivityStatus();
  const name = useStore((s) => s.settings.name);
  const toast = useToast();
  const confirm = useConfirm();
  const [token, setToken] = useState('');
  const [show, setShow] = useState(false);
  const [chatId, setChatId] = useState('');
  const [busy, setBusy] = useState<'' | 'link' | 'test' | 'toggle' | 'unlink' | 'refresh'>('');
  const [error, setError] = useState('');

  const ux = useMemo(() => uxTelegram(token), [token]);
  const linked = !!status?.linked;
  const preview = useMemo(
    () => formatDigest(sampleEvents(Date.now(), -new Date().getTimezoneOffset()), { name: name.trim() || 'You' }),
    [name, open], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // fresh status whenever the page opens (also picks up a link made on another install)
  useEffect(() => {
    if (!open || !status?.has_token) return;
    refreshActivityStatus().catch(() => {});
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (kind: typeof busy, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(kind); setError('');
    try { await fn(); if (ok) { haptic.success(); toast(ok); } } catch (e) { haptic.warn(); setError(activityErrorText(e)); } finally { setBusy(''); }
  };

  const link = () => run('link', async () => { await linkBot(token, chatId); setToken(''); setChatId(''); }, 'Bot vinculado');
  const unlink = async () => {
    if (!(await confirm({ title: 'Desvincular o bot?', message: 'O token sai do servidor e o histórico de eventos é apagado. O bot continua existindo no Telegram.', confirm: 'Desvincular', destructive: true }))) return;
    await run('unlink', unlinkBot, 'Bot desvinculado');
  };

  return (
    <Sheet open={open} onClose={onClose} title="Bot de atividade" height="full" solid>
      <div className="ab">
        <div className="ab-hero">
          <div className="ab-hero-icon"><Bot size={26} /></div>
          <div>
            <div className="ab-hero-title">Seu feed ao vivo no Telegram</div>
            <div className="ab-hero-sub">
              Um bot seu conta, em inglês, o que você faz no app: água, treinos, protocolos, notas, ferramentas do Void, música e erros.
              O servidor monta um resumo bonito e envia; o celular não fala com o Telegram.
            </div>
          </div>
        </div>

        {status?.has_token && (
          <section className="ab-card ab-status">
            <div className="ab-status-head">
              <span className={'ab-dot ' + (linked ? (status.enabled === false ? 'off' : status.last_error ? 'warn' : 'on') : 'warn')} />
              <div className="ab-status-title">
                {linked ? (status.enabled === false ? 'Vinculado · pausado' : 'Vinculado') : 'Falta o chat'}
                {status.bot_username && (
                  <button type="button" className="ab-link" onClick={() => openUrl('https://t.me/' + status.bot_username)}>
                    @{status.bot_username} <ExternalLink size={12} />
                  </button>
                )}
              </div>
              {linked && (
                <GlassSwitch label="Enviar atividade" checked={status.enabled !== false}
                  onCheckedChange={(v) => void run('toggle', () => setActivityEnabled(v))} />
              )}
            </div>
            <dl className="ab-facts">
              {status.chat_id && <><dt>Chat</dt><dd className="mono">{status.chat_name ? `${status.chat_name} · ` : ''}{status.chat_id}</dd></>}
              {status.display_name && <><dt>Nome</dt><dd>{status.display_name}</dd></>}
              {!!status.pending && <><dt>Na fila</dt><dd className="mono">{status.pending}</dd></>}
              {status.last_sent_at && <><dt>Último envio</dt><dd>{new Date(status.last_sent_at).toLocaleString()}</dd></>}
              {status.last_error && <><dt>Último erro</dt><dd className="ab-err-text">{status.last_error}</dd></>}
            </dl>
            <div className="ab-actions">
              {linked && (
                <button type="button" className="ab-btn" disabled={!!busy} onClick={() => void run('test', sendActivityTest, 'Teste enviado ao Telegram')}>
                  <Send size={15} /> {busy === 'test' ? 'Enviando…' : 'Enviar teste'}
                </button>
              )}
              <button type="button" className="ab-btn" disabled={!!busy} aria-label="Atualizar status" onClick={() => void run('refresh', refreshActivityStatus)}>
                <RefreshCw size={15} className={busy === 'refresh' ? 'ab-spin' : undefined} />
              </button>
              <button type="button" className="ab-btn danger" disabled={!!busy} onClick={() => void unlink()}>
                <Unlink size={15} /> Desvincular
              </button>
            </div>
          </section>
        )}

        {!linked && (
          <>
            <ol className="ab-steps">
              {STEPS.map((s, i) => (
                <li key={s.title}>
                  <span className="ab-step-n">{i + 1}</span>
                  <div><b>{s.title}</b><p>{s.body}</p></div>
                </li>
              ))}
            </ol>
            <button type="button" className="ab-link ab-father" onClick={() => openUrl('https://t.me/BotFather')}>
              Abrir o @BotFather <ExternalLink size={12} />
            </button>

            <label className="lbl" htmlFor="ab-token">Token do bot</label>
            <div className="ab-token">
              <input id="ab-token" className="field mono" type={show ? 'text' : 'password'} value={token} placeholder="123456789:AA…"
                autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(e) => setToken(e.target.value)} />
              <button type="button" className="ab-eye" aria-label={show ? 'Esconder token' : 'Mostrar token'} onClick={() => setShow(!show)}>
                {show ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            {ux.same && (
              <p className="ab-note">
                É o mesmo bot das Conexões UX. Como o app já lê esse bot, o chat vem do que o app já recebeu
                {ux.chatId ? ` (chat ${ux.chatId})` : ''}, sem uma segunda leitura no servidor.
              </p>
            )}
            <details className="ab-adv">
              <summary>ID do chat (opcional)</summary>
              <input className="field mono" inputMode="numeric" value={chatId} placeholder="ex.: 123456789" onChange={(e) => setChatId(e.target.value.replace(/[^\d-]/g, ''))} />
              <p className="ab-note">Só se o bot usa webhook ou se você quer outro chat. Em branco, o servidor acha a conversa em que você mandou /start.</p>
            </details>
            <button type="button" className="btn-beige ab-go" disabled={!token.trim() || !!busy} onClick={() => void link()}>
              {busy === 'link' ? 'Vinculando…' : 'Vincular'}
            </button>
          </>
        )}

        {error && <div className="ab-error" role="alert">{error}</div>}

        <label className="lbl">Prévia de um resumo</label>
        <div className="ab-tg">
          <div className="ab-tg-bubble" dangerouslySetInnerHTML={{ __html: preview }} />
          <div className="ab-tg-meta">no máximo uma mensagem a cada 15 s · silenciosa, exceto erros</div>
        </div>

        <p className="ab-foot">
          O token fica só no servidor e nunca volta para o app. Eventos ficam guardados por 7 dias e saem em lotes
          (a cada 20 s, ao sair do app ou com 15 na fila). Com o bot desligado ou desvinculado, nada é enviado.
        </p>
      </div>
    </Sheet>
  );
}
