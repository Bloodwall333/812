import { sb, getSocial, resetIdentityCache, SB_URL, SB_KEY } from './social';
import { isNative } from './native';

const pendingKey = '812.google.started';
const callback = 'app812://auth/google';
let exchanging = false;

export function callbackCode(raw: string, started: number, now: number, target = callback) {
  const url = new URL(raw);
  if (!Number.isFinite(started) || started <= 0 || now < started || now - started > 600000 ||
      raw.split('?')[0] !== target || url.hash || url.searchParams.has('error') ||
      url.searchParams.getAll('code').length !== 1) return null;
  return url.searchParams.get('code') || null;
}

export async function startGoogle(link: boolean) {
  const response = await fetch(SB_URL + '/auth/v1/settings', {
    headers: { apikey: SB_KEY }, signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw Error();
  if (!(await response.json()).external?.google) return 'Login Google ainda não ativado neste aplicativo.';
  const options = { redirectTo: isNative ? callback : location.origin + '/', skipBrowserRedirect: true };
  const request = { provider: 'google' as const, options };
  const {data, error} = link ? await sb.auth.linkIdentity(request) : await sb.auth.signInWithOAuth(request);
  if (error || !data.url) return link ? 'Não foi possível vincular este perfil. Seu acesso atual foi mantido.' : 'Não foi possível iniciar o login.';
  localStorage.setItem(pendingKey, String(Date.now()));
  if (isNative) await (await import('@capacitor/browser')).Browser.open({url:data.url});
  else location.assign(data.url);
}

export async function finishGoogle(raw: string) {
  if (exchanging || !localStorage.getItem(pendingKey)) return;
  const code = callbackCode(raw, Number(localStorage.getItem(pendingKey)), Date.now(), isNative ? callback : location.origin + '/');
  if (!isNative) history.replaceState(null,'','/');
  if (!code) return 'Login cancelado ou expirado.';
  exchanging = true;
  try {
    const {error, data} = await sb.auth.exchangeCodeForSession(code);
    if (error || !data.session) throw Error();
    resetIdentityCache();
    location.reload();
  } catch { return 'O login não foi concluído. Tente novamente.'; }
  finally { localStorage.removeItem(pendingKey); exchanging = false; }
}

export async function leaveGoogle() {
  if (isNative && import.meta.env.VITE_FCM === '1') {
    const {PushNotifications} = await import('@capacitor/push-notifications');
    await PushNotifications.unregister().catch(()=>{});
  }
  const {error} = await sb.auth.signOut({scope:'local'});
  if (error) throw error;
  localStorage.removeItem(pendingKey);
  resetIdentityCache();
  location.reload();
}
export const hasGuestProfile = () => !!getSocial().me;
