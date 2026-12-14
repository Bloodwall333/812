import { App as CapApp } from '@capacitor/app';
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { http, isNative } from './native';
import { LOC } from './i18n';

/** GitHub Releases is the update channel: tag v1.0.N ⇔ versionCode N. */
export const REPO = 'Bloodwall333/812';
const API = `https://api.github.com/repos/${REPO}/releases`;
const CHANNEL_KEY = '812.update.channel';
export type Channel = 'stable' | 'beta';
// Development releases default to beta; return to stable in v1.1.0.
export function updateChannel(): Channel { try { const value=localStorage.getItem(CHANNEL_KEY); return value===null||value==='beta'?'beta':'stable'; } catch { return 'beta'; } }
export function setUpdateChannel(channel: Channel) {
  const previous=updateChannel();
  localStorage.setItem(CHANNEL_KEY,channel);
  if (channel===previous) return;
  for(const k of [SNOOZE_KEY,CHECK_KEY,CACHE_KEY])localStorage.removeItem(k);
  window.dispatchEvent(new Event('update:channel'));
}
const SNOOZE_KEY = '812.update.snooze';
const SEEN_KEY = '812.update.seen';
const CHECK_KEY = '812.update.checked';
const SNOOZE_MS = 8 * 3600e3;
const MIN_GAP_MS = 3 * 60e3;
const CACHE_KEY = '812.update.cache';

declare const __APP_BUILD__: number;

interface UpdaterPlugin {
  download(o: { url: string }): Promise<{ sha256: string; size: number }>;
  cancel(): Promise<void>;
  install(): Promise<{ status: 'installing' | 'permission' }>;
  addListener(e: 'status', cb: (p: { status: 'confirm' | 'success' | 'failure' | 'aborted'; message?: string }) => void): Promise<PluginListenerHandle>;
  canInstall(): Promise<{ value: boolean }>;
  clear(): Promise<void>;
  addListener(e: 'progress', cb: (p: { loaded: number; total: number }) => void): Promise<PluginListenerHandle>;
}
const native = registerPlugin<UpdaterPlugin>('Updater');

/** Browser stand-in, only for visual testing (localStorage '812.debug.update' = '1'). */
const listeners: Record<string, ((p: never) => void)[]> = {};
const fake: UpdaterPlugin = {
  async download() {
    const total = 3_100_000;
    for (let l = 0; l <= total; l += 155_000) {
      await new Promise((r) => setTimeout(r, 90));
      listeners.progress?.forEach((cb) => cb({ loaded: l, total } as never));
    }
    return { sha256: '', size: total };
  },
  async cancel() {}, async clear() {},
  async canInstall() { return { value: true }; },
  async install() { return { status: 'installing' }; },
  addListener(e: string, cb: (p: never) => void) {
    (listeners[e] ??= []).push(cb);
    return Promise.resolve({ remove: async () => { listeners[e] = listeners[e].filter((x) => x !== cb); } });
  },
} as UpdaterPlugin;
export const canSelfUpdate = () => isNative || localStorage.getItem('812.debug.update') === '1';
export const Updater: UpdaterPlugin = isNative ? native : fake;

export interface Release {
  build: number;
  version: string;
  prerelease: boolean;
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

export function pickRelease(list: unknown, channel: Channel): Release | null {
  if (!Array.isArray(list)) return null;
  const releases: Release[]=[];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const g=item as GhRelease;
    if (g.draft || (channel !== 'beta' && g.prerelease)) continue;
    const m=/^v?1\.0\.(\d+)$/.exec(g.tag_name??'');
    if (!m || !Array.isArray(g.assets)) continue;
    const build=Number(m[1]);
    if (!Number.isSafeInteger(build) || build<=0) continue;
    const apk=g.assets.find(a=>a && typeof a.name==='string' && /\.apk$/i.test(a.name) && typeof a.browser_download_url==='string' && a.browser_download_url.startsWith('https://github.com/'+REPO+'/releases/download/') && Number.isFinite(a.size) && a.size>0);
    if (!apk) continue;
    const sha=g.assets.find(a=>a?.name===apk.name+'.sha256' && typeof a.browser_download_url==='string' && a.browser_download_url.startsWith('https://github.com/'+REPO+'/releases/download/'));
    releases.push({build,version:g.tag_name.replace(/^v/,''),prerelease:!!g.prerelease,notes:parseNotes(typeof g.body==='string'?g.body:''),apkUrl:apk.browser_download_url,apkSize:apk.size,shaUrl:sha?.browser_download_url,pageUrl:typeof g.html_url==='string'?g.html_url:'https://github.com/'+REPO+'/releases',date:g.published_at??''});
  }
  return releases.sort((a,b)=>b.build-a.build)[0]??null;
}

export async function fetchLatest(channel=updateChannel()): Promise<Release | null> {
  const r=await http(API+(channel==='beta'?'?per_page=15':'/latest'),{json:true,timeout:8000,headers:{Accept:'application/vnd.github+json','User-Agent':'app812-updater'}});
  if(r.status!==200)throw new Error('GitHub '+r.status);
  return pickRelease(channel==='beta'?r.data:[r.data],channel);
}

export function offerable(rel: Release | null, cur: { build: number }, force: boolean): Release | null {
  if (!rel || (updateChannel()==='stable' && rel.prerelease) || !(rel.build > cur.build) || cur.build === 0) return null;
  try {
    const s = JSON.parse(localStorage.getItem(SNOOZE_KEY) || 'null') as { build: number; until: number } | null;
    if (!force && s && s.build === rel.build && s.until > Date.now()) return null;
  } catch { /* corrupt snooze → ignore */ }
  return rel;
}

/** Last release seen on GitHub, kept so the card can show at once on the next launch, before any network. */
export async function cachedUpdate(): Promise<Release | null> {
  try {
    const rel = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null') as Release | null;
    return offerable(rel, await currentVersion(), false);
  } catch { return null; }
}

/** Returns a release only when it is newer than this install and not snoozed. */
export async function checkForUpdate(force = false): Promise<Release | null> {
  const now = Date.now();
  if (!force && now - Number(localStorage.getItem(CHECK_KEY) || 0) < MIN_GAP_MS) return cachedUpdate();
  const channel=updateChannel();
  const [cur, rel] = await Promise.all([currentVersion(), fetchLatest(channel)]);
  if (channel!==updateChannel()) return null;
  localStorage.setItem(CHECK_KEY, String(now));
  if (rel) localStorage.setItem(CACHE_KEY, JSON.stringify(rel)); else localStorage.removeItem(CACHE_KEY);
  return offerable(rel, cur, force);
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

export const mb = (n: number) => (n / 1048576).toLocaleString(LOC, { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + ' MB';
