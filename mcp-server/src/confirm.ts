// Stateless confirmation tokens for cancel_order. Step 1 of the tool issues a token bound to one order and one
// customer email. Step 2 must present it. The token is an HMAC-SHA-256 signature over `orderId|email|expiry`, so it
// verifies on any Worker isolate with no shared storage, expires after five minutes, and cannot be reused for
// another order.

export const CONFIRM_TTL_MS = 5 * 60_000;

const enc = new TextEncoder();

function toBase64Url(bytes: ArrayBuffer): string {
  let s = '';
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sign(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return toBase64Url(await crypto.subtle.sign('HMAC', key, enc.encode(payload)));
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const payloadOf = (orderId: string, email: string, expiresAt: number) =>
  `${orderId.toLowerCase()}|${email.toLowerCase()}|${expiresAt}`;

export async function issueConfirmationToken(secret: string, orderId: string, email: string, now = Date.now()) {
  const expiresAt = now + CONFIRM_TTL_MS;
  const signature = await sign(secret, payloadOf(orderId, email, expiresAt));
  return { token: `${expiresAt}.${signature}`, expiresAt };
}

export type TokenCheck = { ok: true } | { ok: false; reason: 'malformed' | 'expired' | 'invalid' };

export async function verifyConfirmationToken(
  secret: string,
  token: string,
  orderId: string,
  email: string,
  now = Date.now(),
): Promise<TokenCheck> {
  const [expiry, signature, ...rest] = token.split('.');
  const expiresAt = Number(expiry);
  if (!expiry || !signature || rest.length > 0 || !Number.isSafeInteger(expiresAt)) return { ok: false, reason: 'malformed' };
  if (expiresAt < now) return { ok: false, reason: 'expired' };
  const expected = await sign(secret, payloadOf(orderId, email, expiresAt));
  return safeEqual(expected, signature) ? { ok: true } : { ok: false, reason: 'invalid' };
}
