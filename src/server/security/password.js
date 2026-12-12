// Password hashing with WebCrypto PBKDF2-SHA256.
// Cloudflare Workers cap PBKDF2 at 100,000 iterations, so that is the maximum we use.
const ITERATIONS = 100_000;
const KEY_BITS = 256;

const b64 = {
  enc: (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))),
  dec: (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)),
};

async function derive(password, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, KEY_BITS);
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt, ITERATIONS);
  return `pbkdf2$sha256$${ITERATIONS}$${b64.enc(salt)}$${b64.enc(hash)}`;
}

export function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function verifyPassword(password, stored) {
  try {
    const [scheme, alg, iter, salt, hash] = String(stored).split('$');
    if (scheme !== 'pbkdf2' || alg !== 'sha256') return false;
    const iterations = Number(iter);
    if (!Number.isInteger(iterations) || iterations < 1 || iterations > ITERATIONS) return false;
    const expected = b64.dec(hash);
    const actual = new Uint8Array(await derive(password, b64.dec(salt), iterations));
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

// Used to spend equal time when the account does not exist (prevents user enumeration via timing).
let dummyHash;
export async function burnPasswordCheck(password) {
  dummyHash ??= await hashPassword('dummy-password-for-timing');
  await verifyPassword(password, dummyHash);
}
