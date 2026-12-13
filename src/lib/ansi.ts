/**
 * Pure helpers for the terminal: an incremental ANSI/VT parser that turns a byte-ish text stream into
 * styled lines, the end-of-command sentinel protocol spoken with the shell, and tab completion.
 * No DOM, no React: everything here is unit tested.
 */

/* ───────── ANSI ───────── */
export interface Sgr { fg?: string; bg?: string; b?: 1; d?: 1; i?: 1; u?: 1; inv?: 1 }
export interface Span { t: string; s?: Sgr }
export type Line = Span[];

/** Termux / xterm default 16 colors */
export const PALETTE = [
  '#000000', '#cd0000', '#00cd00', '#cdcd00', '#6495ed', '#cd00cd', '#00cdcd', '#e5e5e5',
  '#7f7f7f', '#ff0000', '#00ff00', '#ffff00', '#5c5cff', '#ff00ff', '#00ffff', '#ffffff',
];
const hex = (n: number) => Math.max(0, Math.min(255, n | 0)).toString(16).padStart(2, '0');
export function color256(n: number): string | undefined {
  if (!(n >= 0 && n <= 255)) return undefined;
  if (n < 16) return PALETTE[n];
  if (n < 232) {
    const L = [0, 95, 135, 175, 215, 255];
    const k = n - 16;
    return '#' + hex(L[Math.floor(k / 36)]) + hex(L[Math.floor(k / 6) % 6]) + hex(L[k % 6]);
  }
  const g = 8 + (n - 232) * 10;
  return '#' + hex(g) + hex(g) + hex(g);
}

/** applies SGR parameters ("1;31", "38;5;208", "0") to a style; returns a new object (or undefined = default) */
export function applySgr(style: Sgr | undefined, params: string): Sgr | undefined {
  const p = params === '' ? [0] : params.split(/[;:]/).map((x) => (x === '' ? 0 : Number(x)));
  let s: Sgr = { ...style };
  for (let k = 0; k < p.length; k++) {
    const n = p[k];
    if (n === 0) s = {};
    else if (n === 1) s.b = 1;
    else if (n === 2) s.d = 1;
    else if (n === 3) s.i = 1;
    else if (n === 4) s.u = 1;
    else if (n === 7) s.inv = 1;
    else if (n === 22) { delete s.b; delete s.d; }
    else if (n === 23) delete s.i;
    else if (n === 24) delete s.u;
    else if (n === 27) delete s.inv;
    else if (n >= 30 && n <= 37) s.fg = PALETTE[n - 30];
    else if (n === 39) delete s.fg;
    else if (n >= 40 && n <= 47) s.bg = PALETTE[n - 40];
    else if (n === 49) delete s.bg;
    else if (n >= 90 && n <= 97) s.fg = PALETTE[n - 90 + 8];
    else if (n >= 100 && n <= 107) s.bg = PALETTE[n - 100 + 8];
    else if (n === 38 || n === 48) {
      let c: string | undefined;
      if (p[k + 1] === 5) { c = color256(p[k + 2]); k += 2; }
      else if (p[k + 1] === 2) { c = '#' + hex(p[k + 2]) + hex(p[k + 3]) + hex(p[k + 4]); k += 4; }
      if (c) { if (n === 38) s.fg = c; else s.bg = c; }
    }
  }
  return Object.keys(s).length ? s : undefined;
}

const MAX_COLS = 4000; // hard wrap: one gigantic line would be one gigantic DOM node

/**
 * Incremental parser. feed() any chunk (escape sequences may be split across chunks); it returns the
 * lines completed by that chunk. `partial()` is the unterminated line still being written.
 * Handles SGR colors, \r (rewrite the line: progress bars), \b, \t, clear screen (ESC[2J, ESC[H ESC[J, ESC c);
 * every other escape (cursor moves, OSC titles, charsets…) is dropped.
 */
export class AnsiParser {
  private spans: Span[] = [];
  private cur = '';
  private len = 0;
  private style: Sgr | undefined;
  private esc = '';
  private cr = false;
  private home = false;
  private out: Line[] = [];
  private cleared = false;

  feed(text: string): { lines: Line[]; clear: boolean } {
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (this.esc) {
        this.esc += c;
        if (this.escDone()) { this.applyEsc(this.esc); this.esc = ''; }
        else if (this.esc.length > 512) this.esc = '';
        continue;
      }
      const code = c.charCodeAt(0);
      if (code === 0x1b) { this.esc = c; continue; }
      if (c === '\n') { this.cr = false; this.newline(); continue; }
      if (c === '\r') { this.cr = true; continue; }
      if (this.cr) { this.cr = false; this.wipe(); }
      if (c === '\b') { this.backspace(); continue; }
      if (c === '\t') { const n = 8 - (this.len % 8); this.cur += ' '.repeat(n); this.len += n; continue; }
      if (code < 0x20 || code === 0x7f || (code >= 0x80 && code < 0xa0)) continue;
      this.home = false;
      this.cur += c;
      this.len++;
      if (this.len >= MAX_COLS) this.newline();
    }
    const r = { lines: this.out, clear: this.cleared };
    this.out = [];
    this.cleared = false;
    return r;
  }

  partial(): Line {
    return this.cur ? [...this.spans, { t: this.cur, s: this.style }] : this.spans.slice();
  }

  reset() { this.spans = []; this.cur = ''; this.len = 0; this.style = undefined; this.esc = ''; this.cr = false; this.out = []; this.cleared = false; }

  private flushCur() {
    if (!this.cur) return;
    const last = this.spans[this.spans.length - 1];
    if (last && last.s === this.style) this.spans[this.spans.length - 1] = { t: last.t + this.cur, s: last.s };
    else this.spans.push({ t: this.cur, s: this.style });
    this.cur = '';
  }
  private newline() {
    this.flushCur();
    this.out.push(this.spans);
    this.spans = [];
    this.len = 0;
  }
  private wipe() { this.spans = []; this.cur = ''; this.len = 0; }
  private backspace() {
    if (this.cur) { this.cur = this.cur.slice(0, -1); this.len--; return; }
    for (let k = this.spans.length - 1; k >= 0; k--) {
      const s = this.spans[k];
      if (s.t) { this.spans[k] = { t: s.t.slice(0, -1), s: s.s }; this.len--; if (!this.spans[k].t) this.spans.splice(k, 1); return; }
    }
  }
  private clearScreen() { this.out = []; this.cleared = true; this.wipe(); }

  private escDone(): boolean {
    const e = this.esc;
    if (e.length < 2) return false;
    const k = e[1];
    if (k === '[') return e.length > 2 && /[\x40-\x7e]/.test(e[e.length - 1]);
    if (k === ']' || k === 'P' || k === '_' || k === '^' || k === 'X') return e.endsWith('\x07') || e.endsWith('\x1b\\');
    if ('()*+-./#%'.includes(k)) return e.length >= 3;
    return true;
  }
  private applyEsc(e: string) {
    if (e[1] === 'c') { this.clearScreen(); return; }
    if (e[1] !== '[') return;
    const fin = e[e.length - 1];
    const params = e.slice(2, -1);
    if (fin === 'm') { if (/^[\d;:]*$/.test(params)) { this.flushCur(); this.style = applySgr(this.style, params); } return; }
    if (fin === 'H' || fin === 'f') { this.home = params === '' || params === '1;1' || params === '1'; return; }
    if (fin === 'J') { if (params === '2' || params === '3' || (this.home && (params === '' || params === '0'))) this.clearScreen(); return; }
    if (fin === 'K' && (params === '2' || this.cr)) this.wipe();
  }
}

/** inline CSS for a span style (undefined = inherit the terminal's colors) */
export function sgrCss(s: Sgr | undefined, fg: string, bg: string): Record<string, string | number> | undefined {
  if (!s) return undefined;
  const o: Record<string, string | number> = {};
  let f = s.fg, b = s.bg;
  if (s.inv) { f = s.bg ?? bg; b = s.fg ?? fg; }
  if (f) o.color = f;
  if (b) o.backgroundColor = b;
  if (s.b) o.fontWeight = 700;
  if (s.d) o.opacity = 0.6;
  if (s.i) o.fontStyle = 'italic';
  if (s.u) o.textDecoration = 'underline';
  return o;
}
export const lineText = (l: Line) => l.map((s) => s.t).join('');

/* ───────── shell protocol ───────── */
/** printed by the shell after every command: \x1e\x1f<exit code>;<cwd>\x1e */
export const MARK = '\x1e\x1f';
export interface Done { code: number; cwd: string }

/** POSIX single-quote */
export const shq = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/**
 * The line sent to the shell for one user command. The command is parsed first in a subshell
 * (`set -n`): a syntax error would otherwise make the non-interactive shell exit. It then runs in the
 * shell itself (cd, variables and functions persist) with stdin from the program FIFO, and the sentinel
 * reports its exit status and the new $PWD.
 */
export function wrapCommand(cmd: string, fifo = true): string {
  return `__C=${shq(cmd)}\nif ( eval "set -n\n$__C" ); then eval "$__C"${fifo ? ' <"$VOID_IN"' : ''}; __S=$?; else __S=2; fi; printf '\\036\\037%s;%s\\036' "$__S" "$PWD"\n`;
}

/** splits shell stdout into plain text and Done markers; a marker split across chunks is held back */
export class SentinelSplitter {
  private buf = '';
  feed(chunk: string): (string | Done)[] {
    let s = this.buf + chunk;
    this.buf = '';
    const out: (string | Done)[] = [];
    for (;;) {
      const i = s.indexOf(MARK);
      if (i < 0) {
        if (s.endsWith('\x1e')) { this.buf = '\x1e'; s = s.slice(0, -1); }
        if (s) out.push(s);
        return out;
      }
      const j = s.indexOf('\x1e', i + MARK.length);
      if (j < 0) {
        if (s.length - i > 8192) { out.push(s); return out; } // not ours after all
        if (i) out.push(s.slice(0, i));
        this.buf = s.slice(i);
        return out;
      }
      const body = s.slice(i + MARK.length, j);
      const k = body.indexOf(';');
      const code = Number(body.slice(0, k));
      if (k > 0 && Number.isInteger(code)) {
        if (i) out.push(s.slice(0, i));
        out.push({ code, cwd: body.slice(k + 1) });
      } else out.push(s.slice(0, j + 1));
      s = s.slice(j + 1);
    }
  }
  pending() { return this.buf; }
}

/** "~", "~/docs" or an absolute path, like Termux's prompt */
export function promptPath(cwd: string, home: string): string {
  if (!cwd) return '~';
  if (home && (cwd === home || cwd === home + '/')) return '~';
  if (home && cwd.startsWith(home + '/')) return '~' + cwd.slice(home.length);
  return cwd;
}

/* ───────── command line ───────── */
/** splits a command line into words, honoring quotes and backslashes */
export function splitArgs(line: string): string[] {
  const out: string[] = [];
  let cur = '', q: string | null = null, has = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === q) q = null;
      else if (c === '\\' && q === '"' && i + 1 < line.length && '"\\$`'.includes(line[i + 1])) cur += line[++i];
      else cur += c;
    } else if (c === '"' || c === "'") { q = c; has = true; }
    else if (c === '\\' && i + 1 < line.length) { cur += line[++i]; has = true; }
    else if (/\s/.test(c)) { if (cur || has) out.push(cur); cur = ''; has = false; }
    else cur += c;
  }
  if (cur || has) out.push(cur);
  return out;
}

/** true when the line is one plain command (no pipes, redirections, lists, substitutions) */
export function isSimple(line: string): boolean {
  let q: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === q) q = null; else if (c === '\\' && q === '"') i++; else if (q === '"' && (c === '$' && line[i + 1] === '(' || c === '`')) return false; continue; }
    if (c === '\\') { i++; continue; }
    if (c === '"' || c === "'") { q = c; continue; }
    if ('|&;<>`'.includes(c) || (c === '$' && line[i + 1] === '(') || c === '\n') return false;
  }
  return true;
}

/* ───────── tab completion ───────── */
/** the word under the caret: where it starts, its text, and whether it is the command (first word) */
export function wordAt(line: string, caret: number): { start: number; word: string; first: boolean } {
  let start = caret;
  while (start > 0 && !/[\s;|&<>()]/.test(line[start - 1])) start--;
  const before = line.slice(0, start);
  const first = !/\S/.test(before.replace(/.*[;|&(]/s, ''));
  return { start, word: line.slice(start, caret), first };
}

export function commonPrefix(list: string[]): string {
  if (!list.length) return '';
  let p = list[0];
  for (const s of list) while (!s.startsWith(p)) p = p.slice(0, -1);
  return p;
}

/**
 * Completes `prefix` against candidates (directories end in "/"). Returns the text to insert, whether
 * the word is now complete (add a space), and the matches to list when it is still ambiguous.
 */
export function complete(prefix: string, candidates: string[]): { insert: string; done: boolean; matches: string[] } {
  const matches = [...new Set(candidates.filter((c) => c.startsWith(prefix)))].sort();
  if (!matches.length) return { insert: '', done: false, matches };
  if (matches.length === 1) {
    const m = matches[0];
    return { insert: m.slice(prefix.length), done: !m.endsWith('/'), matches };
  }
  return { insert: commonPrefix(matches).slice(prefix.length), done: false, matches };
}

/** for a path word "dir/sub/na": the directory to list ("dir/sub/") and the name part ("na") */
export function splitPath(word: string): { dir: string; name: string } {
  const k = word.lastIndexOf('/');
  return k < 0 ? { dir: '', name: word } : { dir: word.slice(0, k + 1), name: word.slice(k + 1) };
}

/** lays names out in columns like `ls` does for a given width in characters */
export function columns(names: string[], width: number): string[] {
  if (!names.length) return [];
  const w = Math.min(width, Math.max(...names.map((n) => n.length)) + 2);
  const cols = Math.max(1, Math.floor(width / w));
  const rows = Math.ceil(names.length / cols);
  const out: string[] = [];
  for (let r = 0; r < rows; r++) {
    let line = '';
    for (let c = 0; c < cols; c++) { const n = names[c * rows + r]; if (n !== undefined) line += n.padEnd(w); }
    out.push(line.trimEnd());
  }
  return out;
}
