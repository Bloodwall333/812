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
  { id: 'web', label: 'Web', color: '#0A84FF', hint: 'DuckDuckGo / Bing' },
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

/* ───────────────────── generic web engines ───────────────────── */

async function duckduckgo(q: string): Promise<{ title: string; url: string; snippet: string }[]> {
  const r = await http('https://html.duckduckgo.com/html/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Referer: 'https://html.duckduckgo.com/' },
    body: 'q=' + encodeURIComponent(q) + '&kl=wt-wt',
  });
  ok(r.status);
  const doc = new DOMParser().parseFromString(asText(r.data), 'text/html');
  const out: { title: string; url: string; snippet: string }[] = [];
  doc.querySelectorAll('.result').forEach((el) => {
    if (el.classList.contains('result--ad')) return;
    const a = el.querySelector<HTMLAnchorElement>('a.result__a');
    if (!a) return;
    let href = a.getAttribute('href') || '';
    const m = href.match(/[?&]uddg=([^&]+)/);
    if (m) href = decodeURIComponent(m[1]);
    if (href.startsWith('//')) href = 'https:' + href;
    if (!/^https?:\/\//.test(href) || host(href).endsWith('duckduckgo.com')) return;
    out.push({ title: clean(a.innerHTML), url: href, snippet: clean(el.querySelector('.result__snippet')?.innerHTML ?? '') });
  });
  if (!out.length && /anomaly|captcha|challenge/i.test(asText(r.data))) throw new Error('DDG bloqueou');
  return out;
}

async function bing(q: string): Promise<{ title: string; url: string; snippet: string }[]> {
  const r = await http('https://www.bing.com/search?format=rss&count=30&q=' + encodeURIComponent(q));
  ok(r.status);
  const doc = new DOMParser().parseFromString(asText(r.data), 'text/xml');
  return [...doc.querySelectorAll('item')].map((it) => ({
    title: clean(it.querySelector('title')?.textContent ?? ''),
    url: it.querySelector('link')?.textContent?.trim() ?? '',
    snippet: clean(it.querySelector('description')?.textContent ?? ''),
  })).filter((x) => /^https?:\/\//.test(x.url));
}

async function ddgLite(q: string): Promise<{ title: string; url: string; snippet: string }[]> {
  const r = await http('https://lite.duckduckgo.com/lite/', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Referer: 'https://lite.duckduckgo.com/' },
    body: 'q=' + encodeURIComponent(q),
  });
  ok(r.status);
  const doc = new DOMParser().parseFromString(asText(r.data), 'text/html');
  const out: { title: string; url: string; snippet: string }[] = [];
  doc.querySelectorAll('a.result-link').forEach((a) => {
    let href = a.getAttribute('href') || '';
    const m = href.match(/[?&]uddg=([^&]+)/);
    if (m) href = decodeURIComponent(m[1]);
    if (href.startsWith('//')) href = 'https:' + href;
    if (!/^https?:\/\//.test(href)) return;
    const row = a.closest('tr');
    const snip = row?.nextElementSibling?.querySelector('.result-snippet')?.innerHTML ?? '';
    out.push({ title: clean(a.innerHTML), url: href, snippet: clean(snip) });
  });
  return out;
}

/* ───────────── relevance: drop anything that doesn't mention the query ───────────── */
const STOP = new Set(['site', 'para', 'com', 'que', 'the', 'and', 'for', 'with', 'how', 'does', 'uma', 'dos', 'das', 'por', 'sem']);
export const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const tokens = (q: string) => norm(q).replace(/site:\S+/g, '').split(/[^a-z0-9]+/).filter((t) => t.length >= 3 && !STOP.has(t));
export function relevant(q: string, r: { title: string; snippet: string; url: string }) {
  const toks = tokens(q);
  if (!toks.length) return true;
  const hay = norm(`${r.title} ${r.snippet} ${decodeURIComponent(r.url).replace(/[-_/.]/g, ' ')}`);
  const hits = toks.filter((t) => hay.includes(t) || (t.length >= 6 && hay.includes(t.slice(0, Math.max(5, t.length - 2)))));
  return hits.length >= Math.ceil(toks.length * 0.6);
}
const onHosts = (u: string, hosts: string[]) => { const h = host(u); return hosts.some((x) => h === x || h.endsWith('.' + x)); };

/** DuckDuckGo → DDG lite → Bing RSS. Each engine's output is relevance-filtered; the first one with real hits wins. */
async function webSearch(q: string, keep: (x: { title: string; url: string; snippet: string }) => boolean = () => true) {
  const base = q.replace(/\(.*\)|site:\S+/g, '').trim();
  let lastErr: unknown = null;
  for (const engine of [duckduckgo, ddgLite, bing]) {
    try {
      const r = (await engine(q)).filter((x) => keep(x) && relevant(base, x));
      if (r.length) return r;
    } catch (e) { lastErr = e; }
  }
  if (lastErr) throw lastErr instanceof Error ? lastErr : new Error('Busca falhou');
  return [];
}

/* ───────────────────────── providers ───────────────────────── */

async function reddit(q: string): Promise<Result[]> {
  const mk = (url: string) => http(url, { json: true, headers: { Accept: 'application/json', 'User-Agent': 'android:app.812:v1.1 (personal research app)' } });
  try {
    const subs = SUBREDDITS.join('+');
    const [a, b] = await Promise.allSettled([
      mk(`https://www.reddit.com/r/${subs}/search.json?q=${encodeURIComponent(q)}&restrict_sr=1&sort=relevance&t=all&limit=25&raw_json=1`),
      mk(`https://old.reddit.com/search.json?q=${encodeURIComponent(q)}&sort=relevance&t=all&limit=15&raw_json=1`),
    ]);
    const seen = new Set<string>();
    const out: Result[] = [];
    for (const s of [a, b]) {
      if (s.status !== 'fulfilled' || s.value.status !== 200) continue;
      const children = asJson(s.value.data)?.data?.children ?? [];
      for (const c of children) {
        const p = c?.data;
        if (!p?.permalink || seen.has(p.id) || p.over_18) continue;
        if (!relevant(q, { title: p.title ?? '', snippet: p.selftext ?? '', url: '' })) continue;
        seen.add(p.id);
        const preview = p.preview?.images?.[0];
        const img = preview?.resolutions?.find((x: { width: number }) => x.width >= 216)?.url ?? preview?.source?.url;
        const thumb = typeof p.thumbnail === 'string' && /^https?:/.test(p.thumbnail) ? p.thumbnail : undefined;
        const url = 'https://www.reddit.com' + p.permalink;
        out.push({
          id: rid('reddit', url), provider: 'reddit', url,
          title: decode(p.title ?? ''), snippet: clean((p.selftext ?? '').slice(0, 400)),
          site: 'r/' + p.subreddit, image: img ?? thumb,
          meta: `${p.score ?? 0} pts · ${p.num_comments ?? 0} coment.`, date: (p.created_utc ?? 0) * 1000,
        });
      }
    }
    if (out.length) return out;
    throw new Error('vazio');
  } catch {
    const r = await webSearch(`${q} site:reddit.com`, (x) => onHosts(x.url, ['reddit.com']));
    return r.map((x) => ({ id: rid('reddit', x.url), provider: 'reddit' as const, ...x, site: host(x.url) }));
  }
}

async function forums(q: string): Promise<Result[]> {
  // Two narrower queries return far more forum threads than one huge OR chain.
  const groups = [
    FORUM_SITES.slice(0, 3).map((s) => 'site:' + s).join(' OR '),
    FORUM_SITES.slice(3).map((s) => 'site:' + s).join(' OR '),
  ];
  const forumHosts = FORUM_SITES.map((s) => s.split('/')[0]);
  const settled = await Promise.allSettled(groups.map((g) => webSearch(`${q} (${g})`, (x) => onHosts(x.url, forumHosts))));
  const seen = new Set<string>();
  const out: Result[] = [];
  const lists = settled.map((s) => (s.status === 'fulfilled' ? s.value : []));
  // interleave the two groups so the top of the list mixes sources
  for (let i = 0; i < 30; i++)
    for (const l of lists) {
      const x = l[i];
      if (!x || seen.has(x.url)) continue;
      seen.add(x.url);
      out.push({ id: rid('forums', x.url), provider: 'forums', ...x, site: host(x.url) });
    }
  if (!out.length && settled.every((s) => s.status === 'rejected')) throw new Error('Fóruns indisponíveis');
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
  const r = await http(url, { json: true, timeout: 15000 });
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
    const r = await http(`https://${lang}.wikipedia.org/w/rest.php/v1/search/page?limit=6&q=${encodeURIComponent(q)}`, { json: true });
    ok(r.status);
    return (asJson(r.data)?.pages ?? []).map((p: any): Result => { // eslint-disable-line @typescript-eslint/no-explicit-any
      const url = `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(p.key)}`;
      const t = p.thumbnail?.url as string | undefined;
      return {
        id: rid('wiki', url), provider: 'wiki', url, title: p.title, site: `${lang}.wikipedia.org`,
        snippet: clean(p.excerpt ?? p.description ?? ''), meta: p.description ?? undefined,
        image: t ? (t.startsWith('//') ? 'https:' + t : t).replace(/\/\d+px-/, '/320px-') : undefined,
      };
    });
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
  const r = await webSearch(q, (x) => !/(instagram|facebook|tiktok|pinterest)\.com/.test(host(x.url)));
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
      try { return new URL(decode(v.trim()), base).href; } catch { /* next */ }
    }
  }
  // Forums often have no og:image: take the first sizeable content image.
  const img = [...doc.querySelectorAll('img[src]')].find((i) => {
    const w = Number(i.getAttribute('width') || 0);
    const src = i.getAttribute('src') || '';
    return (w === 0 || w >= 120) && !/avatar|logo|sprite|icon|smilie|emoji|pixel|data:/i.test(src);
  });
  if (img) {
    try { return new URL(img.getAttribute('src')!, base).href; } catch { /* none */ }
  }
  return null;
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
