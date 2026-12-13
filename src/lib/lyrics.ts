import { http } from './native';

/**
 * Synced lyrics from LRCLIB (open, keyless). Ported from Square's LrcLib + LyricsLibrary: the exact
 * lookups and the fuzzy search all answer, then one ranking ("the winner") picks — synced beats plain,
 * the length must match (a radio edit and an extended mix share a title, not their timing), and the
 * words of the title and artist must actually be the same song. A miss is ordinary and answers null.
 */
export interface LyricLine { t: number; text: string }
export interface Lyrics { synced: boolean; lines: LyricLine[]; source: string; instrumental?: boolean }
export interface Candidate { trackName: string; artistName: string; duration: number; syncedLyrics?: string | null; plainLyrics?: string | null; instrumental?: boolean }

/* ───────── LRC ───────── */
const STAMP = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
/**
 * `[mm:ss.xx]words`. A line may carry several stamps (a repeated chorus written once), `[offset:±ms]`
 * shifts everything (positive = earlier, as the format defines), and empty timed lines are kept: they
 * are the instrumental gaps, without them the previous line would stay lit through a solo.
 */
export function parseLrc(raw: string): LyricLine[] {
  let offset = 0;
  const out: LyricLine[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const off = /^\s*\[offset:\s*([+-]?\d+)\s*\]/i.exec(line);
    if (off) { offset = Number(off[1]) / 1000; continue; }
    STAMP.lastIndex = 0;
    const times: number[] = [];
    let m: RegExpExecArray | null;
    let end = 0;
    // stamps sit at the start, one after another; a stamp later in the text is part of the words
    while ((m = STAMP.exec(line)) && m.index === end) {
      const frac = m[3] ? Number(m[3].padEnd(3, '0').slice(0, 3)) / 1000 : 0;
      times.push(Number(m[1]) * 60 + Number(m[2]) + frac);
      end = STAMP.lastIndex;
    }
    if (!times.length) continue;
    // word-timed "enhanced LRC" <mm:ss.xx> marks are dropped: lines are what we highlight
    const text = line.slice(end).replace(/<\d{1,2}:\d{2}(?:[.:]\d{1,3})?>/g, '').replace(/\s+/g, ' ').trim();
    for (const t of times) out.push({ t: Math.max(0, +(t - offset).toFixed(3)), text });
  }
  out.sort((a, b) => a.t - b.t);
  // a run of blanks collapses to one gap, and a blank at the very start means nothing
  return out.filter((l, i) => l.text || (i > 0 && out[i - 1].text));
}

/** index of the line being sung at `t` seconds (−1 before the first) — binary search, called per frame */
export function lineAt(lines: LyricLine[], t: number): number {
  let lo = 0, hi = lines.length - 1, ans = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (lines[mid].t <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1; }
  return ans;
}

/* ───────── titles ───────── */
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** what uploads carry and song titles do not: "(Official Video)", "[4K]", "(feat. X)", "- 2011 Remaster" */
export function cleanTitle(s: string): string {
  return s
    .replace(/\((?:official|lyric|audio|video|visualizer|hd|4k|mv|m\/v|free\s*download|out\s*now)[^)]*\)/gi, '')
    .replace(/\[[^\]]*(?:official|lyric|audio|video|remaster|hd|4k|free|out now)[^\]]*\]/gi, '')
    .replace(/\s*[([](?:feat|ft)\.?\s+[^)\]]+[)\]]/gi, '')
    .replace(/\s+(?:feat|ft)\.?\s+.*$/i, '')
    .replace(/\s*-\s*(?:(?:\d{4}\s+)?remaster(?:ed)?|live(?:\s+at\s+[^-]+)?|anniversary(?:\s+edition)?|deluxe(?:\s+edition)?|radio\s+edit|mono|stereo|bonus\s+track).*$/i, '')
    .replace(/\s+/g, ' ').trim();
}
export const primaryArtist = (s: string) => (s.split(/[,&/;]| x | e | and /i).find((x) => x.trim()) ?? s).replace(/\s+(?:feat|ft)\.?\s+.*$/i, '').trim() || s.trim();
/** "Artist - Title" uploads (common on Audius): the artist half and the title half, when there is one */
export function splitArtistTitle(title: string): { artist: string; title: string } | null {
  const m = /^(.+?)\s+[-–—]\s+(.+)$/.exec(title);
  return m ? { artist: m[1].trim(), title: m[2].trim() } : null;
}
const words = (s: string) => new Set(fold(cleanTitle(s)).replace(/[^\p{L}\p{N}]+/gu, ' ').split(' ').filter((w) => w.length > 0));
/** share of the query's words found in the candidate (0..1) */
export function similarity(query: string, cand: string): number {
  const a = words(query), b = words(cand);
  if (!a.size || !b.size) return 0;
  let hit = 0;
  for (const w of a) if (b.has(w)) hit++;
  return Math.max(hit / a.size, hit / b.size);
}

/* ───────── ranking: Square's LyricsWinner, for one source with many answers ───────── */
export interface Target { title: string; artist: string; duration: number }
export function scoreCandidate(c: Candidate, q: Target): number {
  const synced = !!c.syncedLyrics?.trim();
  const plain = !!c.plainLyrics?.trim();
  if (!synced && !plain) return -Infinity;
  const titleSim = Math.max(similarity(q.title, c.trackName), ...[splitArtistTitle(q.title)].filter(Boolean).map((s) => similarity(s!.title, c.trackName)));
  if (titleSim < 0.5) return -Infinity;
  const artistSim = Math.max(similarity(q.artist, c.artistName), ...[splitArtistTitle(q.title)].filter(Boolean).map((s) => similarity(s!.artist, c.artistName)));
  const dd = q.duration > 0 && c.duration > 0 ? Math.abs(c.duration - q.duration) : 0;
  // a synced sheet from another cut would light the wrong words: past 12 s it is not this recording
  if (synced && dd > 12 && !plain) return -Infinity;
  const timed = synced && dd <= 12;
  return (timed ? 100 : 0) + (dd <= 2 ? 30 : dd <= 5 ? 18 : dd <= 12 ? 4 : -25) + titleSim * 20 + artistSim * 25;
}
export function pickWinner(cands: Candidate[], q: Target): Lyrics | null {
  let best: Candidate | null = null, bestScore = -Infinity;
  for (const c of cands) { const s = scoreCandidate(c, q); if (s > bestScore) { best = c; bestScore = s; } }
  if (!best) {
    const inst = cands.find((c) => c.instrumental && similarity(q.title, c.trackName) >= 0.5);
    return inst ? { synced: false, lines: [], source: 'LRCLIB', instrumental: true } : null;
  }
  const dd = q.duration > 0 && best.duration > 0 ? Math.abs(best.duration - q.duration) : 0;
  if (best.syncedLyrics?.trim() && dd <= 12) {
    const lines = parseLrc(best.syncedLyrics);
    if (lines.length) return { synced: true, lines, source: 'LRCLIB' };
  }
  const plain = best.plainLyrics?.trim() || (best.syncedLyrics ?? '').replace(/\[[^\]]*\]/g, '').trim();
  return plain ? { synced: false, lines: plain.split(/\r?\n/).map((text) => ({ t: 0, text: text.trim() })), source: 'LRCLIB' } : null;
}

/* ───────── cache: LRU of 200 songs in localStorage, misses remembered for 3 days ───────── */
const IDX = 'misanthropy.ly.idx';
const key = (id: string) => 'misanthropy.ly.' + id;
interface Cached { at: number; ly: Lyrics | null }
function touch(id: string) {
  try {
    const idx = (JSON.parse(localStorage.getItem(IDX) ?? '[]') as string[]).filter((x) => x !== id);
    idx.unshift(id);
    for (const old of idx.splice(200)) localStorage.removeItem(key(old));
    localStorage.setItem(IDX, JSON.stringify(idx));
  } catch { /* quota */ }
}
export function cached(id: string): Cached | null {
  try { const v = localStorage.getItem(key(id)); return v ? (JSON.parse(v) as Cached) : null; } catch { return null; }
}
function store(id: string, ly: Lyrics | null) {
  try { localStorage.setItem(key(id), JSON.stringify({ at: Date.now(), ly })); touch(id); } catch { /* quota: lyrics come back from the network */ }
}

const inflight = new Map<string, Promise<Lyrics | null>>();
async function get(url: string): Promise<unknown> {
  try {
    const r = await http(url, { json: true, timeout: 9000 });
    return r.status === 200 ? r.data : null;
  } catch { return null; }
}
/** the best lyrics for a track, from the cache or LRCLIB */
export function lyricsFor(t: { id: string; title: string; artist: string; duration: number }, force = false): Promise<Lyrics | null> {
  const c = cached(t.id);
  if (!force && c && (c.ly || Date.now() - c.at < 3 * 86400e3)) { touch(t.id); return Promise.resolve(c.ly); }
  const running = inflight.get(t.id);
  if (running) return running;
  const job = (async () => {
    const q: Target = { title: t.title, artist: t.artist, duration: t.duration };
    const title = cleanTitle(t.title), artist = t.artist.trim(), split = splitArtistTitle(title);
    const asks: [string, string][] = [[title, artist]];
    if (primaryArtist(artist) !== artist) asks.push([title, primaryArtist(artist)]);
    if (split) asks.push([cleanTitle(split.title), primaryArtist(split.artist)]);
    const base = 'https://lrclib.net/api/';
    const enc = encodeURIComponent;
    const dur = t.duration > 0 ? `&duration=${Math.round(t.duration)}` : '';
    const jobs: Promise<unknown>[] = asks.map(([ti, ar]) => get(`${base}get?track_name=${enc(ti)}&artist_name=${enc(ar)}${dur}`));
    jobs.push(get(`${base}search?q=${enc(`${split ? cleanTitle(split.title) : title} ${primaryArtist(split ? split.artist : artist)}`.trim())}`));
    if (split) jobs.push(get(`${base}search?track_name=${enc(cleanTitle(split.title))}`));
    const answers = await Promise.all(jobs);
    const cands: Candidate[] = [];
    let reached = false;
    for (const a of answers) {
      if (a !== null) reached = true;
      if (Array.isArray(a)) cands.push(...(a as Candidate[]).slice(0, 15));
      else if (a && typeof a === 'object' && 'trackName' in a) cands.push(a as Candidate);
    }
    const ly = pickWinner(cands, q);
    // nothing reached the server (offline): do not remember that as "no lyrics"
    if (reached || ly) store(t.id, ly);
    return ly;
  })().finally(() => inflight.delete(t.id));
  inflight.set(t.id, job);
  return job;
}
