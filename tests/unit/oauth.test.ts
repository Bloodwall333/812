import { describe, expect, it } from 'vitest';
import { handleRedirect, pkce } from '../../src/lib/oauth';

describe('oauth', () => {
  it('PKCE verifier is RFC 7636 sized and the challenge is its S256 hash', async () => {
    const { verifier, challenge } = await pkce();
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43,128}$/);
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    expect(challenge).toBe(btoa(String.fromCharCode(...h)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''));
  });
  it('redeems only an answer whose state matches the pending request, once', () => {
    localStorage.setItem('misanthropy.oauth.pending', JSON.stringify({ net: 'x', state: 'abc', verifier: 'v', extra: {}, at: Date.now() }));
    expect(handleRedirect('app812://oauth?state=nope&code=1')).toBeNull();
    localStorage.setItem('misanthropy.oauth.pending', JSON.stringify({ net: 'x', state: 'abc', verifier: 'v', extra: {}, at: Date.now() }));
    expect(handleRedirect('app812://oauth?state=abc&code=XYZ')?.code).toBe('XYZ');
    expect(handleRedirect('app812://oauth?state=abc&code=XYZ')).toBeNull(); // consumed
  });
  it('a denied consent is not a code', () => {
    localStorage.setItem('misanthropy.oauth.pending', JSON.stringify({ net: 'x', state: 's', verifier: 'v', extra: {}, at: Date.now() }));
    expect(handleRedirect('app812://oauth?state=s&error=access_denied')).toBeNull();
  });
});
