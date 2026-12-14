import { http } from './native';

/*
 * Infrastructure / threat-intel OSINT engine. Scope: IPs, ASNs, netblocks, domains, DNS, certificates,
 * URLs, file hashes, CVEs and the mail configuration of a domain. Nothing here profiles a person:
 * an e-mail address is reduced to its domain before any lookup, and RDAP contacts are never read
 * (only the registrar).
 *
 * Every source is a keyless public HTTP API (checked by hand on 2026-12-13). On the phone the calls go
 * through native HTTP from the device's own IP; in a desktop browser some are blocked by CORS.
 */

/* ───────── types ───────── */
export type EntityType =
  | 'ip' | 'domain' | 'asn' | 'url' | 'hash' | 'email-domain' | 'cert' | 'port' | 'netblock'
  | 'org' | 'ns' | 'mx' | 'tech' | 'cve' | 'location';
export interface Entity { id: string; type: EntityType; value: string; label?: string; data?: Record<string, unknown> }
export type Severity = 'info' | 'low' | 'medium' | 'high';
export type SourceKind = 'geo' | 'net' | 'dns' | 'whois' | 'threat' | 'scan' | 'cert' | 'web' | 'archive' | 'mail' | 'file' | 'vuln';
/** what a finding contributes to the risk score */
export interface Signals {
  ports?: number[]; cves?: number; greynoise?: string; listings?: number; threats?: number; tor?: boolean;
  domainAgeDays?: number; firstCertDays?: number; missing?: string[];
}
export type Row = [string, string];
export interface Finding {
  id: string; source: string; kind: SourceKind; title: string; rows: Row[]; severity?: Severity;
  entities: Entity[]; links: [string, string][]; url?: string; ms?: number; error?: boolean; signals?: Signals;
  /** set when the finding came from expanding a graph node */
  pivot?: string;
}
export interface Graph { nodes: Entity[]; edges: [string, string][] }
export interface Summary {
  input: string; type: EntityType | null; value: string; root: Entity | null;
  sources: number; ok: number; failed: number; entities: number; risk: number; reasons: string[]; ms: number;
}

/* ───────── entities & detection ───────── */
export const eid = (type: EntityType, value: string) => `${type}:${value.toLowerCase()}`;
export const ent = (type: EntityType, value: string, label?: string, data?: Record<string, unknown>): Entity =>
  ({ id: eid(type, value), type, value, ...(label ? { label } : null), ...(data ? { data } : null) });

const OCT = '(25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
const IPV4 = new RegExp(`^${OCT}(\\.${OCT}){3}$`);
export const isIPv4 = (s: string) => IPV4.test(s);
export function isIPv6(s: string) {
  if (!s.includes(':') || !/^[0-9a-f:.]+$/i.test(s) || (s.match(/::/g)?.length ?? 0) > 1) return false;
  const parts = s.split(':');
  if (parts.length > 8 || parts.length < 3) return false;
  return parts.every((p, i) => p === '' || /^[0-9a-f]{1,4}$/i.test(p) || (i === parts.length - 1 && isIPv4(p)));
}
const DOMAIN = /^(?=.{1,253}$)((?!-)[a-z0-9_-]{1,63}(?<!-)\.)+(xn--[a-z0-9-]{1,59}|[a-z]{2,63})$/i;
export const isDomain = (s: string) => DOMAIN.test(s);

/** undo the usual IOC defanging: hxxp, [.], (dot), [:] */
export const refang = (s: string) =>
  s.trim().replace(/^<|>$/g, '').replace(/^hxxp/i, 'http').replace(/\[(\.|dot)\]|\((\.|dot)\)|\{\.\}/gi, '.').replace(/\[:\]/g, ':').replace(/\[@\]/g, '@');

export function detect(input: string): EntityType | null {
  const s = refang(input).replace(/\.$/, '');
  if (!s || /\s/.test(s)) return null;
  if (/^AS\d{1,10}$/i.test(s)) return 'asn';
  if (/^CVE-\d{4}-\d{4,}$/i.test(s)) return 'cve';
  if (/^https?:\/\//i.test(s)) { try { return new URL(s).hostname ? 'url' : null; } catch { return null; } }
  const cidr = s.match(/^(.+)\/(\d{1,3})$/);
  if (cidr && ((isIPv4(cidr[1]) && +cidr[2] <= 32) || (isIPv6(cidr[1]) && +cidr[2] <= 128))) return 'netblock';
  if (isIPv4(s) || isIPv6(s)) return 'ip';
  if (/^([a-f0-9]{32}|[a-f0-9]{40}|[a-f0-9]{64}|[a-f0-9]{128})$/i.test(s)) return 'hash';
  const at = s.lastIndexOf('@');
  if (at >= 0) return isDomain(s.slice(at + 1)) ? 'email-domain' : null;
  if (isDomain(s)) return 'domain';
  return null;
}

/** the value a type is looked up by; an e-mail keeps only its domain */
export function normalize(input: string): { type: EntityType; value: string } | null {
  const type = detect(input);
  if (!type) return null;
  let v = refang(input).replace(/\.$/, '');
  if (type === 'email-domain') v = v.slice(v.lastIndexOf('@') + 1).toLowerCase();
  else if (type === 'domain' || type === 'hash') v = v.toLowerCase();
  else if (type === 'asn' || type === 'cve') v = v.toUpperCase();
  return { type, value: v };
}

export const TYPE_LABEL: Record<EntityType, string> = {
  ip: 'IP', domain: 'Domínio', asn: 'ASN', url: 'URL', hash: 'Hash', 'email-domain': 'Domínio de e-mail', cert: 'Certificado',
  port: 'Porta', netblock: 'Bloco de rede', org: 'Organização', ns: 'Nameserver', mx: 'Servidor MX', tech: 'Tecnologia', cve: 'CVE', location: 'Local',
};

export const hashKind = (h: string) => ({ 32: 'MD5', 40: 'SHA-1', 64: 'SHA-256', 128: 'SHA-512' } as Record<number, string>)[h.length] ?? 'hash';

/** registrable domain, good enough without the full public suffix list */
const SLD = new Set(['com', 'net', 'org', 'gov', 'edu', 'co', 'ac', 'mil', 'nom', 'adv', 'eng', 'ind', 'inf', 'art', 'blog', 'app', 'dev', 'ltd', 'plc', 'ne', 'or', 'go', 'gob', 'gouv']);
export function apex(d: string) {
  const p = d.toLowerCase().replace(/\.$/, '').split('.');
  if (p.length <= 2) return p.join('.');
  const n = SLD.has(p[p.length - 2]) && p[p.length - 1].length === 2 ? 3 : 2;
  return p.slice(-n).join('.');
}

/* ───────── IPv4 maths ───────── */
export const ip4n = (s: string) => s.split('.').reduce((a, o) => a * 256 + Number(o), 0);
export function inCidr(ip: string, cidr: string) {
  const [base, b = '32'] = cidr.trim().split('/');
  if (!isIPv4(ip) || !isIPv4(base)) return false;
  const div = 2 ** (32 - Math.min(32, Math.max(0, Number(b))));
  return Math.floor(ip4n(ip) / div) === Math.floor(ip4n(base) / div);
}
const revIp4 = (ip: string) => ip.split('.').reverse().join('.');
function expand6(ip: string) {
  const [h, t = ''] = ip.split('::');
  const hp = h ? h.split(':') : [], tp = t ? t.split(':') : [];
  const mid = ip.includes('::') ? Array(8 - hp.length - tp.length).fill('0') : [];
  return [...hp, ...mid, ...tp].map((x) => x.padStart(4, '0')).join('');
}
const revNibbles = (ip: string) => expand6(ip).split('').reverse().join('.');

/* ───────── graph helpers (pure) ───────── */
export const MAX_NODES = 300;
const edgeKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** merge entities and edges into a graph: dedupe by id (data and labels merged), drop self-loops,
 *  duplicate or dangling edges, cap at MAX_NODES. Returns the same object when nothing changed. */
export function mergeGraph(g: Graph, entities: Entity[], links: [string, string][]): Graph {
  const byId = new Map(g.nodes.map((n) => [n.id, n] as const));
  let nodes = g.nodes, changed = false;
  for (const e of entities) {
    const cur = byId.get(e.id);
    if (!cur) {
      if (byId.size >= MAX_NODES) continue;
      if (!changed) { nodes = [...nodes]; changed = true; }
      nodes.push(e); byId.set(e.id, e);
    } else if ((e.label && !cur.label) || (e.data && Object.keys(e.data).some((k) => !(k in (cur.data ?? {}))))) {
      const m: Entity = { ...cur, label: cur.label ?? e.label, data: { ...e.data, ...cur.data } };
      if (!changed) { nodes = [...nodes]; changed = true; }
      nodes[nodes.indexOf(cur)] = m; byId.set(e.id, m);
    }
  }
  const have = new Set(g.edges.map(([a, b]) => edgeKey(a, b)));
  let edges = g.edges;
  for (const [a, b] of links) {
    if (a === b || !byId.has(a) || !byId.has(b)) continue;
    const k = edgeKey(a, b);
    if (have.has(k)) continue;
    have.add(k);
    if (edges === g.edges) edges = [...edges];
    edges.push([a, b]);
  }
  return changed || edges !== g.edges ? { nodes, edges } : g;
}

export function neighbours(g: Graph, id: string): Entity[] {
  const ids = new Set<string>();
  for (const [a, b] of g.edges) { if (a === id) ids.add(b); else if (b === id) ids.add(a); }
  return g.nodes.filter((n) => ids.has(n.id));
}

/* ───────── risk ───────── */
const RISKY_PORTS = new Set([21, 23, 135, 139, 445, 1433, 2375, 3306, 3389, 5432, 5900, 6379, 9200, 11211, 27017]);

export function riskScore(signals: Signals[]): { score: number; reasons: string[] } {
  const ports = new Set<number>(), missing = new Set<string>();
  let cves = 0, listings = 0, threats = 0, tor = false, gn = '', age: number | undefined, cert: number | undefined;
  for (const s of signals) {
    s.ports?.forEach((p) => ports.add(p));
    cves = Math.max(cves, s.cves ?? 0);
    listings += s.listings ?? 0;
    threats += s.threats ?? 0;
    tor ||= !!s.tor;
    if (s.greynoise && gn !== 'malicious') gn = s.greynoise;
    if (s.domainAgeDays !== undefined) age = Math.min(age ?? Infinity, s.domainAgeDays);
    if (s.firstCertDays !== undefined) cert = Math.min(cert ?? Infinity, s.firstCertDays);
    s.missing?.forEach((m) => missing.add(m));
  }
  const reasons: string[] = [];
  let score = 0;
  const add = (n: number, why: string) => { if (n > 0) { score += n; reasons.push(why); } };
  add(Math.min(12, ports.size * 2), `${ports.size} porta(s) aberta(s)`);
  const risky = [...ports].filter((p) => RISKY_PORTS.has(p));
  add(Math.min(15, risky.length * 5), `serviço(s) sensível(is) exposto(s): ${risky.join(', ')}`);
  add(cves ? Math.min(25, 6 + cves) : 0, `${cves} CVE(s) associada(s)`);
  add(gn === 'malicious' ? 30 : gn === 'suspicious' ? 15 : 0, `GreyNoise: ${gn}`);
  add(Math.min(30, listings * 6), `${listings} listagem(ns) em blocklists/reputação`);
  add(Math.min(45, threats * 25), `${threats} indicador(es) de ameaça ativa`);
  add(tor ? 10 : 0, 'nó de saída Tor');
  add(age === undefined ? 0 : age < 30 ? 15 : age < 180 ? 5 : 0, `domínio registrado há ${age} dia(s)`);
  add(cert !== undefined && cert < 30 ? 8 : 0, `primeiro certificado há ${cert} dia(s)`);
  add(Math.min(12, missing.size * 3), `ausente: ${[...missing].join(', ')}`);
  return { score: Math.max(0, Math.min(100, Math.round(score))), reasons };
}
export const riskLabel = (n: number) => (n >= 70 ? 'Crítico' : n >= 45 ? 'Alto' : n >= 20 ? 'Moderado' : 'Baixo');

/* ───────── tech fingerprint (pure) ───────── */
const TECH_H: [string, RegExp, string][] = [
  ['server', /cloudflare/i, 'Cloudflare'], ['server', /nginx/i, 'nginx'], ['server', /apache/i, 'Apache'], ['server', /litespeed/i, 'LiteSpeed'],
  ['server', /microsoft-iis/i, 'IIS'], ['server', /caddy/i, 'Caddy'], ['server', /openresty/i, 'OpenResty'], ['server', /gws|gfe/i, 'Google Frontend'],
  ['server', /awselb|amazons3/i, 'AWS'], ['server', /vercel/i, 'Vercel'], ['server', /netlify/i, 'Netlify'], ['server', /github\.com/i, 'GitHub Pages'],
  ['x-powered-by', /php/i, 'PHP'], ['x-powered-by', /asp\.net/i, 'ASP.NET'], ['x-powered-by', /express/i, 'Express'], ['x-powered-by', /next\.js/i, 'Next.js'],
  ['cf-ray', /./, 'Cloudflare'], ['x-vercel-id', /./, 'Vercel'], ['x-amz-cf-id', /./, 'CloudFront'], ['x-github-request-id', /./, 'GitHub Pages'],
  ['x-served-by', /cache-/i, 'Fastly'], ['x-fastly-request-id', /./, 'Fastly'], ['x-akamai-transformed', /./, 'Akamai'], ['x-nf-request-id', /./, 'Netlify'],
  ['x-shopify-stage', /./, 'Shopify'], ['x-wix-request-id', /./, 'Wix'], ['x-drupal-cache', /./, 'Drupal'], ['x-generator', /drupal/i, 'Drupal'],
  ['set-cookie', /PHPSESSID/, 'PHP'], ['set-cookie', /JSESSIONID/, 'Java'], ['set-cookie', /laravel_session/, 'Laravel'], ['set-cookie', /ASP\.NET_SessionId/, 'ASP.NET'],
  ['set-cookie', /__cf_bm|cf_clearance/, 'Cloudflare'], ['via', /varnish/i, 'Varnish'], ['x-cache', /cloudfront/i, 'CloudFront'],
];
const TECH_B: [RegExp, string][] = [
  [/wp-content|wp-includes/i, 'WordPress'], [/content="Joomla/i, 'Joomla'], [/Drupal\.settings|drupal\.js/i, 'Drupal'], [/__NEXT_DATA__|\/_next\//, 'Next.js'],
  [/__NUXT__|\/_nuxt\//, 'Nuxt'], [/ng-version=/, 'Angular'], [/data-reactroot|react-dom/i, 'React'], [/data-v-[0-9a-f]{6,}|vue(\.min)?\.js/i, 'Vue'],
  [/svelte-[a-z0-9]{5,}/, 'Svelte'], [/___gatsby/, 'Gatsby'], [/cdn\.shopify\.com/i, 'Shopify'], [/static\.wixstatic\.com/i, 'Wix'],
  [/squarespace\.com/i, 'Squarespace'], [/jquery[.-]?(\d[\d.]*)?(\.min)?\.js/i, 'jQuery'], [/bootstrap(\.min)?\.(css|js)/i, 'Bootstrap'], [/tailwind/i, 'Tailwind CSS'],
  [/googletagmanager\.com\/gtm/i, 'Google Tag Manager'], [/google-analytics\.com|gtag\/js/i, 'Google Analytics'], [/js\.hs-scripts\.com|hubspot/i, 'HubSpot'],
  [/challenges\.cloudflare\.com\/turnstile/i, 'Cloudflare Turnstile'], [/www\.google\.com\/recaptcha/i, 'reCAPTCHA'], [/cdn\.jsdelivr\.net/i, 'jsDelivr'],
  [/unpkg\.com/i, 'unpkg'], [/fonts\.googleapis\.com/i, 'Google Fonts'], [/cloudflareinsights\.com/i, 'Cloudflare Analytics'], [/astro-island|\/_astro\//, 'Astro'],
  [/Powered by Ghost|ghost-(?:url|sdk)/i, 'Ghost'], [/magento|Mage\.Cookies/i, 'Magento'], [/woocommerce/i, 'WooCommerce'], [/vtex/i, 'VTEX'],
];
export function detectTech(headers: Record<string, string>, html = ''): string[] {
  const h: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) h[k.toLowerCase()] = String(v);
  const out = new Set<string>();
  for (const [k, re, name] of TECH_H) if (h[k] !== undefined && re.test(h[k])) out.add(name);
  const body = html.slice(0, 400000);
  for (const [re, name] of TECH_B) if (re.test(body)) out.add(name);
  const gen = body.match(/<meta[^>]+name=["']generator["'][^>]+content=["']([^"']{2,60})["']/i)?.[1];
  if (gen) out.add(gen.trim());
  return [...out];
}

/* ───────── HTTP plumbing ───────── */
/* eslint-disable @typescript-eslint/no-explicit-any */
type J = any;
class HttpErr extends Error { constructor(public status: number) { super(status === 429 ? 'Limite de requisições (429)' : `HTTP ${status}`); } }
const parse = (d: unknown): J => { if (typeof d !== 'string') return d; const t = d.trim(); if (t[0] === '{' || t[0] === '[') { try { return JSON.parse(t); } catch { /* text */ } } return d; };

async function req(url: string, o: { headers?: Record<string, string>; method?: 'GET' | 'POST'; body?: string; ok404?: boolean; timeout?: number } = {}) {
  const r = await http(url, { method: o.method, headers: o.headers, body: o.body, timeout: o.timeout ?? 11000 });
  if (r.status === 404 && o.ok404) return { status: 404, data: null as J, headers: r.headers ?? {}, url: r.url };
  if (r.status >= 400 || r.status === 0) throw new HttpErr(r.status);
  return { status: r.status, data: parse(r.data), headers: r.headers ?? {}, url: r.url };
}
const getJ = async (url: string, o?: Parameters<typeof req>[1]): Promise<J> => {
  const d = (await req(url, o)).data;
  if (d !== null && typeof d !== 'object') throw new Error('Resposta inesperada');
  return d;
};
const getT = async (url: string, o?: Parameters<typeof req>[1]) => { const d = (await req(url, o)).data; return typeof d === 'string' ? d : JSON.stringify(d); };

/** big public lists (Tor exits, Feodo, Spamhaus DROP, FireHOL, OpenPhish…) fetched once per 30 min */
const listCache = new Map<string, { t: number; p: Promise<string> }>();
function cachedText(url: string, ttl = 30 * 60e3) {
  const c = listCache.get(url);
  if (c && Date.now() - c.t < ttl) return c.p;
  const p = getT(url, { timeout: 20000 });
  listCache.set(url, { t: Date.now(), p });
  p.catch(() => listCache.delete(url));
  return p;
}

/* DNS over HTTPS (Google, then Cloudflare) */
export const RR = { A: 1, NS: 2, CNAME: 5, SOA: 6, PTR: 12, MX: 15, TXT: 16, AAAA: 28, CAA: 257 } as const;
type RRName = keyof typeof RR;
interface Ans { name: string; type: number; data: string }
async function doh(name: string, type: RRName): Promise<Ans[]> {
  const q = `?name=${encodeURIComponent(name)}&type=${type}`;
  let d: J;
  try { d = await getJ(`https://dns.google/resolve${q}`, { timeout: 8000 }); } catch { d = await getJ(`https://cloudflare-dns.com/dns-query${q}`, { headers: { accept: 'application/dns-json' }, timeout: 8000 }); }
  return ((d?.Answer ?? []) as J[]).map((a) => ({ name: String(a.name), type: Number(a.type), data: String(a.data) }));
}
const unq = (s: string) => s.replace(/^"|"$/g, '').replace(/"\s*"/g, '');
const dot = (s: string) => s.replace(/\.$/, '');

/* ───────── sources ───────── */
interface Ctx { v: string; type: EntityType; root: Entity; memo: <T>(k: string, f: () => Promise<T>) => Promise<T> }
interface Out { title: string; rows: Row[]; entities?: Entity[]; links?: [string, string][]; severity?: Severity; signals?: Signals; url?: string }
interface Src { id: string; name: string; kind: SourceKind; types: EntityType[]; when?: (v: string) => boolean; timeout?: number; retry?: boolean; run: (c: Ctx) => Promise<Out> }

const dns = (c: Ctx, name: string, t: RRName) => c.memo(`dns:${name}:${t}`, () => doh(name, t));
const ipsOf = async (c: Ctx, host: string) => (await dns(c, host, 'A')).filter((a) => a.type === 1).map((a) => a.data);
const hostOf = (c: Ctx) => (c.type === 'url' ? new URL(c.v).hostname : c.v);
const days = (d: string | number | undefined) => (d ? Math.floor((Date.now() - new Date(d).getTime()) / 864e5) : undefined);
const date = (d: unknown) => (d ? String(d).slice(0, 10) : '—');
const list = (a: unknown[], n = 12) => (a.length > n ? `${a.slice(0, n).join(', ')} … (+${a.length - n})` : a.join(', ')) || '—';
const yes = (b: unknown) => (b ? 'Sim' : 'Não');
const sevOf = (n: number, hi = 3): Severity => (n >= hi ? 'high' : n > 0 ? 'medium' : 'info');
function htText(t: string) {
  if (/API count exceeded|exceeded/i.test(t)) throw new Error('Cota diária da HackerTarget esgotada');
  if (/^error/i.test(t.trim())) throw new Error(t.trim().slice(0, 80));
  return t.trim().split('\n').map((l) => l.trim()).filter(Boolean);
}

/* geo */
const ipwho: Src = {
  id: 'ipwho', name: 'ipwho.is', kind: 'geo', types: ['ip'],
  async run({ v, root }) {
    const d = await getJ(`https://ipwho.is/${v}`);
    if (d.success === false) return { title: 'Sem dados', rows: [['Mensagem', String(d.message ?? '—')]] };
    const loc = ent('location', [d.city, d.region, d.country].filter(Boolean).join(', '), undefined, { lat: d.latitude, lon: d.longitude });
    const c = d.connection ?? {};
    const asn = c.asn ? ent('asn', `AS${c.asn}`, c.org) : null;
    const org = c.isp ? ent('org', c.isp) : null;
    return {
      title: `${d.flag?.emoji ?? ''} ${[d.city, d.country].filter(Boolean).join(', ')}`.trim(),
      rows: [['País', `${d.country ?? '—'} (${d.country_code ?? '?'})`], ['Região / cidade', [d.region, d.city].filter(Boolean).join(' / ') || '—'],
        ['Coordenadas', `${d.latitude}, ${d.longitude}`], ['ASN', c.asn ? `AS${c.asn}` : '—'], ['Organização', c.org ?? '—'], ['ISP', c.isp ?? '—'],
        ['Domínio do ISP', c.domain ?? '—'], ['Fuso', d.timezone?.id ?? '—'], ['Tipo', d.type ?? '—']],
      entities: [loc, asn, org].filter(Boolean) as Entity[],
      links: [[root.id, loc.id], ...(asn ? [[root.id, asn.id]] : []), ...(asn && org ? [[asn.id, org.id]] : [])] as [string, string][],
    };
  },
};
const ipinfo: Src = {
  id: 'ipinfo', name: 'IPinfo', kind: 'geo', types: ['ip'],
  async run({ v, root }) {
    const d = await getJ(`https://ipinfo.io/${v}/json`);
    if (d.bogon) return { title: 'Endereço bogon / privado', rows: [['Bogon', 'Sim']], severity: 'low' };
    const m = String(d.org ?? '').match(/^(AS\d+)\s*(.*)$/);
    const es: Entity[] = [], ls: [string, string][] = [];
    if (d.hostname) { const h = ent('domain', d.hostname, undefined, { ptr: true }); es.push(h); ls.push([root.id, h.id]); }
    if (m) { const a = ent('asn', m[1], m[2]); es.push(a); ls.push([root.id, a.id]); }
    return {
      title: d.hostname ?? d.org ?? 'IPinfo', url: `https://ipinfo.io/${v}`,
      rows: [['Hostname', d.hostname ?? '—'], ['Organização', d.org ?? '—'], ['Cidade', [d.city, d.region, d.country].filter(Boolean).join(', ') || '—'],
        ['Coordenadas', d.loc ?? '—'], ['Anycast', yes(d.anycast)], ['Fuso', d.timezone ?? '—']],
      entities: es, links: ls,
    };
  },
};
const ip2loc: Src = {
  id: 'ip2location', name: 'IP2Location.io', kind: 'geo', types: ['ip'],
  async run({ v }) {
    const d = await getJ(`https://api.ip2location.io/?ip=${encodeURIComponent(v)}`);
    if (d.error) throw new Error(d.error.error_message ?? 'Erro');
    return {
      title: `${d.city_name ?? ''}, ${d.country_name ?? ''}`.replace(/^, /, ''), severity: d.is_proxy ? 'medium' : 'info',
      rows: [['País', d.country_name ?? '—'], ['Região / cidade', `${d.region_name ?? '—'} / ${d.city_name ?? '—'}`], ['ASN', d.asn ? `AS${d.asn} · ${d.as ?? ''}` : '—'],
        ['Proxy / VPN', yes(d.is_proxy)], ['Fuso', d.time_zone ?? '—']],
      signals: d.is_proxy ? { listings: 1 } : undefined,
    };
  },
};

/* exposure */
const internetdb: Src = {
  id: 'internetdb', name: 'Shodan InternetDB', kind: 'scan', types: ['ip', 'domain'],
  async run(c) {
    const ip = c.type === 'ip' ? c.v : (await ipsOf(c, c.v))[0];
    if (!ip) return { title: 'Sem endereço IPv4', rows: [['Resolução', 'O domínio não tem registro A']] };
    const r = await req(`https://internetdb.shodan.io/${ip}`, { ok404: true });
    if (r.status === 404) return { title: 'Nada indexado', rows: [['IP', ip], ['Resultado', 'O Shodan não tem dados públicos deste IP']] };
    const d = r.data as J;
    const ports: number[] = d.ports ?? [], vulns: string[] = d.vulns ?? [], cpes: string[] = d.cpes ?? [], hosts: string[] = d.hostnames ?? [];
    const ipE = c.type === 'ip' ? c.root : ent('ip', ip);
    const es: Entity[] = c.type === 'ip' ? [] : [ipE];
    const ls: [string, string][] = c.type === 'ip' ? [] : [[c.root.id, ipE.id]];
    for (const p of ports) { const e = ent('port', `${ip}:${p}`, `${p}/tcp`, { port: p }); es.push(e); ls.push([ipE.id, e.id]); }
    const sorted = [...vulns].sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    for (const cv of sorted.slice(0, 12)) { const e = ent('cve', cv); es.push(e); ls.push([ipE.id, e.id]); }
    for (const cp of cpes.slice(0, 10)) { const name = cp.replace(/^cpe:\/[aoh]:/, '').split(':').slice(0, 3).join(' '); const e = ent('tech', name); es.push(e); ls.push([ipE.id, e.id]); }
    for (const h of hosts.slice(0, 15)) { const e = ent('domain', h); es.push(e); ls.push([ipE.id, e.id]); }
    return {
      title: `${ports.length} porta(s) · ${vulns.length} CVE(s)`, url: `https://www.shodan.io/host/${ip}`,
      severity: vulns.length > 10 ? 'high' : vulns.length ? 'medium' : ports.some((p) => RISKY_PORTS.has(p)) ? 'medium' : 'info',
      rows: [['IP', ip], ['Portas', ports.join(', ') || '—'], ['CVEs', list(sorted, 20)], ['CPEs', list(cpes, 8)], ['Hostnames', list(hosts, 10)], ['Tags', list(d.tags ?? [])]],
      entities: es, links: ls, signals: { ports, cves: vulns.length },
    };
  },
};
const greynoise: Src = {
  id: 'greynoise', name: 'GreyNoise Community', kind: 'threat', types: ['ip'], when: isIPv4,
  async run({ v }) {
    const r = await http(`https://api.greynoise.io/v3/community/${v}`, { timeout: 11000 });
    const d = parse(r.data) as J;
    if (r.status === 429) throw new HttpErr(429);
    if (r.status === 404 || d?.noise === false && d?.riot === false && !d?.classification) return { title: 'Não observado', rows: [['Ruído', 'Não visto varrendo a internet'], ['Mensagem', d?.message ?? '—']] };
    if (r.status >= 400) throw new HttpErr(r.status);
    const cls = String(d.classification ?? 'unknown');
    return {
      title: `${cls}${d.name && d.name !== 'unknown' ? ' · ' + d.name : ''}`, url: d.link,
      severity: cls === 'malicious' ? 'high' : cls === 'suspicious' ? 'medium' : 'info',
      rows: [['Classificação', cls], ['Ruído (scanner)', yes(d.noise)], ['RIOT (serviço comum)', yes(d.riot)], ['Nome', d.name ?? '—'], ['Último visto', date(d.last_seen)]],
      signals: { greynoise: cls },
    };
  },
};

/* routing & registry */
async function routing(c: Ctx, resource: string): Promise<Out> {
  const d = (await getJ(`https://stat.ripe.net/data/prefix-overview/data.json?resource=${encodeURIComponent(resource)}`)).data;
  const pfx = d.resource as string;
  const asns = (d.asns ?? []) as { asn: number; holder: string }[];
  const es: Entity[] = [], ls: [string, string][] = [];
  const nb = c.type === 'netblock' ? c.root : ent('netblock', pfx);
  if (nb !== c.root) { es.push(nb); ls.push([c.root.id, nb.id]); }
  for (const a of asns) { const e = ent('asn', `AS${a.asn}`, a.holder); es.push(e); ls.push([nb.id, e.id]); }
  let rpki = '—';
  if (asns[0] && pfx) {
    try { rpki = (await getJ(`https://stat.ripe.net/data/rpki-validation/data.json?resource=AS${asns[0].asn}&prefix=${encodeURIComponent(pfx)}`, { timeout: 7000 })).data.status ?? '—'; } catch { /* optional */ }
  }
  return {
    title: `${pfx} · ${asns.map((a) => 'AS' + a.asn).join(', ') || 'não anunciado'}`, url: `https://stat.ripe.net/${encodeURIComponent(resource)}`,
    severity: rpki === 'invalid' ? 'medium' : 'info',
    rows: [['Prefixo', pfx ?? '—'], ['Anunciado', yes(d.announced)], ['Origem', asns.map((a) => `AS${a.asn} ${a.holder}`).join('; ') || '—'], ['RPKI', rpki], ['Bloco', d.block?.name ?? '—']],
    entities: es, links: ls,
  };
}
const ripeRouting: Src = { id: 'ripe-routing', name: 'RIPEstat · roteamento', kind: 'net', types: ['ip', 'netblock'], run: (c) => routing(c, c.v) };
const ripeAbuse: Src = {
  id: 'ripe-abuse', name: 'RIPEstat · contato de abuso', kind: 'whois', types: ['ip', 'netblock', 'asn'],
  async run({ v }) {
    const d = (await getJ(`https://stat.ripe.net/data/abuse-contact-finder/data.json?resource=${encodeURIComponent(v)}`)).data;
    const a: string[] = d.abuse_contacts ?? [];
    return { title: a[0] ?? 'Sem contato publicado', rows: [['Contato de abuso', a.join(', ') || '—'], ['RIR', String(d.authoritative_rir ?? '—').toUpperCase()]] };
  },
};
const ripeGeo: Src = {
  id: 'ripe-geo', name: 'RIPEstat · geolocalização', kind: 'geo', types: ['netblock'],
  async run({ v, root }) {
    const d = (await getJ(`https://stat.ripe.net/data/maxmind-geo-lite/data.json?resource=${encodeURIComponent(v)}`)).data;
    const locs = ((d.located_resources ?? []) as J[]).flatMap((r) => r.locations ?? []) as J[];
    const es = locs.slice(0, 8).map((l) => ent('location', [l.city, l.country].filter(Boolean).join(', ') || l.country, undefined, { lat: l.latitude, lon: l.longitude }));
    return { title: `${locs.length} local(is)`, rows: locs.slice(0, 12).map((l) => [[l.city, l.country].filter(Boolean).join(', ') || '?', `${Math.round(l.covered_percentage)}% do bloco`] as Row), entities: es, links: es.map((e) => [root.id, e.id] as [string, string]) };
  },
};
const rdapIp: Src = {
  id: 'rdap-ip', name: 'RDAP (RIR)', kind: 'whois', types: ['ip', 'netblock'],
  async run(c) {
    const q = c.v.split('/')[0];
    const d = await getJ(`https://rdap.org/ip/${q}`);
    const cidrs = ((d.cidr0_cidrs ?? []) as J[]).map((x) => `${x.v4prefix ?? x.v6prefix}/${x.length}`);
    const orgs = ((d.entities ?? []) as J[]).filter((e) => (e.roles ?? []).includes('registrant'))
      .map((e) => (e.vcardArray?.[1] ?? []).find((x: J) => x[0] === 'fn')?.[3]).filter(Boolean) as string[];
    const ev = (a: string) => ((d.events ?? []) as J[]).find((e) => e.eventAction === a)?.eventDate;
    const es: Entity[] = [], ls: [string, string][] = [];
    for (const cd of cidrs.slice(0, 4)) { if (c.type === 'netblock' && cd === c.v) continue; const e = ent('netblock', cd, d.name); es.push(e); ls.push([c.root.id, e.id]); }
    for (const o of orgs.slice(0, 2)) { const e = ent('org', o); es.push(e); ls.push([es[0]?.type === 'netblock' ? es[0].id : c.root.id, e.id]); }
    return {
      title: `${d.name ?? '—'} · ${orgs[0] ?? d.handle ?? ''}`,
      rows: [['Rede', d.name ?? '—'], ['Handle', d.handle ?? '—'], ['Faixa', `${d.startAddress ?? '?'} – ${d.endAddress ?? '?'}`], ['CIDR', cidrs.join(', ') || '—'],
        ['Organização', orgs.join('; ') || '—'], ['País', d.country ?? '—'], ['Tipo', d.type ?? '—'], ['Registro', date(ev('registration'))], ['Alteração', date(ev('last changed'))]],
      entities: es, links: ls,
    };
  },
};
const cymru: Src = {
  id: 'cymru', name: 'Team Cymru IP→ASN', kind: 'net', types: ['ip'],
  async run(c) {
    const q = isIPv4(c.v) ? `${revIp4(c.v)}.origin.asn.cymru.com` : `${revNibbles(c.v)}.origin6.asn.cymru.com`;
    const t = (await dns(c, q, 'TXT'))[0]?.data;
    if (!t) return { title: 'Sem origem BGP', rows: [['Resultado', 'Não anunciado na tabela global']] };
    const [asn, pfx, cc, rir, alloc] = unq(t).split('|').map((x) => x.trim());
    let name = '';
    try { name = unq((await dns(c, `AS${asn.split(' ')[0]}.asn.cymru.com`, 'TXT'))[0]?.data ?? '').split('|').pop()?.trim() ?? ''; } catch { /* optional */ }
    const a = ent('asn', `AS${asn.split(' ')[0]}`, name || undefined), n = ent('netblock', pfx);
    return {
      title: `AS${asn} · ${pfx}`, rows: [['ASN', `AS${asn}`], ['Nome', name || '—'], ['Prefixo BGP', pfx], ['País', cc], ['Registro', rir?.toUpperCase()], ['Alocado em', alloc]],
      entities: [a, n], links: [[c.root.id, n.id], [n.id, a.id]],
    };
  },
};
const ptr: Src = {
  id: 'ptr', name: 'DNS reverso (PTR)', kind: 'dns', types: ['ip'],
  async run(c) {
    const q = isIPv4(c.v) ? `${revIp4(c.v)}.in-addr.arpa` : `${revNibbles(c.v)}.ip6.arpa`;
    const names = (await dns(c, q, 'PTR')).filter((a) => a.type === 12).map((a) => dot(a.data));
    if (!names.length) return { title: 'Sem PTR', rows: [['PTR', '—']] };
    const fc: string[] = [];
    for (const n of names.slice(0, 3)) { try { if ((await ipsOf(c, n)).includes(c.v)) fc.push(n); } catch { /* ignore */ } }
    const es = names.map((n) => ent('domain', n, undefined, { ptr: true }));
    return { title: names[0], rows: [['PTR', names.join(', ')], ['FCrDNS (ida e volta)', fc.length ? 'Confirmado' : 'Não confere']], entities: es, links: es.map((e) => [c.root.id, e.id] as [string, string]) };
  },
};

/* threat intel */
const otx: Src = {
  id: 'otx', name: 'AlienVault OTX', kind: 'threat', types: ['ip', 'domain', 'hash', 'url'],
  async run({ v, type }) {
    const path = type === 'ip' ? `${isIPv4(v) ? 'IPv4' : 'IPv6'}/${v}` : type === 'domain' ? `domain/${v}` : type === 'url' ? `url/${encodeURIComponent(v)}` : `file/${v}`;
    const d = await getJ(`https://otx.alienvault.com/api/v1/indicators/${path}/general`);
    const pi = d.pulse_info ?? {}, n = Number(pi.count ?? 0);
    const wl = ((d.validation ?? []) as J[]).map((x) => x.name ?? x.message).filter(Boolean);
    const fams = [...new Set(((pi.pulses ?? []) as J[]).flatMap((p) => (p.malware_families ?? []).map((m: J) => m.display_name ?? m)))] as string[];
    const tags = [...new Set(((pi.pulses ?? []) as J[]).flatMap((p) => p.tags ?? []))] as string[];
    const bad = n > 0 && !wl.length;
    return {
      title: n ? `${n} pulso(s)${fams.length ? ' · ' + fams.slice(0, 3).join(', ') : ''}` : 'Nenhum pulso',
      url: `https://otx.alienvault.com/indicator/${type === 'ip' ? 'ip' : type === 'hash' ? 'file' : type}/${encodeURIComponent(v)}`,
      severity: bad ? (fams.length ? 'high' : 'medium') : 'info',
      rows: [['Pulsos', String(n)], ['Famílias de malware', list(fams, 8)], ['Tags', list(tags, 14)], ['Lista branca', wl.join(', ') || '—'], ['Reputação', String(d.reputation ?? '—')],
        ...(((pi.pulses ?? []) as J[]).slice(0, 5).map((p) => ['Pulso', `${p.name} (${date(p.modified)})`] as Row))],
      signals: bad ? (fams.length ? { threats: 1 } : { listings: 1 }) : undefined,
    };
  },
};
async function sha256hex(s: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
const maltiverse: Src = {
  id: 'maltiverse', name: 'Maltiverse', kind: 'threat', types: ['ip', 'domain', 'url', 'hash'], when: (v) => !/^[a-f0-9]+$/i.test(v) || v.length === 64,
  async run({ v, type }) {
    const path = type === 'ip' ? `ip/${v}` : type === 'domain' ? `hostname/${v}` : type === 'url' ? `url/${await sha256hex(v)}` : `sample/${v}`;
    const r = await req(`https://api.maltiverse.com/${path}`, { ok404: true });
    if (r.status === 404) return { title: 'Sem registro', rows: [['Classificação', 'desconhecido']] };
    const d = r.data as J;
    const cls = String(d.classification ?? 'unknown');
    const bl = (d.blacklist ?? []) as J[];
    const flags = Object.entries(d).filter(([k, x]) => k.startsWith('is_') && x === true).map(([k]) => k.slice(3).replace(/_/g, ' '));
    return {
      title: `${cls}${bl.length ? ` · ${bl.length} lista(s)` : ''}`, url: `https://maltiverse.com/${type === 'hash' ? 'sample' : type === 'domain' ? 'hostname' : type}/${type === 'url' ? d.urlchecksum ?? '' : v}`,
      severity: cls === 'malicious' ? 'high' : cls === 'suspicious' ? 'medium' : 'info',
      rows: [['Classificação', cls], ['Marcadores', flags.join(', ') || '—'], ...(d.av_ratio !== undefined ? [['Detecção AV', `${d.av_ratio}%`] as Row] : []),
        ...bl.slice(0, 8).map((b) => [b.source ?? 'Lista', `${b.description} (${date(b.last_seen)})`] as Row)],
      signals: { threats: cls === 'malicious' ? 1 : 0, listings: cls === 'suspicious' ? 1 : Math.min(2, bl.length) },
    };
  },
};
const DNSBL_IP: [string, string][] = [['b.barracudacentral.org', 'Barracuda'], ['bl.spamcop.net', 'SpamCop'], ['dnsbl-1.uceprotect.net', 'UCEPROTECT L1'], ['dnsbl.dronebl.org', 'DroneBL'], ['psbl.surriel.com', 'PSBL']];
const dnsblIp: Src = {
  id: 'dnsbl', name: 'DNSBL (5 listas)', kind: 'threat', types: ['ip'], when: isIPv4,
  async run(c) {
    const rev = revIp4(c.v);
    const res = await Promise.all(DNSBL_IP.map(async ([z, n]) => {
      try { const a = (await dns(c, `${rev}.${z}`, 'A')).filter((x) => x.type === 1 && /^127\.0\.0\.\d+$/.test(x.data)); return [n, a.length ? `Listado (${a[0].data})` : 'Limpo'] as Row; } catch { return [n, 'Sem resposta'] as Row; }
    }));
    const hits = res.filter((r) => r[1].startsWith('Listado')).length;
    return { title: hits ? `Listado em ${hits} de ${res.length}` : 'Limpo em todas', severity: sevOf(hits, 2), rows: res, signals: { listings: hits } };
  },
};
const blocklists: Src = {
  id: 'blocklists', name: 'Feodo · Spamhaus DROP · FireHOL · Tor', kind: 'threat', types: ['ip', 'netblock'], timeout: 20000,
  async run({ v }) {
    const ip = v.split('/')[0];
    if (!isIPv4(ip)) return { title: 'Só IPv4', rows: [['Listas', 'Disponível apenas para IPv4']] };
    const [feodo, drop, fire, tor] = await Promise.allSettled([
      cachedText('https://feodotracker.abuse.ch/downloads/ipblocklist.json'), cachedText('https://www.spamhaus.org/drop/drop_v4.json'),
      cachedText('https://iplists.firehol.org/files/firehol_level1.netset'), cachedText('https://check.torproject.org/torbulkexitlist'),
    ]);
    const rows: Row[] = [];
    const sig: Signals = { threats: 0, listings: 0 };
    if (feodo.status === 'fulfilled') {
      const hit = (parse(feodo.value) as J[] ?? []).find?.((x: J) => x.ip_address === ip);
      rows.push(['Feodo Tracker (C2 de botnet)', hit ? `LISTADO · ${hit.malware} porta ${hit.port} · ${hit.status}` : 'Limpo']);
      if (hit) sig.threats! += 1;
    } else rows.push(['Feodo Tracker', 'Indisponível']);
    if (drop.status === 'fulfilled') {
      const hit = drop.value.split('\n').map((l) => { try { return JSON.parse(l) as J; } catch { return null; } }).find((x) => x?.cidr && inCidr(ip, x.cidr));
      rows.push(['Spamhaus DROP', hit ? `LISTADO · ${hit.cidr} (${hit.sblid})` : 'Limpo']);
      if (hit) sig.threats! += 1;
    } else rows.push(['Spamhaus DROP', 'Indisponível']);
    if (fire.status === 'fulfilled') {
      const hit = fire.value.split('\n').find((l) => l && l[0] !== '#' && inCidr(ip, l));
      rows.push(['FireHOL nível 1', hit ? `LISTADO · ${hit.trim()}` : 'Limpo']);
      if (hit) sig.listings! += 1;
    } else rows.push(['FireHOL nível 1', 'Indisponível']);
    if (tor.status === 'fulfilled') {
      const hit = tor.value.split('\n').some((l) => l.trim() === ip);
      rows.push(['Saída Tor', hit ? 'Sim' : 'Não']);
      if (hit) sig.tor = true;
    } else rows.push(['Saída Tor', 'Indisponível']);
    if (rows.every((r) => r[1] === 'Indisponível')) throw new Error('Nenhuma lista respondeu');
    const n = (sig.threats ?? 0) + (sig.listings ?? 0);
    return { title: n ? `${n} listagem(ns)` : sig.tor ? 'Nó de saída Tor' : 'Fora das listas', severity: sig.threats ? 'high' : n ? 'medium' : sig.tor ? 'low' : 'info', rows, signals: sig };
  },
};

/* passive DNS & related hosts */
const robtexIp: Src = {
  id: 'robtex-ip', name: 'Robtex', kind: 'dns', types: ['ip'], when: isIPv4,
  async run({ v, root }) {
    const d = await getJ(`https://freeapi.robtex.com/ipquery/${v}`);
    if (d.status !== 'ok') throw new Error(String(d.status ?? 'Erro'));
    const pas = [...new Set(((d.pas ?? []) as J[]).map((x) => dot(String(x.o))))], act = [...new Set(((d.act ?? []) as J[]).map((x) => dot(String(x.o))))];
    const es: Entity[] = [], ls: [string, string][] = [];
    for (const h of [...act, ...pas].slice(0, 25)) { const e = ent('domain', h); es.push(e); ls.push([root.id, e.id]); }
    if (d.bgproute) { const n = ent('netblock', d.bgproute); es.push(n); ls.push([root.id, n.id]); if (d.as) { const a = ent('asn', `AS${d.as}`, d.asname); es.push(a); ls.push([n.id, a.id]); } }
    return {
      title: `${act.length + pas.length} nome(s) apontando`, url: `https://www.robtex.com/ip-lookup/${v}`,
      rows: [['Rota BGP', d.bgproute ?? '—'], ['AS', d.as ? `AS${d.as} ${d.asname ?? ''}` : '—'], ['Whois', d.whoisdesc ?? '—'], ['DNS ativo', list(act, 15)], ['DNS passivo', list(pas, 15)]],
      entities: es, links: ls,
    };
  },
};
const htRevIp: Src = {
  id: 'ht-revip', name: 'HackerTarget · IP reverso', kind: 'dns', types: ['ip'],
  async run({ v, root }) {
    const hosts = htText(await getT(`https://api.hackertarget.com/reverseiplookup/?q=${v}`)).filter((h) => !/^no (dns|records)/i.test(h));
    const es = hosts.slice(0, 30).map((h) => ent('domain', h));
    return { title: `${hosts.length} domínio(s) no mesmo IP`, rows: [['Domínios', list(hosts, 40)]], entities: es, links: es.map((e) => [root.id, e.id] as [string, string]) };
  },
};
const urlscan: Src = {
  id: 'urlscan', name: 'urlscan.io', kind: 'scan', types: ['ip', 'domain', 'url', 'hash'], when: (v) => !/^[a-f0-9]+$/i.test(v) || v.length === 64,
  async run(c) {
    const q = c.type === 'ip' ? `ip:"${c.v}"` : c.type === 'domain' ? `domain:${c.v}` : c.type === 'url' ? `page.url:"${c.v}"` : `hash:${c.v}`;
    const d = await getJ(`https://urlscan.io/api/v1/search/?q=${encodeURIComponent(q)}&size=25`);
    const rs = (d.results ?? []) as J[];
    const es: Entity[] = [], ls: [string, string][] = [];
    for (const r of rs) {
      const p = r.page ?? {};
      const dom = p.domain && p.domain !== c.v ? ent('domain', p.domain) : null;
      const ip = p.ip && p.ip !== c.v ? ent('ip', p.ip) : null;
      const asn = p.asn ? ent('asn', p.asn, p.asnname) : null;
      if (dom) { es.push(dom); ls.push([c.root.id, dom.id]); }
      if (ip) { es.push(ip); ls.push([dom?.id ?? c.root.id, ip.id]); if (asn) { es.push(asn); ls.push([ip.id, asn.id]); } }
      else if (asn && c.type !== 'ip') { es.push(asn); ls.push([c.root.id, asn.id]); }
    }
    const malicious = rs.filter((r) => r.verdicts?.malicious || (r.labels ?? []).length).length;
    return {
      title: `${d.total ?? rs.length} varredura(s)`, url: `https://urlscan.io/search/#${encodeURIComponent(q)}`, severity: malicious ? 'medium' : 'info',
      rows: rs.slice(0, 10).map((r) => [date(r.task?.time), `${r.page?.url ?? r.task?.url} · ${r.page?.ip ?? '?'} · ${r.page?.status ?? ''} ${r.page?.title ? '· ' + String(r.page.title).slice(0, 60) : ''}`] as Row)
        .concat(rs.length ? [] : [['Resultado', 'Nenhuma varredura pública nos últimos 30 dias']]),
      entities: es.slice(0, 40), links: ls,
    };
  },
};

/* domains */
const dnsRecords: Src = {
  id: 'dns', name: 'DNS (DoH)', kind: 'dns', types: ['domain'],
  async run(c) {
    const kinds: RRName[] = ['A', 'AAAA', 'CNAME', 'NS', 'MX', 'TXT', 'CAA', 'SOA'];
    const res = await Promise.all(kinds.map(async (k) => [k, (await dns(c, c.v, k)).filter((a) => a.type === RR[k])] as const));
    const es: Entity[] = [], ls: [string, string][] = [], rows: Row[] = [];
    for (const [k, as] of res) {
      if (!as.length) continue;
      rows.push([k, as.map((a) => (k === 'TXT' ? unq(a.data) : dot(a.data))).join('\n')]);
      for (const a of as.slice(0, 12)) {
        const e = k === 'A' || k === 'AAAA' ? ent('ip', a.data) : k === 'NS' ? ent('ns', dot(a.data)) : k === 'MX' ? ent('mx', dot(a.data.split(' ').pop()!), a.data) : k === 'CNAME' ? ent('domain', dot(a.data)) : null;
        if (e) { es.push(e); ls.push([c.root.id, e.id]); }
      }
    }
    if (!rows.length) return { title: 'Sem registros (NXDOMAIN?)', rows: [['Resultado', 'Nenhum registro encontrado']], severity: 'low' };
    const caa = res.find(([k]) => k === 'CAA')![1].length > 0;
    return { title: `${rows.length} tipo(s) de registro`, rows: [...rows, ['CAA', caa ? 'Presente' : 'Ausente (qualquer CA pode emitir)']], entities: es, links: ls, signals: caa ? undefined : { missing: ['CAA'] } };
  },
};

interface MailSec { rows: Row[]; missing: string[]; sev: Severity }
async function spf(c: Ctx, d: string): Promise<MailSec> {
  const r = (await dns(c, d, 'TXT')).map((a) => unq(a.data)).filter((t) => /^v=spf1/i.test(t));
  if (!r.length) return { rows: [['SPF', 'AUSENTE — qualquer servidor pode enviar como este domínio']], missing: ['SPF'], sev: 'medium' };
  const s = r[0], all = s.match(/([~?+-])all\b/)?.[1];
  const inc = s.match(/\binclude:\S+/g) ?? [];
  const look = (s.match(/\b(include|a|mx|ptr|exists|redirect)[:=\s]/g) ?? []).length;
  const pol = all === '-' ? 'rígido (-all)' : all === '~' ? 'suave (~all)' : all === '+' ? 'PERMISSIVO (+all)' : all === '?' ? 'neutro (?all)' : 'sem "all"';
  return { rows: [['SPF', s], ['Política SPF', pol], ['Includes', inc.map((x) => x.slice(8)).join(', ') || '—'], ['Consultas DNS (máx 10)', String(look)], ...(r.length > 1 ? [['Aviso', 'Mais de um SPF (inválido)'] as Row] : [])],
    missing: all === '+' || r.length > 1 ? ['SPF válido'] : [], sev: all === '+' || r.length > 1 || look > 10 ? 'medium' : all === '-' ? 'info' : 'low' };
}
async function dmarc(c: Ctx, d: string): Promise<MailSec> {
  let r = (await dns(c, `_dmarc.${d}`, 'TXT')).map((a) => unq(a.data)).filter((t) => /^v=DMARC1/i.test(t));
  if (!r.length && apex(d) !== d) r = (await dns(c, `_dmarc.${apex(d)}`, 'TXT')).map((a) => unq(a.data)).filter((t) => /^v=DMARC1/i.test(t));
  if (!r.length) return { rows: [['DMARC', 'AUSENTE — spoofing do domínio não é bloqueado']], missing: ['DMARC'], sev: 'medium' };
  const tag = (k: string) => r[0].match(new RegExp(`(?:^|;)\\s*${k}=([^;]+)`, 'i'))?.[1]?.trim();
  const p = tag('p') ?? '?';
  const dom = (x?: string) => (x ? x.split(',').map((u) => u.trim().replace(/^mailto:[^@]*@/i, '@')).join(', ') : '—');
  return { rows: [['DMARC', r[0]], ['Política', p], ['Subdomínios (sp)', tag('sp') ?? p], ['Percentual', `${tag('pct') ?? 100}%`], ['Relatórios agregados', dom(tag('rua'))]],
    missing: p === 'none' ? ['DMARC p=none'] : [], sev: p === 'reject' ? 'info' : p === 'quarantine' ? 'low' : 'medium' };
}
async function transport(c: Ctx, d: string): Promise<MailSec> {
  const [bimi, sts, rpt] = await Promise.all([dns(c, `default._bimi.${d}`, 'TXT'), dns(c, `_mta-sts.${d}`, 'TXT'), dns(c, `_smtp._tls.${d}`, 'TXT')]);
  let mode = '—';
  if (sts.length) { try { mode = (await getT(`https://mta-sts.${d}/.well-known/mta-sts.txt`, { timeout: 7000 })).match(/mode:\s*(\w+)/)?.[1] ?? '?'; } catch { mode = 'política inacessível'; } }
  const t = (a: Ans[]) => (a.length ? unq(a[0].data) : 'Ausente');
  return { rows: [['BIMI', t(bimi)], ['MTA-STS', t(sts)], ['MTA-STS modo', mode], ['TLS-RPT', t(rpt)]], missing: sts.length ? [] : ['MTA-STS'], sev: 'info' };
}
const mailSec: Src = {
  id: 'mailsec', name: 'Segurança de e-mail', kind: 'mail', types: ['domain'],
  async run(c) {
    const [a, b] = await Promise.all([spf(c, c.v), dmarc(c, c.v)]);
    const sev: Severity = [a.sev, b.sev].includes('medium') ? 'medium' : [a.sev, b.sev].includes('low') ? 'low' : 'info';
    const miss = [...a.missing, ...b.missing];
    return { title: miss.length ? `Falta: ${miss.join(', ')}` : 'SPF e DMARC configurados', severity: sev, rows: [...a.rows, ...b.rows], signals: { missing: miss } };
  },
};
const mk = (id: string, name: string, f: (c: Ctx, d: string) => Promise<MailSec>, title: (m: MailSec) => string): Src => ({
  id, name, kind: 'mail', types: ['email-domain'],
  async run(c) { const m = await f(c, c.v); return { title: title(m), rows: m.rows, severity: m.sev, signals: m.missing.length ? { missing: m.missing } : undefined }; },
});
const spfSrc = mk('spf', 'SPF', spf, (m) => m.rows[1]?.[1] ?? m.rows[0][1].split(' —')[0]);
const dmarcSrc = mk('dmarc', 'DMARC', dmarc, (m) => (m.rows.length > 1 ? `p=${m.rows[1][1]}` : 'Ausente'));
const transportSrc = mk('transport', 'BIMI · MTA-STS · TLS-RPT', transport, (m) => `MTA-STS: ${m.rows[2][1] === '—' ? 'ausente' : m.rows[2][1]}`);
const DKIM_SEL = ['google', 'selector1', 'selector2', 'default', 'k1', 'k2', 's1', 's2', 'dkim', 'mail', 'smtp', 'mandrill', 'zoho', 'protonmail', 'fm1', 'mxvault'];
const dkim: Src = {
  id: 'dkim', name: 'DKIM (seletores comuns)', kind: 'mail', types: ['email-domain'],
  async run(c) {
    const found = (await Promise.all(DKIM_SEL.map(async (s) => {
      try { const a = (await dns(c, `${s}._domainkey.${c.v}`, 'TXT')).find((x) => x.type === 16 || x.type === 5); return a ? [s, a.type === 5 ? `CNAME → ${dot(a.data)}` : unq(a.data).slice(0, 90) + '…'] as Row : null; } catch { return null; }
    }))).filter(Boolean) as Row[];
    return { title: found.length ? `${found.length} seletor(es)` : 'Nenhum seletor comum', rows: found.length ? found : [['Testados', DKIM_SEL.join(', ')]], severity: found.length ? 'info' : 'low' };
  },
};
const mx: Src = {
  id: 'mx', name: 'Servidores MX', kind: 'mail', types: ['email-domain'],
  async run(c) {
    const recs = (await dns(c, c.v, 'MX')).filter((a) => a.type === 15).map((a) => { const [p, h] = a.data.split(' '); return { p: +p, h: dot(h) }; }).sort((a, b) => a.p - b.p);
    if (!recs.length) return { title: 'Sem MX', rows: [['MX', 'Domínio não recebe e-mail (ou usa só A)']], severity: 'low' };
    const es: Entity[] = [], ls: [string, string][] = [], rows: Row[] = [];
    const prov = (h: string) => (/google|googlemail/i.test(h) ? 'Google Workspace' : /outlook|protection\.outlook/i.test(h) ? 'Microsoft 365' : /zoho/i.test(h) ? 'Zoho' : /protonmail|proton\.ch/i.test(h) ? 'Proton' : /mimecast/i.test(h) ? 'Mimecast' : /pphosted|proofpoint/i.test(h) ? 'Proofpoint' : /icloud|apple/i.test(h) ? 'iCloud' : /yandex/i.test(h) ? 'Yandex' : '');
    for (const r of recs.slice(0, 8)) {
      const m = ent('mx', r.h, `${r.p} ${r.h}`); es.push(m); ls.push([c.root.id, m.id]);
      const ips = await ipsOf(c, r.h).catch(() => []);
      for (const ip of ips.slice(0, 2)) { const e = ent('ip', ip); es.push(e); ls.push([m.id, e.id]); }
      rows.push([`${r.p}`, `${r.h}${ips.length ? ' → ' + ips.join(', ') : ''}`]);
    }
    const p = prov(recs[0].h);
    if (p) { const o = ent('org', p); es.push(o); ls.push([c.root.id, o.id]); }
    return { title: p || recs[0].h, rows: [...rows, ['Provedor', p || 'Próprio / desconhecido']], entities: es, links: ls };
  },
};
const disposable: Src = {
  id: 'disposable', name: 'Domínio descartável', kind: 'mail', types: ['email-domain'],
  async run({ v }) {
    const [kb, gh] = await Promise.allSettled([
      getJ(`https://open.kickbox.com/v1/disposable/${encodeURIComponent(v)}`),
      cachedText('https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/main/disposable_email_blocklist.conf', 6 * 3600e3),
    ]);
    if (kb.status === 'rejected' && gh.status === 'rejected') throw new Error('Listas indisponíveis');
    const a = kb.status === 'fulfilled' ? !!kb.value.disposable : null;
    const b = gh.status === 'fulfilled' ? gh.value.split('\n').some((l) => l.trim() === v || l.trim() === apex(v)) : null;
    const hit = !!(a || b);
    return { title: hit ? 'Provedor descartável' : 'Não é descartável', severity: hit ? 'medium' : 'info',
      rows: [['Kickbox Open', a === null ? 'Indisponível' : yes(a)], ['disposable-email-domains (GitHub)', b === null ? 'Indisponível' : yes(b)]], signals: hit ? { listings: 1 } : undefined };
  },
};

let bootstrap: Promise<[string[], string[]][]> | null = null;
async function rdapBase(tld: string) {
  bootstrap ??= getJ('https://data.iana.org/rdap/dns.json', { timeout: 10000 }).then((d) => d.services as [string[], string[]][]).catch((e) => { bootstrap = null; throw e; });
  const svc = (await bootstrap).find(([tlds]) => tlds.includes(tld));
  return svc?.[1].find((u) => u.startsWith('https')) ?? svc?.[1][0];
}
const rdapDomain: Src = {
  id: 'rdap-domain', name: 'RDAP (registro)', kind: 'whois', types: ['domain', 'email-domain'],
  async run(c) {
    const d0 = apex(c.v);
    let base: string | undefined;
    try { base = await rdapBase(d0.split('.').pop()!); } catch { /* fall back */ }
    const d = await getJ(base ? `${base.replace(/\/?$/, '/')}domain/${d0}` : `https://rdap.org/domain/${d0}`);
    const ev = (a: string) => ((d.events ?? []) as J[]).find((e) => e.eventAction === a)?.eventDate;
    // registrar only: registrant/admin/tech contacts are never read
    const reg = ((d.entities ?? []) as J[]).find((e) => (e.roles ?? []).includes('registrar'));
    const regName = (reg?.vcardArray?.[1] ?? []).find((x: J) => x[0] === 'fn')?.[3] as string | undefined;
    const ns = ((d.nameservers ?? []) as J[]).map((n) => String(n.ldhName ?? '').toLowerCase()).filter(Boolean);
    const age = days(ev('registration'));
    const es: Entity[] = [], ls: [string, string][] = [];
    if (regName) { const o = ent('org', regName, undefined, { role: 'registrar' }); es.push(o); ls.push([c.root.id, o.id]); }
    if (c.type === 'domain') for (const n of ns.slice(0, 6)) { const e = ent('ns', n); es.push(e); ls.push([c.root.id, e.id]); }
    const exp = days(ev('expiration'));
    return {
      title: `${regName ?? 'Registro'}${age !== undefined ? ` · ${Math.floor(age / 365)} ano(s)` : ''}`,
      severity: age !== undefined && age < 30 ? 'high' : age !== undefined && age < 180 ? 'medium' : exp !== undefined && exp > -30 && exp > 0 ? 'low' : 'info',
      rows: [['Domínio', d0], ['Registrar', regName ?? '—'], ['Criado', date(ev('registration'))], ['Expira', date(ev('expiration'))], ['Atualizado', date(ev('last changed'))],
        ['Idade', age !== undefined ? `${age} dias` : '—'], ['Status', ((d.status ?? []) as string[]).join(', ') || '—'], ['DNSSEC', d.secureDNS?.delegationSigned ? 'Assinado' : 'Não assinado'], ['Nameservers', ns.join(', ') || '—']],
      entities: es, links: ls, signals: age !== undefined ? { domainAgeDays: age } : undefined,
    };
  },
};
const crtsh: Src = {
  id: 'crtsh', name: 'crt.sh (Certificate Transparency)', kind: 'cert', types: ['domain'], timeout: 28000, retry: false,
  async run(c) {
    const d = await getJ(`https://crt.sh/?q=${encodeURIComponent('%.' + c.v)}&output=json`, { timeout: 26000 }) as J[];
    const subs = new Set<string>(), issuers = new Map<string, number>();
    let first = Infinity;
    for (const x of d) {
      for (const n of String(x.name_value ?? '').split('\n')) { const h = n.trim().toLowerCase().replace(/^\*\./, ''); if (h.endsWith(c.v) && h !== c.v && !h.includes('@')) subs.add(h); }
      const o = String(x.issuer_name ?? '').match(/O=([^,]+)/)?.[1]?.replace(/"/g, '') ?? '?';
      issuers.set(o, (issuers.get(o) ?? 0) + 1);
      const t = Date.parse(x.not_before); if (t < first) first = t;
    }
    const arr = [...subs].sort();
    const es = arr.slice(0, 40).map((s) => ent('domain', s, undefined, { sub: true }));
    const fd = Number.isFinite(first) ? days(first) : undefined;
    return {
      title: `${arr.length} subdomínio(s) · ${d.length} certificado(s)`, url: `https://crt.sh/?q=${encodeURIComponent('%.' + c.v)}`,
      rows: [['Certificados', String(d.length)], ['Primeiro certificado', Number.isFinite(first) ? new Date(first).toISOString().slice(0, 10) : '—'],
        ['Emissores', [...issuers].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, n]) => `${k} (${n})`).join(', ') || '—'], ['Subdomínios', list(arr, 60)]],
      entities: es, links: es.map((e) => [c.root.id, e.id] as [string, string]), signals: fd !== undefined ? { firstCertDays: fd } : undefined,
    };
  },
};
const certspotter: Src = {
  id: 'certspotter', name: 'Cert Spotter', kind: 'cert', types: ['domain'],
  async run(c) {
    const d = await getJ(`https://api.certspotter.com/v1/issuances?domain=${encodeURIComponent(c.v)}&expand=dns_names&expand=issuer`) as J[];
    const now = Date.now();
    const live = d.filter((x) => Date.parse(x.not_after) > now).sort((a, b) => Date.parse(b.not_before) - Date.parse(a.not_before));
    const es: Entity[] = [], ls: [string, string][] = [];
    for (const x of live.slice(0, 5)) {
      const iss = x.issuer?.friendly_name ?? x.issuer?.name ?? '?';
      const ce = ent('cert', String(x.cert_sha256 ?? x.id), `${iss} · até ${date(x.not_after)}`, { sha256: x.cert_sha256, names: (x.dns_names ?? []).length, notBefore: x.not_before, notAfter: x.not_after });
      const o = ent('org', iss);
      es.push(ce, o); ls.push([c.root.id, ce.id], [ce.id, o.id]);
    }
    const cur = live[0];
    const left = cur ? Math.floor((Date.parse(cur.not_after) - now) / 864e5) : undefined;
    return {
      title: cur ? `${cur.issuer?.friendly_name ?? 'Certificado'} · expira em ${left} dia(s)` : 'Nenhum certificado válido', url: `https://sslmate.com/certspotter/`,
      severity: !cur ? 'medium' : left! < 7 ? 'medium' : 'info',
      rows: cur ? [['Emissor', cur.issuer?.name ?? '—'], ['Válido de', date(cur.not_before)], ['Válido até', date(cur.not_after)], ['Nomes no certificado', list(cur.dns_names ?? [], 20)],
        ['SHA-256', String(cur.cert_sha256 ?? '—')], ['Certificados ativos', String(live.length)]] : [['Certificados ativos', '0']],
      entities: es, links: ls, signals: cur ? undefined : { missing: ['certificado TLS'] },
    };
  },
};
const htHosts: Src = {
  id: 'ht-hosts', name: 'HackerTarget · hosts', kind: 'dns', types: ['domain'],
  async run(c) {
    const lines = htText(await getT(`https://api.hackertarget.com/hostsearch/?q=${c.v}`)).map((l) => l.split(',')).filter((p) => p.length === 2);
    const es: Entity[] = [], ls: [string, string][] = [];
    for (const [h, ip] of lines.slice(0, 30)) {
      const he = h === c.v ? c.root : ent('domain', h, undefined, { sub: true });
      if (he !== c.root) { es.push(he); ls.push([c.root.id, he.id]); }
      if (isIPv4(ip)) { const ie = ent('ip', ip); es.push(ie); ls.push([he.id, ie.id]); }
    }
    return { title: `${lines.length} host(s)`, rows: lines.slice(0, 50).map(([h, ip]) => [h, ip] as Row), entities: es, links: ls };
  },
};
const robtexDom: Src = {
  id: 'robtex-dom', name: 'Robtex · DNS passivo', kind: 'dns', types: ['domain'],
  async run(c) {
    const t = await getT(`https://freeapi.robtex.com/pdns/forward/${c.v}`);
    const recs = t.split('\n').map((l) => { try { return JSON.parse(l) as J; } catch { return null; } }).filter(Boolean) as J[];
    const es: Entity[] = [], ls: [string, string][] = [];
    for (const r of recs.slice(0, 30)) {
      const v = dot(String(r.rrdata));
      const e = r.rrtype === 'A' || r.rrtype === 'AAAA' ? ent('ip', v) : r.rrtype === 'NS' ? ent('ns', v) : r.rrtype === 'MX' ? ent('mx', v) : r.rrtype === 'CNAME' ? ent('domain', v) : null;
      if (e) { es.push(e); ls.push([c.root.id, e.id]); }
    }
    const fmt = (s: number) => new Date(s * 1000).toISOString().slice(0, 10);
    return { title: `${recs.length} registro(s) históricos`, url: `https://www.robtex.com/dns-lookup/${c.v}`,
      rows: recs.slice(0, 30).map((r) => [r.rrtype, `${dot(String(r.rrdata))} · ${fmt(r.time_first)} → ${fmt(r.time_last)}`] as Row), entities: es, links: ls };
  },
};
const wayback: Src = {
  id: 'wayback', name: 'Wayback Machine', kind: 'archive', types: ['domain', 'url'],
  async run({ v }) {
    const d = await getJ(`https://archive.org/wayback/available?url=${encodeURIComponent(v)}`);
    const s = d.archived_snapshots?.closest;
    const ts = (t?: string) => (t ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}` : '—');
    let first: string | undefined;
    try { const cdx = await getJ(`https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(v)}&output=json&limit=1&fl=timestamp`, { timeout: 8000 }) as string[][]; first = cdx?.[1]?.[0]; } catch { /* optional */ }
    return { title: s ? `Último snapshot ${ts(s.timestamp)}` : 'Nunca arquivado', url: s?.url ?? `https://web.archive.org/web/*/${v}`,
      rows: [['Primeiro snapshot', ts(first)], ['Último snapshot', ts(s?.timestamp)], ['Status arquivado', s?.status ?? '—'], ['Link', s?.url ?? '—']] };
  },
};
const domRep: Src = {
  id: 'domrep', name: 'SURBL · URIBL · OpenPhish', kind: 'threat', types: ['domain', 'url'],
  async run(c) {
    const host = hostOf(c), a = apex(host);
    const zone = async (z: string): Promise<string> => {
      try { const r = (await dns(c, `${a}.${z}`, 'A')).filter((x) => x.type === 1); return !r.length ? 'Limpo' : r[0].data === '127.0.0.1' ? 'Consulta recusada' : `Listado (${r[0].data})`; } catch { return 'Sem resposta'; }
    };
    const [surbl, uribl, op] = await Promise.all([zone('multi.surbl.org'), zone('multi.uribl.com'), cachedText('https://openphish.com/feed.txt').then((t) => t.split('\n').filter((u) => { try { return new URL(u.trim()).hostname === host; } catch { return false; } }), () => null)]);
    const threats = op?.length ? 1 : 0, listings = [surbl, uribl].filter((x) => x.startsWith('Listado')).length;
    return { title: threats ? 'Phishing ativo (OpenPhish)' : listings ? `Listado em ${listings} lista(s)` : 'Limpo', severity: threats ? 'high' : listings ? 'medium' : 'info',
      rows: [['SURBL', surbl], ['URIBL', uribl], ['OpenPhish', op === null ? 'Indisponível' : op.length ? `${op.length} URL(s) ativa(s): ${list(op, 3)}` : 'Limpo']], signals: { threats, listings } };
  },
};
const tranco: Src = {
  id: 'tranco', name: 'Tranco (popularidade)', kind: 'web', types: ['domain'],
  async run(c) {
    const d = await getJ(`https://tranco-list.eu/api/ranks/domain/${apex(c.v)}`);
    const r = (d.ranks ?? []) as J[];
    return { title: r.length ? `#${r[0].rank.toLocaleString('pt-BR')} no mundo` : 'Fora do top 1M', url: `https://tranco-list.eu/query`,
      rows: [['Posição atual', r[0] ? `#${r[0].rank}` : '—'], ['Data', r[0]?.date ?? '—'], ['Melhor em 30 dias', r.length ? `#${Math.min(...r.map((x) => x.rank))}` : '—']] };
  },
};
const SEC_H: [string, string][] = [['strict-transport-security', 'HSTS'], ['content-security-policy', 'CSP'], ['x-frame-options', 'X-Frame-Options'], ['x-content-type-options', 'X-Content-Type-Options'], ['referrer-policy', 'Referrer-Policy'], ['permissions-policy', 'Permissions-Policy']];
const web: Src = {
  id: 'web', name: 'HTTP e tecnologias', kind: 'web', types: ['domain', 'url'], timeout: 14000,
  async run(c) {
    const url = c.type === 'url' ? c.v : `https://${c.v}/`;
    const r = await http(url, { timeout: 12000 });
    const h: Record<string, string> = {};
    for (const [k, v] of Object.entries(r.headers ?? {})) h[k.toLowerCase()] = String(v);
    const html = typeof r.data === 'string' ? r.data : '';
    const title = html.match(/<title[^>]*>([^<]{1,200})<\/title>/i)?.[1]?.trim().replace(/\s+/g, ' ');
    const tech = detectTech(h, html);
    const missing = SEC_H.filter(([k]) => !h[k]).map(([, n]) => n);
    const es: Entity[] = tech.map((t) => ent('tech', t)), ls: [string, string][] = es.map((e) => [c.root.id, e.id]);
    let finalHost = '';
    try { finalHost = new URL(r.url).hostname; } catch { /* keep */ }
    if (finalHost && finalHost !== hostOf(c)) { const e = ent('domain', finalHost, undefined, { redirect: true }); es.push(e); ls.push([c.root.id, e.id]); }
    const hdrs = Object.keys(h).length > 0;
    return {
      title: `${r.status}${title ? ' · ' + title.slice(0, 60) : ''}`, severity: hdrs && missing.length >= 4 ? 'low' : 'info',
      rows: [['Status', String(r.status)], ['URL final', r.url], ['Título', title ?? '—'], ['Servidor', h.server ?? '—'], ['Tecnologias', tech.join(', ') || '—'],
        ...(hdrs ? SEC_H.map(([k, n]) => [n, h[k] ? h[k].slice(0, 120) : 'Ausente'] as Row) : [['Cabeçalhos', 'Não expostos (CORS no navegador)'] as Row])],
      entities: es, links: ls, signals: hdrs ? { missing: missing.filter((m) => m === 'HSTS' || m === 'CSP') } : undefined,
    };
  },
};
const hostDns: Src = {
  id: 'host-dns', name: 'DNS do host', kind: 'dns', types: ['url'],
  async run(c) {
    const host = hostOf(c);
    const d = isIPv4(host) ? ent('ip', host) : ent('domain', host);
    const ips = d.type === 'ip' ? [host] : await ipsOf(c, host);
    const es = [d, ...ips.filter((i) => i !== host).map((i) => ent('ip', i))];
    return { title: `${host} → ${ips[0] ?? 'sem A'}`, rows: [['Host', host], ['Endereços', ips.join(', ') || '—'], ['Domínio registrável', apex(host)]],
      entities: es, links: [[c.root.id, d.id], ...es.slice(1).map((e) => [d.id, e.id] as [string, string])] };
  },
};

/* ASN */
const asnNum = (v: string) => v.replace(/^AS/i, '');
const asOverview: Src = {
  id: 'ripe-as', name: 'RIPEstat · AS', kind: 'net', types: ['asn'],
  async run({ v, root }) {
    const d = (await getJ(`https://stat.ripe.net/data/as-overview/data.json?resource=${v}`)).data;
    const o = d.holder ? ent('org', String(d.holder).replace(/^[A-Z0-9-]+ - /, '')) : null;
    return { title: d.holder ?? v, url: `https://stat.ripe.net/${v}`, rows: [['Titular', d.holder ?? '—'], ['Anunciado', yes(d.announced)], ['Bloco', d.block?.desc ?? '—']],
      entities: o ? [o] : [], links: o ? [[root.id, o.id]] : [] };
  },
};
const asNeighbours: Src = {
  id: 'ripe-nb', name: 'RIPEstat · vizinhos BGP', kind: 'net', types: ['asn'],
  async run({ v, root }) {
    const d = (await getJ(`https://stat.ripe.net/data/asn-neighbours/data.json?resource=${v}`)).data;
    const nb = ((d.neighbours ?? []) as J[]).sort((a, b) => b.power - a.power);
    const up = nb.filter((n) => n.type === 'left'), down = nb.filter((n) => n.type === 'right');
    const es = [...up.slice(0, 8), ...down.slice(0, 4)].map((n) => ent('asn', `AS${n.asn}`, undefined, { rel: n.type === 'left' ? 'upstream' : 'downstream' }));
    return { title: `${up.length} upstream · ${down.length} downstream`, rows: [['Upstream (trânsito)', list(up.map((n) => 'AS' + n.asn), 15)], ['Downstream (clientes)', list(down.map((n) => 'AS' + n.asn), 15)], ['Total', String(nb.length)]],
      entities: es, links: es.map((e) => [root.id, e.id] as [string, string]) };
  },
};
const asPrefixes: Src = {
  id: 'ripe-pfx', name: 'RIPEstat · prefixos anunciados', kind: 'net', types: ['asn'],
  async run({ v, root }) {
    const d = (await getJ(`https://stat.ripe.net/data/announced-prefixes/data.json?resource=${v}`)).data;
    const p = ((d.prefixes ?? []) as J[]).map((x) => String(x.prefix));
    const v4 = p.filter((x) => !x.includes(':')), v6 = p.filter((x) => x.includes(':'));
    const es = v4.slice(0, 20).map((x) => ent('netblock', x));
    return { title: `${v4.length} IPv4 · ${v6.length} IPv6`, rows: [['IPv4', list(v4, 30)], ['IPv6', list(v6, 10)]], entities: es, links: es.map((e) => [root.id, e.id] as [string, string]) };
  },
};
const asRank: Src = {
  id: 'caida', name: 'CAIDA AS Rank', kind: 'net', types: ['asn'],
  async run({ v }) {
    const a = (await getJ(`https://api.asrank.caida.org/v2/restful/asns/${asnNum(v)}`)).data?.asn;
    if (!a) return { title: 'Sem dados', rows: [['Resultado', '—']] };
    return { title: `Rank #${a.rank}`, url: `https://asrank.caida.org/asns/${asnNum(v)}`,
      rows: [['Rank', `#${a.rank}`], ['Nome', a.asnName ?? '—'], ['País', a.country?.iso ?? '—'], ['Cone de clientes', `${a.cone?.numberAsns ?? 0} AS · ${a.cone?.numberPrefixes ?? 0} prefixos`],
        ['Grau', `${a.asnDegree?.provider ?? 0} provedores · ${a.asnDegree?.peer ?? 0} peers · ${a.asnDegree?.customer ?? 0} clientes`]] };
  },
};
const peeringdb: Src = {
  id: 'peeringdb', name: 'PeeringDB', kind: 'net', types: ['asn'],
  async run({ v, root }) {
    const n = ((await getJ(`https://www.peeringdb.com/api/net?asn=${asnNum(v)}`)).data ?? [])[0];
    if (!n) return { title: 'Não cadastrado', rows: [['PeeringDB', 'Sem registro']] };
    const o = ent('org', n.name);
    return { title: `${n.name} · ${n.info_type || '—'}`, url: `https://www.peeringdb.com/net/${n.id}`,
      rows: [['Nome', n.name], ['Site', n.website || '—'], ['Tipo', n.info_type || '—'], ['Tráfego', n.info_traffic || '—'], ['Escopo', n.info_scope || '—'], ['Política de peering', n.policy_general || '—'], ['AS-SET (IRR)', n.irr_as_set || '—'], ['Looking glass', n.looking_glass || '—']],
      entities: [o], links: [[root.id, o.id]] };
  },
};
const cymruAs: Src = {
  id: 'cymru-as', name: 'Team Cymru ASN', kind: 'net', types: ['asn'],
  async run(c) {
    const t = (await dns(c, `AS${asnNum(c.v)}.asn.cymru.com`, 'TXT'))[0]?.data;
    if (!t) return { title: 'Sem registro', rows: [['Resultado', '—']] };
    const [, cc, rir, alloc, name] = unq(t).split('|').map((x) => x.trim());
    const l = ent('location', cc);
    return { title: name, rows: [['Nome', name], ['País', cc], ['Registro', rir.toUpperCase()], ['Alocado em', alloc]], entities: [l], links: [[c.root.id, l.id]] };
  },
};

/* hashes */
const circl: Src = {
  id: 'circl', name: 'CIRCL hashlookup', kind: 'file', types: ['hash'], when: (v) => v.length <= 64,
  async run({ v }) {
    const k = ({ 32: 'md5', 40: 'sha1', 64: 'sha256' } as Record<number, string>)[v.length];
    const r = await req(`https://hashlookup.circl.lu/lookup/${k}/${v}`, { ok404: true });
    if (r.status === 404) return { title: 'Desconhecido (não está no NSRL)', rows: [['Resultado', 'Hash não catalogado como arquivo conhecido']] };
    const d = r.data as J;
    const mal = !!d.KnownMalicious;
    return { title: mal ? `Malicioso conhecido · ${d.FileName ?? ''}` : `Arquivo conhecido · ${d.FileName ?? ''}`, severity: mal ? 'high' : 'info',
      rows: [['Nome', d.FileName ?? '—'], ['Tamanho', d.FileSize ? `${d.FileSize} B` : '—'], ['Produto', d.ProductCode?.ProductName ?? '—'], ['Fonte', d['hashlookup:source'] ?? d.source ?? 'NSRL'],
        ['Confiança', d['hashlookup:trust'] !== undefined ? `${d['hashlookup:trust']}/100` : '—'], ['Malicioso conhecido', d.KnownMalicious ?? 'Não'], ['MD5', d.MD5 ?? '—'], ['SHA-1', d['SHA-1'] ?? '—'], ['SHA-256', d['SHA-256'] ?? '—']],
      signals: mal ? { threats: 1 } : undefined };
  },
};
const cymruMhr: Src = {
  id: 'mhr', name: 'Team Cymru MHR', kind: 'file', types: ['hash'], when: (v) => v.length === 32 || v.length === 40,
  async run(c) {
    const t = (await dns(c, `${c.v}.malware.hash.cymru.com`, 'TXT'))[0]?.data;
    if (!t) return { title: 'Não registrado como malware', rows: [['Resultado', 'Sem detecção no registro']] };
    const [ts, pct] = unq(t).split(' ');
    return { title: `Malware · ${pct}% dos antivírus`, severity: +pct >= 30 ? 'high' : 'medium',
      rows: [['Detecção AV', `${pct}%`], ['Última vez visto', new Date(+ts * 1000).toISOString().slice(0, 10)]], signals: { threats: 1 } };
  },
};
const filescan: Src = {
  id: 'filescan', name: 'FileScan.IO', kind: 'file', types: ['hash'], when: (v) => v.length === 64,
  async run({ v }) {
    const r = await req(`https://www.filescan.io/api/reputation/hash?sha256=${v}`, { ok404: true });
    if (r.status === 404 || !r.data) return { title: 'Desconhecido', rows: [['Resultado', 'Sem relatório']] };
    const d = r.data as J;
    const vd = String(d.overall_verdict ?? 'unknown');
    const md = d.mdcloud ?? {};
    return { title: `${vd}${md.total_av_engines ? ` · ${md.detected_av_engines}/${md.total_av_engines} AV` : ''}`, url: `https://www.filescan.io/search-result?query=${v}`,
      severity: vd === 'malicious' ? 'high' : vd === 'suspicious' || vd === 'likely_malicious' ? 'medium' : 'info',
      rows: [['Veredito', vd], ['Antivírus', md.total_av_engines ? `${md.detected_av_engines}/${md.total_av_engines}` : '—'], ['Relatórios', String((d.filescan_reports ?? []).length)],
        ...((d.filescan_reports ?? []) as J[]).slice(0, 4).map((x) => ['Relatório', `${x.verdict} · ${x.report_date}`] as Row)],
      signals: vd === 'malicious' ? { threats: 1 } : vd.includes('suspicious') ? { listings: 1 } : undefined };
  },
};

/* CVE */
const cveCircl: Src = {
  id: 'cve-circl', name: 'CIRCL Vulnerability-Lookup', kind: 'vuln', types: ['cve'],
  async run({ v, root }) {
    const d = await getJ(`https://vulnerability.circl.lu/api/vulnerability/${v}`);
    const cna = d.containers?.cna ?? {};
    const desc = ((cna.descriptions ?? []) as J[]).find((x) => x.lang?.startsWith('en'))?.value ?? '—';
    let score: number | undefined, sevTxt = '';
    const scan = (m: J[]) => { for (const x of m ?? []) for (const k of Object.keys(x)) if (k.startsWith('cvss') && x[k]?.baseScore && score === undefined) { score = x[k].baseScore; sevTxt = x[k].baseSeverity ?? ''; } };
    scan(cna.metrics); for (const a of d.containers?.adp ?? []) scan(a.metrics);
    const cwe = ((cna.problemTypes ?? []) as J[]).flatMap((p) => p.descriptions ?? []).map((x) => x.cweId ?? x.description).filter(Boolean);
    const aff = ((cna.affected ?? []) as J[]).slice(0, 4).map((a) => ent('tech', `${a.vendor ?? ''} ${a.product ?? ''}`.trim()));
    return { title: cna.title ?? v, url: `https://vulnerability.circl.lu/vuln/${v}`,
      severity: score === undefined ? 'medium' : score >= 9 ? 'high' : score >= 7 ? 'high' : score >= 4 ? 'medium' : 'low',
      rows: [['CVSS', score !== undefined ? `${score} ${sevTxt}` : '—'], ['Publicado', date(d.cveMetadata?.datePublished)], ['CWE', cwe.join(', ') || '—'], ['Descrição', desc.slice(0, 600)]],
      entities: aff, links: aff.map((e) => [root.id, e.id] as [string, string]) };
  },
};
const epss: Src = {
  id: 'epss', name: 'FIRST EPSS', kind: 'vuln', types: ['cve'],
  async run({ v }) {
    const x = ((await getJ(`https://api.first.org/data/v1/epss?cve=${v}`)).data ?? [])[0];
    if (!x) return { title: 'Sem pontuação', rows: [['EPSS', '—']] };
    const p = +x.epss * 100;
    return { title: `${p.toFixed(1)}% de chance de exploração em 30 dias`, severity: p >= 50 ? 'high' : p >= 10 ? 'medium' : 'info',
      rows: [['EPSS', `${p.toFixed(2)}%`], ['Percentil', `${(+x.percentile * 100).toFixed(1)}`], ['Data', x.date]] };
  },
};


/* extra sources: more subdomain feeds + IP reputation */
const subsOut = (c: Ctx, hosts: Iterable<string>, label: string): Out => {
  const d = c.v, list = [...new Set([...hosts].map((h) => h.toLowerCase().replace(/^\*\./, '')).filter((h) => h.endsWith('.' + d) && /^[a-z0-9.-]+$/.test(h)))].sort();
  const es = list.slice(0, 60).map((h) => ent('domain', h, undefined, { sub: true }));
  return { title: `${list.length} subdomínio(s)`, rows: list.slice(0, 80).map((h) => [label, h] as Row), entities: es, links: es.map((e) => [c.root.id, e.id] as [string, string]) };
};
const rapiddns: Src = {
  id: 'rapiddns', name: 'RapidDNS', kind: 'dns', types: ['domain'],
  async run(c) {
    const t = await getT(`https://rapiddns.io/subdomain/${c.v}?full=1`);
    return subsOut(c, t.match(/[a-z0-9][a-z0-9.-]*\.[a-z]{2,}/gi) ?? [], 'Sub');
  },
};
const waySubs: Src = {
  id: 'way-subs', name: 'Wayback · hosts arquivados', kind: 'archive', types: ['domain'], timeout: 14000, retry: false,
  async run(c) {
    const d = await getJ(`https://web.archive.org/cdx/search/cdx?url=*.${c.v}&output=json&fl=original&collapse=urlkey&limit=300`);
    const hosts: string[] = [];
    for (const r of Array.isArray(d) ? d.slice(1) : []) { try { hosts.push(new URL(r[0]).hostname); } catch { /* skip */ } }
    return subsOut(c, hosts, 'Host');
  },
};
const ipapiis: Src = {
  id: 'ipapiis', name: 'ipapi.is', kind: 'threat', types: ['ip'],
  async run({ v }) {
    const d = await getJ(`https://api.ipapi.is/?q=${encodeURIComponent(v)}`);
    const flags = ['is_vpn', 'is_tor', 'is_proxy', 'is_abuser', 'is_crawler', 'is_datacenter'].filter((k) => d[k]);
    return {
      title: flags.length ? flags.map((f) => f.slice(3)).join(' · ') : 'sem sinalizações', severity: d.is_abuser || d.is_tor ? 'medium' : 'info',
      rows: [['Empresa', d.company?.name ?? '—'], ['Tipo', d.company?.type ?? '—'], ['ASN', d.asn?.asn ? `AS${d.asn.asn} · ${d.asn.org ?? ''}` : '—'],
        ['VPN / Tor / Proxy', `${yes(d.is_vpn)} / ${yes(d.is_tor)} / ${yes(d.is_proxy)}`], ['Datacenter', yes(d.is_datacenter)], ['País', d.location?.country ?? '—']],
      signals: d.is_abuser || d.is_tor ? { listings: 1 } : undefined,
    };
  },
};
const freeip: Src = {
  id: 'freeipapi', name: 'FreeIPAPI', kind: 'geo', types: ['ip'],
  async run({ v }) {
    const d = await getJ(`https://freeipapi.com/api/json/${encodeURIComponent(v)}`);
    return { title: `${d.cityName ?? ''}, ${d.countryName ?? ''}`.replace(/^, /, ''), rows: [['País', d.countryName ?? '—'], ['Região / cidade', `${d.regionName ?? '—'} / ${d.cityName ?? '—'}`], ['Fuso', d.timeZone ?? '—'], ['Proxy', yes(d.isProxy)]] };
  },
};


/* more sources (v1.0.33) */
const ipGuide: Src = {
  id: 'ipguide', name: 'ip.guide', kind: 'net', types: ['ip'],
  async run({ v }) {
    const d = await getJ(`https://ip.guide/${encodeURIComponent(v)}`);
    const n = d.network ?? {}, l = d.location ?? {};
    return { title: `${n.autonomous_system?.organization ?? '—'} · ${l.country ?? ''}`, rows: [['Bloco', n.cidr ?? '—'], ['ASN', n.autonomous_system?.asn ? `AS${n.autonomous_system.asn}` : '—'], ['Organização', n.autonomous_system?.organization ?? '—'], ['País', `${l.city ?? '—'}, ${l.country ?? '—'}`], ['Fuso', l.timezone ?? '—']] };
  },
};
const ripeBlock: Src = {
  id: 'ripe-block', name: 'RIPEstat · blocklists', kind: 'threat', types: ['ip', 'netblock'],
  async run({ v }) {
    const d = (await getJ(`https://stat.ripe.net/data/blocklist/data.json?resource=${encodeURIComponent(v)}`)).data;
    const src = ((d.sources ?? {}) as Record<string, J>), hits = Object.entries(src).filter(([, x]) => x?.prefix_lists?.length || x?.listed);
    return { title: hits.length ? `${hits.length} lista(s)` : 'Em nenhuma lista', severity: hits.length ? 'medium' : 'info', rows: hits.length ? hits.map(([k]) => [k, 'listado'] as Row) : [['Listas', 'nenhuma']], signals: hits.length ? { listings: hits.length } : undefined };
  },
};
const sectxt: Src = {
  id: 'sectxt', name: 'security.txt · sitemap · humans', kind: 'web', types: ['domain'],
  async run(c) {
    const rows: Row[] = [];
    for (const [label, path] of [['security.txt', '/.well-known/security.txt'], ['robots.txt', '/robots.txt'], ['sitemap.xml', '/sitemap.xml'], ['humans.txt', '/humans.txt'], ['ads.txt', '/ads.txt']] as const) {
      try {
        const r = await http(`https://${c.v}${path}`, { timeout: 8000 });
        const t = typeof r.data === 'string' ? r.data : '';
        rows.push([label, r.status === 200 && !/<html/i.test(t.slice(0, 200)) ? `${t.split('\n').length} linha(s)` : `HTTP ${r.status}`]);
        if (r.status === 200 && label === 'security.txt') for (const l of t.split('\n').filter((x) => /^(contact|expires|policy):/i.test(x)).slice(0, 4)) rows.push(['  ' + l.split(':')[0], l.slice(l.indexOf(':') + 1).trim()]);
      } catch { rows.push([label, 'sem resposta']); }
    }
    return { title: `${rows.filter((r) => /linha/.test(r[1])).length} arquivo(s) público(s)`, rows };
  },
};
const cfDns: Src = {
  id: 'dns-cf', name: 'DNS (Cloudflare · conferência)', kind: 'dns', types: ['domain'],
  async run(c) {
    const rows: Row[] = [];
    for (const t of ['A', 'MX', 'TXT', 'CAA', 'NS']) {
      try {
        const d = await getJ(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(c.v)}&type=${t}`, { headers: { Accept: 'application/dns-json' } });
        const a = ((d.Answer ?? []) as J[]).map((x) => String(x.data)).slice(0, 6);
        rows.push([t, a.join('\n') || '—']);
      } catch { rows.push([t, 'erro']); }
    }
    return { title: 'Respostas do 1.1.1.1', rows };
  },
};
const pagelinks: Src = {
  id: 'ht-links', name: 'HackerTarget · links da página', kind: 'web', types: ['domain', 'url'],
  async run(c) {
    const t = htText(await getT(`https://api.hackertarget.com/pagelinks/?q=${encodeURIComponent(c.type === 'url' ? c.v : 'https://' + c.v)}`));
    const hosts = new Set<string>();
    for (const l of t) { try { hosts.add(new URL(l).hostname); } catch { /* skip */ } }
    const es = [...hosts].filter((h) => h !== hostOf(c)).slice(0, 25).map((h) => ent('domain', h));
    return { title: `${t.length} link(s) · ${hosts.size} domínio(s)`, rows: t.slice(0, 40).map((l) => ['Link', l] as Row), entities: es, links: es.map((e) => [c.root.id, e.id] as [string, string]) };
  },
};

export const SOURCES: Src[] = [
  ipwho, ipinfo, ip2loc, internetdb, greynoise, ripeRouting, ripeAbuse, rdapIp, cymru, ptr, otx, maltiverse, dnsblIp, blocklists, robtexIp, htRevIp, urlscan,
  ripeGeo, dnsRecords, mailSec, rdapDomain, crtsh, certspotter, htHosts, robtexDom, wayback, domRep, tranco, web, hostDns,
  spfSrc, dmarcSrc, transportSrc, dkim, mx, disposable,
  asOverview, asNeighbours, asPrefixes, asRank, peeringdb, cymruAs,
  circl, cymruMhr, filescan, cveCircl, epss,
  rapiddns, waySubs, ipapiis, freeip, ipGuide, ripeBlock, sectxt, cfDns, pagelinks,
];
export function sourcesFor(type: EntityType, value: string) {
  return SOURCES.filter((s) => s.types.includes(type) && (!s.when || s.when(value)));
}
/** what a node can be investigated as (ns/mx are hostnames, ports resolve to their IP) */
export function pivotOf(e: Entity): { type: EntityType; value: string } | null {
  switch (e.type) {
    case 'ip': case 'domain': case 'asn': case 'url': case 'hash': case 'netblock': case 'email-domain': case 'cve': return { type: e.type, value: e.value };
    case 'ns': case 'mx': return isDomain(e.value) ? { type: 'domain', value: e.value } : null;
    case 'port': { const ip = e.value.slice(0, e.value.lastIndexOf(':')); return isIPv4(ip) || isIPv6(ip) ? { type: 'ip', value: ip } : null; }
    default: return null;
  }
}

/* ───────── runner ───────── */
let seq = 0;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const retryable = (e: unknown) => !(e instanceof HttpErr) || e.status === 429 || e.status >= 500 || e.status === 0;

async function runSource(s: Src, ctx: Ctx, signal?: AbortSignal): Promise<Finding> {
  const t0 = Date.now();
  const base = { id: `${s.id}-${++seq}`, source: s.name, kind: s.kind };
  const limit = s.timeout ?? 12000;
  const attempt = () => Promise.race([
    s.run(ctx),
    new Promise<never>((_, rej) => setTimeout(() => rej(new Error('Tempo esgotado')), limit)),
    new Promise<never>((_, rej) => signal?.addEventListener('abort', () => rej(new Error('Cancelado')), { once: true })),
  ]);
  let err: unknown;
  for (let i = 0; i < (s.retry === false ? 1 : 2); i++) {
    if (signal?.aborted) break;
    try {
      const o = await attempt();
      const entities = o.entities ?? [];
      const links = o.links ?? entities.map((e) => [ctx.root.id, e.id] as [string, string]);
      return { ...base, title: o.title, rows: o.rows, severity: o.severity ?? 'info', entities, links, url: o.url, signals: o.signals, ms: Date.now() - t0 };
    } catch (e) {
      err = e;
      if (!retryable(e) || (e as Error).message === 'Cancelado') break;
      if (i === 0) await sleep(600);
    }
  }
  const msg = (err as Error)?.message || 'Falhou';
  const cors = /Failed to fetch|NetworkError|Load failed/i.test(msg);
  return { ...base, title: 'Fonte indisponível', rows: [['Erro', cors ? 'Bloqueado pelo navegador (CORS) — no aparelho funciona' : msg]], severity: 'info', entities: [], links: [], error: true, ms: Date.now() - t0 };
}

export function rootEntity(type: EntityType, value: string): Entity {
  return ent(type, value, undefined, { root: true });
}

/**
 * Run every source for the input's type in parallel, streaming findings as they arrive.
 * Never throws: failures come back as findings with `error: true`.
 */
export async function investigate(
  input: string, onFinding: (f: Finding) => void, signal?: AbortSignal,
  opts: { root?: Entity; onStart?: (total: number, root: Entity) => void; type?: EntityType; value?: string } = {},
): Promise<Summary> {
  const t0 = Date.now();
  const n = opts.type && opts.value ? { type: opts.type, value: opts.value } : normalize(input);
  if (!n) return { input, type: null, value: input, root: null, sources: 0, ok: 0, failed: 0, entities: 0, risk: 0, reasons: [], ms: 0 };
  const root = opts.root ?? rootEntity(n.type, n.value);
  const memo = new Map<string, Promise<unknown>>();
  const ctx: Ctx = {
    v: n.value, type: n.type, root,
    memo: <T>(k: string, f: () => Promise<T>) => {
      let p = memo.get(k) as Promise<T> | undefined;
      if (!p) { p = f(); memo.set(k, p); p.catch(() => memo.delete(k)); }
      return p;
    },
  };
  const srcs = sourcesFor(n.type, n.value);
  opts.onStart?.(srcs.length, root);
  const found: Finding[] = [];
  await Promise.all(srcs.map(async (s) => {
    const f = await runSource(s, ctx, signal);
    if (signal?.aborted) return;
    found.push(f);
    try { onFinding(f); } catch { /* the UI must not break the run */ }
  }));
  const { score, reasons } = riskScore(found.map((f) => f.signals ?? {}));
  const ids = new Set(found.flatMap((f) => f.entities.map((e) => e.id)));
  return { input, type: n.type, value: n.value, root, sources: srcs.length, ok: found.filter((f) => !f.error).length, failed: found.filter((f) => f.error).length, entities: ids.size, risk: score, reasons, ms: Date.now() - t0 };
}

/** pivot on a graph node: investigates it, keeping the node's own id as the root of new edges */
export async function expand(entity: Entity, onFinding: (f: Finding) => void, signal?: AbortSignal, opts: { onStart?: (total: number) => void } = {}): Promise<Summary | null> {
  const p = pivotOf(entity);
  if (!p) return null;
  const root = p.type === entity.type ? entity : ent(p.type, p.value);
  return investigate(p.value, (f) => {
    if (root !== entity) { f.entities = [root, ...f.entities]; f.links = [[entity.id, root.id], ...f.links]; }
    onFinding({ ...f, pivot: entity.label ?? entity.value });
  }, signal, { root, type: p.type, value: p.value, onStart: opts.onStart });
}

/* ───────── report ───────── */
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
export const TYPE_COLOR: Record<EntityType, string> = {
  ip: '#0a84ff', domain: '#30d158', asn: '#bf5af2', url: '#64d2ff', hash: '#ff9f0a', 'email-domain': '#5e5ce6', cert: '#ffd60a', port: '#ff6b6b',
  netblock: '#a78bfa', org: '#c7c7cc', ns: '#66d4cf', mx: '#7d7aff', tech: '#ff9ff3', cve: '#ff453a', location: '#ffb340',
};
export interface Investigation { input: string; type: EntityType | null; at: number; summary: Summary | null; findings: Finding[]; graph: Graph }

export function reportHtml(inv: Investigation, pos?: Map<string, { x: number; y: number }>) {
  const s = inv.summary;
  const sevC = { info: '#8e8e93', low: '#ffd60a', medium: '#ff9f0a', high: '#ff453a' } as const;
  let svg = '';
  if (pos && pos.size) {
    const pts = inv.graph.nodes.map((n) => pos.get(n.id)).filter(Boolean) as { x: number; y: number }[];
    const minX = Math.min(...pts.map((p) => p.x)) - 60, minY = Math.min(...pts.map((p) => p.y)) - 40, maxX = Math.max(...pts.map((p) => p.x)) + 60, maxY = Math.max(...pts.map((p) => p.y)) + 40;
    const lines = inv.graph.edges.map(([a, b]) => { const p = pos.get(a), q = pos.get(b); return p && q ? `<line x1="${p.x.toFixed(1)}" y1="${p.y.toFixed(1)}" x2="${q.x.toFixed(1)}" y2="${q.y.toFixed(1)}"/>` : ''; }).join('');
    const nodes = inv.graph.nodes.map((n) => { const p = pos.get(n.id); if (!p) return ''; const lab = (n.label ?? n.value).slice(0, 26); return `<g transform="translate(${p.x.toFixed(1)},${p.y.toFixed(1)})"><circle r="${n.data?.root ? 14 : 9}" fill="${TYPE_COLOR[n.type]}"/><text y="${n.data?.root ? 28 : 21}">${esc(lab)}</text></g>`; }).join('');
    svg = `<svg viewBox="${minX} ${minY} ${maxX - minX} ${maxY - minY}" class="g"><g class="e">${lines}</g>${nodes}</svg>`;
  }
  const cards = inv.findings.map((f) => `<section class="c"><h3><i style="background:${sevC[f.severity ?? 'info']}"></i>${esc(f.source)}${f.pivot ? ` <small>↳ ${esc(f.pivot)}</small>` : ''}<span>${esc(f.title)}</span></h3><table>${f.rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>${f.url ? `<a href="${esc(f.url)}">${esc(f.url)}</a>` : ''}</section>`).join('');
  const ents = [...new Set(inv.graph.nodes.map((n) => n.type))].map((t) => `<h4>${esc(TYPE_LABEL[t])}</h4><p>${inv.graph.nodes.filter((n) => n.type === t).map((n) => `<code>${esc(n.value)}</code>`).join(' ')}</p>`).join('');
  const risk = s?.risk ?? 0, rc = risk >= 70 ? '#ff453a' : risk >= 45 ? '#ff9f0a' : risk >= 20 ? '#ffd60a' : '#30d158';
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>OSINT · ${esc(inv.input)}</title><style>
body{margin:0;background:#000;color:#f2f2f7;font:15px/1.45 system-ui,-apple-system,sans-serif;padding:24px;max-width:980px;margin:auto}h1{font-size:30px;margin:0 0 4px;letter-spacing:-.02em;word-break:break-all}.m{color:#8e8e93}
.r{display:flex;gap:16px;align-items:center;margin:18px 0;padding:16px;border-radius:18px;background:#111}.r b{font-size:44px;color:${rc}}.r ul{margin:0;padding-left:18px;color:#c7c7cc}
.c{background:#0f0f10;border-radius:16px;padding:12px 14px;margin:10px 0;box-shadow:inset 0 0 0 .5px #2c2c2e}.c h3{margin:0 0 8px;font-size:15px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}.c h3 span{color:#8e8e93;font-weight:500}.c h3 i{width:9px;height:9px;border-radius:50%}
table{width:100%;border-collapse:collapse;font-size:13.5px}th{text-align:left;color:#8e8e93;font-weight:500;width:34%;vertical-align:top;padding:5px 8px 5px 0}td{padding:5px 0;word-break:break-word;white-space:pre-wrap}tr+tr{border-top:.5px solid #1c1c1e}
a{color:#0a84ff;font-size:12.5px;word-break:break-all}code{background:#1c1c1e;border-radius:6px;padding:1px 6px;margin:2px;display:inline-block;font-size:12.5px}.g{width:100%;height:auto;background:#050505;border-radius:18px;margin:12px 0}.g .e line{stroke:#3a3a3c;stroke-width:1}.g text{fill:#d1d1d6;font-size:10px;text-anchor:middle}
</style></head><body><h1>${esc(inv.input)}</h1><div class="m">${esc(inv.type ? TYPE_LABEL[inv.type] : '')} · ${new Date(inv.at).toLocaleString('pt-BR')} · ${s ? `${s.ok}/${s.sources} fontes · ${s.entities} entidades · ${(s.ms / 1000).toFixed(1)} s` : ''}</div>
<div class="r"><b>${risk}</b><div><strong>Risco ${esc(riskLabel(risk))}</strong><ul>${(s?.reasons ?? []).map((x) => `<li>${esc(x)}</li>`).join('') || '<li>Nenhum sinal relevante</li>'}</ul></div></div>
${svg}<h2>Fontes</h2>${cards}<h2>Entidades (${inv.graph.nodes.length})</h2>${ents}<p class="m">Gerado pelo Misanthropy · apenas fontes públicas de infraestrutura.</p></body></html>`;
}
