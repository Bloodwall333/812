import {metric,square} from './monitor';
import {youtubeVideoId,validVideoId} from './youtubeLinks';
import {YOUTUBE_INTEGRATION_ENABLED} from './features';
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

export interface HttpResult { status: number; data: unknown; url: string; headers?: Record<string, string> }

type HttpOpts = { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS'; headers?: Record<string, string>; body?: string; timeout?: number; json?: boolean };

const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

/** Errors worth one more try: the network dropped, the call timed out, or a 5xx sent a non-JSON page. */
export function isTransientHttpError(e: unknown): boolean {
  const x = e as { name?: string; message?: string; status?: number } | null;
  if (!x) return false;
  if (typeof x.status === 'number') return x.status >= 500;
  if (x.name === 'AbortError' || x.name === 'TimeoutError') return true; // our own timeout aborts fetch
  if (x.name === 'SyntaxError') return false; // a 2xx/4xx with a bad body: retrying returns the same body
  return /tempo esgotado|timed? ?out|failed to fetch|networkerror|network request failed|load failed|network connection was lost|socket|unknownhost|unable to resolve host|connect(ion)? ?(exception|refused|reset|abort)|econn|eai_again|err_(internet|network|connection|name)/i.test(x.message ?? '');
}

/**
 * Retry policy: only idempotent reads (GET/HEAD), only once, only for transient failures (network,
 * timeout) or a 5xx answer (but not 501, which will never work). A POST is never repeated: the first
 * one may have landed.
 */
export function shouldRetry(method: string, attempt: number, outcome: { status?: number; error?: unknown }): boolean {
  if (attempt > 0 || (method !== 'GET' && method !== 'HEAD')) return false;
  if (outcome.error !== undefined) return isTransientHttpError(outcome.error);
  return typeof outcome.status === 'number' && outcome.status >= 500 && outcome.status !== 501;
}

/** 250–750 ms: two phones retrying the same dead server do not hit it in lockstep. */
export const retryDelay = (rand = Math.random) => Math.round(250 + rand() * 500);

const parseBody = (text: unknown, status: number) => {
  if (typeof text !== 'string') return text;
  try { return JSON.parse(text); } catch (e) {
    if (status >= 400) Object.assign(e as object, { status }); // an HTML error page: let the retry policy see the 5xx
    throw e;
  }
};

async function httpOnce(url: string, opts: HttpOpts, timeout: number): Promise<HttpResult> {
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
      const data: unknown = opts.json ? parseBody(r.data, r.status) : r.data;
      return { status: r.status, data, url: r.url || url, headers: r.headers };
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
      const hs: Record<string, string> = {};
      r.headers.forEach((v, k) => { hs[k] = v; });
      return { status: r.status, data: opts.json ? parseBody(text, r.status) : text, url: r.url || url, headers: hs };
    } finally {
      clearTimeout(t);
    }
  })();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, rej) => { timer = setTimeout(() => rej(new Error('Tempo esgotado')), timeout + 1500); });
  try { return await Promise.race([work, limit]); } finally { clearTimeout(timer); }
}

/**
 * Native HTTP (no CORS) on device, fetch in the browser. Always resolves or throws a clean Error,
 * and never hangs longer than `timeout` per attempt. Offline it fails at once with "Sem conexão";
 * a GET/HEAD that hits a network error, a timeout or a 5xx is tried once more after a short jitter.
 */
export async function http(url: string, opts: HttpOpts = {}): Promise<HttpResult> {
  const timeout = opts.timeout ?? 12000;
  const method = opts.method ?? 'GET';
  for (let attempt = 0; ; attempt++) {
    if (offline()) throw new Error('Sem conexão');
    const began=performance.now();
    if(attempt)metric('retry',attempt);
    let res: HttpResult;
    try {
      res = await httpOnce(url, opts, timeout);
      metric('http',res.status,performance.now()-began);
    } catch (error) {
      metric('http', Number((error as {status?:number})?.status) || 0,performance.now()-began);
      if (offline()) throw new Error('Sem conexão');
      if (!shouldRetry(method, attempt, { error })) throw error;
      await new Promise((r) => setTimeout(r, retryDelay()));
      continue;
    }
    if (!shouldRetry(method, attempt, { status: res.status })) return res;
    await new Promise((r) => setTimeout(r, retryDelay()));
  }
}

export async function openYouTubeVideo(id:string,title?:string){
  if(!YOUTUBE_INTEGRATION_ENABLED||!validVideoId(id))return;
  if(isNative){
    try{await square.officialVideo({id,title});return}catch{/* internal browser player fallback, never a silent external redirect */}
  }
  window.dispatchEvent(new CustomEvent('812:youtube',{detail:id}));
}
export async function openUrl(url: string) {
  const video=YOUTUBE_INTEGRATION_ENABLED?youtubeVideoId(url):null;
  if(video){await openYouTubeVideo(video);return}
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
export async function exportBackup(json: string, diagnostic=false) {
  const name = diagnostic ? 'Misanthropy-diagnostico-'+Date.now()+'.json' : `812-backup-${new Date().toISOString().slice(0, 10)}.json`;
  if (isNative) {
    const res = await Filesystem.writeFile({ path: name, data: json, directory: Directory.Cache, encoding: Encoding.UTF8 });
    try { await Share.share({ title: diagnostic?'Diagnóstico Misanthropy':'Backup Misanthropy', files: [res.uri], dialogTitle: diagnostic?'Salvar diagnóstico':'Salvar backup' }); } catch { /* user closed */ }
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

/** Export a private backup ZIP; never send it to a remote service. */
export async function exportArchive(bytes:Uint8Array<ArrayBuffer>){
 const name='812-backup-'+new Date().toISOString().slice(0,10)+'.812bak';
 if(isNative){
  let raw='';for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384));
  const result=await Filesystem.writeFile({path:name,data:btoa(raw),directory:Directory.Cache});
  await Share.share({title:'Backup Misanthropy',files:[result.uri],dialogTitle:'Salvar backup'});
 }else{
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes],{type:'application/zip'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
 }
 return name;
}

/** a picked photo or video: the Blob for the browser, base64 for native HTTP */
export interface Media { blob: Blob; type: string; name: string; b64: string }
export async function toMedia(f: File): Promise<Media> {
  const b64 = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] ?? ''); r.onerror = () => rej(r.error); r.readAsDataURL(f); });
  return { blob: f, type: f.type || 'application/octet-stream', name: f.name || 'midia', b64 };
}

/**
 * Upload bytes: `file` alone is a raw body; `fields` + `fileKey` make a multipart form.
 * Native goes through CapacitorHttp (no CORS), the browser through fetch.
 */
export async function upload(url: string, o: { file: Media; headers?: Record<string, string>; fields?: Record<string, string>; fileKey?: string; timeout?: number }): Promise<HttpResult> {
  const timeout = o.timeout ?? 180000;
  const multipart = !!o.fileKey;
  if (isNative) {
    const r = await CapacitorHttp.request({
      url, method: 'POST', connectTimeout: timeout, readTimeout: timeout, responseType: 'text',
      headers: { 'User-Agent': UA, ...o.headers, 'Content-Type': multipart ? 'multipart/form-data' : o.file.type },
      dataType: multipart ? 'formData' : 'file',
      data: multipart
        ? [...Object.entries(o.fields ?? {}).map(([key, value]) => ({ type: 'string', key, value })),
          { type: 'base64File', key: o.fileKey, value: o.file.b64, fileName: o.file.name, contentType: o.file.type }]
        : o.file.b64,
    });
    return { status: r.status, data: r.data, url };
  }
  let body: BodyInit = o.file.blob;
  if (multipart) { const f = new FormData(); for (const [k, v] of Object.entries(o.fields ?? {})) f.append(k, v); f.append(o.fileKey!, o.file.blob, o.file.name); body = f; }
  const r = await fetch(url, { method: 'POST', headers: { ...o.headers, ...(multipart ? null : { 'Content-Type': o.file.type }) }, body, signal: AbortSignal.timeout(timeout) });
  return { status: r.status, data: await r.text(), url };
}

/** binary GET as base64 (images, fonts, files): native skips CORS */
export async function httpBin(url: string, timeout = 20000): Promise<{ status: number; b64: string; type: string }> {
  if (isNative) {
    const r = await CapacitorHttp.request({ url, method: 'GET', headers: { 'User-Agent': UA }, responseType: 'blob', connectTimeout: timeout, readTimeout: timeout });
    const type = Object.entries(r.headers ?? {}).find(([k]) => k.toLowerCase() === 'content-type')?.[1] ?? '';
    return { status: r.status, b64: typeof r.data === 'string' ? r.data : '', type: String(type).split(';')[0] };
  }
  const r = await fetch(url, { signal: AbortSignal.timeout(timeout) });
  const buf = new Uint8Array(await r.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return { status: r.status, b64: btoa(s), type: (r.headers.get('content-type') ?? '').split(';')[0] };
}
