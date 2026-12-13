import { describe, expect, it } from 'vitest';
import { count, layout, parse, stringify } from '../../src/screens/MindMap';

describe('mindmap', () => {
  it('parses indentation into a tree and back', () => {
    const t = parse('A\n  B\n    C\n  D');
    expect(count(t)).toBe(4);
    expect(t.kids.map((k) => k.t)).toEqual(['B', 'D']);
    expect(parse(stringify(t)).kids[0].kids[0].t).toBe('C');
  });
  it('wraps several roots and lays out parents between children', () => {
    expect(parse('X\nY').t).toBe('Mapa');
    const { boxes } = layout(parse('A\n  B\n  C'));
    const [a, b, c] = boxes;
    expect(a.y).toBe((b.y + c.y) / 2);
  });
  it('hides folded branches', () => {
    const t = parse('A\n  B\n    C'); t.kids[0].fold = true;
    expect(layout(t).boxes.length).toBe(2);
  });
});

import { fromCurl, toCurl, parseHeaders } from '../../src/screens/Requests';
describe('requests', () => {
  it('imports a browser curl and round-trips', () => {
    const r = fromCurl(`curl 'https://a.com/x' -H 'Accept: application/json' -H 'X-A: b:c' --data-raw '{"a":1}'`)!;
    expect(r.m).toBe('POST'); expect(r.u).toBe('https://a.com/x'); expect(parseHeaders(r.hs)['X-A']).toBe('b:c');
    expect(fromCurl(toCurl(r))!.body).toBe('{"a":1}');
    expect(fromCurl('hello')).toBeNull();
  });
});
