import { Browser } from '@capacitor/browser';
import { isNative } from './native';

/*
 * OAuth 2.0 authorization-code flow for a public client (no secret in the app), with PKCE (RFC 7636).
 * The provider sends the browser back to app812://oauth, a scheme the Android manifest already routes
 * to this app; App.tsx hands that URL to completeOAuth in ux.ts. A `state` nonce ties the answer to
 * the request. If Android killed the app while the browser was open, the pending request survives
 * in localStorage and the code is redeemed when the app comes back.
 */
export const REDIRECT = 'app812://oauth';
const PENDING = 'misanthropy.oauth.pending';

export interface Pending { net: string; state: string; verifier: string; extra: Record<string, string>; at: number }

const b64url = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = (n: number) => b64url(crypto.getRandomValues(new Uint8Array(n)));

export async function pkce() {
  const verifier = random(48); // 64 chars, inside RFC 7636's 43–128
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  return { verifier, challenge };
}

let waiter: { resolve: (r: { code: string; pending: Pending }) => void; reject: (e: Error) => void } | null = null;
let closeSub: Promise<{ remove: () => Promise<void> }> | null = null;

/** Opens the provider's consent page; resolves with the code once the app is called back. */
export async function authorize(net: string, url: (p: { state: string; challenge: string; redirect: string }) => string, extra: Record<string, string> = {}) {
  waiter?.reject(new Error('Outra autorização foi iniciada'));
  const { verifier, challenge } = await pkce();
  const state = random(16);
  localStorage.setItem(PENDING, JSON.stringify({ net, state, verifier, extra, at: Date.now() } satisfies Pending));
  const done = new Promise<{ code: string; pending: Pending }>((resolve, reject) => { waiter = { resolve, reject }; });
  if (isNative) {
    // the person closed the browser without finishing: give up instead of waiting forever
    closeSub ??= Browser.addListener('browserFinished', () => {
      setTimeout(() => { if (waiter) { waiter.reject(new Error('Autorização cancelada')); waiter = null; } }, 1500);
    });
    await Browser.open({ url: url({ state, challenge, redirect: REDIRECT }), toolbarColor: '#000000' });
  } else window.open(url({ state, challenge, redirect: REDIRECT }), '_blank', 'noopener');
  return done;
}

/** The provider called app812://oauth back. Returns the code when nobody is waiting (app was restarted). */
export function handleRedirect(href: string): { code: string; pending: Pending } | null {
  if (isNative) Browser.close().catch(() => {});
  const q = new URLSearchParams(href.split('?')[1]?.split('#')[0] ?? '');
  let p: Pending | null = null;
  try { p = JSON.parse(localStorage.getItem(PENDING) || 'null'); } catch { /* corrupt */ }
  localStorage.removeItem(PENDING);
  const fail = (m: string) => { if (waiter) { waiter.reject(new Error(m)); waiter = null; } return null; };
  if (!p || q.get('state') !== p.state) return fail('Resposta de autorização inválida: o state não confere');
  if (Date.now() - p.at > 15 * 60e3) return fail('Autorização expirou, tente de novo');
  const err = q.get('error');
  if (err) return fail(err === 'access_denied' ? 'Você recusou o acesso' : 'Autorização recusada: ' + (q.get('error_description') ?? err));
  const code = q.get('code');
  if (!code) return fail('O provedor não devolveu o código de autorização');
  if (waiter) { waiter.resolve({ code, pending: p }); waiter = null; return null; }
  return { code, pending: p };
}
