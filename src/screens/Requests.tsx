import { motion } from 'motion/react';
import { Clipboard } from '@phosphor-icons/react/Clipboard';
import { Copy } from '@phosphor-icons/react/Copy';
import { SpinnerGap } from '@phosphor-icons/react/SpinnerGap';
import { FloppyDisk } from '@phosphor-icons/react/FloppyDisk';
import { PaperPlaneTilt } from '@phosphor-icons/react/PaperPlaneTilt';
import { Trash } from '@phosphor-icons/react/Trash';
import { useEffect, useState } from 'react';
import { Segmented, spring, useToast } from '../glass/ui';
import { haptic, http } from '../lib/native';
import * as vfs from '../lib/vfs';
import './requests.css';

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'] as const;
type Method = (typeof METHODS)[number];
interface Req { m: Method; u: string; hs: string; body: string }
interface Res { status: number; ms: number; headers: Record<string, string>; body: string; sent: Req; url: string; at: number }
const HIST = 'misanthropy.void.req.hist';

const BODIES: Record<string, { label: string; type: string; sample: string }> = {
  json: { label: 'JSON', type: 'application/json', sample: '{\n  "nome": "Chacal",\n  "mensagem": "teste"\n}' },
  form: { label: 'Formulário', type: 'application/x-www-form-urlencoded', sample: 'nome=Chacal&mensagem=teste' },
  text: { label: 'Texto', type: 'text/plain', sample: 'olá' },
  xml: { label: 'XML', type: 'application/xml', sample: '<msg><nome>Chacal</nome></msg>' },
};

export function parseHeaders(s: string): Record<string, string> {
  const o: Record<string, string> = {};
  for (const l of s.split('\n')) { const i = l.indexOf(':'); if (i > 0 && l.slice(0, i).trim()) o[l.slice(0, i).trim()] = l.slice(i + 1).trim(); }
  return o;
}
const shq = (v: string) => `'${v.replace(/'/g, `'\\''`)}'`;
export function toCurl(r: Req): string {
  const h = Object.entries(parseHeaders(r.hs)).map(([k, v]) => ` -H ${shq(`${k}: ${v}`)}`).join('');
  const b = r.body && r.m !== 'GET' && r.m !== 'HEAD' ? ` --data-raw ${shq(r.body)}` : '';
  return `curl -X ${r.m} ${shq(r.u)}${h}${b}`;
}
/** accepts what browsers' "Copy as cURL" and HttpCanary produce */
export function fromCurl(c: string): Req | null {
  const t = c.replace(/\\\r?\n/g, ' ').trim();
  if (!/^curl\b/.test(t)) return null;
  const toks = [...t.matchAll(/'((?:[^']|'\\'')*)'|"((?:[^"\\]|\\.)*)"|(\S+)/g)].map((x) => (x[1] ?? x[2] ?? x[3]).replace(/'\\''/g, "'"));
  let m: Method | '' = '', u = '', body = '';
  const hs: string[] = [];
  for (let i = 1; i < toks.length; i++) {
    const k = toks[i];
    if (k === '-X' || k === '--request') m = (toks[++i] ?? '').toUpperCase() as Method;
    else if (k === '-H' || k === '--header') hs.push(toks[++i] ?? '');
    else if (/^(-d|--data|--data-raw|--data-binary|--data-urlencode)$/.test(k)) body = toks[++i] ?? '';
    else if (k === '-I' || k === '--head') m = 'HEAD';
    else if (!k.startsWith('-') && !u) u = k;
  }
  if (!u) return null;
  return { m: ((m || (body ? 'POST' : 'GET')) as Method), u, hs: hs.join('\n'), body };
}
const fmtBody = (s: string) => { try { return JSON.stringify(JSON.parse(s), null, 2); } catch { return s; } };
const readHist = (): Res[] => { try { return JSON.parse(localStorage.getItem(HIST) || '[]'); } catch { return []; } };
const hdr = (h: Record<string, string>, k: string) => Object.entries(h).find(([x]) => x.toLowerCase() === k)?.[1];

export function Requests() {
  const [m, setM] = useState<Method>('GET');
  const [u, setU] = useState('https://httpbin.org/anything');
  const [hs, setHs] = useState('Accept: application/json');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Res | null>(null);
  const [tab, setTab] = useState<'body' | 'raw' | 'headers' | 'sent' | 'curl'>('body');
  const [hist, setHist] = useState<Res[]>(readHist);
  const toast = useToast();
  useEffect(() => { try { localStorage.setItem(HIST, JSON.stringify(hist)); } catch { /* quota */ } }, [hist]);
  const load = (r: Req) => { setM(r.m); setU(r.u); setHs(r.hs); setBody(r.body); };
  const hasBody = m !== 'GET' && m !== 'HEAD' && m !== 'OPTIONS';

  const pickBody = (k: string) => {
    const b = BODIES[k];
    setBody(b.sample);
    const rest = hs.split('\n').filter((l) => !/^content-type\s*:/i.test(l));
    setHs([...rest, `Content-Type: ${b.type}`].filter(Boolean).join('\n'));
    haptic.light();
  };
  const paste = async () => {
    let txt = '';
    try { txt = await navigator.clipboard.readText(); } catch { /* denied */ }
    const r = fromCurl(txt);
    if (r) { load(r); toast('cURL importado'); } else toast('Copie um comando curl antes (cópia do navegador ou HttpCanary)');
  };

  const send = async () => {
    setBusy(true);
    const sent: Req = { m, u: /^https?:\/\//.test(u) ? u : 'https://' + u, hs, body };
    const headers = parseHeaders(hs);
    if (hasBody && body.trim() && !Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')) {
      headers['Content-Type'] = /^\s*[{[]/.test(body) ? 'application/json' : 'application/x-www-form-urlencoded';
      sent.hs = Object.entries(headers).map(([k, v]) => `${k}: ${v}`).join('\n');
    }
    const t0 = performance.now();
    try {
      const r = await http(sent.u, { method: m, headers, body: hasBody ? body : undefined, timeout: 30000 });
      const raw = typeof r.data === 'string' ? r.data : JSON.stringify(r.data);
      const out: Res = { status: r.status, ms: performance.now() - t0, headers: r.headers ?? {}, body: raw, sent, url: r.url || sent.u, at: Date.now() };
      setRes(out); setHist((h) => [{ ...out, body: out.body.slice(0, 4000) }, ...h].slice(0, 30));
      haptic.success();
    } catch (e) { toast((e as Error).message); haptic.warn(); } finally { setBusy(false); }
  };
  const cls = !res ? '' : res.status < 300 ? 'ok' : res.status < 400 ? 'mid' : 'bad';
  const allow = res && res.status === 405 ? (hdr(res.headers, 'allow') ?? '').split(',').map((x) => x.trim().toUpperCase()).filter((x): x is Method => (METHODS as readonly string[]).includes(x)) : [];
  const ct = res ? hdr(res.headers, 'content-type') : '';
  const cookies = res ? Object.entries(res.headers).filter(([k]) => k.toLowerCase() === 'set-cookie').map(([, v]) => v) : [];

  return (
    <div className="vd-req">
      <div className="vd-chips">{METHODS.map((x) => <button key={x} className={'vd-chip' + (m === x ? ' on' : '')} onClick={() => setM(x)}>{x}</button>)}</div>
      <input className="field vd-mono" value={u} onChange={(e) => setU(e.target.value)} placeholder="https://api.exemplo.com/…" autoCapitalize="off" autoCorrect="off" spellCheck={false} aria-label="URL" />
      <div className="rq-row">
        <button className="rq-mini" onClick={paste}><Clipboard size={15} /> Colar cURL</button>
        <button className="rq-mini" onClick={() => { void navigator.clipboard?.writeText(toCurl({ m, u, hs, body })); toast('cURL copiado'); }}><Copy size={15} /> Copiar cURL</button>
      </div>
      <label className="lbl">Cabeçalhos (um por linha)</label>
      <textarea className="field vd-mono" rows={3} value={hs} onChange={(e) => setHs(e.target.value)} spellCheck={false} aria-label="Cabeçalhos" />
      {hasBody && (
        <>
          <label className="lbl">Corpo — toque num tipo para ver um exemplo pronto</label>
          <div className="vd-chips">{Object.entries(BODIES).map(([k, b]) => <button key={k} className="vd-chip" onClick={() => pickBody(k)}>{b.label}</button>)}</div>
          <textarea className="field vd-mono" rows={6} value={body} onChange={(e) => setBody(e.target.value)} placeholder='{"chave": "valor"}' spellCheck={false} aria-label="Corpo" />
        </>
      )}
      <button className="vd-run" onClick={send} disabled={busy || !u.trim()}>{busy ? <SpinnerGap className="spin" size={18} /> : <PaperPlaneTilt size={17} />} Enviar</button>
      {res && (
        <motion.div className="vd-res" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
          <div className="vd-res-bar"><span className={'vd-status ' + cls}>{res.status}</span><span>{Math.round(res.ms)} ms · {vfs.fmtSize(res.body.length)}{ct ? ' · ' + ct.split(';')[0] : ''}</span>
            <button onClick={() => { void navigator.clipboard?.writeText(res.body); toast('Copiado'); }} aria-label="Copiar resposta"><Copy size={16} /></button>
            <button onClick={async () => { const n = await vfs.freeName('respostas', `resposta-${Date.now()}.txt`); await vfs.writeText('respostas/' + n, res.body); toast('Salvo em respostas/' + n); }} aria-label="Salvar resposta"><FloppyDisk size={16} /></button>
          </div>
          {res.status === 405 && (
            <div className="rq-hint">O servidor não aceita <b>{res.sent.m}</b> nessa URL.{allow.length ? <> Ele aceita: {allow.map((x) => <button key={x} onClick={() => setM(x)}>{x}</button>)}</> : ' Procure a rota certa da API (ex.: /api/…); sites estáticos só respondem GET.'}</div>
          )}
          <Segmented value={tab} onChange={setTab} label="Seção" options={[{ id: 'body', label: 'Corpo' }, { id: 'raw', label: 'Bruto' }, { id: 'headers', label: `Resp. (${Object.keys(res.headers).length})` }, { id: 'sent', label: 'Enviado' }]} />
          {tab === 'body' && <pre className="vd-pre" translate="no">{fmtBody(res.body).slice(0, 200000) || '(vazio)'}</pre>}
          {tab === 'raw' && <pre className="vd-pre" translate="no">{`HTTP ${res.status}\n${Object.entries(res.headers).map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${res.body.slice(0, 100000)}`}</pre>}
          {tab === 'headers' && (
            <>
              <dl className="vd-kv">{Object.entries(res.headers).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
              {cookies.length > 0 && <><label className="lbl">Cookies</label><pre className="vd-pre" translate="no">{cookies.join('\n')}</pre></>}
            </>
          )}
          {tab === 'sent' && <pre className="vd-pre" translate="no">{`${res.sent.m} ${res.url}\n${res.sent.hs}${res.sent.body ? '\n\n' + res.sent.body : ''}\n\n$ ${toCurl(res.sent)}`}</pre>}
        </motion.div>
      )}
      {hist.length > 0 && (
        <>
          <label className="lbl">Histórico <button className="rq-clear" onClick={() => setHist([])} aria-label="Limpar histórico"><Trash size={13} /></button></label>
          <div className="rq-hist">
            {hist.map((h) => (
              <button key={h.at} onClick={() => { load(h.sent); setRes(h); }}>
                <span className={'vd-status ' + (h.status < 300 ? 'ok' : h.status < 400 ? 'mid' : 'bad')}>{h.status}</span>
                <b>{h.sent.m}</b><span className="rq-url">{h.sent.u.replace(/^https?:\/\//, '')}</span><small>{Math.round(h.ms)} ms</small>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
