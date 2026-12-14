import { http, httpBin } from './native';
import * as vfs from './vfs';
import { EXTERNAL_TOOLS } from './voidExternal';

/**
 * The Void's toolkit. Every tool is a form → a result rendered on screen (rows, text, or a saved file).
 * Network tools use free public endpoints that need no key; everything else runs on the phone.
 * Search matches name, category and keywords, so "ip" finds every IP tool.
 */
export type Result =
  | { kind: 'rows'; rows: [string, string][]; raw?: string }
  | { kind: 'text'; text: string; lang?: 'json' | 'html' | 'text' }
  | { kind: 'file'; path: string; size: number; note?: string };
export interface Field { key: string; label: string; placeholder?: string; area?: boolean; options?: string[] }
export interface Tool { id: string; name: string; cat: Cat; desc: string; kw: string; upstream?: { name:string; version:string; repo:string; blob:string }; fields: Field[]; run: (v: Record<string, string>) => Promise<Result> }
export type Cat = 'Rede' | 'Web' | 'Segurança' | 'Dados' | 'Texto' | 'Utilidades' | 'Matemática' | 'Datas';
export const CATS: Cat[] = ['Texto', 'Dados', 'Matemática', 'Datas', 'Utilidades', 'Rede', 'Web', 'Segurança'];

const j = (d: unknown) => (typeof d === 'string' ? JSON.parse(d) : d) as any; // eslint-disable-line @typescript-eslint/no-explicit-any
const host = (v: string) => v.trim().replace(/^[a-z]+:\/\//i, '').split(/[/?#]/)[0].replace(/:\d+$/, '').toLowerCase();
const url = (v: string) => (/^https?:\/\//i.test(v.trim()) ? v.trim() : 'https://' + v.trim());
const need = (v: string | undefined, what: string) => { if (!v?.trim()) throw new Error(`Informe ${what}`); return v.trim(); };
const rows = (o: Record<string, unknown>): Result => ({ kind: 'rows', rows: Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => [k, String(v)]), raw: JSON.stringify(o, null, 2) });
async function getJson(u: string, headers?: Record<string, string>) {
  const r = await http(u, { json: true, timeout: 15000, headers: { Accept: 'application/json', ...headers } });
  if (r.status >= 400) throw new Error(`O serviço respondeu ${r.status}`);
  return j(r.data);
}
const b64e = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const b64d = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').replace(/\s/g, '') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0)));
async function digest(alg: string, s: string) { const h = await crypto.subtle.digest(alg, new TextEncoder().encode(s)); return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join(''); }
const stamp = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');

async function ipInfo(ip: string) {
  const d = await getJson('https://ipwho.is/' + encodeURIComponent(ip));
  if (d.success === false) throw new Error(d.message ?? 'IP inválido');
  return rows({ IP: d.ip, Tipo: d.type, País: `${d.country ?? ''} ${d.flag?.emoji ?? ''}`.trim(), Região: d.region, Cidade: d.city, CEP: d.postal, Coordenadas: d.latitude != null ? `${d.latitude}, ${d.longitude}` : '',
    'Fuso': d.timezone?.id, ASN: d.connection?.asn ? 'AS' + d.connection.asn : '', Organização: d.connection?.org, Provedor: d.connection?.isp, Domínio: d.connection?.domain });
}
async function dns(name: string, type: string) {
  const d = await getJson(`https://dns.google/resolve?name=${encodeURIComponent(name)}&type=${type}`);
  return (d.Answer ?? []).map((a: { data: string; TTL: number }) => [type, `${a.data}  · TTL ${a.TTL}s`] as [string, string]);
}

const LEGACY_TOOLS: Tool[] = [
  /* ───── Rede ───── */
  { id: 'myip', name: 'Meu IP', cat: 'Rede', desc: 'Seu IP público, provedor e localização aproximada', kw: 'ip publico meu externo wan', fields: [],
    run: async () => ipInfo('') },
  { id: 'ip', name: 'Consulta de IP', cat: 'Rede', desc: 'País, cidade, ASN e provedor de um IP', kw: 'ip geolocalizacao asn isp lookup', fields: [{ key: 'ip', label: 'IP', placeholder: '8.8.8.8' }],
    run: async (v) => ipInfo(need(v.ip, 'um IP')) },
  { id: 'dns', name: 'DNS completo', cat: 'Rede', desc: 'A, AAAA, MX, TXT, NS, CNAME e CAA de um domínio', kw: 'dns registros mx txt ns dominio a aaaa', fields: [{ key: 'd', label: 'Domínio', placeholder: 'exemplo.com' }],
    run: async (v) => {
      const d = host(need(v.d, 'um domínio'));
      const all = await Promise.all(['A', 'AAAA', 'CNAME', 'MX', 'NS', 'TXT', 'CAA', 'SOA'].map((t) => dns(d, t).catch(() => [])));
      const r = all.flat();
      if (!r.length) throw new Error('Nenhum registro: o domínio existe?');
      return { kind: 'rows', rows: r };
    } },
  { id: 'rdns', name: 'DNS reverso', cat: 'Rede', desc: 'Nome de host de um IP (PTR)', kw: 'ptr reverso ip hostname', fields: [{ key: 'ip', label: 'IP', placeholder: '1.1.1.1' }],
    run: async (v) => {
      const ip = need(v.ip, 'um IP');
      const name = ip.includes(':') ? '' : ip.split('.').reverse().join('.') + '.in-addr.arpa';
      if (!name) throw new Error('Por enquanto só IPv4');
      const r = await dns(name, 'PTR');
      if (!r.length) throw new Error('Sem PTR para esse IP');
      return { kind: 'rows', rows: r };
    } },
  { id: 'whois', name: 'WHOIS (RDAP)', cat: 'Rede', desc: 'Dono, registrador, datas e servidores de um domínio ou IP', kw: 'whois rdap registro dominio registrador expira', fields: [{ key: 'q', label: 'Domínio ou IP', placeholder: 'exemplo.com' }],
    run: async (v) => {
      const q = host(need(v.q, 'um domínio ou IP'));
      const d = await getJson(`https://rdap.org/${/^[\d.:a-f]+$/i.test(q) && /[.:]/.test(q) && !/[g-z]/i.test(q) ? 'ip' : 'domain'}/${q}`);
      const ev = Object.fromEntries((d.events ?? []).map((e: { eventAction: string; eventDate: string }) => [e.eventAction, e.eventDate?.slice(0, 10)]));
      const reg = (d.entities ?? []).find((e: { roles?: string[] }) => e.roles?.includes('registrar'));
      return rows({ Nome: d.ldhName ?? d.name, Handle: d.handle, Status: (d.status ?? []).join(', '), Registrador: reg?.vcardArray?.[1]?.find((x: string[]) => x[0] === 'fn')?.[3],
        Criado: ev.registration, Atualizado: ev['last changed'], Expira: ev.expiration, 'Faixa': d.startAddress ? `${d.startAddress} – ${d.endAddress}` : '', País: d.country,
        Servidores: (d.nameservers ?? []).map((n: { ldhName: string }) => n.ldhName).join(', ') });
    } },
  { id: 'subs', name: 'Subdomínios (CT)', cat: 'Rede', desc: 'Subdomínios vistos em certificados públicos (crt.sh)', kw: 'subdominio certificado ct crtsh enumerar', fields: [{ key: 'd', label: 'Domínio', placeholder: 'exemplo.com' }],
    run: async (v) => {
      const d = host(need(v.d, 'um domínio'));
      const r = await http(`https://crt.sh/?q=%25.${d}&output=json`, { json: true, timeout: 40000 });
      const names = new Set<string>();
      for (const c of j(r.data) ?? []) for (const n of String(c.name_value).split('\n')) if (n.endsWith(d) && !n.startsWith('*')) names.add(n.toLowerCase());
      if (!names.size) throw new Error('Nada encontrado nos certificados');
      return { kind: 'text', text: [...names].sort().join('\n') };
    } },
  { id: 'latency', name: 'Latência HTTP', cat: 'Rede', desc: 'Tempo de resposta em 5 tentativas (mín, média, máx)', kw: 'ping latencia tempo resposta velocidade', fields: [{ key: 'u', label: 'Site', placeholder: 'exemplo.com' }],
    run: async (v) => {
      const u = url(need(v.u, 'um site'));
      const t: number[] = [];
      for (let i = 0; i < 5; i++) { const s = performance.now(); await http(u + (u.includes('?') ? '&' : '?') + '_=' + Date.now(), { timeout: 10000 }).catch(() => null); t.push(performance.now() - s); }
      const ms = (n: number) => `${Math.round(n)} ms`;
      return rows({ Mínimo: ms(Math.min(...t)), Média: ms(t.reduce((a, b) => a + b) / t.length), Máximo: ms(Math.max(...t)), Tentativas: t.map((x) => Math.round(x)).join(' · ') });
    } },
  { id: 'mac', name: 'Fabricante por MAC', cat: 'Rede', desc: 'Quem fabricou a placa de rede', kw: 'mac oui fabricante vendor', fields: [{ key: 'm', label: 'MAC', placeholder: '00:1A:2B:3C:4D:5E' }],
    run: async (v) => {
      const r = await http('https://api.macvendors.com/' + encodeURIComponent(need(v.m, 'um MAC')), { timeout: 10000 });
      if (r.status !== 200) throw new Error('Fabricante não encontrado');
      return rows({ MAC: v.m, Fabricante: r.data });
    } },
  /* ───── Web ───── */
  { id: 'headers', name: 'Cabeçalhos HTTP', cat: 'Web', desc: 'Status e todos os cabeçalhos da resposta', kw: 'headers cabecalho http resposta servidor status', fields: [{ key: 'u', label: 'URL', placeholder: 'https://exemplo.com' }],
    run: async (v) => {
      const r = await http(url(need(v.u, 'uma URL')), { timeout: 15000 });
      return { kind: 'rows', rows: [['Status', String(r.status)], ['URL final', r.url], ...Object.entries(r.headers ?? {}).sort()] };
    } },
  { id: 'sechead', name: 'Nota de segurança', cat: 'Segurança', desc: 'Confere HSTS, CSP, X-Frame e outros cabeçalhos de proteção', kw: 'seguranca headers hsts csp nota auditoria', fields: [{ key: 'u', label: 'URL', placeholder: 'https://exemplo.com' }],
    run: async (v) => {
      const r = await http(url(need(v.u, 'uma URL')), { timeout: 15000 });
      const h = Object.fromEntries(Object.entries(r.headers ?? {}).map(([k, x]) => [k.toLowerCase(), x]));
      const checks: [string, string][] = [['strict-transport-security', 'HSTS'], ['content-security-policy', 'CSP'], ['x-frame-options', 'X-Frame-Options'], ['x-content-type-options', 'X-Content-Type-Options'], ['referrer-policy', 'Referrer-Policy'], ['permissions-policy', 'Permissions-Policy']];
      const ok = checks.filter(([k]) => h[k]).length;
      const grade = ['F', 'E', 'D', 'C', 'B', 'A', 'A+'][ok];
      return { kind: 'rows', rows: [['Nota', `${grade} (${ok}/6)`], ...checks.map(([k, n]) => [n, h[k] ? '✓ ' + h[k].slice(0, 90) : '✗ ausente'] as [string, string]), ['Servidor', h.server ?? '—']] };
    } },
  { id: 'meta', name: 'Raio-X da página', cat: 'Web', desc: 'Título, descrição, Open Graph, tecnologia e contagem de links', kw: 'seo meta og titulo descricao tecnologia cms', fields: [{ key: 'u', label: 'URL', placeholder: 'https://exemplo.com' }],
    run: async (v) => {
      const r = await http(url(need(v.u, 'uma URL')), { timeout: 20000 });
      const d = new DOMParser().parseFromString(String(r.data), 'text/html');
      const m = (s: string) => d.querySelector(s)?.getAttribute('content') ?? '';
      const html = String(r.data);
      const tech = [['WordPress', /wp-content|wp-includes/], ['Next.js', /__NEXT_DATA__|_next\//], ['Nuxt', /__NUXT__/], ['React', /data-reactroot|react-dom/], ['Vue', /data-v-|__vue/], ['Shopify', /cdn\.shopify/], ['Wix', /wix\.com|wixstatic/], ['Cloudflare', /cloudflare/], ['Google Analytics', /gtag\(|google-analytics/], ['Tailwind', /tailwind/]]
        .filter(([, re]) => (re as RegExp).test(html)).map(([n]) => n);
      return rows({ Título: d.title, Descrição: m('meta[name="description"]'), 'og:title': m('meta[property="og:title"]'), 'og:image': m('meta[property="og:image"]'), Gerador: m('meta[name="generator"]'),
        Idioma: d.documentElement.lang, Canonical: d.querySelector('link[rel="canonical"]')?.getAttribute('href'), Tecnologias: tech.join(', ') || '—',
        Links: d.querySelectorAll('a[href]').length, Imagens: d.querySelectorAll('img').length, Scripts: d.querySelectorAll('script').length, Tamanho: vfs.fmtSize(html.length) });
    } },
  { id: 'links', name: 'Extrair links', cat: 'Web', desc: 'Todos os links da página, já absolutos e sem repetição', kw: 'links extrair href urls crawler', fields: [{ key: 'u', label: 'URL', placeholder: 'https://exemplo.com' }],
    run: async (v) => {
      const u = url(need(v.u, 'uma URL'));
      const r = await http(u, { timeout: 20000 });
      const d = new DOMParser().parseFromString(String(r.data), 'text/html');
      const out = new Set<string>();
      d.querySelectorAll('a[href]').forEach((a) => { try { const x = new URL(a.getAttribute('href')!, r.url || u); if (/^https?:/.test(x.protocol)) out.add(x.href); } catch { /* bad href */ } });
      return { kind: 'text', text: [...out].join('\n') || 'Nenhum link' };
    } },
  { id: 'robots', name: 'robots.txt e sitemap', cat: 'Web', desc: 'Regras para robôs e mapa do site', kw: 'robots sitemap seo crawler', fields: [{ key: 'd', label: 'Site', placeholder: 'exemplo.com' }],
    run: async (v) => {
      const base = 'https://' + host(need(v.d, 'um site'));
      const [a, b] = await Promise.all([http(base + '/robots.txt', { timeout: 12000 }), http(base + '/sitemap.xml', { timeout: 12000 })]);
      return { kind: 'text', text: `# robots.txt (${a.status})\n${a.status === 200 ? a.data : '—'}\n\n# sitemap.xml (${b.status})\n${b.status === 200 ? String(b.data).slice(0, 20000) : '—'}` };
    } },
  { id: 'source', name: 'Código-fonte', cat: 'Web', desc: 'O HTML cru da página, salvo em arquivo', kw: 'fonte html source codigo view', fields: [{ key: 'u', label: 'URL', placeholder: 'https://exemplo.com' }],
    run: async (v) => {
      const u = url(need(v.u, 'uma URL'));
      const r = await http(u, { timeout: 20000 });
      const name = await vfs.freeName('downloads', `${host(u)}-${stamp()}.html`);
      await vfs.writeText('downloads/' + name, String(r.data));
      return { kind: 'file', path: 'downloads/' + name, size: String(r.data).length, note: `Status ${r.status}` };
    } },
  { id: 'clone', name: 'Clonador de HTML', cat: 'Web', desc: 'Copia a página num único .html offline: CSS e imagens embutidos', kw: 'clonar clone copiar site pagina offline html espelhar', fields: [{ key: 'u', label: 'URL', placeholder: 'https://exemplo.com' }],
    run: async (v) => {
      const u = url(need(v.u, 'uma URL'));
      const r = await http(u, { timeout: 25000 });
      if (r.status >= 400) throw new Error('A página respondeu ' + r.status);
      const base = r.url || u;
      const d = new DOMParser().parseFromString(String(r.data), 'text/html');
      const abs = (x: string) => { try { return new URL(x, base).href; } catch { return x; } };
      let css = 0, img = 0, fail = 0;
      // stylesheets become inline <style>, with their url(...) made absolute
      for (const l of [...d.querySelectorAll('link[rel~="stylesheet"][href]')].slice(0, 25)) {
        const href = abs(l.getAttribute('href')!);
        const s = await http(href, { timeout: 15000 }).catch(() => null);
        if (!s || s.status >= 400) { fail++; continue; }
        const st = d.createElement('style');
        st.textContent = String(s.data).replace(/url\((['"]?)(?!data:)([^'")]+)\1\)/g, (_, q, p) => `url(${q}${new URL(p, href).href}${q})`);
        l.replaceWith(st); css++;
      }
      // images become data: URIs so the copy works with no network
      for (const im of [...d.querySelectorAll('img[src]')].slice(0, 60)) {
        const src = abs(im.getAttribute('src')!);
        if (src.startsWith('data:')) continue;
        const b = await httpBin(src, 15000).catch(() => null);
        if (!b || b.status >= 400 || !b.b64 || b.b64.length > 3e6) { im.setAttribute('src', src); fail++; continue; }
        im.setAttribute('src', `data:${b.type || 'image/png'};base64,${b.b64}`); im.removeAttribute('srcset'); im.removeAttribute('loading'); img++;
      }
      d.querySelectorAll('[src]:not(img), [href]:not(link[rel~="stylesheet"])').forEach((e) => { for (const a of ['src', 'href']) { const x = e.getAttribute(a); if (x && !x.startsWith('#') && !x.startsWith('data:') && !x.startsWith('javascript:')) e.setAttribute(a, abs(x)); } });
      const html = '<!DOCTYPE html>\n' + d.documentElement.outerHTML;
      const name = await vfs.freeName('clones', `${host(u)}-${stamp()}.html`);
      await vfs.writeText('clones/' + name, html);
      return { kind: 'file', path: 'clones/' + name, size: html.length, note: `${css} CSS e ${img} imagens embutidos${fail ? ` · ${fail} recursos não vieram` : ''}` };
    } },
  { id: 'download', name: 'Baixar arquivo', cat: 'Web', desc: 'Baixa qualquer URL para a pasta downloads', kw: 'download baixar arquivo wget curl', fields: [{ key: 'u', label: 'URL do arquivo', placeholder: 'https://…/arquivo.pdf' }],
    run: async (v) => {
      const u = url(need(v.u, 'uma URL'));
      const b = await httpBin(u, 120000);
      if (b.status >= 400) throw new Error('Respondeu ' + b.status);
      const name = await vfs.freeName('downloads', decodeURIComponent(new URL(u).pathname.split('/').pop() || 'arquivo') || 'arquivo');
      await vfs.writeBase64('downloads/' + name, b.b64);
      return { kind: 'file', path: 'downloads/' + name, size: Math.round(b.b64.length * 0.75), note: b.type };
    } },
  { id: 'unshort', name: 'Expandir link curto', cat: 'Web', desc: 'Para onde um link encurtado leva de verdade', kw: 'encurtador bitly redirect expandir link', fields: [{ key: 'u', label: 'Link', placeholder: 'https://bit.ly/…' }],
    run: async (v) => { const r = await http(url(need(v.u, 'um link')), { timeout: 15000 }); return rows({ Destino: r.url, Status: r.status }); } },
  /* ───── Segurança ───── */
  { id: 'ssl', name: 'Certificados SSL', cat: 'Segurança', desc: 'Últimos certificados emitidos para o domínio', kw: 'ssl tls certificado https validade emissor', fields: [{ key: 'd', label: 'Domínio', placeholder: 'exemplo.com' }],
    run: async (v) => {
      const d = host(need(v.d, 'um domínio'));
      const r = await http(`https://crt.sh/?q=${d}&output=json&exclude=expired`, { json: true, timeout: 40000 });
      const l = (j(r.data) ?? []).sort((a: { not_before: string }, b: { not_before: string }) => b.not_before.localeCompare(a.not_before)).slice(0, 8);
      if (!l.length) throw new Error('Nenhum certificado válido encontrado');
      return { kind: 'rows', rows: l.map((c: { issuer_name: string; not_before: string; not_after: string; common_name: string }) => [c.common_name, `${c.not_before.slice(0, 10)} → ${c.not_after.slice(0, 10)} · ${(/O=([^,]+)/.exec(c.issuer_name)?.[1] ?? c.issuer_name).replace(/"/g, '')}`]) };
    } },
  { id: 'pwned', name: 'Senha vazada?', cat: 'Segurança', desc: 'Confere em vazamentos públicos sem enviar a senha (k-anonimato)', kw: 'senha vazada pwned breach hibp', fields: [{ key: 'p', label: 'Senha', placeholder: '••••••' }],
    run: async (v) => {
      const h = (await digest('SHA-1', need(v.p, 'uma senha'))).toUpperCase();
      const r = await http('https://api.pwnedpasswords.com/range/' + h.slice(0, 5), { timeout: 12000 });
      const hit = String(r.data).split('\n').find((l) => l.startsWith(h.slice(5)));
      return rows({ Resultado: hit ? `Vazada ${Number(hit.split(':')[1]).toLocaleString('pt-BR')} vezes. Troque.` : 'Não aparece em vazamentos conhecidos', 'Enviado': 'só os 5 primeiros caracteres do hash' });
    } },
  { id: 'hash', name: 'Hash', cat: 'Segurança', desc: 'SHA-1, SHA-256, SHA-384 e SHA-512 de um texto', kw: 'hash sha256 sha1 sha512 digest checksum', fields: [{ key: 't', label: 'Texto', area: true }],
    run: async (v) => ({ kind: 'rows', rows: await Promise.all(['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'].map(async (a) => [a, await digest(a, v.t ?? '')] as [string, string])) }) },
  { id: 'jwt', name: 'Decodificar JWT', cat: 'Segurança', desc: 'Cabeçalho, conteúdo e validade de um token', kw: 'jwt token decode bearer', fields: [{ key: 't', label: 'Token', area: true }],
    run: async (v) => {
      const [h, p] = need(v.t, 'um token').split('.');
      const payload = JSON.parse(b64d(p));
      const when = (s?: number) => (s ? new Date(s * 1000).toLocaleString('pt-BR') : '');
      return { kind: 'text', lang: 'json', text: `// cabeçalho\n${JSON.stringify(JSON.parse(b64d(h)), null, 2)}\n\n// conteúdo\n${JSON.stringify(payload, null, 2)}${payload.exp ? `\n\n// expira ${when(payload.exp)}${payload.exp * 1000 < Date.now() ? ' (já expirou)' : ''}` : ''}` };
    } },
  { id: 'pass', name: 'Gerador de senha', cat: 'Segurança', desc: 'Senhas fortes com o gerador criptográfico do aparelho', kw: 'senha gerar password forte aleatoria', fields: [{ key: 'n', label: 'Tamanho', placeholder: '24' }],
    run: async (v) => {
      const n = Math.max(8, Math.min(128, Number(v.n) || 24));
      const cs = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*-_=+?';
      const one = () => [...crypto.getRandomValues(new Uint32Array(n))].map((x) => cs[x % cs.length]).join('');
      return { kind: 'text', text: Array.from({ length: 6 }, one).join('\n') };
    } },
  /* ───── Dados ───── */
  { id: 'json', name: 'Formatar JSON', cat: 'Dados', desc: 'Valida, indenta ou minifica', kw: 'json formatar validar pretty minify', fields: [{ key: 't', label: 'JSON', area: true }, { key: 'm', label: 'Modo', options: ['Indentar', 'Minificar'] }],
    run: async (v) => { const o = JSON.parse(need(v.t, 'um JSON')); return { kind: 'text', lang: 'json', text: v.m === 'Minificar' ? JSON.stringify(o) : JSON.stringify(o, null, 2) }; } },
  { id: 'b64', name: 'Base64', cat: 'Dados', desc: 'Codifica ou decodifica', kw: 'base64 codificar decodificar encode decode', fields: [{ key: 't', label: 'Texto', area: true }, { key: 'm', label: 'Modo', options: ['Codificar', 'Decodificar'] }],
    run: async (v) => ({ kind: 'text', text: v.m === 'Decodificar' ? b64d(v.t ?? '') : b64e(v.t ?? '') }) },
  { id: 'urlenc', name: 'URL encode', cat: 'Dados', desc: 'Codifica ou decodifica para URL', kw: 'url encode decode percent', fields: [{ key: 't', label: 'Texto', area: true }, { key: 'm', label: 'Modo', options: ['Codificar', 'Decodificar'] }],
    run: async (v) => ({ kind: 'text', text: v.m === 'Decodificar' ? decodeURIComponent(v.t ?? '') : encodeURIComponent(v.t ?? '') }) },
  { id: 'time', name: 'Timestamp', cat: 'Dados', desc: 'Unix ⇄ data legível', kw: 'timestamp unix epoch data hora converter', fields: [{ key: 't', label: 'Unix ou data', placeholder: String(Math.floor(Date.now() / 1000)) }],
    run: async (v) => {
      const x = (v.t ?? '').trim();
      const d = !x ? new Date() : /^\d+$/.test(x) ? new Date(Number(x) * (x.length > 11 ? 1 : 1000)) : new Date(x);
      if (isNaN(+d)) throw new Error('Data inválida');
      return rows({ Unix: Math.floor(+d / 1000), 'Unix ms': +d, ISO: d.toISOString(), Local: d.toLocaleString('pt-BR'), UTC: d.toUTCString() });
    } },
  { id: 'uuid', name: 'UUID', cat: 'Dados', desc: '10 UUIDs v4', kw: 'uuid guid id aleatorio', fields: [], run: async () => ({ kind: 'text', text: Array.from({ length: 10 }, () => crypto.randomUUID()).join('\n') }) },
  { id: 'color', name: 'Conversor de cor', cat: 'Dados', desc: 'HEX ⇄ RGB ⇄ HSL', kw: 'cor hex rgb hsl converter', fields: [{ key: 'c', label: 'Cor', placeholder: '#0a84ff' }],
    run: async (v) => {
      const h = need(v.c, 'uma cor').replace('#', '');
      const full = h.length === 3 ? [...h].map((x) => x + x).join('') : h;
      if (!/^[0-9a-f]{6}$/i.test(full)) throw new Error('Use HEX, ex.: #0a84ff');
      const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
      const [R, G, B] = [r, g, b].map((x) => x / 255); const mx = Math.max(R, G, B), mn = Math.min(R, G, B), l = (mx + mn) / 2, dd = mx - mn;
      const s = dd ? dd / (1 - Math.abs(2 * l - 1)) : 0; const hh = dd ? (mx === R ? ((G - B) / dd) % 6 : mx === G ? (B - R) / dd + 2 : (R - G) / dd + 4) * 60 : 0;
      return rows({ HEX: '#' + full.toLowerCase(), RGB: `rgb(${r}, ${g}, ${b})`, HSL: `hsl(${Math.round((hh + 360) % 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)` });
    } },
  /* ───── Texto ───── */
  { id: 'count', name: 'Contador de texto', cat: 'Texto', desc: 'Caracteres, palavras, linhas e tempo de leitura', kw: 'contar caracteres palavras linhas texto', fields: [{ key: 't', label: 'Texto', area: true }],
    run: async (v) => { const t = v.t ?? ''; const w = t.trim() ? t.trim().split(/\s+/).length : 0; return rows({ Caracteres: [...t].length, 'Sem espaços': t.replace(/\s/g, '').length, Palavras: w, Linhas: t ? t.split('\n').length : 0, Leitura: `${Math.max(1, Math.round(w / 220))} min` }); } },
  { id: 'regex', name: 'Testar regex', cat: 'Texto', desc: 'Mostra cada correspondência e seus grupos', kw: 'regex expressao regular testar match', fields: [{ key: 'r', label: 'Expressão', placeholder: '(\\d+)' }, { key: 't', label: 'Texto', area: true }],
    run: async (v) => {
      const re = new RegExp(need(v.r, 'uma expressão'), 'g');
      const m = [...(v.t ?? '').matchAll(re)].slice(0, 200);
      return { kind: 'rows', rows: m.length ? m.map((x, i) => [`#${i + 1} @${x.index}`, x[0] + (x.length > 1 ? `  · grupos: ${x.slice(1).join(' | ')}` : '')]) : [['Resultado', 'Nenhuma correspondência']] };
    } },
  { id: 'case', name: 'Transformar texto', cat: 'Texto', desc: 'MAIÚSCULAS, minúsculas, slug, inverter', kw: 'maiuscula minuscula slug inverter texto case', fields: [{ key: 't', label: 'Texto', area: true }],
    run: async (v) => { const t = v.t ?? ''; return rows({ Maiúsculas: t.toUpperCase(), Minúsculas: t.toLowerCase(), Título: t.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()), Slug: t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), Invertido: [...t].reverse().join('') }); } },
  /* ───── Utilidades ───── */
  { id: 'cep', name: 'CEP', cat: 'Utilidades', desc: 'Endereço de um CEP brasileiro', kw: 'cep endereco rua correios brasil', fields: [{ key: 'c', label: 'CEP', placeholder: '01001-000' }],
    run: async (v) => { const d = await getJson(`https://viacep.com.br/ws/${need(v.c, 'um CEP').replace(/\D/g, '')}/json/`); if (d.erro) throw new Error('CEP não encontrado'); return rows({ CEP: d.cep, Rua: d.logradouro, Bairro: d.bairro, Cidade: d.localidade, UF: d.uf, DDD: d.ddd, IBGE: d.ibge }); } },
  { id: 'cnpj', name: 'CNPJ', cat: 'Utilidades', desc: 'Dados públicos de uma empresa brasileira', kw: 'cnpj empresa receita razao social', fields: [{ key: 'c', label: 'CNPJ', placeholder: '00.000.000/0001-91' }],
    run: async (v) => { const d = await getJson('https://brasilapi.com.br/api/cnpj/v1/' + need(v.c, 'um CNPJ').replace(/\D/g, '')); return rows({ 'Razão social': d.razao_social, Fantasia: d.nome_fantasia, Situação: d.descricao_situacao_cadastral, Abertura: d.data_inicio_atividade, Atividade: d.cnae_fiscal_descricao, Cidade: `${d.municipio}/${d.uf}`, Capital: d.capital_social ? `R$ ${Number(d.capital_social).toLocaleString('pt-BR')}` : '' }); } },
  { id: 'fx', name: 'Câmbio', cat: 'Utilidades', desc: 'Cotação atual entre moedas', kw: 'cambio moeda dolar euro cotacao converter', fields: [{ key: 'a', label: 'Valor', placeholder: '1' }, { key: 'f', label: 'De', placeholder: 'USD' }, { key: 't', label: 'Para', placeholder: 'BRL' }],
    run: async (v) => { const f = (v.f || 'USD').toUpperCase(), t = (v.t || 'BRL').toUpperCase(); const d = await getJson(`https://api.frankfurter.dev/v1/latest?base=${f}&symbols=${t}`); const r = d.rates?.[t]; if (!r) throw new Error('Moeda não suportada'); const a = Number(v.a || 1); return rows({ Resultado: `${a} ${f} = ${(a * r).toLocaleString('pt-BR', { maximumFractionDigits: 4 })} ${t}`, Taxa: r, Data: d.date }); } },
  { id: 'gh', name: 'Repositórios GitHub', cat: 'Utilidades', desc: 'Busca repositórios públicos por assunto', kw: 'github repositorio codigo buscar projeto open source', fields: [{ key: 'q', label: 'Assunto', placeholder: 'osint toolkit' }],
    run: async (v) => {
      const d = await getJson(`https://api.github.com/search/repositories?q=${encodeURIComponent(need(v.q, 'um assunto'))}&sort=stars&per_page=20`, { Accept: 'application/vnd.github+json' });
      return { kind: 'rows', rows: (d.items ?? []).map((r: { full_name: string; stargazers_count: number; description: string; language: string }) => [r.full_name, `★ ${r.stargazers_count.toLocaleString('pt-BR')} · ${r.language ?? '—'} · ${(r.description ?? '').slice(0, 110)}`]) };
    } },
];

const retired = new Set(['clone','source','subs','ssl']);
export const TOOLS: Tool[] = [...LEGACY_TOOLS.filter(t=>!retired.has(t.id)),...EXTERNAL_TOOLS];

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** best matches first: name start, name, keyword, category, description */
export function findTools(q: string): Tool[] {
  const t = fold(q.trim());
  if (!t) return TOOLS;
  return TOOLS.map((x) => {
    const n = fold(x.name);
    const s = n.startsWith(t) ? 5 : n.includes(t) ? 4 : fold(x.kw).split(' ').some((k) => k.startsWith(t)) ? 3 : fold(x.cat).includes(t) ? 2 : fold(x.desc).includes(t) ? 1 : 0;
    return [x, s] as const;
  }).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]).map(([x]) => x);
}
export const toolById = (id: string) => TOOLS.find((t) => t.id === id);

/** results are kept as files too, so nothing found is lost */
export async function saveResult(tool: Tool, r: Result) {
  if (r.kind === 'file') return r.path;
  const body = r.kind === 'rows' ? r.rows.map(([k, v]) => `${k}: ${v}`).join('\n') : r.text;
  const name = await vfs.freeName('respostas', `${tool.id}-${stamp()}.txt`);
  await vfs.writeText('respostas/' + name, body);
  return 'respostas/' + name;
}
