import { http } from './native';

export type ProviderId = 'reddit' | 'forums' | 'guides' | 'studies' | 'wiki' | 'videos' | 'web';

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
  /** a YouTube Short (9:16) */
  vertical?: boolean;
}

export const PROVIDERS: { id: ProviderId; label: string; color: string; hint: string }[] = [
  { id: 'reddit', label: 'Reddit', color: '#FF6B35', hint: 'r/tressless, r/looksmaxing, r/SkincareAddiction…' },
  { id: 'forums', label: 'Fóruns', color: '#BF5AF2', hint: 'looksmax.org, lookism.net, hairlosstalk, tressless…' },
  { id: 'guides', label: 'Guias', color: '#FFD60A', hint: 'Examine, Healthline, Mayo, DermNet, Tua Saúde, Drauzio…' },
  { id: 'studies', label: 'Estudos', color: '#30D158', hint: 'Europe PMC, PubMed e OpenAlex' },
  { id: 'wiki', label: 'Wiki', color: '#AEAEB2', hint: 'Wikipedia PT e EN' },
  { id: 'videos', label: 'Vídeos', color: '#FF453A', hint: 'YouTube' },
  { id: 'web', label: 'Web', color: '#0A84FF', hint: 'Google, Yahoo, Brave, Mojeek e DuckDuckGo' },
];

export const SUBREDDITS = [
  'looksmaxing', 'looksmax', 'LooksmaxingAdvice', 'tressless', 'HairTransplants', 'Minoxbeards', 'beards',
  'malegrooming', 'SkincareAddiction', 'Skincare_Addiction', 'acne', 'AsianBeauty', 'tretinoin', 'Accutane',
  'Mewing', 'orthotropics', 'jawsurgery', 'PlasticSurgery', 'eyebrows', 'Biohackers', 'Supplements',
  'moreplatesmoredates', 'Testosterone', 'fitness', 'bodyweightfitness', 'loseit', 'intermittentfasting',
  'Semaglutide', 'malefashionadvice', 'Hair', 'NootropicsDepot',
];

export const FORUM_SITES = [
  'looksmax.org', 'lookism.net', 'hairlosstalk.com', 'tressless.com', 'baldtruthtalk.com', 'forum.bodybuilding.com',
  'longecity.org', 'meso-rx.org', 'anabolicminds.com', 'professionalmuscle.com', 't-nation.com', 'excelmale.com',
];

const GUIDE_SITES_EN = ['examine.com', 'healthline.com', 'mayoclinic.org', 'clevelandclinic.org', 'dermnetnz.org', 'aad.org',
  'webmd.com', 'verywellhealth.com', 'medicalnewstoday.com', 'menshealth.com', 'gq.com', 'stronglifts.com'];
const GUIDE_SITES_PT = ['tuasaude.com', 'drauziovarella.uol.com.br', 'minhavida.com.br', 'sbd.org.br', 'sbcp.org.br',
  'vogue.globo.com', 'gq.globo.com', 'menshealth.com.br', 'boaforma.abril.com.br'];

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
    const bu = u.hostname.endsWith('bing.com') ? u.searchParams.get('u') : null;
    if (bu && bu.startsWith('a1')) {
      const v = atob(bu.slice(2).replace(/-/g, '+').replace(/_/g, '/'));
      if (/^https?:\/\//.test(v)) return v;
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
  { name: 'bing', run: async (q) => {
    const u = `https://www.bing.com/search?count=30&q=${encodeURIComponent(q)}`;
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
export function relevant(q: string, r: { title: string; snippet: string; url: string }, ratio = 0.6) {
  const toks = tokens(q);
  if (!toks.length) return true;
  let u = r.url; try { u = decodeURIComponent(r.url); } catch { /* keep */ }
  const hay = norm(`${r.title} ${r.snippet} ${u.replace(/[-_/.]/g, ' ')}`);
  const hits = toks.filter((t) => hay.includes(t) || (t.length >= 6 && hay.includes(t.slice(0, t.length - 2))));
  const need = Math.max(1, Math.ceil(toks.length * ratio));
  // Loose mode still wants two terms when there are two: one shared word ("hair") is not a topic.
  return hits.length >= (toks.length >= 2 ? Math.max(2, need) : need);
}
/** Relevant to any phrasing of the query. Loose mode is the fallback when the strict pass found nothing. */
const relAny = (qs: string[], r: { title: string; snippet: string; url: string }, loose = false) =>
  qs.some((q) => relevant(q, r, loose ? 0.34 : 0.6));

/* ───────────────────── query expansion (PT → EN looksmax) ───────────────────── */

// Most looksmax knowledge is written in English. Each entry: normalized PT pattern → English terms,
// the first is the main translation and the rest are alternative phrasings. Specific entries come first.
const GLOSSARY: [string, string][] = [
  ['(secar|emagrecer|afinar|definir) (o |a )?(rosto|cara|face)|gordura (no |do |da )?(rosto|cara|facial)|rosto (magro|inchado|redondo)|bochechas?', 'lose face fat|facial fat loss|debloat face'],
  ['inchaco|inchado|retencao (de )?(liquido|agua)', 'debloat|water retention'],
  ['papada|queixo duplo', 'double chin|submental fat'],
  ['(mandibula|maxilar|queixo) (definid[oa]|marcad[oa])|mandibula|maxilar', 'jawline|mandible'],
  ['macas do rosto|zigomaticos?', 'cheekbones'],
  ['postura (da |de )?lingua', 'mewing|tongue posture'],
  ['harmonizacao facial|preenchimento', 'facial fillers|filler'],
  ['simetria( facial)?', 'facial symmetry'],
  ['queda (de |do )?cabelo|calvicie|careca|ficando careca|alopecia', 'hair loss|balding'],
  ['entradas', 'receding hairline'],
  ['cabelo (ralo|fino)|afinamento( do cabelo)?', 'thinning hair'],
  ['(crescer|nascer|recuperar) (o )?cabelo', 'hair regrowth'],
  ['transplante (capilar|de cabelo)', 'hair transplant'],
  ['couro cabeludo( oleoso)?', 'scalp'],
  ['caspa|dermatite seborreica', 'dandruff|seborrheic dermatitis'],
  ['cicatriz(es)? de acne|marcas de acne', 'acne scars'],
  ['manchas?( na pele| escuras)?|melasma|hiperpigmentacao', 'hyperpigmentation|dark spots'],
  ['espinhas?|acne|cravos?', 'acne|pimples'],
  ['poros?( abertos)?', 'pores'],
  ['pele oleosa|oleosidade', 'oily skin'],
  ['pele seca|ressecad[oa]', 'dry skin'],
  ['olheiras?', 'dark circles|under eye'],
  ['bolsas? (nos |sob os |embaixo dos )?olhos', 'under eye bags'],
  ['rugas?|linhas de expressao', 'wrinkles|anti aging'],
  ['protetor solar|filtro solar', 'sunscreen'],
  ['clarear (a )?pele|clareamento( de pele)?', 'skin brightening'],
  ['clarear (os )?dentes|clareamento dental', 'teeth whitening'],
  ['hidratante', 'moisturizer'],
  ['esfoliar|esfoliacao|esfoliante', 'exfoliation'],
  ['rotina de skincare|skin ?care', 'skincare routine'],
  ['canthal tilt|olhos? puxados?|cantopexia', 'canthal tilt'],
  ['olhos? caidos?|palpebras? caidas?', 'hooded eyes|eye area'],
  ['palpebras?', 'eyelids'],
  ['sobrancelhas?', 'eyebrows'],
  ['cilios', 'eyelashes'],
  ['barba (falhada|rala)|falhas na barba', 'patchy beard'],
  ['(crescer|engrossar) (a )?barba', 'beard growth'],
  ['bigode', 'mustache'],
  ['barba', 'beard'],
  ['(ganhar|aumentar) (massa|musculo)|hipertrofia', 'muscle gain|hypertrophy'],
  ['(perder|queimar) (peso|gordura)|emagrecer|emagrecimento', 'fat loss|weight loss'],
  ['gordura (corporal|abdominal|localizada)|gordura', 'body fat'],
  ['secar|cutting', 'cutting|fat loss'],
  ['barriga|abdomen|abdominal|tanquinho', 'abs|belly fat'],
  ['ombros?', 'shoulders'],
  ['pescoco', 'neck'],
  ['peito(ral)?', 'chest'],
  ['bracos?', 'arms'],
  ['costas', 'back'],
  ['(aumentar|crescer) (a )?altura|altura', 'height|height increase'],
  ['postura', 'posture'],
  ['jejum( intermitente)?', 'intermittent fasting'],
  ['dieta', 'diet'],
  ['treino|academia|musculacao', 'workout|gym'],
  ['sono|dormir', 'sleep'],
  ['testosterona', 'testosterone'],
  ['estrogenio', 'estrogen'],
  ['suplementos?|suplementacao', 'supplements'],
  ['creatina', 'creatine'],
  ['colageno', 'collagen'],
  ['zinco', 'zinc'],
  ['finasterida', 'finasteride'],
  ['dutasterida', 'dutasteride'],
  ['isotretinoina|roacutan', 'isotretinoin|accutane'],
  ['tretinoina', 'tretinoin'],
  ['adapaleno', 'adapalene'],
  ['bimatoprosta', 'bimatoprost'],
  ['cetoconazol|ketoconazol', 'ketoconazole'],
  ['hidrocortisona', 'hydrocortisone'],
  ['espironolactona', 'spironolactone'],
  ['acido azelaico', 'azelaic acid'],
  ['acido salicilico', 'salicylic acid'],
  ['acido hialuronico', 'hyaluronic acid'],
  ['niacinamida', 'niacinamide'],
  ['peroxido de benzoila', 'benzoyl peroxide'],
  ['vitamina c', 'vitamin c'],
  ['vitamina d', 'vitamin d'],
  ['oleo de ricino', 'castor oil'],
  ['oleo de alecrim', 'rosemary oil'],
  ['microagulhamento|dermaroller|dermapen', 'microneedling|dermaroller'],
  ['semaglutida|ozempic', 'semaglutide'],
  ['tirzepatida|mounjaro', 'tirzepatide'],
  ['dentes', 'teeth'],
  ['labios?', 'lips'],
  ['nariz', 'nose'],
  ['sorriso', 'smile'],
  ['pele', 'skin'],
  ['cabelo|cabelos', 'hair'],
  ['olhos?', 'eyes'],
  ['rosto|cara|face', 'face'],
  ['(ficar|ser) (mais )?bonito|melhorar (a )?aparencia|aparencia', 'looksmax|appearance'],
  ['estilo|roupas?|vestir', 'style|fashion'],
  ['perfume', 'fragrance'],
  ['antes e depois', 'before and after'],
  ['efeitos? colaterais?', 'side effects'],
  ['resultados?', 'results'],
  ['rotina', 'routine'],
  ['natural(mente)?', 'natural'],
  ['melhor(es)?', 'best'],
  ['funciona', 'works'],
  ['como', 'how to'],
];
const PT_STOP = new Set('e o a os as de do da dos das no na nos nas em para pra pro com sem um uma que por meu minha se ou mais muito pelo pela ao'.split(' '));
const GLOSS = GLOSSARY.map(([pt, en]) => ({ re: new RegExp(`\\b(?:${pt})\\b`, 'g'), terms: en.split('|') }));

export interface Expanded {
  /** Original query plus the English translation: for the web engines (each query costs 5 engines). */
  web: string[];
  /** Also each concept alone and an alternative phrasing: for APIs and relevance checks. */
  all: string[];
  en: string;
  /** The main concept alone, in English ("lose face fat"): best for narrow archives. */
  core: string;
}

const expandCache = new Map<string, Expanded>();
export function expand(q: string): Expanded {
  const hit = expandCache.get(q);
  if (hit) return hit;
  let s = ` ${norm(q).replace(/[^a-z0-9 ]+/g, ' ')} `;
  const concepts: string[][] = [];
  GLOSS.forEach((g, i) => {
    s = s.replace(g.re, () => { if (!concepts.some((c) => c === g.terms)) concepts.push(g.terms); return ` \u0001${i} `; });
  });
  const words: string[] = [];
  for (const w of s.trim().split(/\s+/)) {
    if (!w) continue;
    if (w[0] === '\u0001') words.push(...GLOSS[Number(w.slice(1))].terms[0].split(' '));
    else if (!PT_STOP.has(w)) words.push(w);
  }
  const en = [...new Set(words)].join(' ');
  const uniq = (xs: string[]) => [...new Set(xs.map((x) => x.trim()).filter(Boolean))];
  const meaningful = concepts.filter((c) => !/^(how to|best|works|results|routine|natural)$/.test(c[0]));
  const all = uniq([q, en,
    ...(meaningful.length > 1 ? meaningful.slice(0, 3).map((c) => c[0]) : []),
    ...(meaningful[0]?.slice(1, 2) ?? []),
  ]).slice(0, 6);
  const out = { web: uniq([q, en]), all, en, core: meaningful[0]?.[0] ?? (en || q) };
  expandCache.set(q, out);
  if (expandCache.size > 60) expandCache.delete(expandCache.keys().next().value!);
  return out;
}

const onHosts = (u: string, hosts: string[]) => { const h = host(u); return hosts.some((x) => h === x || h.endsWith('.' + x)); };
/** Dedupe key: drops scheme, mobile hosts, hash and tracking params, but keeps ids like ?v= or ?t=. */
const canon = (u: string) => u.replace(/^https?:\/\/(www\.|m\.|old\.)?/, '').replace(/#.*$/, '')
  .replace(/([?&])(utm_[a-z]+|ref|ref_src|fbclid|gclid|si|feature|share_id|context)=[^&]*/g, '$1').replace(/[?&]+$/, '').replace(/\?&+/, '?').replace(/\/$/, '');

const serpCache = new Map<string, { t: number; hits: Hit[] }>();
// Share identical lookups. Keep a rate-limited engine quiet across feed tabs.
const waiting = new Map<string, Promise<Hit[]>>();
const quietUntil = new Map<string, number>();
async function runEngine(engine:typeof ENGINES[number], q:string) {
  const key=engine.name+' '+q;
  const current=waiting.get(key);
  if(current) return current;
  if ((quietUntil.get(engine.name) ?? 0) > Date.now()) return [];
  const task=engine.run(q).catch(e=>{
    const code=e instanceof Error ? e.message : '';
    if(code==='HTTP 429' || code==='HTTP 403') quietUntil.set(engine.name,Date.now()+60000);
    throw e;
  }).finally(()=>waiting.delete(key));
  waiting.set(key,task);
  return task;
}

/**
 * All engines in parallel. Results agreed on by several engines rank first; each list is
 * filtered by `keep` (host rules) and by relevance to the query.
 */
export async function webSearch(q: string, keep: (x: Hit) => boolean = () => true, rel: string[] = [q], loose = false): Promise<Hit[]> {
  const cached = serpCache.get(q);
  let all: Hit[][];
  if (cached && Date.now() - cached.t < 600000) all = [cached.hits];
  else {
    const settled: PromiseSettledResult<Hit[]>[] = [];
    const batch = q.includes('site:') && loose ? 2 : ENGINES.length;
    for(let start=0;start<ENGINES.length;start+=batch) {
      const results=await Promise.allSettled(ENGINES.slice(start,start+batch).map(e=>runEngine(e,q)));
      settled.push(...results);
      if(results.some(r=>r.status==='fulfilled' && r.value.filter(keep).length>=5)) break;
    }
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
  if (merged.length && (!cached || Date.now() - cached.t >= 600000)) {
    serpCache.set(q, { t: Date.now(), hits: merged });
    if (serpCache.size > 40) serpCache.delete(serpCache.keys().next().value!);
  }
  return merged.filter((x) => keep(x) && relAny(rel, x, loose));
}

/** Same search in every phrasing, merged; retried loosely (from cache) when the strict pass is empty. */
async function multiWeb(qs: string[], keep: (x: Hit) => boolean, rel: string[]): Promise<Hit[]> {
  const pass = async (loose: boolean) => {
    const settled = await Promise.allSettled(qs.map((q) => webSearch(q, keep, rel, loose)));
    if (settled.every((x) => x.status === 'rejected')) throw (settled[0] as PromiseRejectedResult).reason;
    return mergeHits(settled.map((x) => (x.status === 'fulfilled' ? x.value : [])));
  };
  const strict = await pass(false);
  return strict.length ? strict : pass(true);
}
/** Round-robin merge so every phrasing contributes its best results first. */
function mergeHits<T extends { url: string }>(lists: T[][]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (let i = 0; lists.some((l) => i < l.length); i++) for (const l of lists) {
    const x = l[i];
    if (x && !seen.has(canon(x.url))) { seen.add(canon(x.url)); out.push(x); }
  }
  return out;
}

/* ───────────────────────── providers ───────────────────────── */

const API_UA = 'app812/1.1 (Android; personal research app)';

type RedditOpts = { subs?: boolean; loose?: boolean; rel: string[] };
async function redditJson(q: string, o: RedditOpts): Promise<Result[]> {
  const base = o.subs === false ? 'https://www.reddit.com/search.json?' : `https://www.reddit.com/r/${SUBREDDITS.join('+')}/search.json?restrict_sr=1&`;
  const r = await http(`${base}q=${encodeURIComponent(q)}&sort=relevance&t=all&limit=50&raw_json=1`,
    { json: true, timeout: 8000, headers: { Accept: 'application/json', 'User-Agent': API_UA } });
  ok(r.status);
  const out: Result[] = [];
  for (const c of asJson(r.data)?.data?.children ?? []) {
    const p = c?.data;
    if (!p?.permalink || p.over_18 || !relAny(o.rel, { title: p.title ?? '', snippet: (p.selftext ?? '').slice(0, 1500), url: '' }, o.loose)) continue;
    const preview = p.preview?.images?.[0];
    const img = preview?.resolutions?.find((x: { width: number }) => x.width >= 216)?.url ?? preview?.source?.url;
    const url = 'https://www.reddit.com' + p.permalink;
    out.push({ id: rid('reddit', url), provider: 'reddit', url, title: decode(p.title ?? ''), snippet: clean((p.selftext ?? '').slice(0, 300)),
      site: 'r/' + p.subreddit, image: img ?? (/^https:/.test(p.thumbnail ?? '') ? p.thumbnail : undefined),
      meta: `${p.score ?? 0} pts · ${p.num_comments ?? 0} coment.`, date: (p.created_utc ?? 0) * 1000 });
  }
  return out;
}

// Reddit's own API refuses many networks; PullPush archives it. Its global index is noisy, so ask topic subs only.
const SUB_ROUTES: [RegExp, string[]][] = [
  [/hair|balding|scalp|dandruff|finasteride|dutasteride|minoxidil|hairline|rosemary/, ['tressless', 'HairTransplants']],
  [/skin|acne|pimple|pores|tretinoin|isotretinoin|wrinkle|sunscreen|pigment|dark circles|under eye|retinol|moistur|niacinamide|azelaic/, ['SkincareAddiction', 'acne']],
  [/beard|mustache/, ['Minoxbeards', 'beards']],
  [/jaw|mewing|chin|cheekbone|tongue|mandible|symmetry/, ['Mewing', 'jawsurgery']],
  [/fat|weight|cutting|abs|belly|diet|fasting|semaglutide|tirzepatide|debloat|water retention/, ['loseit', 'Fitness']],
  [/muscle|hypertrophy|workout|gym|shoulders|chest|arms|back|neck|creatine|posture/, ['Fitness', 'bodyweightfitness']],
  [/testosterone|estrogen|supplement|zinc|vitamin/, ['moreplatesmoredates', 'Supplements']],
  [/eyebrow|eyelash|bimatoprost|eyes|canthal|hooded|eyelid|nose|lips|filler/, ['PlasticSurgery', 'eyebrows']],
  [/style|fashion|fragrance/, ['malefashionadvice', 'fragrance']],
];
async function pullpush(x: Expanded): Promise<Result[]> {
  const hay = x.all.join(' ').toLowerCase();
  const subs = [...new Set([...SUB_ROUTES.filter(([re]) => re.test(hay)).flatMap(([, s]) => s), 'malegrooming', 'looksmax'])].slice(0, 6);
  const one = async (sub: string) => {
    const r = await http(`https://api.pullpush.io/reddit/search/submission/?q=${encodeURIComponent(x.core)}&subreddit=${sub}&size=25`,
      { json: true, timeout: 14000, headers: { 'User-Agent': API_UA } });
    ok(r.status);
    return ((asJson(r.data)?.data ?? []) as any[]).filter((p) => p?.permalink && !p.over_18 // eslint-disable-line @typescript-eslint/no-explicit-any
      && relAny(x.all, { title: p.title ?? '', snippet: (p.selftext ?? '').slice(0, 1500), url: '' }, true))
      .map((p): Result => {
        const url = 'https://www.reddit.com' + p.permalink;
        return { id: rid('reddit', url), provider: 'reddit', url, title: decode(p.title ?? ''), snippet: clean((p.selftext ?? '').slice(0, 300)),
          site: 'r/' + p.subreddit, image: /^https:/.test(p.thumbnail ?? '') ? p.thumbnail : undefined,
          meta: `${p.score ?? 0} pts · ${p.num_comments ?? 0} coment.`, date: (p.created_utc ?? 0) * 1000 };
      })
      // Full matches first, then by votes.
      .map((r) => ({ r, strict: relAny(x.all, r) }))
      .sort((a, b) => Number(b.strict) - Number(a.strict) || parseInt(b.r.meta!) - parseInt(a.r.meta!))
      .map((y) => y.r);
  };
  const s = await Promise.allSettled(subs.map(one));
  if (s.every((r) => r.status === 'rejected')) throw new Error('PullPush indisponível');
  return mergeHits(s.map((r) => (r.status === 'fulfilled' ? r.value : [])));
}

async function reddit(q: string, x: Expanded): Promise<Result[]> {
  const asResult = (h: Hit): Result => {
    const sub = h.url.match(/\/r\/([^/]+)/)?.[1];
    return { id: rid('reddit', h.url), provider: 'reddit', ...h, title: h.title.replace(/\s*[:|-]\s*r\/\w+\s*$/i, '').replace(/\s*-\s*Reddit$/i, ''), site: sub ? 'r/' + sub : 'reddit.com' };
  };
  const isThread = (h: Hit) => onHosts(h.url, ['reddit.com']) && /\/comments\//.test(h.url);
  // Looksmax subs in every phrasing (the English one is where the volume is) + the engines' view of reddit.
  const tasks: Promise<Result[]>[] = [
    ...x.web.map((v) => redditJson(v, { rel: x.all })),
    multiWeb(x.web.map((v) => `${v} site:reddit.com`), isThread, x.all).then((l) => l.map(asResult)),
    pullpush(x),
  ];
  let settled = await Promise.allSettled(tasks);
  let lists = settled.map((s) => (s.status === 'fulfilled' ? s.value : []));
  let out = mergeHits(lists);
  if (out.length < 6) {
    // Thin: search all of reddit, then accept partial matches.
    const more = await Promise.allSettled([
      redditJson(x.en || q, { subs: false, rel: x.all }),
      ...(out.length ? [] : x.web.map((v) => redditJson(v, { rel: x.all, loose: true }))),
    ]);
    lists = [...lists, ...more.map((s) => (s.status === 'fulfilled' ? s.value : []))];
    settled = [...settled, ...more];
    out = mergeHits(lists);
  }
  if (!out.length && settled.every((s) => s.status === 'rejected')) throw new Error('Reddit indisponível');
  return out;
}

const siteOr = (hosts: string[]) => '(' + hosts.map((h) => 'site:' + h).join(' OR ') + ')';

async function forums(_q: string, x: Expanded): Promise<Result[]> {
  const hosts = FORUM_SITES;
  const half = Math.ceil(hosts.length / 2);
  const groups = [hosts.slice(0, half), hosts.slice(half)];
  const queries = [
    ...x.web.map((v) => `${v} site:looksmax.org`),
    ...groups.flatMap((g) => x.web.map((v) => `${v} ${siteOr(g)}`)),
    ...(x.en ? [`${x.en} forum looksmax`] : []),
  ];
  const r = await multiWeb(queries, (h) => onHosts(h.url, hosts), x.all);
  return r.map((h) => ({ id: rid('forums', h.url), provider: 'forums' as const, ...h,
    title: h.title.replace(/\s*\|\s*(Looksmax\.org|Lookism).*$/i, '').replace(/\s*[|-]\s*[\w. ]+(Forum|Forums|Talk)\s*$/i, ''), site: host(h.url) }));
}

async function guides(q: string, x: Expanded): Promise<Result[]> {
  const queries = [`${q} ${siteOr(GUIDE_SITES_PT)}`, ...(x.en && x.en !== q ? [`${x.en} ${siteOr(GUIDE_SITES_EN)}`] : [`${q} ${siteOr(GUIDE_SITES_EN)}`])];
  const all = [...GUIDE_SITES_PT, ...GUIDE_SITES_EN];
  const r = await multiWeb(queries, (h) => onHosts(h.url, all), x.all);
  return r.map((h) => ({ id: rid('guides', h.url), provider: 'guides' as const, ...h, site: host(h.url) }));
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

async function openAlex(q: string): Promise<Result[]> {
  const r = await http(`https://api.openalex.org/works?per-page=15&search=${encodeURIComponent(q)}&filter=has_abstract:true`,
    { json: true, timeout: 10000, headers: { 'User-Agent': API_UA } });
  ok(r.status);
  return (asJson(r.data)?.results ?? []).map((w: any): Result => { // eslint-disable-line @typescript-eslint/no-explicit-any
    const link = w.doi || w.primary_location?.landing_page_url || w.id;
    const idx = w.abstract_inverted_index as Record<string, number[]> | undefined;
    let abs = '';
    if (idx) {
      const words: string[] = [];
      for (const [word, pos] of Object.entries(idx)) for (const p of pos) if (p < 70) words[p] = word;
      abs = words.filter(Boolean).join(' ');
    }
    return { id: rid('studies', link), provider: 'studies', url: link, title: clean(w.display_name ?? ''), snippet: abs.slice(0, 420),
      site: w.primary_location?.source?.display_name || 'OpenAlex',
      meta: [w.publication_year, w.type === 'review' ? 'review' : '', w.cited_by_count ? `${w.cited_by_count} citações` : '', w.open_access?.is_oa ? 'acesso aberto' : ''].filter(Boolean).join(' · ') };
  });
}

async function crossref(q: string): Promise<Result[]> {
  const r = await http(`https://api.crossref.org/works?filter=type:journal-article&rows=10&query.title=${encodeURIComponent(q)}&select=DOI,title,container-title,published`,
    { json: true, timeout: 4500, headers: { 'User-Agent': API_UA } });
  ok(r.status);
  type Paper = { DOI?: string; title?: string[]; 'container-title'?: string[]; published?: { 'date-parts'?: number[][] } };
  const papers: Paper[] = asJson(r.data)?.message?.items ?? [];
  return papers.flatMap((p): Result[] => {
    if (!p.title?.[0] || !p.DOI?.startsWith('10.')) return [];
    const url = 'https://doi.org/' + p.DOI;
    return [{ id: rid('studies', url), provider: 'studies', url, title: clean(p.title[0]),
      site: 'Crossref', snippet: clean(p['container-title']?.[0] ?? ''), meta: String(p.published?.['date-parts']?.[0]?.[0] ?? '') }];
  });
}

async function studies(q: string, x: Expanded): Promise<Result[]> {
  // Literature is in English: use the translation, plus each concept alone when the query mixes several.
  const qs = [...new Set([x.core, ...x.all.slice(1).reverse()])].slice(0, 3);
  const jobs = [...qs.map((v) => europePmc(v)), openAlex(qs[0]), crossref(qs[0])];
  let settled = await Promise.allSettled(jobs);
  let out = mergeHits(settled.map((s) => (s.status === 'fulfilled' ? s.value : [])));
  if (!out.length) {
    settled = await Promise.allSettled([pubmed(qs[0]), ...(q !== qs[0] ? [europePmc(q)] : [])]);
    out = mergeHits(settled.map((s) => (s.status === 'fulfilled' ? s.value : [])));
    if (!out.length && settled.every((s) => s.status === 'rejected')) throw new Error('Bases de estudos indisponíveis');
  }
  out = out.filter((r) => r.title);
  // On-topic papers first; the rest still show so the tab is never empty.
  const en = x.all.slice(1).length ? x.all.slice(1) : [q];
  const on = out.filter((r) => relAny(en, r));
  return [...on, ...out.filter((r) => !on.includes(r))].slice(0, 40);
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

async function wiki(q: string, x: Expanded): Promise<Result[]> {
  const one = async (lang: string, q: string) => {
    const u = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&generator=search&gsrlimit=5&gsrsearch=${encodeURIComponent(q)}`
      + '&prop=pageimages|extracts&exintro=1&explaintext=1&exsentences=2&piprop=thumbnail&pithumbsize=320';
    const r = await http(u, { json: true, timeout: 9000, headers: { 'User-Agent': API_UA, Accept: 'application/json' } });
    ok(r.status);
    const pages = (asJson(r.data)?.query?.pages ?? []) as { title: string; index: number; extract?: string; thumbnail?: { source: string } }[];
    return pages.sort((x, y) => x.index - y.index).map((p): Result => {
      const url = `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`;
      return { id: rid('wiki', url), provider: 'wiki', url, title: p.title, site: `${lang}.wikipedia.org`, snippet: (p.extract ?? '').slice(0, 300), image: p.thumbnail?.source };
    }).filter((r) => relAny([q, ...x.all], r));
  };
  const s = await Promise.allSettled([one('pt', q), one('en', x.en || q)]);
  const out = s.flatMap((x) => (x.status === 'fulfilled' ? x.value : []));
  if (!out.length && s.every((x) => x.status === 'rejected')) throw new Error('Wikipedia indisponível');
  return out;
}

const ytId = (u: string) => u.match(/(?:v=|youtu\.be\/|shorts\/)([\w-]{11})/)?.[1];

/** YouTube's own results page: works when the engines are rate-limited, and ranks by YouTube relevance. */
export async function ytSearch(q: string, rel: string[], sp = ''): Promise<Result[]> {
  const r = await http(`https://www.youtube.com/results?hl=pt&search_query=${encodeURIComponent(q)}${sp ? '&sp=' + sp : ''}`, {
    timeout: 16000,
    headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', Cookie: 'CONSENT=YES+1; SOCS=CAI' },
  });
  ok(r.status);
  const html = asText(r.data);
  const start = html.indexOf('ytInitialData = ');
  if (start < 0) return [];
  const end = html.indexOf(';</script>', start);
  const data = JSON.parse(html.slice(start + 16, end));
  const found: any[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
  const walk = (o: unknown, depth: number) => {
    if (!o || typeof o !== 'object' || depth > 14 || found.length >= 25) return;
    const rec = o as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    const v = rec.videoRenderer ?? rec.reelItemRenderer;
    if (v) { found.push(rec.reelItemRenderer ? { ...v, vertical: true } : v); return; }
    // Shorts now come as view models: id in the reel endpoint, title and stats in the accessibility text
    const s = rec.shortsLockupViewModel;
    if (s) {
      const id = s.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId ?? String(s.entityId ?? '').replace(/^shorts-shelf-item-/, '');
      const m = /^(.*?),\s*([^,]*\d[^,]*(?:visualiza|views?)[^,]*),\s*(.*?)\s*-\s*(?:ver o Shorts|play Short).*$/i.exec(s.accessibilityText ?? '');
      if (/^[\w-]{11}$/.test(id)) found.push({ videoId: id, vertical: true, title: { simpleText: m?.[1] ?? s.overlayMetadata?.primaryText?.content ?? String(s.accessibilityText ?? '').split(',')[0] },
        viewCountText: { simpleText: m?.[2] ?? s.overlayMetadata?.secondaryText?.content ?? '' }, publishedTimeText: { simpleText: m?.[3] ?? '' } });
      return;
    }
    for (const k in o as Record<string, unknown>) walk((o as Record<string, unknown>)[k], depth + 1);
  };
  walk(data, 0);
  const txt = (t: any) => t?.content ?? t?.simpleText ?? t?.runs?.map((x: { text: string }) => x.text).join('') ?? ''; // eslint-disable-line @typescript-eslint/no-explicit-any
  return found.filter((v) => v.videoId).map((v): Result => {
    const url = `https://www.youtube.com/watch?v=${v.videoId}`;
    return { id: rid('videos', url), provider: 'videos', url, title: txt(v.title) || txt(v.headline), site: txt(v.ownerText) || txt(v.shortBylineText) || 'youtube.com',
      snippet: txt(v.detailedMetadataSnippets?.[0]?.snippetText) || txt(v.descriptionSnippet),
      image: `https://i.ytimg.com/vi/${v.videoId}/${v.vertical ? 'oar2' : 'hqdefault'}.jpg`, vertical: !!v.vertical,
      meta: [txt(v.lengthText), txt(v.viewCountText), txt(v.publishedTimeText)].filter(Boolean).join(' · ') };
  }).filter((x) => x.title && (!rel.length || relAny(rel, x, true)));
}

async function videos(_q: string, x: Expanded): Promise<Result[]> {
  const fromWeb = multiWeb(x.web.map((v) => `${v} site:youtube.com`), (h) => !!ytId(h.url), x.all).then((r) => r.map((h): Result => ({
    id: rid('videos', h.url), provider: 'videos', ...h,
    title: h.title.replace(/\s*-\s*YouTube$/, ''), site: 'youtube.com',
    image: `https://i.ytimg.com/vi/${ytId(h.url)}/hqdefault.jpg`,
  })));
  const s = await Promise.allSettled([...x.web.map((v) => ytSearch(v, x.all)), fromWeb]);
  if (s.every((r) => r.status === 'rejected')) throw new Error('YouTube indisponível');
  // Same video from two sources: keep one (ids differ only by URL shape).
  const seen = new Set<string>();
  return mergeHits(s.map((r) => (r.status === 'fulfilled' ? r.value : []))).filter((r) => {
    const id = ytId(r.url); if (!id || seen.has(id)) return false; seen.add(id); return true;
  });
}

async function web(_q: string, x: Expanded): Promise<Result[]> {
  const r = await multiWeb(x.web, (h) => !/(instagram|facebook|tiktok|pinterest|youtube)\.com/.test(host(h.url)), x.all);
  return r.map((h) => ({ id: rid('web', h.url), provider: 'web' as const, ...h, site: host(h.url) }));
}

const RUN: Record<ProviderId, (q: string, x: Expanded) => Promise<Result[]>> = { reddit, forums, guides, studies, wiki, videos, web };

export interface ProviderState { status: 'loading' | 'done' | 'error'; results: Result[]; error?: string }

/** Runs every provider in parallel and reports each one as it finishes. */
export function runSearch(q: string, providers: ProviderId[], onUpdate: (p: ProviderId, s: ProviderState) => void) {
  let cancelled = false;
  const x = expand(q);
  for (const p of providers) {
    onUpdate(p, { status: 'loading', results: [] });
    RUN[p](q, x)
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
  { label: 'Google Acadêmico', url: `https://scholar.google.com/scholar?q=${encodeURIComponent(q)}` },
  { label: 'SciELO', url: `https://search.scielo.org/?lang=pt&q=${encodeURIComponent(q)}` },
  { label: 'Bing', url: `https://www.bing.com/search?q=${encodeURIComponent(q)}` },
];
