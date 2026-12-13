import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Browser } from '@capacitor/browser';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { getState } from './store';

export const isNative = Capacitor.isNativePlatform();

const hapticsOn = () => isNative && getState().settings.haptics;

export const haptic = {
  light: () => { if (hapticsOn()) Haptics.impact({ style: ImpactStyle.Light }).catch(() => {}); },
  medium: () => { if (hapticsOn()) Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {}); },
  heavy: () => { if (hapticsOn()) Haptics.impact({ style: ImpactStyle.Heavy }).catch(() => {}); },
  select: () => { if (hapticsOn()) Haptics.selectionChanged().catch(() => {}); },
  success: () => { if (hapticsOn()) Haptics.notification({ type: NotificationType.Success }).catch(() => {}); },
  warn: () => { if (hapticsOn()) Haptics.notification({ type: NotificationType.Warning }).catch(() => {}); },
};

export const UA =
  'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';

export interface HttpResult { status: number; data: unknown; url: string }

/**
 * Native HTTP (no CORS) on device, fetch in the browser. Always resolves or throws a clean Error,
 * and never hangs longer than `timeout`.
 */
export async function http(
  url: string,
  opts: { method?: 'GET' | 'POST' | 'PUT'; headers?: Record<string, string>; body?: string; timeout?: number; json?: boolean } = {},
): Promise<HttpResult> {
  const timeout = opts.timeout ?? 12000;
  const headers: Record<string, string> = { 'User-Agent': UA, 'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8', ...opts.headers };
  const work = (async (): Promise<HttpResult> => {
    if (isNative) {
      const r = await CapacitorHttp.request({
        url,
        method: opts.method ?? 'GET',
        headers,
        data: opts.body,
        connectTimeout: timeout,
        readTimeout: timeout,
        responseType: 'text',
      });
      let data: unknown = r.data;
      if (opts.json && typeof data === 'string') data = JSON.parse(data);
      return { status: r.status, data, url: r.url || url };
    }
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeout);
    try {
      const r = await fetch(url, {
        method: opts.method ?? 'GET',
        // the browser sets its own User-Agent; auth and content headers go through
        headers: { ...opts.headers, ...(opts.method && opts.method !== 'GET' ? { 'Content-Type': headers['Content-Type'] ?? 'application/x-www-form-urlencoded' } : null) },
        body: opts.body,
        signal: ctrl.signal,
      });
      const text = await r.text();
      return { status: r.status, data: opts.json ? JSON.parse(text) : text, url: r.url || url };
    } finally {
      clearTimeout(t);
    }
  })();
  const timer = new Promise<never>((_, rej) => setTimeout(() => rej(new Error('Tempo esgotado')), timeout + 1500));
  return Promise.race([work, timer]);
}

export async function openUrl(url: string) {
  if (!/^https?:\/\//i.test(url)) return;
  if (isNative) {
    try {
      await Browser.open({ url, toolbarColor: '#000000', presentationStyle: 'popover' });
      return;
    } catch { /* fall through */ }
  }
  window.open(url, '_blank', 'noopener');
}

export async function shareText(title: string, text: string, url?: string) {
  try {
    if (isNative) { await Share.share({ title, text, url, dialogTitle: title }); return true; }
    if (navigator.share) { await navigator.share({ title, text, url }); return true; }
    await navigator.clipboard?.writeText([text, url].filter(Boolean).join('\n'));
    return true;
  } catch {
    return false;
  }
}

/** Writes a JSON backup. On device it lands in Documents and opens the share sheet. */
export async function exportBackup(json: string) {
  const name = `812-backup-${new Date().toISOString().slice(0, 10)}.json`;
  if (isNative) {
    const res = await Filesystem.writeFile({ path: name, data: json, directory: Directory.Cache, encoding: Encoding.UTF8 });
    try { await Share.share({ title: 'Backup Misanthropy', files: [res.uri], dialogTitle: 'Salvar backup' }); } catch { /* user closed */ }
    try {
      await Filesystem.writeFile({ path: name, data: json, directory: Directory.Documents, encoding: Encoding.UTF8 });
    } catch { /* Documents may be restricted; the share sheet copy is enough */ }
    return name;
  }
  const blob = new Blob([json], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return name;
}
