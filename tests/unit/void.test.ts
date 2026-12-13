import { describe, expect, it } from 'vitest';
import { findTools, toolById } from '../../src/lib/tools';
import * as vfs from '../../src/lib/vfs';

describe('Void tools', () => {
  it('search ranks IP tools first and folds accents', () => {
    const ids = findTools('ip').slice(0, 3).map((t) => t.id);
    expect(ids).toContain('ip');
    expect(ids).toContain('myip');
    expect(findTools('seguranca').length).toBeGreaterThan(2);
    expect(findTools('zzzz')).toEqual([]);
  });
  it('local tools give exact results', async () => {
    const b = await toolById('b64')!.run({ t: 'olá', m: 'Codificar' });
    expect(b).toEqual({ kind: 'text', text: 'b2zDoQ==' });
    expect(await toolById('b64')!.run({ t: 'b2zDoQ==', m: 'Decodificar' })).toEqual({ kind: 'text', text: 'olá' });
    const h = await toolById('hash')!.run({ t: 'abc' });
    expect(h.kind === 'rows' && h.rows[1][1]).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    await expect(toolById('json')!.run({ t: '{x', m: 'Indentar' })).rejects.toThrow();
    const c = await toolById('color')!.run({ c: '#0a84ff' });
    expect(c.kind === 'rows' && c.rows[1][1]).toBe('rgb(10, 132, 255)');
  });
  it('vfs keeps files, folders and unique names (browser fallback)', async () => {
    localStorage.clear();
    await vfs.ensure();
    await vfs.writeText('docs/a.md', '# oi');
    expect(await vfs.readText('docs/a.md')).toBe('# oi');
    expect(await vfs.freeName('docs', 'a.md')).toBe('a (2).md');
    await vfs.rename('docs/a.md', 'docs/b.md');
    expect((await vfs.list('docs')).map((e) => e.name)).toEqual(['b.md']);
    await vfs.remove('docs', true);
    expect((await vfs.list('')).some((e) => e.name === 'docs')).toBe(false);
  });
});
