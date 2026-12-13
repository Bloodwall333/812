import { App as CapApp } from '@capacitor/app';
import { LocalNotifications } from '@capacitor/local-notifications';
import { todayKey } from './date';
import { isNative } from './native';
import { planReminders } from './reminderPlan';
import { getState, subscribe, uid, update } from './store';
import { tr } from './i18n';

/** Schedules the plan from reminderPlan.ts with the system and reacts to notification taps/actions. */
const RANGE = (id: number) => id >= 1000 && id < 3100;
let timer = 0;
let lastSig = '';

export async function notificationsAllowed() {
  if (!isNative) return false;
  try { return (await LocalNotifications.checkPermissions()).display === 'granted'; } catch { return false; }
}

export async function askNotifications() {
  if (!isNative) return false;
  try { return (await LocalNotifications.requestPermissions()).display === 'granted'; } catch { return false; }
}

async function sync() {
  if (!(await notificationsAllowed())) return;
  const plan = planReminders(getState());
  const sig = plan.map((p) => `${p.id}@${p.at}:${p.body}`).join('|');
  if (sig === lastSig) return;
  lastSig = sig;
  const pending = await LocalNotifications.getPending();
  const ours = pending.notifications.filter((n) => RANGE(n.id));
  if (ours.length) await LocalNotifications.cancel({ notifications: ours.map((n) => ({ id: n.id })) });
  if (!plan.length) return;
  await LocalNotifications.schedule({
    notifications: plan.slice(0, 60).map((p) => ({
      id: p.id, title: tr(p.title), body: tr(p.body), channelId: 'lembretes',
      schedule: { at: new Date(p.at), allowWhileIdle: true },
      actionTypeId: p.actionTypeId, smallIcon: 'ic_stat_misanthropy', iconColor: '#F2F2F7',
      extra: { kind: p.kind, ref: p.ref, date: p.date },
    })),
  });
}

export const scheduleSync = () => {
  if (!isNative) return;
  window.clearTimeout(timer);
  timer = window.setTimeout(() => { sync().catch(() => { lastSig = ''; }); }, 800);
};

export type NotifyNav = (target: 'home' | 'treino' | 'pesquisa' | 'chat' | 'perfil', toast?: string) => void;

let installed = false;
export async function installReminders(nav: NotifyNav) {
  if (!isNative || installed) return;
  installed = true;
  try {
    await LocalNotifications.createChannel({ id: 'social', name: tr('Menções'), description: tr('Quando alguém marca você no chat'), importance: 4, vibration: true });
    await LocalNotifications.createChannel({ id: 'lembretes', name: tr('Lembretes'), description: tr('Água, protocolos e treino'), importance: 4, vibration: true });
    await LocalNotifications.registerActionTypes({ types: [
      { id: 'water', actions: [{ id: 'drink', title: `+${getState().settings.cupSize} ml` }] },
      { id: 'protocol', actions: [{ id: 'done', title: tr('Apliquei') }] },
    ] });
  } catch { /* older systems */ }
  LocalNotifications.addListener('localNotificationActionPerformed', ({ actionId, notification }) => {
    const x = (notification.extra ?? {}) as { kind?: string; ref?: string; date?: string };
    if (x.kind === 'water') {
      if (actionId === 'drink') {
        const ml = getState().settings.cupSize;
        update((s) => { s.water.push({ id: uid(), t: Date.now(), ml }); });
        nav('home', `+${ml} ml registrado`);
      } else nav('home');
    } else if (x.kind === 'protocol') {
      if (actionId === 'done' && x.ref) {
        const day = x.date && x.date <= todayKey() ? x.date : todayKey();
        update((s) => { const p = s.protocols.find((y) => y.id === x.ref); if (p && !p.doses.includes(day)) p.doses = [...p.doses, day].sort(); });
        nav('home', 'Aplicação registrada');
      } else nav('home');
    } else if (x.kind === 'training') nav('treino');
    else if (x.kind === 'mention') nav('chat');
  });
  subscribe(scheduleSync);
  CapApp.addListener('resume', scheduleSync);
  scheduleSync();
}
