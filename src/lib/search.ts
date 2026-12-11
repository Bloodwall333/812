import { http } from './native';

export type ProviderId = 'reddit' | 'forums' | 'studies' | 'wiki' | 'videos' | 'web';

export interface Result {
  id: string;
  provider: ProviderId;
  title: string;
  url: string;
  snippet: string;
  site: string;
  image?: string;
  meta?: string;
  date?: number;
}

export const PROVIDERS: { id: ProviderId; label: string; color: string; hint: string }[] = [
  { id: 'reddit', label: 'Reddit', color: '#FF6B35', hint: 'r/tressless, r/looksmaxing, r/SkincareAddiction…' },
  { id: 'forums', label: 'Fóruns', color: '#BF5AF2', hint: 'looksmax.org, lookism.net, hairlosstalk, tressless…' },
  { id: 'studies', label: 'Estudos', color: '#30D158', hint: 'PubMed + PMC via Europe PMC' },
  { id: 'wiki', label: 'Wiki', color: '#AEAEB2', hint: 'Wikipedia PT e EN' },
  { id: 'videos', label: 'Vídeos', color: '#FF453A', hint: 'YouTube' },
  { id: 'web', label: 'Web', color: '#0A84FF', hint: 'Google, Yahoo, Brave, Mojeek e DuckDuckGo' },
];

export const SUBREDDITS = [
  'tressless', 'looksmaxing', 'malegrooming', 'SkincareAddiction', 'Minoxbeards', 'Biohackers',
  'HairTransplants', 'eyebrows', 'Supplements', 'Mewing', 'NootropicsDepot', 'bodyweightfitness',
];

export const FORUM_SITES = [
  'looksmax.org', 'lookism.net', 'hairlosstalk.com', 'tressless.com', 'forum.bodybuilding.com',
  'longecity.org', 'reddit.com/r/tressless',
];

export const SUGGESTIONS = [
  'minoxidil', 'bimatoprosta', 'hidrocortisona', 'finasterida', 'dutasterida', 'tretinoína',
  'dermaroller', 'ketoconazol', 'mewing', 'jawline', 'canthal tilt', 'barba minoxidil',
  'sobrancelha bimatoprosta', 'creatina queda de cabelo', 'retinol', 'protetor solar',
];

/* ───────────────────────── helpers ───────────────────────── */

const host = (u: string) => {
  try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; }
};
const decode = (s: string) => {
  const t = document.createElement('textarea');
  t.innerHTML = s;
  return t.value;
};
const clean = (s: string) => decode(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const asText = (d: unknown) => (typeof d === 'string' ? d : JSON.stringify(d ?? ''));
const asJson = (d: unknown) => (typeof d === 'string' ? JSON.parse(d) : d) as any; // eslint-disable-line @typescript-eslint/no-explicit-any
const rid = (p: string, u: string) => p + ':' + u;

function ok(status: number) {
  if (status < 200 || status >= 400) throw new Error('HTTP ' + status);
}

/* ───────────────────── multi-engine web search ───────────────────── */

type Hit = { title: string; url: string; snippet: string };
const ENGINE_HOSTS = /(^|\.)(google\.[a-z.]+|gstatic\.com|yahoo\.com|yimg\.com|bing\.com|duckduckgo\.com|brave\.com|mojeek\.com|startpage\.com|googleusercontent\.com|microsoft\.com|msn\.com)$/;
const LYNX = 'Lynx/2.9.0dev.12 libwww-FM/2.14 SSL-MM/1.4.1 GNUTLS/3.7.8';

function unwrap(href: string, base: string): string | null {
  try {
    const u = new URL(href, base);
    for (const k of ['uddg', 'url', 'q', 'u']) {
      const v = u.searchParams.get(k);
      if (v && /^https?:\/\//.test(v) && ENGINE_HOSTS.test(u.hostname)) return v;
    }
    const ru = u.pathname.match(/\/RU=([^/]+)\//);
    if (ru) return decodeURIComponent(ru[1]);
    return /^https?:$/.test(u.protocol) ? u.href : null;
  } catch { return null; }
}

/** Layout-agnostic SERP parser: any external link that owns a heading is a result. Survives markup changes. */
function parseSerp(html: string, base: string): Hit[] {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script,style,noscript,svg').forEach((n) => n.remove());
  const out: Hit[] = [];
  const seen = new Set<string>();
  const cands = doc.querySelectorAll('h2 a[href], h3 a[href], a[href] h2, a[href] h3, a[href] h4, a.result__a, a.result-link, a.title, a[href] .title, a[href] .snippet-title');
  cands.forEach((el) => {
    const a = (el.tagName === 'A' ? el : el.closest('a')) as HTMLAnchorElement | null;
    if (!a) return;
    const url = unwrap(a.getAttribute('href') || '', base);
    if (!url) return;
    const h = host(url);
    if (!h || ENGINE_HOSTS.test(h) || seen.has(url.replace(/[#?].*$/, ''))) return;
    const heading = a.querySelector('h2,h3,h4') ?? a.closest('h2,h3,h4') ?? a;
    heading.querySelectorAll('cite, span.fz-ms, .d-ib.p-abs').forEach((n) => n.remove());
    const title = (a.getAttribute('aria-label') || heading.textContent || '').replace(/\s+/g, ' ').trim();
    if (title.length < 4) return;
    const box = a.closest('li, article, .result, .snippet, .g, .algo, [data-hveid], tr') ?? a.parentElement?.parentElement;
    let snippet = (box?.textContent ?? '').replace(/\s+/g, ' ').trim();
    snippet = snippet.replace(title, '').replace(/^[\s›·|-]*\S*?\.(com|org|net|br)\S*\s*/i, '').trim().slice(0, 320);
    seen.add(url.replace(/[#?].*$/, ''));
    out.push({ title: decode(title), url, snippet: decode(snippet) });
  });
  return out.slice(0, 25);
}

const ENGINES: { name: string; run: (q: string) => Promise<Hit[]> }[] = [
  { name: 'google', run: async (q) => {
    const u = `https://www.google.com/search?hl=pt-BR&num=20&gbv=1&q=${encodeURIComponent(q)}`;
    const r = await http(u, { timeout: 9000, headers: { 'User-Agent': LYNX, Accept: 'text/html' } });
    ok(r.status); return parseSerp(asText(r.data), u);
  } },
  { name: 'yahoo', run: async (q) => {
    const u = `https://search.yahoo.com/search?n=20&p=${encodeURIComponent(q)}`;
    const r = await http(u, { timeout: 9000 }); ok(r.status); return parseSerp(asText(r.data), u);
  } },
  { name: 'brave', run: async (q) => {
    const u = `https://search.brave.com/search?source=web&q=${encodeURIComponent(q)}`;
    const r = await http(u, { timeout: 9000 }); ok(r.status); return parseSerp(asText(r.data), u);
  } },
  { name: 'mojeek', run: async (q) => {
    const u = `https://www.mojeek.com/search?q=${encodeURIComponent(q)}`;
    const r = await http(u, { timeout: 9000 }); ok(r.status); return parseSerp(asText(r.data), u);
  } },
  { name: 'ddg', run: async (q) => {
    const r = await http('https://html.duckduckgo.com/html/', {
      method: 'POST', timeout: 9000,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Referer: 'https://html.duckduckgo.com/' },
      body: 'q=' + encodeURIComponent(q) + '&kl=wt-wt',
    });
    ok(r.status); return parseSerp(asText(r.data), 'https://html.duckduckgo.com/');
  } },
];

/* ───────────── relevance ───────────── */
const STOP = new Set(['site', 'para', 'com', 'que', 'the', 'and', 'for', 'with', 'how', 'does', 'uma', 'dos', 'das', 'por', 'sem', 'org', 'www']);
export const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const tokens = (q: string) => norm(q.replace(/\(.*?\)|site:\S+|\bOR\b/g, ' ')).split(/[^a-z0-9]+/).filter((t) => t.length >= 3 && !STOP.has(t));
export function relevant(q: string, r: { title: string; snippet: string; url: string }) {
  const toks = tokens(q);
  if (!toks.length) return true;
  let u = r.url; try { u = decodeURIComponent(r.url); } catch { /* keep */ }
  const hay = norm(`${r.title} ${r.snippet} ${u.replace(/[-_/.]/g, ' ')}`);
  const hits = toks.filter((t) => hay.includes(t) || (t.length >= 6 && hay.includes(t.slice(0, t.length - 2))));
  return hits.length >= Math.ceil(toks.length * 0.6);
}
const onHosts = (u: string, hosts: string[]) => { const h = host(u); return hosts.some((x) => h === x || h.endsWith('.' + x)); };
const canon = (u: string) => u.replace(/^https?:\/\/(www\.|m\.|old\.)?/, '').replace(/[#?].*$/, '').replace(/\/$/, '');

const serpCache = new Map<string, { t: number; hits: Hit[] }>();
/**
 * All engines in parallel. Results agreed on by several engines rank first; each list is
 * filtered by `keep` (host rules) and by relevance to the query.
 */
async function webSearch(q: string, keep: (x: Hit) => boolean = () => true): Promise<Hit[]> {
  const cached = serpCache.get(q);
  let all: Hit[][];
  if (cached && Date.now() - cached.t < 600000) all = [cached.hits];
  else {
    const settled = await Promise.allSettled(ENGINES.map((e) => e.run(q)));
    all = settled.map((s) => (s.status === 'fulfilled' ? s.value : []));
    if (settled.every((s) => s.status === 'rejected')) throw new Error('Sem conexão com os buscadores');
  }
  const score = new Map<string, { hit: Hit; score: number }>();
  all.forEach((list) => list.forEach((h, i) => {
    const k = canon(h.url);
    const cur = score.get(k);
    const add = 1 + 1 / (i + 2);
    if (cur) { cur.score += add; if (h.snippet.length > cur.hit.snippet.length) cur.hit.snippet = h.snippet; }
    else score.set(k, { hit: { ...h }, score: add });
  }));
  const merged = [...score.values()].sort((a, b) => b.score - a.score).map((x) => x.hit);
  if (!cached) {
    serpCache.set(q, { t: Date.now(), hits: merged });
    if (serpCache.size > 40) serpCache.delete(serpCache.keys().next().value!);
  }
  return merged.filter((x) => keep(x) && relevant(q, x));
}

/* ───────────────────────── providers ───────────────────────── */

const API_UA = 'app812/1.1 (Android; personal research app)';

async function redditJson(q: string): Promise<Result[]> {
  const subs = SUBREDDITS.join('+');
  const r = await http(`https://www.reddit.com/r/${subs}/search.json?q=${encodeURIComponent(q)}&restrict_sr=1&sort=relevance&t=all&limit=25&raw_json=1`,
    { json: true, timeout: 7000, headers: { Accept: 'application/json', 'User-Agent': API_UA } });
  ok(r.status);
  const out: Result[] = [];
  for (const c of asJson(r.data)?.data?.children ?? []) {
    const p = c?.data;
    if (!p?.permalink || p.over_18 || !relevant(q, { title: p.title ?? '', snippet: p.selftext ?? '', url: '' })) continue;
    const preview = p.preview?.images?.[0];
    const img = preview?.resolutions?.find((x: { width: number }) => x.width >= 216)?.url ?? preview?.source?.url;
    const url = 'https://www.reddit.com' + p.permalink;
    out.push({ id: rid('reddit', url), provider: 'reddit', url, title: decode(p.title ?? ''), snippet: clean((p.selftext ?? '').slice(0, 300)),
      site: 'r/' + p.subreddit, image: img ?? (/^https:/.test(p.thumbnail ?? '') ? p.thumbnail : undefined),
      meta: `${p.score ?? 0} pts · ${p.num_comments ?? 0} coment.`, date: (p.created_utc ?? 0) * 1000 });
  }
  return out;
}

async function reddit(q: string): Promise<Result[]> {
  const [j, w] = await Promise.allSettled([
    redditJson(q),
    webSearch(`${q} site:reddit.com`, (x) => onHosts(x.url, ['reddit.com']) && /\/comments\//.test(x.url)),
  ]);
  const out: Result[] = j.status === 'fulfilled' ? j.value : [];
  const seen = new Set(out.map((x) => canon(x.url)));
  if (w.status === 'fulfilled') for (const x of w.value) {
    if (seen.has(canon(x.url))) continue;
    seen.add(canon(x.url));
    const sub = x.url.match(/\/r\/([^/]+)/)?.[1];
    out.push({ id: rid('reddit', x.url), provider: 'reddit', ...x, title: x.title.replace(/\s*[:|-]\s*r\/\w+\s*$/i, '').replace(/\s*-\s*Reddit$/i, ''), site: sub ? 'r/' + sub : 'reddit.com' });
  }
  if (!out.length && j.status === 'rejected' && w.status === 'rejected') throw new Error('Reddit indisponível');
  return out;
}

async function forums(q: string): Promise<Result[]> {
  const forumHosts = FORUM_SITES.map((s) => s.split('/')[0]).filter((h) => h !== 'reddit.com');
  const [a, b] = await Promise.allSettled([
    webSearch(`${q} (${forumHosts.map((h) => 'site:' + h).join(' OR ')})`, (x) => onHosts(x.url, forumHosts)),
    webSearch(`${q} site:looksmax.org`, (x) => onHosts(x.url, ['looksmax.org'])),
  ]);
  const seen = new Set<string>();
  const out: Result[] = [];
  for (const s of [b, a]) if (s.status === 'fulfilled') for (const x of s.value) {
    if (seen.has(canon(x.url))) continue;
    seen.add(canon(x.url));
    out.push({ id: rid('forums', x.url), provider: 'forums', ...x, title: x.title.replace(/\s*\|\s*Looksmax\.org.*$/i, ''), site: host(x.url) });
  }
  if (!out.length && a.status === 'rejected' && b.status === 'rejected') throw new Error('Fóruns indisponíveis');
  return out;
}

async function pubmed(q: string): Promise<Result[]> {
  const base = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/';
  const s = await http(`${base}esearch.fcgi?db=pubmed&retmode=json&retmax=15&sort=relevance&term=${encodeURIComponent(q)}`, { json: true });
  ok(s.status);
  const ids: string[] = asJson(s.data)?.esearchresult?.idlist ?? [];
  if (!ids.length) return [];
  const m = await http(`${base}esummary.fcgi?db=pubmed&retmode=json&id=${ids.join(',')}`, { json: true });
  ok(m.status);
  const res = asJson(m.data)?.result ?? {};
  return ids.filter((id) => res[id]).map((id) => {
    const p = res[id];
    const url = `https://pubmed.ncbi.nlm.nih.gov/${id}/`;
    return { id: rid('studies', url), provider: 'studies' as const, url, title: clean(p.title ?? ''), snippet: (p.authors ?? []).slice(0, 3).map((a: { name: string }) => a.name).join(', '),
      site: p.source || 'PubMed', meta: [p.pubdate?.slice(0, 4), (p.pubtype ?? []).find((t: string) => /review|meta|trial/i.test(t))].filter(Boolean).join(' · ') };
  });
}

async function studies(q: string): Promise<Result[]> {
  try { const r = await europePmc(q); if (r.length) return r; } catch { /* fall back */ }
  return pubmed(q);
}

async function europePmc(q: string): Promise<Result[]> {
  const url = 'https://www.ebi.ac.uk/europepmc/webservices/rest/search?format=json&resultType=core&pageSize=20&sort=RELEVANCE&query='
    + encodeURIComponent(q);
  const r = await http(url, { json: true, timeout: 12000, headers: { 'User-Agent': API_UA } });
  ok(r.status);
  const list = asJson(r.data)?.resultList?.result ?? [];
  return list.map((p: any): Result => { // eslint-disable-line @typescript-eslint/no-explicit-any
    const link = p.doi ? `https://doi.org/${p.doi}`
      : p.pmid ? `https://pubmed.ncbi.nlm.nih.gov/${p.pmid}/`
      : `https://europepmc.org/article/${p.source}/${p.id}`;
    const journal = p.journalInfo?.journal?.title ?? p.journalTitle ?? p.bookOrReportDetails?.publisher ?? '';
    const kind = (p.pubTypeList?.pubType ?? []).find((t: string) => /review|meta-analysis|trial/i.test(t));
    return {
      id: rid('studies', link), provider: 'studies', url: link,
      title: clean(p.title ?? ''), snippet: clean(p.abstractText ?? '').slice(0, 420),
      site: journal || 'Europe PMC',
      meta: [p.pubYear, kind, p.citedByCount ? `${p.citedByCount} citações` : '', p.isOpenAccess === 'Y' ? 'acesso aberto' : '']
        .filter(Boolean).join(' · '),
    };
  });
}

async function wiki(q: string): Promise<Result[]> {
  const one = async (lang: string) => {
    const u = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&generator=search&gsrlimit=5&gsrsearch=${encodeURIComponent(q)}`
      + '&prop=pageimages|extracts&exintro=1&explaintext=1&exsentences=2&piprop=thumbnail&pithumbsize=320';
    const r = await http(u, { json: true, timeout: 9000, headers: { 'User-Agent': API_UA, Accept: 'application/json' } });
    ok(r.status);
    const pages = (asJson(r.data)?.query?.pages ?? []) as { title: string; index: number; extract?: string; thumbnail?: { source: string } }[];
    return pages.sort((x, y) => x.index - y.index).map((p): Result => {
      const url = `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`;
      return { id: rid('wiki', url), provider: 'wiki', url, title: p.title, site: `${lang}.wikipedia.org`, snippet: (p.extract ?? '').slice(0, 300), image: p.thumbnail?.source };
    }).filter((x) => relevant(q, x));
  };
  const s = await Promise.allSettled([one('pt'), one('en')]);
  const out = s.flatMap((x) => (x.status === 'fulfilled' ? x.value : []));
  if (!out.length && s.every((x) => x.status === 'rejected')) throw new Error('Wikipedia indisponível');
  return out;
}

const ytId = (u: string) => u.match(/(?:v=|youtu\.be\/|shorts\/)([\w-]{11})/)?.[1];

async function videos(q: string): Promise<Result[]> {
  const r = await webSearch(`${q} site:youtube.com`, (x) => !!ytId(x.url));
  return r.filter((x) => ytId(x.url)).map((x) => ({
    id: rid('videos', x.url), provider: 'videos' as const, ...x,
    title: x.title.replace(/\s*-\s*YouTube$/, ''), site: 'youtube.com',
    image: `https://i.ytimg.com/vi/${ytId(x.url)}/hqdefault.jpg`,
  }));
}

async function web(q: string): Promise<Result[]> {
  const r = await webSearch(q, (x) => !/(instagram|facebook|tiktok|pinterest|youtube)\.com/.test(host(x.url)));
  return r.map((x) => ({ id: rid('web', x.url), provider: 'web' as const, ...x, site: host(x.url) }));
}

const RUN: Record<ProviderId, (q: string) => Promise<Result[]>> = { reddit, forums, studies, wiki, videos, web };

export interface ProviderState { status: 'loading' | 'done' | 'error'; results: Result[]; error?: string }

/** Runs every provider in parallel and reports each one as it finishes. */
export function runSearch(q: string, providers: ProviderId[], onUpdate: (p: ProviderId, s: ProviderState) => void) {
  let cancelled = false;
  for (const p of providers) {
    onUpdate(p, { status: 'loading', results: [] });
    RUN[p](q)
      .then((results) => { if (!cancelled) onUpdate(p, { status: 'done', results: results.filter((r) => r.title && r.url) }); })
      .catch((e: unknown) => {
        if (!cancelled) onUpdate(p, { status: 'error', results: [], error: e instanceof Error ? e.message : 'Falhou' });
      });
  }
  return () => { cancelled = true; };
}

/* ───────────────────── link preview (og:image) ───────────────────── */

const PREVIEW_KEY = '812.previews';
const cache: Map<string, string | null> = new Map();
try {
  const saved = JSON.parse(localStorage.getItem(PREVIEW_KEY) ?? '[]');
  if (Array.isArray(saved)) for (const [k, v] of saved) if (typeof k === 'string') cache.set(k, typeof v === 'string' ? v : null);
} catch { /* ignore */ }
let persistTimer = 0;
function persistPreviews() {
  clearTimeout(persistTimer);
  persistTimer = window.setTimeout(() => {
    try { localStorage.setItem(PREVIEW_KEY, JSON.stringify([...cache].slice(-400))); } catch { /* full */ }
  }, 800);
}

const inflight = new Map<string, Promise<string | null>>();
let active = 0;
const queue: (() => void)[] = [];
const slot = () => new Promise<void>((res) => { if (active < 4) { active++; res(); } else queue.push(() => { active++; res(); }); });
const release = () => { active--; queue.shift()?.(); };

function extractImage(html: string, base: string): string | null {
  const head = html.slice(0, 400000);
  const doc = new DOMParser().parseFromString(head, 'text/html');
  const pick = [
    'meta[property="og:image:secure_url"]', 'meta[property="og:image"]', 'meta[name="og:image"]',
    'meta[name="twitter:image"]', 'meta[name="twitter:image:src"]', 'meta[property="twitter:image"]',
    'link[rel="image_src"]', 'meta[itemprop="image"]',
  ];
  for (const sel of pick) {
    const el = doc.querySelector(sel);
    const v = el?.getAttribute('content') || el?.getAttribute('href');
    if (v) {
      const u = toHttps(decode(v.trim()), base);
      if (u) return u;
    }
  }
  // Forums often have no og:image: take the first sizeable content image.
  const img = [...doc.querySelectorAll('img[src]')].find((i) => {
    const w = Number(i.getAttribute('width') || 0);
    const src = i.getAttribute('src') || '';
    return (w === 0 || w >= 120) && !/avatar|logo|sprite|icon|smilie|emoji|pixel|data:/i.test(src);
  });
  return img ? toHttps(img.getAttribute('src')!, base) : null;
}

/** Absolute https URL or null. The WebView blocks mixed content, so http:// images would never paint. */
function toHttps(raw: string, base: string): string | null {
  try {
    const u = new URL(raw, base);
    if (u.protocol === 'http:') u.protocol = 'https:';
    return u.protocol === 'https:' ? u.href : null;
  } catch { return null; }
}

export function fetchPreview(url: string): Promise<string | null> {
  if (cache.has(url)) return Promise.resolve(cache.get(url)!);
  const existing = inflight.get(url);
  if (existing) return existing;
  const p = (async () => {
    await slot();
    try {
      const r = await http(url, { timeout: 9000, headers: { Accept: 'text/html,application/xhtml+xml' } });
      const img = r.status < 400 ? extractImage(asText(r.data), r.url || url) : null;
      cache.set(url, img);
      persistPreviews();
      return img;
    } catch {
      return null; // network errors are not cached, so a later visit retries
    } finally {
      release();
      inflight.delete(url);
    }
  })();
  inflight.set(url, p);
  return p;
}

export const favicon = (u: string) => `https://www.google.com/s2/favicons?domain=${host(u)}&sz=128`;
export { host };

/** Direct links when the user wants the engine itself (opened in the in-app browser). */
export const externalSearches = (q: string) => [
  { label: 'Google', url: `https://www.google.com/search?q=${encodeURIComponent(q)}` },
  { label: 'Reddit', url: `https://www.reddit.com/search/?q=${encodeURIComponent(q)}` },
  { label: 'looksmax.org', url: `https://www.google.com/search?q=${encodeURIComponent(q + ' site:looksmax.org')}` },
  { label: 'YouTube', url: `https://m.youtube.com/results?search_query=${encodeURIComponent(q)}` },
];
