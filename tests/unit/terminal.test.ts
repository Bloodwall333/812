import { describe, expect, it } from 'vitest';
import { AnsiParser, applySgr, color256, complete, isSimple, lineText, promptPath, SentinelSplitter, splitArgs, wordAt, wrapCommand } from '../../src/lib/ansi';

describe('ANSI parser', () => {
  it('colors, split escapes and partial lines', () => {
    const p = new AnsiParser();
    let r = p.feed('a\x1b[3');
    expect(r.lines).toEqual([]);
    r = p.feed('1mred\x1b[0m b\nnext');
    expect(r.lines.length).toBe(1);
    expect(r.lines[0]).toEqual([{ t: 'a' }, { t: 'red', s: { fg: '#cd0000' } }, { t: ' b' }]);
    expect(lineText(p.partial())).toBe('next');
  });
  it('256/truecolor, CR rewrite, clear, OSC stripped', () => {
    expect(applySgr(undefined, '38;5;196')).toEqual({ fg: '#ff0000' });
    expect(color256(244)).toBe('#808080');
    expect(applySgr({ b: 1 }, '0')).toBeUndefined();
    const p = new AnsiParser();
    expect(p.feed('10%\r50%\r\n').lines.map(lineText)).toEqual(['50%']);
    expect(p.feed('x\n\x1b]0;title\x07y\x1b[H\x1b[2Jz\n')).toEqual({ lines: [[{ t: 'z' }]], clear: true });
  });
});

describe('sentinel', () => {
  it('splits text and done markers across chunks', () => {
    const s = new SentinelSplitter();
    expect(s.feed('hi\n\x1e')).toEqual(['hi\n']);
    expect(s.feed('\x1f0;/data/h')).toEqual([]);
    expect(s.feed('ome\x1eafter')).toEqual([{ code: 0, cwd: '/data/home' }, 'after']);
  });
  it('wraps commands with quoting', () => {
    const w = wrapCommand("echo 'x'");
    expect(w.startsWith(`__C='echo '\\''x'\\'''\n`)).toBe(true);
    expect(w).toContain('<"$VOID_IN"');
    expect(wrapCommand('ls', false)).not.toContain('VOID_IN');
  });
  it('prompt path', () => {
    expect(promptPath('/h', '/h')).toBe('~');
    expect(promptPath('/h/a', '/h')).toBe('~/a');
    expect(promptPath('/sdcard', '/h')).toBe('/sdcard');
  });
});

describe('command line + completion', () => {
  it('args and simplicity', () => {
    expect(splitArgs(`curl -H "A: b" 'x y' z\\ w`)).toEqual(['curl', '-H', 'A: b', 'x y', 'z w']);
    expect(isSimple('curl https://a.com?x=1')).toBe(true);
    expect(isSimple('curl a | grep b')).toBe(false);
    expect(isSimple('echo "a|b"')).toBe(true);
  });
  it('completes', () => {
    expect(wordAt('ls do', 5)).toEqual({ start: 3, word: 'do', first: false });
    expect(wordAt('gr', 2).first).toBe(true);
    expect(complete('do', ['docs/', 'downloads/', 'x'])).toEqual({ insert: '', done: false, matches: ['docs/', 'downloads/'] });
    expect(complete('dow', ['docs/', 'downloads/'])).toEqual({ insert: 'nloads/', done: false, matches: ['downloads/'] });
    expect(complete('gr', ['grep', 'gzip']).insert).toBe('ep');
    expect(complete('gr', ['grep']).done).toBe(true);
  });
});
