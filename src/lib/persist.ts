import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { isNative } from './native';
import { getState, hydrate, lastSavedAt, persistAll, setDurable } from './store';
import { todayKey } from './date';

/** Durable state file + daily rolling backups in the app's private storage (device only). */
const DIR = Directory.Data;
const FILE = 'state/812.json';
const TMP = 'state/812.tmp.json';
const BACKUPS = 'backups';
const KEEP = 14;

let chain: Promise<void> = Promise.resolve();
let pending: string | null = null;

async function writeAtomic(body: string) {
  await Filesystem.writeFile({ path: TMP, data: body, directory: DIR, encoding: Encoding.UTF8, recursive: true });
  try { await Filesystem.deleteFile({ path: FILE, directory: DIR }); } catch { /* first write */ }
  await Filesystem.rename({ from: TMP, to: FILE, directory: DIR, toDirectory: DIR });
}

async function readFile(path: string): Promise<{ savedAt: number; state: unknown } | null> {
  try {
    const r = await Filesystem.readFile({ path, directory: DIR, encoding: Encoding.UTF8 });
    const o = JSON.parse(String(r.data)) as { savedAt?: unknown; state?: unknown };
    return typeof o.savedAt === 'number' && o.state ? { savedAt: o.savedAt, state: o.state } : null;
  } catch { return null; }
}

export async function installDurableStore() {
  if (!isNative) return;
  setDurable({
    write(json, savedAt) {
      // coalesce: only the newest snapshot is written; writes never overlap
      pending = `{"savedAt":${savedAt},"state":${json}}`;
      chain = chain.then(async () => {
        const body = pending;
        pending = null;
        if (body) await writeAtomic(body);
      });
      return chain;
    },
  });
  // TMP survives if the app died between delete and rename
  const file = (await readFile(FILE)) ?? (await readFile(TMP));
  if (file && file.savedAt > lastSavedAt()) hydrate(file.state, file.savedAt);
  else if (!file || file.savedAt < lastSavedAt()) persistAll();
}

export interface BackupInfo { name: string; date: string; size: number }

/** One snapshot per day, the last KEEP days. */
export async function dailyBackup() {
  if (!isNative) return;
  const name = `812-${todayKey()}.json`;
  const list = await listBackups();
  if (!list.some((b) => b.name === name)) {
    await Filesystem.writeFile({ path: `${BACKUPS}/${name}`, data: JSON.stringify(getState()), directory: DIR, encoding: Encoding.UTF8, recursive: true });
    list.unshift({ name, date: todayKey(), size: 0 });
  }
  for (const old of list.slice(KEEP)) {
    try { await Filesystem.deleteFile({ path: `${BACKUPS}/${old.name}`, directory: DIR }); } catch { /* ignore */ }
  }
}

export async function listBackups(): Promise<BackupInfo[]> {
  if (!isNative) return [];
  try {
    const r = await Filesystem.readdir({ path: BACKUPS, directory: DIR });
    return r.files
      .map((f) => ({ name: f.name, date: f.name.match(/(\d{4}-\d{2}-\d{2})/)?.[1] ?? '', size: f.size ?? 0 }))
      .filter((b) => b.date)
      .sort((a, b) => (a.date < b.date ? 1 : -1));
  } catch { return []; }
}

export async function readBackup(name: string): Promise<unknown> {
  const r = await Filesystem.readFile({ path: `${BACKUPS}/${name}`, directory: DIR, encoding: Encoding.UTF8 });
  return JSON.parse(String(r.data));
}
