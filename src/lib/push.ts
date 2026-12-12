import { isNative } from './native';

/**
 * Firebase Cloud Messaging for @mentions, so they arrive even with the app closed. Compiled in only
 * when the APK was built with a google-services.json (CI sets VITE_FCM=1); without it every call
 * here is a no-op and mentions fall back to the realtime + local-notification path.
 * The device token is claimed for the signed-in account through the mz_push_claim RPC; the
 * mz-push Edge Function does the sending.
 */
export const pushEnabled = isNative && import.meta.env.VITE_FCM === '1';
let active = false;
let started = false;
/** True once this device has an FCM token on the server: the system shows pushes, so skip local ones. */
export const pushActive = () => active;

export async function startPush(openChat: () => void) {
  if (!pushEnabled || started) return;
  started = true;
  try {
    const { PushNotifications } = await import('@capacitor/push-notifications');
    await PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
      if (notification.data?.kind === 'mention') openChat();
    });
    await PushNotifications.addListener('registration', async ({ value }) => {
      try {
        const s = await import('./social');
        await s.ensureSession();
        const { error } = await s.sb.rpc('mz_push_claim', { p_token: value, p_platform: 'android' });
        active = !error;
      } catch { active = false; }
    });
    await PushNotifications.addListener('registrationError', () => { active = false; });
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive === 'prompt' || perm.receive === 'prompt-with-rationale') perm = await PushNotifications.requestPermissions();
    if (perm.receive !== 'granted') return;
    await PushNotifications.register(); // FCM rotates tokens: 'registration' fires again and re-claims
  } catch { started = false; }
}
