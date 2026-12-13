import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { isNative } from './native';

/**
 * The Void's own disk: a folder in the app's private storage on the phone (survives updates, gone
 * on uninstall). In the browser it falls back to localStorage so the same code runs everywhere.
 */
export interface Entry { name: string; path: string; dir: boolean; size: number; mtime: number }
const ROOT = 'void';
export const DIRS = ['downloads', 'clones', 'docs', 'mapas', 'scripts', 'respostas'];
const norm = (p: string) => p.split('/').filter((x) => x && x !== '.' && x !== '..').join('/');
const full = (p: string) => (norm(p) ? `${ROOT}/${norm(p)}` : ROOT);

/* browser fallback: path → { data (utf8 or base64), b64, mtime } */
const WEB = 'misanthropy.vfs';
type WebFile = { d: string; b: boolean; t: number };
const web = () => { try { return JSON.parse(localStorage.getItem(WEB) || '{}') as Record<string, WebFile | null>; } catch { return {}; } };
const saveWeb = (m: Record<string, WebFile | null>) => localStorage.setItem(WEB, JSON.stringify(m));

export async function ensure() {
  for (const d of DIRS) await mkdir(d).catch(() => {});
}
export async function mkdir(p: string) {
  if (!isNative) { const m = web(); m[norm(p) + '/'] = null; saveWeb(m); return; }
  await Filesystem.mkdir({ path: full(p), directory: Directory.Data, recursive: true });
}
export async function list(p: string): Promise<Entry[]> {
  const base = norm(p);
  if (!isNative) {
    const m = web();
    const out = new Map<string, Entry>();
    for (const [k, v] of Object.entries(m)) {
      if (base && !k.startsWith(base + '/')) continue;
      const rest = base ? k.slice(base.length + 1) : k;
      if (!rest) continue;
      const [name, ...more] = rest.split('/');
      const dir = more.length > 0;
      if (!out.has(name)) out.set(name, { name, path: base ? `${base}/${name}` : name, dir, size: v && !dir ? v.d.length : 0, mtime: v?.t ?? 0 });
    }
    return sort([...out.values()]);
  }
  const r = await Filesystem.readdir({ path: full(base), directory: Directory.Data });
  return sort(r.files.map((f) => ({ name: f.name, path: base ? `${base}/${f.name}` : f.name, dir: f.type === 'directory', size: f.size, mtime: f.mtime })));
}
const sort = (l: Entry[]) => l.sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name) : a.dir ? -1 : 1));

export async function readText(p: string): Promise<string> {
  if (!isNative) { const f = web()[norm(p)]; if (!f) throw new Error('Arquivo não encontrado'); return f.b ? atob(f.d) : f.d; }
  const r = await Filesystem.readFile({ path: full(p), directory: Directory.Data, encoding: Encoding.UTF8 });
  return typeof r.data === 'string' ? r.data : await r.data.text();
}
export async function writeText(p: string, text: string) {
  if (!isNative) { const m = web(); m[norm(p)] = { d: text, b: false, t: Date.now() }; saveWeb(m); return; }
  await Filesystem.writeFile({ path: full(p), directory: Directory.Data, data: text, encoding: Encoding.UTF8, recursive: true });
}
export async function writeBase64(p: string, b64: string) {
  if (!isNative) { const m = web(); m[norm(p)] = { d: b64, b: true, t: Date.now() }; saveWeb(m); return; }
  await Filesystem.writeFile({ path: full(p), directory: Directory.Data, data: b64, recursive: true });
}
export async function remove(p: string, dir: boolean) {
  if (!isNative) { const m = web(); for (const k of Object.keys(m)) if (k === norm(p) || k.startsWith(norm(p) + '/')) delete m[k]; saveWeb(m); return; }
  if (dir) await Filesystem.rmdir({ path: full(p), directory: Directory.Data, recursive: true });
  else await Filesystem.deleteFile({ path: full(p), directory: Directory.Data });
}
export async function rename(from: string, to: string) {
  if (!isNative) { const m = web(); for (const k of Object.keys(m)) if (k === norm(from) || k.startsWith(norm(from) + '/')) { m[norm(to) + k.slice(norm(from).length)] = m[k]; delete m[k]; } saveWeb(m); return; }
  await Filesystem.rename({ from: full(from), to: full(to), directory: Directory.Data, toDirectory: Directory.Data });
}
/** unique name in a folder: "x.html", "x (2).html", … */
export async function freeName(dir: string, name: string) {
  const have = new Set((await list(dir).catch(() => [])).map((e) => e.name));
  if (!have.has(name)) return name;
  const dot = name.lastIndexOf('.');
  const [b, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
  for (let i = 2; ; i++) if (!have.has(`${b} (${i})${ext}`)) return `${b} (${i})${ext}`;
}
/** hand a file to Android's share sheet (save to Drive/Downloads, send, open in another app) */
export async function exportFile(p: string) {
  if (!isNative) {
    const f = web()[norm(p)];
    if (!f) return;
    const a = document.createElement('a');
    a.href = f.b ? `data:application/octet-stream;base64,${f.d}` : URL.createObjectURL(new Blob([f.d]));
    a.download = norm(p).split('/').pop()!;
    a.click();
    return;
  }
  const { uri } = await Filesystem.getUri({ path: full(p), directory: Directory.Data });
  await Share.share({ title: norm(p).split('/').pop(), files: [uri], dialogTitle: 'Exportar' }).catch(() => {});
}
export async function usage(): Promise<{ files: number; bytes: number }> {
  let files = 0, bytes = 0;
  const walk = async (p: string) => { for (const e of await list(p).catch(() => [])) { if (e.dir) await walk(e.path); else { files++; bytes += e.size; } } };
  await walk('');
  return { files, bytes };
}
export const fmtSize = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`);
