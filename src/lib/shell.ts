import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { columns, SentinelSplitter, shq, splitArgs, wrapCommand } from './ansi';
import { http, httpBin } from './native';
import { TOOLS, toolById, type Result } from './tools';
import * as vfs from './vfs';

/**
 * Bridge to ShellPlugin.java: a real /system-less BusyBox shell running on the phone, without a pty.
 * Commands go to the shell's stdin wrapped by wrapCommand(); typed input for a running program goes
 * to a FIFO; the shell prints a sentinel after each command (exit code + $PWD). In the browser (dev,
 * tests) a tiny emulated shell over the Void's virtual disk stands in, with the same interface.
 */

export interface ShellInfo { native: boolean; arch: string; abi?: string; bin: string; home: string; shell?: string; busybox?: string; applets: string[]; error?: string }
type Sig = 'INT' | 'TERM' | 'KILL' | 'QUIT' | 'HUP';
interface ShellNative {
  start(o: { id: string; cols?: number; rows?: number; tag?: string }): Promise<{ id: string; pid: number; shell: string; home: string; bin: string; fifo: boolean; warning?: string }>;
  write(o: { id: string; data: string; resetInput?: boolean }): Promise<void>;
  input(o: { id: string; data: string }): Promise<void>;
  eof(o: { id: string }): Promise<void>;
  signal(o: { id: string; sig: Sig }): Promise<{ count: number }>;
  stop(o: { id: string }): Promise<void>;
  run(o: { cmd: string; cwd?: string; timeout?: number }): Promise<{ code: number; out: string; err: string; timedOut: boolean }>;
  info(): Promise<Omit<ShellInfo, 'native'>>;
  writeFile(o: { path: string; data: string; append?: boolean }): Promise<{ size: number; path: string }>;
  addListener(ev: 'data', cb: (e: { id: string; stream: 'out' | 'err'; text: string }) => void): Promise<PluginListenerHandle>;
  addListener(ev: 'exit', cb: (e: { id: string; code: number }) => void): Promise<PluginListenerHandle>;
}
export const ShellPlugin = registerPlugin<ShellNative>('Shell');
export const nativeShell = Capacitor.isNativePlatform();

export interface ShellHandlers {
  /** program output (ANSI included) */
  data(text: string, stream: 'out' | 'err'): void;
  /** a command sent with run() finished */
  done(code: number, cwd: string): void;
  /** the shell process itself ended */
  exit(code: number): void;
}
export interface QueryResult { code: number; out: string; err: string }
export interface Shell {
  readonly native: boolean;
  readonly home: string;
  /** set when the native shell could not set up BusyBox and fell back to /system/bin/sh */
  readonly warning?: string;
  run(cmd: string): void;
  /** stdin of the running program */
  input(text: string): void;
  /** Ctrl+D: end of input for the running program */
  eof(): void;
  /** Ctrl+C: processes signalled; 0 = nothing was running, -1 = not supported */
  interrupt(): Promise<number>;
  alive(): Promise<boolean>;
  close(): Promise<void>;
  /** one-off command outside the session (tab completion) */
  query(cmd: string, cwd?: string): Promise<QueryResult>;
  /** save base64 bytes at an absolute path (inside home) */
  saveFile(path: string, b64: string): Promise<void>;
}

/* ───────── native ───────── */
class NativeShell implements Shell {
  readonly native = true;
  private split = new SentinelSplitter();
  private subs: PluginListenerHandle[] = [];
  private gone = false;
  home = '';
  warning?: string;
  private fifo = true;
  constructor(readonly id: string, private h: ShellHandlers) {}
  bind(r: { home: string; warning?: string; fifo: boolean }) { this.home = r.home; this.warning = r.warning; this.fifo = r.fifo; return this; }
  async listen() {
    this.subs.push(await ShellPlugin.addListener('data', (e) => {
      if (e.id !== this.id || this.gone) return;
      if (e.stream === 'err') { this.h.data(e.text, 'err'); return; }
      for (const part of this.split.feed(e.text)) {
        if (typeof part === 'string') this.h.data(part, 'out');
        else this.h.done(part.code, part.cwd);
      }
    }));
    this.subs.push(await ShellPlugin.addListener('exit', (e) => {
      if (e.id !== this.id || this.gone) return;
      this.gone = true;
      const rest = this.split.pending();
      if (rest) this.h.data(rest, 'out');
      this.unlisten();
      this.h.exit(e.code);
    }));
  }
  private unlisten() { for (const s of this.subs) void s.remove(); this.subs = []; }
  run(cmd: string) { void ShellPlugin.write({ id: this.id, data: wrapCommand(cmd, this.fifo), resetInput: true }).catch(() => {}); }
  input(text: string) { void ShellPlugin.input({ id: this.id, data: text }).catch(() => {}); }
  eof() { void ShellPlugin.eof({ id: this.id }).catch(() => {}); }
  interrupt() { return ShellPlugin.signal({ id: this.id, sig: 'INT' }).then((r) => r.count, () => -1); }
  alive() { return this.gone ? Promise.resolve(false) : ShellPlugin.write({ id: this.id, data: '' }).then(() => true, () => false); }
  async close() { this.gone = true; this.unlisten(); await ShellPlugin.stop({ id: this.id }).catch(() => {}); }
  query(cmd: string, cwd?: string) { return ShellPlugin.run({ cmd, cwd, timeout: 6000 }); }
  async saveFile(path: string, b64: string) { await ShellPlugin.writeFile({ path, data: b64 }); }
}

let infoP: Promise<ShellInfo> | null = null;
export function shellInfo(): Promise<ShellInfo> {
  if (!infoP) {
    infoP = nativeShell
      ? ShellPlugin.info().then((i) => ({ ...i, native: true, applets: i.applets ?? [] }), (e) => ({ native: true, arch: '', bin: '', home: '', applets: [], error: (e as Error).message }))
      : Promise.resolve({ native: false, arch: 'web', bin: '', home: WEB_HOME, applets: Object.keys(WEB_CMDS).sort() });
    void infoP.then((i) => { if (!i.applets.length) infoP = null; }); // retry later if setup failed
  }
  return infoP;
}

/** starts a shell session; in the browser (or if the native plugin is missing) an emulated one */
export async function openShell(h: ShellHandlers, o: { cols?: number; rows?: number } = {}): Promise<Shell> {
  if (nativeShell) {
    const id = 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    let s: NativeShell | null = null;
    // listeners first: the shell may print before start() resolves
    const pending: [string, 'out' | 'err'][] = [];
    try {
      const tmp: ShellHandlers = { data: (t, k) => (s ? h.data(t, k) : pending.push([t, k])), done: (c, d) => h.done(c, d), exit: (c) => h.exit(c) };
      const probe = new NativeShell(id, tmp);
      await probe.listen();
      try {
        const r = await ShellPlugin.start({ id, cols: o.cols, rows: o.rows, tag: 'terminal' });
        s = probe.bind(r);
        for (const [t, k] of pending) h.data(t, k);
        return s;
      } catch (e) {
        await probe.close();
        throw e;
      }
    } catch (e) {
      const w = new WebShell(h);
      (w as { warning?: string }).warning = 'shell nativo indisponível (' + ((e as Error).message || 'erro') + '): modo simulado';
      return w;
    }
  }
  return new WebShell(h);
}

/* ───────── browser fallback ───────── */
const WEB_HOME = '/home';
type Out = (t: string) => void;
type WebCmd = (a: string[], o: Out, e: Out, sh: WebShell) => Promise<number> | number;
const WEB_CMDS: Record<string, WebCmd> = {
  echo: (a, o) => { const n = a[0] === '-n'; o((n ? a.slice(1) : a).join(' ') + (n ? '' : '\n')); return 0; },
  pwd: (_a, o, _e, sh) => { o(sh.cwd + '\n'); return 0; },
  cd: async (a, _o, e, sh) => {
    const p = sh.abs(a[0] ?? WEB_HOME);
    try { await vfs.list(sh.rel(p)); sh.cwd = p; return 0; } catch { e(`sh: cd: can't cd to ${a[0]}\n`); return 2; }
  },
  ls: async (a, o, e, sh) => {
    const flags = a.filter((x) => x.startsWith('-')).join('');
    const dirs = a.filter((x) => !x.startsWith('-'));
    let code = 0;
    for (const d of dirs.length ? dirs : ['.']) {
      try {
        const l = (await vfs.list(sh.rel(sh.abs(d)))).filter((x) => flags.includes('a') || !x.name.startsWith('.'));
        const names = l.map((x) => x.name + (x.dir && flags.includes('p') ? '/' : ''));
        if (flags.includes('a')) names.unshift(...(flags.includes('p') ? ['./', '../'] : ['.', '..']));
        if (flags.includes('l')) o(l.map((x) => `${x.dir ? 'd' : '-'}rw-------  ${String(x.size).padStart(8)} ${x.name}`).join('\n') + (l.length ? '\n' : ''));
        else if (flags.includes('1')) o(names.map((n) => n + '\n').join(''));
        else if (names.length) o(columns(names, sh.cols).join('\n') + '\n');
      } catch { e(`ls: ${d}: No such file or directory\n`); code = 1; }
    }
    return code;
  },
  cat: async (a, o, e, sh) => {
    let code = 0;
    for (const f of a) { try { o(await vfs.readText(sh.rel(sh.abs(f)))); } catch { e(`cat: can't open '${f}': No such file or directory\n`); code = 1; } }
    return code;
  },
  mkdir: async (a, _o, _e, sh) => { for (const d of a.filter((x) => !x.startsWith('-'))) await vfs.mkdir(sh.rel(sh.abs(d))); return 0; },
  touch: async (a, _o, _e, sh) => { for (const f of a) { const p = sh.rel(sh.abs(f)); try { await vfs.readText(p); } catch { await vfs.writeText(p, ''); } } return 0; },
  rm: async (a, _o, _e, sh) => { const r = a.some((x) => /^-\w*r/i.test(x)); for (const f of a.filter((x) => !x.startsWith('-'))) await vfs.remove(sh.rel(sh.abs(f)), r); return 0; },
  mv: async (a, _o, _e, sh) => { await vfs.rename(sh.rel(sh.abs(a[0])), sh.rel(sh.abs(a[1]))); return 0; },
  date: (_a, o) => { o(new Date().toString() + '\n'); return 0; },
  uname: (a, o) => { o((a.includes('-a') ? 'Web void 1.0 browser' : 'Web') + '\n'); return 0; },
  whoami: (_a, o) => { o('void\n'); return 0; },
  env: (_a, o, _e, sh) => { o(`HOME=${WEB_HOME}\nPWD=${sh.cwd}\nTERM=dumb\nSHELL=web\n`); return 0; },
  true: () => 0,
  false: () => 1,
  exit: (a, _o, _e, sh) => { sh.exitCode = Number(a[0] ?? 0) || 0; return sh.exitCode; },
};

class WebShell implements Shell {
  readonly native = false;
  readonly home = WEB_HOME;
  warning?: string;
  cwd = WEB_HOME;
  cols = 40;
  exitCode: number | null = null;
  private gone = false;
  constructor(private h: ShellHandlers) {}
  abs(p: string): string {
    const parts = (p.startsWith('/') ? '' : p === '~' || p.startsWith('~/') ? WEB_HOME : this.cwd).split('/').filter(Boolean);
    for (const s of p.replace(/^~/, '').split('/')) { if (s === '..') parts.pop(); else if (s && s !== '.') parts.push(s); }
    return '/' + parts.join('/');
  }
  rel(abs: string): string {
    if (abs === WEB_HOME) return '';
    if (abs.startsWith(WEB_HOME + '/')) return abs.slice(WEB_HOME.length + 1);
    throw new Error('fora de ' + WEB_HOME);
  }
  private async exec(line: string, o: Out, e: Out): Promise<number> {
    let code = 0;
    for (const part of line.split(/\s*(?:;|&&|\n)\s*/)) {
      const a = splitArgs(part);
      if (!a.length) continue;
      const f = WEB_CMDS[a[0]];
      if (!f) { e(`sh: ${a[0]}: not found\n`); code = 127; continue; }
      try { code = await f(a.slice(1), o, e, this); } catch (x) { e(`${a[0]}: ${(x as Error).message}\n`); code = 1; }
      if (this.exitCode !== null) break;
    }
    return code;
  }
  run(cmd: string) {
    if (this.gone) return;
    void this.exec(cmd, (t) => this.h.data(t, 'out'), (t) => this.h.data(t, 'err')).then((code) => {
      setTimeout(() => {
        if (this.exitCode !== null) { this.gone = true; this.h.exit(this.exitCode); return; }
        this.h.done(code, this.cwd);
      }, 0);
    });
  }
  input() { /* no emulated program reads stdin */ }
  eof() {}
  async interrupt() { return 0; }
  async alive() { return !this.gone; }
  async close() { this.gone = true; }
  async query(cmd: string, cwd?: string) {
    const keep = this.cwd;
    if (cwd) this.cwd = cwd;
    let out = '', err = '';
    try { return { code: await this.exec(cmd, (t) => { out += t; }, (t) => { err += t; }), out, err }; } finally { this.cwd = keep; }
  }
  async saveFile(path: string, b64: string) { await vfs.writeBase64(this.rel(path), b64); }
}

/* ───────── built-in commands (JS, run before the shell) ───────── */
/**
 * Static BusyBox can't resolve names on Android (no /etc/resolv.conf), so network commands are done
 * here with the phone's own connection: curl, wget, http, dig, nslookup, host, myip; plus pkg/tools.
 */
export interface Ctx {
  out: Out;
  err: Out;
  cwd: string;
  cols: number;
  shell: Shell;
  info: ShellInfo;
}
type Builtin = (a: string[], c: Ctx) => Promise<number>;

const SHELL_WORDS = new Set('. : [ [[ alias bg break cd chdir command continue echo eval exec exit export false fg getopts hash history jobs kill let local printf pwd read readonly return set shift source test times trap true type ulimit umask unalias unset wait case do done elif else esac fi for function if in select then time until while'.split(' '));

const RR: Record<string, number> = { A: 1, NS: 2, CNAME: 5, SOA: 6, PTR: 12, MX: 15, TXT: 16, AAAA: 28, SRV: 33, CAA: 257, ANY: 255 };
const RR_NAME = Object.fromEntries(Object.entries(RR).map(([k, v]) => [v, k]));
interface Answer { name: string; type: number; TTL: number; data: string }
async function doh(name: string, type: string): Promise<{ Status: number; Answer?: Answer[] }> {
  const r = await http(`https://dns.google/resolve?name=${encodeURIComponent(name)}&type=${encodeURIComponent(type)}`, { json: true, timeout: 10000, headers: { Accept: 'application/dns-json' } });
  if (r.status >= 400) throw new Error('DNS over HTTPS respondeu ' + r.status);
  return (typeof r.data === 'string' ? JSON.parse(r.data) : r.data) as { Status: number; Answer?: Answer[] };
}
const reverseName = (ip: string) => (ip.includes(':')
  ? ip.split('::').length > 1 ? '' : ip.split(':').map((g) => g.padStart(4, '0')).join('').split('').reverse().join('.') + '.ip6.arpa'
  : ip.split('.').reverse().join('.') + '.in-addr.arpa');
const isIp = (s: string) => /^\d{1,3}(\.\d{1,3}){3}$/.test(s) || /^[0-9a-f:]+:[0-9a-f:]*$/i.test(s);
const isHost = (s: string) => /^(?=.*[a-z])[a-z0-9-]+(\.[a-z0-9-]+)+\.?$/i.test(s) && !isIp(s);
const STATUS = ['NOERROR', 'FORMERR', 'SERVFAIL', 'NXDOMAIN', 'NOTIMP', 'REFUSED'];

/** resolves a host name to its first A (or AAAA) address via DNS over HTTPS */
export async function resolveHost(name: string, v6 = false): Promise<string> {
  const d = await doh(name, v6 ? 'AAAA' : 'A');
  const a = d.Answer?.find((x) => x.type === (v6 ? 28 : 1));
  if (!a) throw new Error(`${name}: ${STATUS[d.Status] ?? 'sem resposta'}`);
  return a.data;
}

const body = (d: unknown) => (typeof d === 'string' ? d : JSON.stringify(d, null, 2));
const ensureNl = (s: string) => (s && !s.endsWith('\n') ? s + '\n' : s);
const urlOf = (s: string) => (/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : 'http://' + s);
const fileName = (u: string) => { try { return decodeURIComponent(new URL(u).pathname.split('/').pop() || '') || 'index.html'; } catch { return 'index.html'; } };
const absPath = (cwd: string, p: string, home: string) => (p.startsWith('/') ? p : p === '~' ? home : p.startsWith('~/') ? home + p.slice(1) : (cwd.replace(/\/$/, '') + '/' + p));
const fmtBytes = (n: number) => (n < 1024 ? `${n}` : n < 1048576 ? `${(n / 1024).toFixed(1)}k` : `${(n / 1048576).toFixed(1)}M`);
const headersText = (h?: Record<string, string>) => Object.entries(h ?? {}).map(([k, v]) => `${k}: ${v}`).join('\n');
const b64len = (b64: string) => Math.floor((b64.length * 3) / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0);

async function curl(a: string[], c: Ctx): Promise<number> {
  let method = '', data: string | undefined, target = '', outFile = '', remoteName = false, head = false, include = false, silent = false, verbose = false, fail = false;
  const headers: Record<string, string> = {};
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    if (x === '-X' || x === '--request') method = (a[++i] ?? 'GET').toUpperCase();
    else if (x === '-H' || x === '--header') { const [k, ...v] = (a[++i] ?? '').split(':'); if (k) headers[k.trim()] = v.join(':').trim(); }
    else if (x === '-d' || x === '--data' || x === '--data-raw' || x === '--data-binary') { data = (data ? data + '&' : '') + (a[++i] ?? ''); }
    else if (x === '--json') { data = a[++i] ?? ''; headers['Content-Type'] = 'application/json'; headers.Accept = 'application/json'; }
    else if (x === '-A' || x === '--user-agent') headers['User-Agent'] = a[++i] ?? '';
    else if (x === '-o' || x === '--output') outFile = a[++i] ?? '';
    else if (x === '-O' || x === '--remote-name') remoteName = true;
    else if (x === '-I' || x === '--head') head = true;
    else if (x === '-i' || x === '--include') include = true;
    else if (x === '-v' || x === '--verbose') verbose = true;
    else if (x === '-f' || x === '--fail') fail = true;
    else if (/^-[a-zA-Z]+$/.test(x)) { if (x.includes('s')) silent = true; if (x.includes('I')) head = true; if (x.includes('i')) include = true; if (x.includes('O')) remoteName = true; if (x.includes('f')) fail = true; if (x.includes('v')) verbose = true; }
    else if (!x.startsWith('-')) target = x;
  }
  if (!target) { c.err('curl: try \'curl <url>\' (-X -H -d -o -O -I -i -s -f)\n'); return 2; }
  const u = urlOf(target);
  if (data !== undefined && !method) method = 'POST';
  if (head) method = 'HEAD';
  method ||= 'GET';
  if (verbose) c.err(`> ${method} ${u}\n${Object.entries(headers).map(([k, v]) => `> ${k}: ${v}\n`).join('')}>\n`);
  try {
    if (outFile || remoteName) {
      const name = outFile || fileName(u);
      const r = await httpBin(u, 120000);
      if (fail && r.status >= 400) { c.err(`curl: (22) The requested URL returned error: ${r.status}\n`); return 22; }
      if (outFile === '-') { c.out(new TextDecoder().decode(Uint8Array.from(atob(r.b64), (ch) => ch.charCodeAt(0)))); return 0; }
      await c.shell.saveFile(absPath(c.cwd, name, c.shell.home), r.b64);
      if (!silent) c.err(`  % Total: ${fmtBytes(b64len(r.b64))}  → ${name}\n`);
      return 0;
    }
    const r = await http(u, { method: method as 'GET', headers, body: data, timeout: 30000 });
    if (verbose) c.err(`< HTTP ${r.status}\n${headersText(r.headers).replace(/^/gm, '< ')}\n<\n`);
    if (fail && r.status >= 400) { c.err(`curl: (22) The requested URL returned error: ${r.status}\n`); return 22; }
    if (head || include) c.out(`HTTP ${r.status}\n${headersText(r.headers)}\n\n`);
    if (!head) c.out(body(r.data));
    return 0;
  } catch (e) {
    c.err(`curl: (6) ${(e as Error).message || 'falha de rede'}\n`);
    return 6;
  }
}

async function wget(a: string[], c: Ctx): Promise<number> {
  let out = '', quiet = false, target = '';
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    if (x === '-O') out = a[++i] ?? '';
    else if (x.startsWith('-O')) out = x.slice(2);
    else if (x === '-q') quiet = true;
    else if (!x.startsWith('-')) target = x;
  }
  if (!target) { c.err('wget: missing URL\n'); return 1; }
  const u = urlOf(target);
  try {
    if (!quiet) c.err(`Connecting to ${new URL(u).host}\n`);
    const r = await httpBin(u, 120000);
    if (r.status >= 400) { c.err(`wget: server returned error: HTTP/1.1 ${r.status}\n`); return 1; }
    if (out === '-') { c.out(new TextDecoder().decode(Uint8Array.from(atob(r.b64), (ch) => ch.charCodeAt(0)))); return 0; }
    const name = out || fileName(u);
    await c.shell.saveFile(absPath(c.cwd, name, c.shell.home), r.b64);
    if (!quiet) c.err(`saving to '${name}'\n'${name}' saved (${fmtBytes(b64len(r.b64))})\n`);
    return 0;
  } catch (e) {
    c.err(`wget: ${(e as Error).message || 'falha de rede'}\n`);
    return 1;
  }
}

/** httpie-style: http [METHOD] url [Header:value] [field=value] */
async function httpie(a: string[], c: Ctx): Promise<number> {
  let i = 0, method = '';
  if (/^(GET|POST|PUT|PATCH|DELETE|HEAD)$/i.test(a[0] ?? '')) method = a[i++].toUpperCase();
  const target = a[i++];
  if (!target) { c.err('uso: http [MÉTODO] url [Header:valor] [campo=valor]\n'); return 2; }
  const headers: Record<string, string> = {};
  const fields: Record<string, string> = {};
  for (const x of a.slice(i)) {
    const eq = x.indexOf('='), co = x.indexOf(':');
    if (eq > 0 && (co < 0 || eq < co)) fields[x.slice(0, eq)] = x.slice(eq + 1);
    else if (co > 0) headers[x.slice(0, co)] = x.slice(co + 1).trim();
  }
  const hasBody = Object.keys(fields).length > 0;
  if (hasBody) { headers['Content-Type'] = 'application/json'; headers.Accept ??= 'application/json'; }
  try {
    const r = await http(urlOf(target), { method: (method || (hasBody ? 'POST' : 'GET')) as 'GET', headers, body: hasBody ? JSON.stringify(fields) : undefined, timeout: 30000 });
    const color = r.status < 300 ? '\x1b[32m' : r.status < 400 ? '\x1b[33m' : '\x1b[31m';
    c.out(`${color}HTTP ${r.status}\x1b[0m\n${headersText(r.headers).replace(/^([^:\n]+):/gm, '\x1b[36m$1\x1b[0m:')}\n\n`);
    let b = body(r.data);
    try { b = JSON.stringify(JSON.parse(b), null, 2); } catch { /* not JSON */ }
    c.out(ensureNl(b));
    return r.status >= 400 ? 4 : 0;
  } catch (e) { c.err(`http: ${(e as Error).message}\n`); return 1; }
}

async function dig(a: string[], c: Ctx): Promise<number> {
  let short = false, rev = false, name = '', type = 'A';
  for (const x of a) {
    if (x === '+short') short = true;
    else if (x === '-x') rev = true;
    else if (x.startsWith('@') || x.startsWith('+')) continue;
    else if (RR[x.toUpperCase()] && name) type = x.toUpperCase();
    else if (!name) name = x;
  }
  if (!name) { c.err('uso: dig nome [A|AAAA|MX|TXT|NS|CNAME|SOA|CAA|PTR] [+short] | dig -x ip\n'); return 1; }
  if (rev) { name = reverseName(name); type = 'PTR'; }
  try {
    const d = await doh(name, type);
    const ans = d.Answer ?? [];
    if (short) { c.out(ans.map((x) => x.data + '\n').join('')); return 0; }
    c.out(`; <<>> DiG (DNS over HTTPS · dns.google) <<>> ${name} ${type}\n;; status: ${STATUS[d.Status] ?? d.Status}, ANSWER: ${ans.length}\n\n;; ANSWER SECTION:\n`);
    c.out(ans.map((x) => `${x.name.padEnd(24)} ${String(x.TTL).padStart(6)}  IN  ${(RR_NAME[x.type] ?? x.type).toString().padEnd(6)} ${x.data}\n`).join(''));
    c.out(`\n;; SERVER: 8.8.8.8#443 (HTTPS)\n;; WHEN: ${new Date().toString()}\n`);
    return d.Status === 0 ? 0 : 1;
  } catch (e) { c.err(`dig: ${(e as Error).message}\n`); return 9; }
}

async function nslookup(a: string[], c: Ctx): Promise<number> {
  const args = a.filter((x) => !x.startsWith('-'));
  const typeArg = a.find((x) => /^-(type|query|q)=/i.test(x));
  const name = args[0];
  if (!name) { c.err('uso: nslookup nome [-type=MX]\n'); return 1; }
  c.out('Server:\t\tdns.google (DNS over HTTPS)\nAddress:\t8.8.8.8#443\n\n');
  try {
    if (isIp(name)) {
      const d = await doh(reverseName(name), 'PTR');
      const p = d.Answer?.filter((x) => x.type === 12) ?? [];
      if (!p.length) { c.err(`** server can't find ${reverseName(name)}: ${STATUS[d.Status] ?? 'NXDOMAIN'}\n`); return 1; }
      c.out(p.map((x) => `${reverseName(name)}\tname = ${x.data}\n`).join(''));
      return 0;
    }
    const types = typeArg ? [typeArg.split('=')[1].toUpperCase()] : ['A', 'AAAA'];
    const all = await Promise.all(types.map((t) => doh(name, t)));
    const ans = all.flatMap((d) => d.Answer ?? []);
    if (!ans.length) { c.err(`** server can't find ${name}: ${STATUS[all[0].Status] ?? 'NXDOMAIN'}\n`); return 1; }
    c.out('Non-authoritative answer:\n');
    for (const x of ans) {
      if (x.type === 5) c.out(`${x.name.replace(/\.$/, '')}\tcanonical name = ${x.data}\n`);
      else if (x.type === 1 || x.type === 28) c.out(`Name:\t${x.name.replace(/\.$/, '')}\nAddress: ${x.data}\n`);
      else c.out(`${x.name.replace(/\.$/, '')}\t${RR_NAME[x.type] ?? x.type} = ${x.data}\n`);
    }
    c.out('\n');
    return 0;
  } catch (e) { c.err(`nslookup: ${(e as Error).message}\n`); return 1; }
}

async function host(a: string[], c: Ctx): Promise<number> {
  const name = a.find((x) => !x.startsWith('-'));
  if (!name) { c.err('uso: host nome\n'); return 1; }
  try {
    if (isIp(name)) {
      const d = await doh(reverseName(name), 'PTR');
      const p = d.Answer?.filter((x) => x.type === 12) ?? [];
      if (!p.length) { c.err(`Host ${reverseName(name)} not found: 3(NXDOMAIN)\n`); return 1; }
      c.out(p.map((x) => `${reverseName(name)} domain name pointer ${x.data}\n`).join(''));
      return 0;
    }
    const [A, AAAA, MX] = await Promise.all(['A', 'AAAA', 'MX'].map((t) => doh(name, t)));
    const lines = [
      ...(A.Answer ?? []).map((x) => (x.type === 5 ? `${x.name.replace(/\.$/, '')} is an alias for ${x.data}` : `${x.name.replace(/\.$/, '')} has address ${x.data}`)),
      ...(AAAA.Answer ?? []).filter((x) => x.type === 28).map((x) => `${x.name.replace(/\.$/, '')} has IPv6 address ${x.data}`),
      ...(MX.Answer ?? []).filter((x) => x.type === 15).map((x) => `${x.name.replace(/\.$/, '')} mail is handled by ${x.data}`),
    ];
    if (!lines.length) { c.err(`Host ${name} not found: 3(NXDOMAIN)\n`); return 1; }
    c.out([...new Set(lines)].join('\n') + '\n');
    return 0;
  } catch (e) { c.err(`host: ${(e as Error).message}\n`); return 1; }
}

export function formatResult(r: Result): string {
  if (r.kind === 'rows') { const w = Math.min(16, Math.max(...r.rows.map(([k]) => k.length)) + 1); return r.rows.map(([k, x]) => `\x1b[36m${k.padEnd(w)}\x1b[0m ${x}`).join('\n') + '\n'; }
  if (r.kind === 'text') return ensureNl(r.text);
  return `\x1b[32msalvo em ${r.path}\x1b[0m (${vfs.fmtSize(r.size)})${r.note ? ' · ' + r.note : ''}\n`;
}

/** runs a Void tool with positional args mapped to its fields (the last field takes the rest) */
export async function runTool(id: string, args: string[], c: Ctx): Promise<number> {
  const t = toolById(id);
  if (!t) { c.err(`tool: ${id}: não existe (veja tools)\n`); return 127; }
  const v: Record<string, string> = {};
  t.fields.forEach((f, i) => { v[f.key] = i === t.fields.length - 1 ? args.slice(i).join(' ') : args[i] ?? ''; if (f.options && !v[f.key]) v[f.key] = f.options[0]; });
  try { c.out(formatResult(await t.run(v))); return 0; } catch (e) { c.err(`${id}: ${(e as Error).message || 'erro'}\n`); return 1; }
}

const pkg: Builtin = async (a, c) => {
  const sub = a[0] ?? '';
  const list = c.info.applets;
  if (sub === 'list' || sub === 'list-installed' || sub === 'search') {
    const q = sub === 'search' ? (a[1] ?? '').toLowerCase() : '';
    const names = list.filter((n) => n.includes(q));
    if (sub === 'search' || a.includes('-1')) { c.out(names.map((n) => n + '\n').join('')); return 0; }
    c.out(`\x1b[1m${names.length} comandos ${c.info.native ? 'BusyBox' : 'simulados'}\x1b[0m\n` + columns(names, c.cols).join('\n') + '\n');
    c.out(`\n\x1b[1mcomandos do terminal\x1b[0m\n${columns(Object.keys(BUILTINS).sort(), c.cols).join('\n')}\n`);
    return 0;
  }
  if (sub === 'install' || sub === 'add' || sub === 'upgrade' || sub === 'update') {
    c.err('pkg: este terminal usa um BusyBox embutido; não há repositório de pacotes.\nveja o que já vem instalado com: pkg list\n');
    return 1;
  }
  c.out('uso: pkg list | pkg search <termo>\n');
  return sub ? 1 : 0;
};

const tools: Builtin = async (a, c) => {
  const q = (a[0] ?? '').toLowerCase();
  const l = TOOLS.filter((t) => !q || t.id.includes(q) || t.name.toLowerCase().includes(q) || t.cat.toLowerCase().includes(q));
  c.out(l.map((t) => `\x1b[36m${t.id.padEnd(9)}\x1b[0m ${t.name}${t.fields.length ? ' \x1b[2m' + t.fields.map((f) => '<' + f.key + '>').join(' ') + '\x1b[0m' : ''}\n`).join(''));
  c.out('\x1b[2mrode com: <id> [args] · ou tool <id> [args] quando o nome coincide com um comando\x1b[0m\n');
  return 0;
};

const help: Builtin = async (_a, c) => {
  const h = (k: string, v: string) => `  \x1b[32m${k.padEnd(22)}\x1b[0m${v}\n`;
  c.out(
    '\x1b[1mVoid Terminal\x1b[0m · ' + (c.info.native ? `shell real (BusyBox, ${c.info.applets.length} comandos)` : 'modo navegador (shell simulado)') + '\n\n' +
    '\x1b[1mrede (usa a conexão do celular)\x1b[0m\n' +
    h('curl [-X -H -d -o -O -I -i] url', '') + h('wget [-O arq] url', 'baixa para a pasta atual') + h('http [MÉTODO] url k=v', 'estilo httpie, JSON formatado') +
    h('dig nome [tipo] | -x ip', 'DNS over HTTPS') + h('nslookup nome', '') + h('host nome', '') + h('myip', 'seu IP público e provedor') +
    '\n\x1b[1mterminal\x1b[0m\n' +
    h('pkg list', 'todos os comandos disponíveis') + h('tools', 'ferramentas do Void como comandos') + h('clear', 'limpa a tela (ou CTRL+L)') +
    h('theme', 'cores, fonte e papel de parede') + h('history', 'comandos anteriores') +
    '\n\x1b[1mteclas\x1b[0m\n' +
    h('CTRL+C', 'interrompe') + h('CTRL+D', 'fim da entrada / sair') + h('TAB', 'completa comandos e arquivos') + h('↑ ↓', 'histórico') + h('pinça', 'tamanho da fonte') +
    '\n\x1b[2mtudo o mais vai para o shell: ls, cd, cat, grep, sed, awk, vi não (sem tty), tar, unzip…\x1b[0m\n',
  );
  return 0;
};

const myip: Builtin = (a, c) => runTool('myip', a, c);
const tool: Builtin = (a, c) => (a[0] ? runTool(a[0], a.slice(1), c) : tools([], c));

export const BUILTINS: Record<string, Builtin> = { curl, wget, http: httpie, dig, nslookup, host, myip, pkg, tools, tool, help };

/** commands whose host argument is resolved via DoH first, then handed to the shell with the IP */
const RESOLVE = new Set(['traceroute', 'traceroute6', 'nc', 'telnet', 'ftpget', 'ftpput']);

export type Plan =
  | { kind: 'builtin'; run: (c: Ctx) => Promise<number> }
  | { kind: 'shell'; cmd: string; note?: Promise<{ cmd: string; note: string } | null> };

/**
 * Decides who runs a command line: a JS builtin, a Void tool, or the shell (optionally after resolving
 * host names). Only plain single commands are intercepted; pipelines and lists always go to the shell.
 */
export function plan(line: string, info: ShellInfo, simple: boolean): Plan {
  if (!simple) return { kind: 'shell', cmd: line };
  const a = splitArgs(line);
  const cmd = a[0] ?? '';
  const b = BUILTINS[cmd];
  if (b) return { kind: 'builtin', run: (c) => b(a.slice(1), c) };
  const applet = info.applets.includes(cmd) || SHELL_WORDS.has(cmd) || cmd.includes('/') || cmd.includes('=');
  if (!applet && toolById(cmd)) return { kind: 'builtin', run: (c) => runTool(cmd, a.slice(1), c) };
  if (info.native && RESOLVE.has(cmd)) {
    const hosts = a.slice(1).filter(isHost);
    if (hosts.length) {
      return {
        kind: 'shell', cmd: line,
        note: (async () => {
          let out = line;
          const notes: string[] = [];
          for (const h of hosts) {
            const ip = await resolveHost(h.replace(/\.$/, ''), cmd.endsWith('6'));
            out = out.replace(h, ip);
            notes.push(`${h} → ${ip}`);
          }
          return { cmd: out, note: notes.join(', ') };
        })(),
      };
    }
  }
  return { kind: 'shell', cmd: line };
}

/** names for command completion: applets + builtins + tool ids + shell words */
export function commandNames(info: ShellInfo): string[] {
  return [...new Set([...info.applets, ...Object.keys(BUILTINS), ...TOOLS.map((t) => t.id), ...SHELL_WORDS, 'clear', 'theme', 'exit', 'history'])].filter((n) => /^[\w.+-]/.test(n));
}

/** directory listing for path completion: names with a trailing / for folders */
export async function listForCompletion(shell: Shell, cwd: string, dir: string): Promise<string[]> {
  const target = dir ? (dir.startsWith('~/') ? shell.home + dir.slice(1) : dir === '~' ? shell.home : dir) : '.';
  const r = await shell.query(`ls -1pa -- ${shq(target)} 2>/dev/null`, cwd).catch(() => null);
  if (!r) return [];
  return r.out.split('\n').filter((n) => n && n !== './' && n !== '../');
}
