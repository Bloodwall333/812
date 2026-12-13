import { describe, expect, it } from 'vitest';
import { cleanTitle, lineAt, parseLrc, pickWinner, scoreCandidate, splitArtistTitle, type Candidate } from '../../src/lib/lyrics';
import { crossfadePlan, fadeGains, fadeProgress, fromFilename, id3Size, parseID3 } from '../../src/lib/music';

describe('LRC', () => {
  it('parses stamps, hundredths and milliseconds, sorted', () => {
    const l = parseLrc('[ar:Someone]\n[00:12.50]Second\n[00:01.00]First\n[01:02.123]Third');
    expect(l).toEqual([{ t: 1, text: 'First' }, { t: 12.5, text: 'Second' }, { t: 62.123, text: 'Third' }]);
  });
  it('expands several stamps on one line (a chorus written once)', () => {
    const l = parseLrc('[00:10.00][00:30.00]Chorus\n[00:20.00]Verse');
    expect(l.map((x) => [x.t, x.text])).toEqual([[10, 'Chorus'], [20, 'Verse'], [30, 'Chorus']]);
  });
  it('applies [offset] (positive = earlier) and never goes negative', () => {
    const l = parseLrc('[offset:+500]\n[00:00.20]a\n[00:05.00]b');
    expect(l).toEqual([{ t: 0, text: 'a' }, { t: 4.5, text: 'b' }]);
    expect(parseLrc('[offset:-1000]\n[00:01.00]x')[0].t).toBe(2);
  });
  it('keeps one blank per instrumental gap, drops a leading blank and word stamps', () => {
    const l = parseLrc('[00:00.00]\n[00:01.00]<00:01.00>Hello <00:01.50>world\n[00:04.00]\n[00:05.00]\n[00:09.00]Back');
    expect(l).toEqual([{ t: 1, text: 'Hello world' }, { t: 4, text: '' }, { t: 9, text: 'Back' }]);
  });
  it('accepts mm:ss without fraction and m:ss:xx', () => {
    expect(parseLrc('[1:05]x\n[02:03:40]y').map((x) => x.t)).toEqual([65, 123.4]);
  });
  it('finds the line being sung', () => {
    const l = parseLrc('[00:01.00]a\n[00:05.00]b\n[00:09.00]c');
    expect([0.5, 1, 4.99, 5, 100].map((t) => lineAt(l, t))).toEqual([-1, 0, 0, 1, 2]);
    expect(lineAt([], 3)).toBe(-1);
  });
});

describe('lyrics ranking', () => {
  const synced = (o: Partial<Candidate>): Candidate => ({ trackName: 'One More Time', artistName: 'Daft Punk', duration: 320, syncedLyrics: '[00:01.00]One more time', plainLyrics: 'One more time', ...o });
  const q = { title: 'One More Time', artist: 'Daft Punk', duration: 320 };
  it('cleans upload noise from titles', () => {
    expect(cleanTitle('Song (Official Video) [HD]')).toBe('Song');
    expect(cleanTitle('Song (feat. Someone)')).toBe('Song');
    expect(cleanTitle('Song - 2011 Remaster')).toBe('Song');
    expect(splitArtistTitle('Daft Punk - One More Time')).toEqual({ artist: 'Daft Punk', title: 'One More Time' });
  });
  it('prefers synced lyrics of the matching length', () => {
    const plainOnly: Candidate = { ...synced({}), syncedLyrics: null };
    const w = pickWinner([plainOnly, synced({ duration: 321 })], q);
    expect(w?.synced).toBe(true);
    expect(w?.lines[0].text).toBe('One more time');
  });
  it('picks the closest duration among synced sheets', () => {
    const near = synced({ duration: 319, syncedLyrics: '[00:01.00]near' });
    const far = synced({ duration: 330, syncedLyrics: '[00:01.00]far' });
    expect(pickWinner([far, near], q)?.lines[0].text).toBe('near');
  });
  it('a synced sheet from another cut is not used as synced', () => {
    const w = pickWinner([synced({ duration: 225 })], q);
    expect(w?.synced).toBe(false); // falls back to its plain words
    expect(pickWinner([synced({ duration: 225, plainLyrics: null })], q)).toBeNull();
  });
  it('rejects other songs and understands "Artist - Title" uploads', () => {
    expect(scoreCandidate(synced({ trackName: 'Around the World' }), q)).toBe(-Infinity);
    const upload = { title: 'Daft Punk - One More Time', artist: 'some uploader', duration: 320 };
    expect(scoreCandidate(synced({}), upload)).toBeGreaterThan(130);
    expect(pickWinner([], q)).toBeNull();
  });
  it('reports instrumentals', () => {
    expect(pickWinner([{ trackName: 'One More Time', artistName: 'Daft Punk', duration: 320, instrumental: true }], q)?.instrumental).toBe(true);
  });
});

/** a tiny ID3v2.3 tag: TIT2 (latin1), TPE1 (UTF-16 with BOM), APIC (jpeg) */
function frame(id: string, body: number[]) { const n = body.length; return [...id].map((c) => c.charCodeAt(0)).concat([n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255, 0, 0], body); }
function tag(frames: number[], ver = 3) {
  const n = frames.length + 8; // + padding
  return Uint8Array.from([0x49, 0x44, 0x33, ver, 0, 0, (n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127, ...frames, 0, 0, 0, 0, 0, 0, 0, 0, 0xff, 0xfb]);
}
const latin = (s: string) => [...s].map((c) => c.charCodeAt(0));
const utf16 = (s: string) => [0xff, 0xfe, ...[...s].flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8])];

describe('ID3', () => {
  it('reads title, artist and cover from a v2.3 tag', () => {
    const jpeg = [0xff, 0xd8, 0xff, 0xe0, 1, 2, 3];
    const b = tag([
      ...frame('TIT2', [0, ...latin('Canção')]),
      ...frame('TPE1', [1, ...utf16('Ana Frango')]),
      ...frame('APIC', [0, ...latin('image/jpeg'), 0, 3, ...latin('capa'), 0, ...jpeg]),
    ]);
    expect(id3Size(b)).toBe(b.length - 2);
    const t = parseID3(b);
    expect(t.title).toBe('Canção');
    expect(t.artist).toBe('Ana Frango');
    expect(t.pic?.mime).toBe('image/jpeg');
    expect([...t.pic!.data]).toEqual(jpeg);
  });
  it('reads v2.4 (syncsafe frame sizes, UTF-8) and a UTF-16 picture description', () => {
    const ss = (n: number) => [(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127];
    const f4 = (id: string, body: number[]) => [...latin(id), ...ss(body.length), 0, 0, ...body];
    const title = [...new TextEncoder().encode('Ölá')];
    const png = [0x89, 0x50, 0x4e, 0x47];
    const b = tag([...f4('TIT2', [3, ...title]), ...f4('APIC', [1, ...latin('image/png'), 0, 3, ...utf16('d'), 0, 0, ...png])], 4);
    const t = parseID3(b);
    expect(t.title).toBe('Ölá');
    expect([...t.pic!.data]).toEqual(png);
  });
  it('no tag, no crash; file names fill in', () => {
    expect(parseID3(Uint8Array.from([0xff, 0xfb, 0, 0]))).toEqual({});
    expect(id3Size(Uint8Array.from([1, 2, 3]))).toBe(0);
    expect(fromFilename('03 - Artista - Música_boa.mp3')).toEqual({ artist: 'Artista', title: 'Música boa' });
    expect(fromFilename('so_um_titulo.flac')).toEqual({ title: 'so um titulo' });
  });
});

describe('crossfade', () => {
  it('starts len seconds before the end, scaled by speed', () => {
    expect(crossfadePlan(200, 6)).toEqual({ start: 194, span: 6 });
    expect(crossfadePlan(200, 6, 1.25)).toEqual({ start: 192.5, span: 7.5 });
  });
  it('short tracks fade over at most a third; off or unknown length → no plan', () => {
    expect(crossfadePlan(9, 12)).toEqual({ start: 6, span: 3 });
    expect(crossfadePlan(200, 0)).toBeNull();
    expect(crossfadePlan(Infinity, 6)).toBeNull();
    expect(crossfadePlan(NaN, 6)).toBeNull();
    expect(crossfadePlan(1, 6)).toBeNull();
  });
  it('progress and equal-power gains', () => {
    const plan = crossfadePlan(100, 10)!;
    expect(fadeProgress(80, plan)).toBe(0);
    expect(fadeProgress(95, plan)).toBe(0.5);
    expect(fadeProgress(120, plan)).toBe(1);
    const g = fadeGains(0.5);
    expect(g.out).toBeCloseTo(Math.SQRT1_2);
    expect(g.out ** 2 + g.in ** 2).toBeCloseTo(1);
    expect(fadeGains(0)).toEqual({ out: 1, in: 0 });
    expect(fadeGains(2).in).toBe(1);
  });
});
