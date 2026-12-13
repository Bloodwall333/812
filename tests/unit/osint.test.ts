import { describe, expect, it } from 'vitest';
import { apex, detect, detectTech, ent, inCidr, mergeGraph, normalize, pivotOf, reportHtml, riskScore, sourcesFor, type Graph } from '../../src/lib/osint';

describe('osint detect', () => {
  it('recognises every infrastructure type', () => {
    expect(detect('8.8.8.8')).toBe('ip');
    expect(detect('2001:4860:4860::8888')).toBe('ip');
    expect(detect('10.0.0.0/8')).toBe('netblock');
    expect(detect('AS15169')).toBe('asn');
    expect(detect('example.com.br')).toBe('domain');
    expect(detect('hxxps://evil[.]com/x')).toBe('url');
    expect(detect('44d88612fea8a8f36de82e1278abb02f')).toBe('hash');
    expect(detect('a'.repeat(64))).toBe('hash');
    expect(detect('cve-2021-44228')).toBe('cve');
    expect(detect('ops@empresa.com.br')).toBe('email-domain');
    expect(detect('999.1.1.1')).toBeNull();
    expect(detect('not a target')).toBeNull();
    expect(detect('localhost')).toBeNull();
  });
  it('keeps only the domain of an e-mail', () => {
    expect(normalize('Fulano@Empresa.com')).toEqual({ type: 'email-domain', value: 'empresa.com' });
    expect(normalize('as13335')).toEqual({ type: 'asn', value: 'AS13335' });
  });
  it('helpers', () => {
    expect(apex('a.b.example.co.uk')).toBe('example.co.uk');
    expect(apex('www.nmap.org')).toBe('nmap.org');
    expect(inCidr('45.33.32.156', '45.33.32.0/19')).toBe(true);
    expect(inCidr('45.33.64.1', '45.33.32.0/19')).toBe(false);
    expect(detectTech({ Server: 'cloudflare', 'X-Powered-By': 'PHP/8' }, '<link href="/wp-content/x.css"><script src="/_next/a.js">')).toEqual(expect.arrayContaining(['Cloudflare', 'PHP', 'WordPress', 'Next.js']));
    expect(pivotOf(ent('port', '1.2.3.4:22'))).toEqual({ type: 'ip', value: '1.2.3.4' });
    expect(pivotOf(ent('tech', 'nginx'))).toBeNull();
    expect(sourcesFor('ip', '8.8.8.8').length).toBeGreaterThanOrEqual(12);
    expect(sourcesFor('domain', 'x.com').length).toBeGreaterThanOrEqual(10);
    expect(sourcesFor('email-domain', 'x.com').length).toBeGreaterThanOrEqual(5);
  });
});

describe('osint risk', () => {
  it('is 0 with no signals and grows with evidence, capped at 100', () => {
    expect(riskScore([]).score).toBe(0);
    const mid = riskScore([{ ports: [22, 80] }, { missing: ['SPF', 'DMARC'] }]);
    expect(mid.score).toBe(4 + 6);
    expect(mid.reasons.length).toBe(2);
    const bad = riskScore([{ ports: [23, 445, 3389, 80], cves: 40 }, { greynoise: 'malicious' }, { threats: 2, listings: 5 }, { domainAgeDays: 3 }]);
    expect(bad.score).toBe(100);
    expect(riskScore([{ greynoise: 'malicious' }, { greynoise: 'benign' }]).score).toBe(30);
  });
});

describe('osint graph merge', () => {
  it('dedupes nodes and edges, drops self-loops and dangling links, merges data', () => {
    const root = ent('ip', '1.1.1.1', undefined, { root: true });
    let g: Graph = { nodes: [root], edges: [] };
    const a = ent('asn', 'AS13335'), d = ent('domain', 'one.one.one.one');
    g = mergeGraph(g, [a, d, ent('asn', 'as13335', 'Cloudflare')], [[root.id, a.id], [a.id, root.id], [root.id, d.id], [d.id, d.id], [root.id, 'ip:9.9.9.9']]);
    expect(g.nodes.map((n) => n.id)).toEqual(['ip:1.1.1.1', 'asn:as13335', 'domain:one.one.one.one']);
    expect(g.nodes[1].label).toBe('Cloudflare');
    expect(g.edges).toHaveLength(2);
    expect(mergeGraph(g, [a], [[a.id, root.id]])).toBe(g);
  });
  it('caps at 300 nodes', () => {
    const many = Array.from({ length: 400 }, (_, i) => ent('domain', `h${i}.example.com`));
    expect(mergeGraph({ nodes: [], edges: [] }, many, []).nodes).toHaveLength(300);
  });
  it('report escapes values', () => {
    const html = reportHtml({ input: '<x>', type: 'domain', at: 0, summary: null, findings: [], graph: { nodes: [], edges: [] } });
    expect(html).toContain('&lt;x&gt;');
    expect(html).not.toContain('<x>');
  });
});
