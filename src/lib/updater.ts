import { App as CapApp } from '@capacitor/app';
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { http, isNative } from './native';

/** GitHub Releases is the update channel: tag v1.0.N ⇔ versionCode N. */
export const REPO = 'Bloodwall333/812';
const API = `https://api.github.com/repos/${REPO}/releases/latest`;
const SNOOZE_KEY = '812.update.snooze';
const SEEN_KEY = '812.update.seen';
const CHECK_KEY = '812.update.checked';
const SNOOZE_MS = 8 * 3600e3;
const MIN_GAP_MS = 20 * 60e3;

declare const __APP_BUILD__: number;

interface UpdaterPlugin {
  download(o: { url: string }): Promise<{ sha256: string; size: number }>;
  cancel(): Promise<void>;
  install(): Promise<{ status: 'installing' | 'permission' }>;
  canInstall(): Promise<{ value: boolean }>;
  clear(): Promise<void>;
  addListener(e: 'progress', cb: (p: { loaded: number; total: number }) => void): Promise<PluginListenerHandle>;
}
export const Updater = registerPlugin<UpdaterPlugin>('Updater');

export interface Release {
  build: number;
  version: string;
  notes: string[];
  apkUrl: string;
  apkSize: number;
  shaUrl?: string;
  pageUrl: string;
  date: string;
}

let current: { build: number; version: string } | null = null;
export async function currentVersion() {
  if (current) return current;
  if (isNative) {
    try {
      const i = await CapApp.getInfo();
      const build = parseInt(i.build, 10);
      if (build > 0) return (current = { build, version: i.version });
    } catch { /* fall back to the build stamp */ }
  }
  const b = typeof __APP_BUILD__ === 'number' ? __APP_BUILD__ : 0;
  return (current = { build: b, version: `1.0.${b}` });
}

/** Release body (markdown) → short plain bullet lines for the card. */
export function parseNotes(body: string): string[] {
  return body
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /^[-*•]\s+/.test(l))
    .map((l) => l.replace(/^[-*•]\s+/, '').replace(/\*\*|__|`/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim())
    .filter(Boolean)
    .slice(0, 12);
}

interface GhAsset { name: string; browser_download_url: string; size: number }
interface GhRelease { tag_name: string; body?: string; html_url: string; published_at: string; draft?: boolean; prerelease?: boolean; assets: GhAsset[] }

export async function fetchLatest(): Promise<Release | null> {
  const r = await http(API, { json: true, timeout: 10000, headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'app812-updater' } });
  if (r.status !== 200) throw new Error(`GitHub ${r.status}`);
  const g = r.data as GhRelease;
  if (!g || g.draft || g.prerelease) return null;
  const m = /^v?\d+\.\d+\.(\d+)$/.exec(g.tag_name ?? '');
  const apk = g.assets?.find((a) => /\.apk$/i.test(a.name));
  if (!m || !apk || !/^https:\/\/github\.com\//.test(apk.browser_download_url)) return null;
  const sha = g.assets.find((a) => a.name === apk.name + '.sha256');
  return {
    build: parseInt(m[1], 10),
    version: g.tag_name.replace(/^v/, ''),
    notes: parseNotes(g.body ?? ''),
    apkUrl: apk.browser_download_url,
    apkSize: apk.size,
    shaUrl: sha?.browser_download_url,
    pageUrl: g.html_url,
    date: g.published_at,
  };
}

/** Returns a release only when it is newer than this install and not snoozed. */
export async function checkForUpdate(force = false): Promise<Release | null> {
  const now = Date.now();
  if (!force && now - Number(localStorage.getItem(CHECK_KEY) || 0) < MIN_GAP_MS) return null;
  localStorage.setItem(CHECK_KEY, String(now));
  const [cur, rel] = await Promise.all([currentVersion(), fetchLatest()]);
  if (!rel || !(rel.build > cur.build) || cur.build === 0) return null;
  try {
    const s = JSON.parse(localStorage.getItem(SNOOZE_KEY) || 'null') as { build: number; until: number } | null;
    if (!force && s && s.build === rel.build && s.until > now) return null;
  } catch { /* corrupt snooze → ignore */ }
  return rel;
}

export function snooze(build: number) {
  localStorage.setItem(SNOOZE_KEY, JSON.stringify({ build, until: Date.now() + SNOOZE_MS }));
}

/** Remember the release we are about to install, so the next launch can say "atualizado". */
export function markPending(rel: Release) {
  localStorage.setItem(SEEN_KEY, JSON.stringify({ build: rel.build, version: rel.version }));
}

/** After an update: returns the version just installed (once). */
export async function justUpdated(): Promise<string | null> {
  try {
    const p = JSON.parse(localStorage.getItem(SEEN_KEY) || 'null') as { build: number; version: string } | null;
    if (!p) return null;
    const cur = await currentVersion();
    if (cur.build >= p.build) { localStorage.removeItem(SEEN_KEY); return cur.version; }
  } catch { localStorage.removeItem(SEEN_KEY); }
  return null;
}

export async function expectedSha(rel: Release): Promise<string | null> {
  if (!rel.shaUrl) return null;
  try {
    const r = await http(rel.shaUrl, { timeout: 10000, headers: { 'User-Agent': 'app812-updater' } });
    const m = /^[a-f0-9]{64}/i.exec(String(r.data).trim());
    return m ? m[0].toLowerCase() : null;
  } catch { return null; }
}

export const mb = (n: number) => (n / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + ' MB';
