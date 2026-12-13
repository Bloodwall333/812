import { App as CapApp } from '@capacitor/app';
import { LocalNotifications } from '@capacitor/local-notifications';
import { isNative } from './native';
import { pushActive, startPush } from './push';
import { tr } from './i18n';

/**
 * Background side of the public chat: keeps the realtime connection while the app is alive and
 * turns @mentions into notifications (system notification when the app is in the background,
 * a toast when it is open). Mentions that arrived while the app was closed are fetched on start
 * and on every resume. Only runs for people who already created a profile.
 */
type Toast = (text: string, action?: { label: string; run: () => void }) => void;
let started = false;
let running = false;

export async function bootSocial(toast: Toast, openChat: () => void) {
  if (running || !localStorage.getItem('misanthropy.auth')) return; // never joined: no account, no traffic
  running = true;
  const s = await import('./social');
  const me = s.getSocial().me?.id && s.getSocial().meLoaded ? s.getSocial().me : await s.loadMe().catch(() => null);
  if (!me) { running = false; return; }
  const label = (m: import('./social').PubMsg) => {
    const p = s.getSocial().profiles[m.user_id];
    const who = p?.nickname ?? 'Alguém';
    const raw = m.kind === 'text' ? (m.body ?? '').replace(/^(\s*@[a-z0-9_.]+)+\s*/i, '').slice(0, 140) : '';
    const what = m.kind === 'text' ? (raw ? `marcou você: ${raw}` : 'marcou você') : m.kind === 'image' ? 'marcou você numa foto' : m.kind === 'video' ? 'marcou você num vídeo' : 'marcou você num áudio';
    return { title: who === 'Alguém' ? tr(who) : who, body: tr(what) };
  };
  const notify = async (m: import('./social').PubMsg) => {
    await s.fetchProfiles([m.user_id]).catch(() => {});
    const { title, body } = label(m);
    if (isNative && document.hidden) {
      if (pushActive()) return; // FCM already shows it as a system notification
      let h = 0; for (const c of m.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
      LocalNotifications.schedule({ notifications: [{
        id: 5000 + (h % 4000), title, body, channelId: 'social', smallIcon: 'ic_stat_misanthropy', iconColor: '#F2F2F7', extra: { kind: 'mention' },
      }] }).catch(() => {});
    } else {
      toast(`${title} ${body}`, { label: 'Ver', run: openChat });
    }
  };
  startPush(openChat);
  await s.connectChat(notify).catch(() => {});
  const missed = async () => {
    const list = await s.missedMentions().catch(() => []);
    if (!list.length) return;
    if (list.length === 1) return notify(list[0]);
    const who = [...new Set(list.map((m) => s.getSocial().profiles[m.user_id]?.nickname).filter(Boolean))].slice(0, 3).join(', ');
    toast(`${list.length} menções no chat${who ? ` · ${who}` : ''}`, { label: 'Ver', run: openChat });
  };
  missed();
  if (started) return;
  started = true;
  if (isNative) CapApp.addListener('resume', () => { s.catchUp().catch(() => {}); missed(); });
  else document.addEventListener('visibilitychange', () => { if (!document.hidden) { s.catchUp().catch(() => {}); missed(); } });
}
