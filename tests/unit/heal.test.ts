import { describe, expect, it, vi } from 'vitest';
import {
  CACHE_KEYS, CHUNK_FLAG, PROTECTED_KEYS, classify, isChunkError, isProtectedKey, pruneCaches, reloadForChunk,
  scrubCorruptCaches, unlockStuckOverlay,
} from '../../src/lib/heal';
import { isTransientHttpError, retryDelay, shouldRetry } from '../../src/lib/native';

/** a Map-backed Storage, so tests never depend on happy-dom's quota */
function mem(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return {
    m,
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => { m.set(k, String(v)); },
    removeItem: (k: string) => { m.delete(k); },
  };
}

describe('classify', () => {
  const quota = Object.assign(new Error('The quota has been exceeded.'), { name: 'QuotaExceededError' });
  it.each([
    [new TypeError('Failed to fetch dynamically imported module: https://x/assets/Notes-abc.js'), 'chunk'],
    [new Error('Importing a module script failed.'), 'chunk'],
    [Object.assign(new Error('Loading chunk 7 failed'), { name: 'ChunkLoadError' }), 'chunk'],
    [quota, 'quota'],
    [Object.assign(new Error('x'), { code: 22 }), 'quota'],
    [new TypeError('Failed to fetch'), 'network'],
    [new Error('Tempo esgotado'), 'network'],
    [Object.assign(new Error('aborted'), { name: 'AbortError' }), 'network'],
    [Object.assign(new Error('"Share" plugin is not implemented on web'), { code: 'UNIMPLEMENTED' }), 'native'],
    [Object.assign(new Error('boom'), { name: 'CapacitorException' }), 'native'],
    [new SyntaxError('Unexpected token < in JSON at position 0'), 'json'],
    [new TypeError("Cannot read properties of undefined (reading 'map')"), 'render'],
    [new Error('something else'), 'other'],
    [null, 'other'],
  ])('%s → %s', (err, kind) => { expect(classify(err)).toBe(kind); });
  it('a chunk failure is not mistaken for a plain network error', () => {
    expect(isChunkError(new TypeError('Failed to fetch'))).toBe(false);
    expect(classify(new TypeError('Failed to fetch dynamically imported module'))).toBe('chunk');
  });
});

describe('quota pruning', () => {
  const user: Record<string, string> = {
    '812.state.v1': JSON.stringify({ settings: {}, notes: [{ id: 'n', body: 'x'.repeat(5000) }] }),
    '812.state.v1.bak': '{"settings":{}}',
    '812.state.savedAt': '123',
    'misanthropy.auth': '{"access_token":"t"}',
    'misanthropy.ux.accounts': '{"tg":{"token":"x"}}',
    'misanthropy.ux.threads': '[]',
    'misanthropy.music.likes': '["a"]',
    'misanthropy.clips.saved': '[{"id":"c"}]',
    'misanthropy.clips.v3': JSON.stringify({ feed: 'z'.repeat(9000) }),
    'misanthropy.chat.v1': '{}',
    'misanthropy.vfs': JSON.stringify({ 'docs/big.txt': { d: 'y'.repeat(20000), b: false, t: 1 } }),
    'misanthropy.void.map': 'Projeto',
    'misanthropy.lang': 'pt',
    '812.perf.tier': 'lite',
  };
  const caches: Record<string, string> = {
    'misanthropy.music.mix': JSON.stringify({ feed: 'z'.repeat(9000) }),
    'misanthropy.pub.v1': JSON.stringify({ msgs: Array(50).fill('m') }),
    '812.previews': '[["u","p"]]',
    'misanthropy.music.tracks': JSON.stringify({ a: { id: 'a', title: 'Liked' }, b: { id: 'b', title: 'x'.repeat(3000) } }),
  };

  it('frees cache space and never touches user keys', () => {
    const s = mem({ ...user, ...caches });
    const freed = pruneCaches(s);
    expect(freed).toBeGreaterThan(9000);
    for (const [k, v] of Object.entries(user)) expect(s.getItem(k)).toBe(v);
    expect(s.getItem('misanthropy.music.mix')).toBeNull();
    expect(s.getItem('misanthropy.pub.v1')).toBeNull();
    // liked tracks keep their metadata (the likes list needs it); the rest goes
    expect(JSON.parse(s.getItem('misanthropy.music.tracks')!)).toEqual({ a: { id: 'a', title: 'Liked' } });
  });
  it('skips the key being written', () => {
    const s = mem({ ...caches });
    pruneCaches(s, 'misanthropy.music.mix');
    expect(s.getItem('misanthropy.music.mix')).toBe(caches['misanthropy.music.mix']);
  });
  it('cache and protected lists never overlap', () => {
    for (const k of CACHE_KEYS) expect(isProtectedKey(k)).toBe(false);
    for (const k of PROTECTED_KEYS) expect(isProtectedKey(k)).toBe(true);
    for (const k of Object.keys(user)) expect(isProtectedKey(k) || !(CACHE_KEYS as readonly string[]).includes(k)).toBe(true);
  });
  it('drops only cache keys with unreadable JSON', () => {
    const s = mem({ ...user, '812.state.v1': '{broken', 'misanthropy.pub.v1': '{broken', '812.previews': '[]' });
    expect(scrubCorruptCaches(s)).toEqual(['misanthropy.pub.v1']);
    expect(s.getItem('812.state.v1')).toBe('{broken'); // user store is repaired by the store/backup path, not deleted
    expect(s.getItem('812.previews')).toBe('[]');
  });
});

describe('chunk reload guard', () => {
  it('reloads once, then refuses inside the window (no loop), then allows again later', () => {
    const s = mem();
    const reload = vi.fn();
    let t = 1_000_000;
    const now = () => t;
    expect(reloadForChunk({ session: s, reload, now })).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(s.getItem(CHUNK_FLAG)).toBe(String(1_000_000));
    t += 5_000; // the reload came back and failed again
    expect(reloadForChunk({ session: s, reload, now })).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
    t += 120_000;
    expect(reloadForChunk({ session: s, reload, now })).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });
  it('never reloads when sessionStorage is unusable', () => {
    const reload = vi.fn();
    const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    expect(reloadForChunk({ session: broken, reload })).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('http retry policy', () => {
  it('retries GET/HEAD once on network errors, timeouts and 5xx', () => {
    expect(shouldRetry('GET', 0, { error: new TypeError('Failed to fetch') })).toBe(true);
    expect(shouldRetry('GET', 0, { error: new Error('Tempo esgotado') })).toBe(true);
    expect(shouldRetry('HEAD', 0, { error: Object.assign(new Error('x'), { name: 'AbortError' }) })).toBe(true);
    expect(shouldRetry('GET', 0, { status: 503 })).toBe(true);
    expect(shouldRetry('GET', 1, { status: 503 })).toBe(false); // only once
  });
  it('never retries writes, 4xx, 501 or bad bodies', () => {
    for (const m of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      expect(shouldRetry(m, 0, { error: new TypeError('Failed to fetch') })).toBe(false);
      expect(shouldRetry(m, 0, { status: 502 })).toBe(false);
    }
    expect(shouldRetry('GET', 0, { status: 404 })).toBe(false);
    expect(shouldRetry('GET', 0, { status: 429 })).toBe(false);
    expect(shouldRetry('GET', 0, { status: 501 })).toBe(false);
    expect(shouldRetry('GET', 0, { status: 200 })).toBe(false);
    expect(shouldRetry('GET', 0, { error: new SyntaxError('Unexpected token') })).toBe(false);
    expect(shouldRetry('GET', 0, { error: Object.assign(new SyntaxError('Unexpected token <'), { status: 502 }) })).toBe(true);
    expect(isTransientHttpError(new Error('Sem conexão'))).toBe(false);
  });
  it('jitters between 250 and 750 ms', () => {
    expect(retryDelay(() => 0)).toBe(250);
    expect(retryDelay(() => 0.999)).toBeLessThanOrEqual(750);
  });
  it('http() retries a failed GET once and fails fast offline', async () => {
    const { http } = await import('../../src/lib/native');
    vi.useFakeTimers();
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(new Response('{"ok":1}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const p = http('https://example.test/a', { json: true });
    await vi.advanceTimersByTimeAsync(1000);
    await expect(p).resolves.toMatchObject({ status: 200, data: { ok: 1 } });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    fetchMock.mockReset().mockRejectedValue(new TypeError('Failed to fetch'));
    const post = http('https://example.test/b', { method: 'POST', body: 'x' });
    await expect(post).rejects.toThrow('Failed to fetch');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const spy = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    fetchMock.mockReset();
    await expect(http('https://example.test/c')).rejects.toThrow('Sem conexão');
    expect(fetchMock).not.toHaveBeenCalled();
    spy.mockRestore();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
});

describe('stuck overlay', () => {
  it('unlocks scroll/touch only when no sheet is open', () => {
    document.body.style.overflow = 'hidden';
    document.body.style.pointerEvents = 'none';
    const sheet = document.createElement('div');
    sheet.setAttribute('role', 'dialog');
    document.body.append(sheet);
    expect(unlockStuckOverlay()).toBe(false);
    expect(document.body.style.overflow).toBe('hidden');
    sheet.remove();
    expect(unlockStuckOverlay()).toBe(true);
    expect(document.body.style.overflow).toBe('');
    expect(document.body.style.pointerEvents).toBe('');
    expect(unlockStuckOverlay()).toBe(false);
  });
});

describe('store load repair', () => {
  const load = async () => { vi.resetModules(); return import('../../src/lib/store'); };
  it('falls back to the local backup when the main copy is corrupt', async () => {
    localStorage.clear();
    localStorage.setItem('812.state.v1', '{"settings":{"name":"A"'); // truncated write
    localStorage.setItem('812.state.v1.bak', JSON.stringify({ settings: { name: 'Bia' } }));
    const s = await load();
    expect(s.storeLoadIssue()).toBe('backup');
    expect(s.getState().settings.name).toBe('Bia');
    expect(localStorage.getItem('812.state.v1')).toContain('Bia'); // main copy repaired
  });
  it('with no readable copy: defaults, flagged, and every durable copy counts as newer', async () => {
    localStorage.clear();
    localStorage.setItem('812.state.v1', 'null');
    localStorage.setItem('812.state.savedAt', String(Date.now()));
    const s = await load();
    expect(s.storeLoadIssue()).toBe('reset');
    expect(s.lastSavedAt()).toBe(0);
  });
  it('a clean load reports nothing', async () => {
    localStorage.clear();
    localStorage.setItem('812.state.v1', JSON.stringify({ settings: { name: 'C' } }));
    const s = await load();
    expect(s.storeLoadIssue()).toBeNull();
    expect(s.getState().settings.name).toBe('C');
    localStorage.clear();
  });
});
