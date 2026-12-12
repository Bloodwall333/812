import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { isNative } from './native';

/**
 * Where chat media lives.
 *
 * Device: the app's private data folder (files/chat). Not the cache folder on purpose: Android may
 * wipe an app's cache whenever storage runs low, and a chat that loses its photos is not a chat.
 * Private data is only removed with the app itself (or "Limpar dados").
 * Browser (dev/e2e): IndexedDB.
 */
const DIR = Directory.Data;
const ROOT = 'chat';
const MEDIA = `${ROOT}/media`;
/** raw bytes per bridge call: multiple of 3, so every chunk is clean base64 */
const CHUNK = 3 * 256 * 1024;

export interface MediaStore {
  put(name: string, blob: Blob, onProgress?: (p: number) => void): Promise<void>;
  url(name: string): Promise<string>;
  /** a file:// uri the Share sheet can read (device only) */
  shareUri(name: string): Promise<string | null>;
  remove(name: string): Promise<void>;
  list(): Promise<{ name: string; size: number }[]>;
  readIndex(): Promise<string | null>;
  writeIndex(json: string): Promise<void>;
}

function readChunk(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => { const s = String(r.result); resolve(s.slice(s.indexOf(',') + 1)); };
    r.onerror = () => reject(r.error ?? new Error('falha ao ler o arquivo'));
    r.readAsDataURL(blob);
  });
}

/* ───────── device: Filesystem ───────── */
const urlCache = new Map<string, string>();
const nativeStore: MediaStore = {
  async put(name, blob, onProgress) {
    const path = `${MEDIA}/${name}`;
    const tmp = `${path}.part`;
    let off = 0;
    onProgress?.(0);
    if (blob.size === 0) throw new Error('arquivo vazio');
    while (off < blob.size) {
      const data = await readChunk(blob.slice(off, off + CHUNK));
      if (off === 0) await Filesystem.writeFile({ path: tmp, data, directory: DIR, recursive: true });
      else await Filesystem.appendFile({ path: tmp, data, directory: DIR });
      off += CHUNK;
      onProgress?.(Math.min(1, off / blob.size));
    }
    // only a complete file ever carries the real name
    try { await Filesystem.deleteFile({ path, directory: DIR }); } catch { /* new */ }
    await Filesystem.rename({ from: tmp, to: path, directory: DIR, toDirectory: DIR });
  },
  async url(name) {
    const hit = urlCache.get(name);
    if (hit) return hit;
    const { uri } = await Filesystem.getUri({ path: `${MEDIA}/${name}`, directory: DIR });
    const u = Capacitor.convertFileSrc(uri);
    urlCache.set(name, u);
    return u;
  },
  async shareUri(name) {
    try { return (await Filesystem.getUri({ path: `${MEDIA}/${name}`, directory: DIR })).uri; } catch { return null; }
  },
  async remove(name) {
    urlCache.delete(name);
    try { await Filesystem.deleteFile({ path: `${MEDIA}/${name}`, directory: DIR }); } catch { /* already gone */ }
  },
  async list() {
    try {
      const r = await Filesystem.readdir({ path: MEDIA, directory: DIR });
      return r.files.filter((f) => f.type !== 'directory').map((f) => ({ name: f.name, size: f.size ?? 0 }));
    } catch { return []; }
  },
  async readIndex() {
    for (const p of [`${ROOT}/index.json`, `${ROOT}/index.tmp.json`]) {
      try {
        const r = await Filesystem.readFile({ path: p, directory: DIR, encoding: Encoding.UTF8 });
        const s = String(r.data);
        JSON.parse(s);
        return s;
      } catch { /* try the next one */ }
    }
    return null;
  },
  async writeIndex(json) {
    const tmp = `${ROOT}/index.tmp.json`, file = `${ROOT}/index.json`;
    await Filesystem.writeFile({ path: tmp, data: json, directory: DIR, encoding: Encoding.UTF8, recursive: true });
    try { await Filesystem.deleteFile({ path: file, directory: DIR }); } catch { /* first write */ }
    await Filesystem.rename({ from: tmp, to: file, directory: DIR, toDirectory: DIR });
  },
};

/* ───────── browser: IndexedDB ───────── */
const INDEX_KEY = 'misanthropy.chat.v1';
let dbp: Promise<IDBDatabase> | null = null;
function db() {
  dbp ??= new Promise((resolve, reject) => {
    const r = indexedDB.open('misanthropy-chat', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('media');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return dbp;
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction('media', mode);
    const req = fn(t.objectStore('media'));
    t.oncomplete = () => resolve(req.result);
    t.onerror = () => reject(t.error ?? new Error('IndexedDB'));
    t.onabort = () => reject(t.error ?? new Error('armazenamento cheio'));
  });
}
const objUrls = new Map<string, string>();
const webStore: MediaStore = {
  async put(name, blob, onProgress) {
    onProgress?.(0);
    await tx('readwrite', (s) => s.put(blob, name));
    onProgress?.(1);
  },
  async url(name) {
    const hit = objUrls.get(name);
    if (hit) return hit;
    const blob = await tx<Blob | undefined>('readonly', (s) => s.get(name) as IDBRequest<Blob | undefined>);
    if (!blob) throw new Error('arquivo não encontrado');
    const u = URL.createObjectURL(blob);
    objUrls.set(name, u);
    return u;
  },
  async shareUri() { return null; },
  async remove(name) {
    const u = objUrls.get(name);
    if (u) { URL.revokeObjectURL(u); objUrls.delete(name); }
    await tx('readwrite', (s) => s.delete(name));
  },
  async list() {
    const keys = await tx<IDBValidKey[]>('readonly', (s) => s.getAllKeys());
    return keys.map((k) => ({ name: String(k), size: 0 }));
  },
  async readIndex() { try { return localStorage.getItem(INDEX_KEY); } catch { return null; } },
  async writeIndex(json) { localStorage.setItem(INDEX_KEY, json); },
};

export const media: MediaStore = isNative ? nativeStore : webStore;

/* ───────── processing: done before saving, so scrolling never decodes a 12 MP photo ───────── */

export interface Prepared { main: Blob; ext: string; thumb?: Blob; w?: number; h?: number; dur?: number }

function canvasBlob(c: HTMLCanvasElement, q: number): Promise<Blob> {
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('falha ao gerar imagem'))), 'image/jpeg', q));
}

function draw(src: CanvasImageSource, sw: number, sh: number, max: number) {
  const k = Math.min(1, max / Math.max(sw, sh));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(sw * k));
  c.height = Math.max(1, Math.round(sh * k));
  const g = c.getContext('2d');
  if (!g) throw new Error('canvas indisponível');
  g.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

const extOf = (f: Blob, fallback: string) => {
  const n = (f as File).name;
  const m = n && /\.([a-z0-9]{1,5})$/i.exec(n);
  if (m) return m[1].toLowerCase();
  const t = f.type.split('/')[1]?.split(';')[0];
  return t ? t.replace('quicktime', 'mov').replace('x-matroska', 'mkv').replace('jpeg', 'jpg') : fallback;
};

export async function prepareImage(file: Blob): Promise<Prepared> {
  // animated / vector images are kept byte for byte
  if (/gif|svg/.test(file.type)) return { main: file, ext: extOf(file, 'gif') };
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const big = Math.max(bmp.width, bmp.height);
    const main = big > 2048 || file.size > 1.5e6 ? await canvasBlob(draw(bmp, bmp.width, bmp.height, 2048), 0.86) : file;
    const thumb = await canvasBlob(draw(bmp, bmp.width, bmp.height, 560), 0.8);
    const out: Prepared = { main, ext: main === file ? extOf(file, 'jpg') : 'jpg', thumb, w: bmp.width, h: bmp.height };
    bmp.close();
    return out;
  } catch {
    // a format this WebView can't decode (some HEIC): keep the original, no thumbnail
    return { main: file, ext: extOf(file, 'jpg') };
  }
}

/** Mean brightness of a canvas (0-255), sampled on a coarse grid. A black frame means the decoder had
 *  not painted yet (Android WebView fires `seeked` before the frame is ready). */
function brightness(c: HTMLCanvasElement) {
  try {
    const g = c.getContext('2d')!;
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let sum = 0, n = 0;
    const step = Math.max(4, Math.floor(d.length / 4 / 400)) * 4;
    for (let i = 0; i < d.length; i += step) { sum += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; n++; }
    return n ? sum / n : 0;
  } catch { return 255; }
}

/** Waits until the frame at the current position is actually presented. */
function framePainted(v: HTMLVideoElement): Promise<void> {
  return new Promise((res) => {
    const rvfc = (v as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number }).requestVideoFrameCallback;
    if (rvfc) {
      const t = setTimeout(res, 600);
      rvfc.call(v, () => { clearTimeout(t); res(); });
      // a paused element only presents a frame after a seek on some engines: nudge playback
      v.play().then(() => v.pause()).catch(() => {});
    } else requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(res, 120)));
  });
}

/**
 * Metadata + poster frame for a video. Tries a few positions and skips black frames (fade-ins and
 * the WebView "seeked before painted" bug), keeping the brightest one if all are dark.
 */
export function prepareVideo(file: Blob): Promise<Prepared> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    const base: Prepared = { main: file, ext: extOf(file, 'mp4') };
    let done = false;
    const finish = (p: Prepared) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      v.removeAttribute('src'); v.load();
      URL.revokeObjectURL(url);
      resolve(p);
    };
    const timer = setTimeout(() => finish(base), 9000);
    const seek = (t: number) => new Promise<void>((res, rej) => {
      const ok = () => { v.removeEventListener('seeked', ok); res(); };
      v.addEventListener('seeked', ok);
      try { v.currentTime = t; } catch (e) { rej(e); }
    });
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    v.onloadedmetadata = async () => {
      base.w = v.videoWidth || undefined; base.h = v.videoHeight || undefined;
      const d = Number.isFinite(v.duration) ? v.duration : 0;
      base.dur = d ? Math.round(d * 1000) : undefined;
      if (!v.videoWidth) return finish(base);
      let best: HTMLCanvasElement | null = null, bestL = -1;
      for (const t of [Math.min(0.6, d / 4), d * 0.25, d * 0.5].filter((x, i, a) => x >= 0 && a.indexOf(x) === i)) {
        try {
          await seek(t);
          await framePainted(v);
          const c = draw(v, v.videoWidth, v.videoHeight, 560);
          const l = brightness(c);
          if (l > bestL) { best = c; bestL = l; }
          if (l > 14) break;
        } catch { /* try the next position */ }
      }
      if (!best) return finish(base);
      try { finish({ ...base, thumb: await canvasBlob(best, 0.8) }); } catch { finish(base); }
    };
    v.onerror = () => finish(base);
    v.src = url;
  });
}
