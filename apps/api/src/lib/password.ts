import { createHash, createHmac, pbkdf2Sync, randomBytes, scryptSync, timingSafeEqual } from 'crypto';

const KEY_LENGTH = 64;

/** Hash a plaintext password with a random 16-byte salt using scrypt. */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, KEY_LENGTH).toString('hex');
  return `${salt}:${derived}`;
}

/** Verify a plaintext password against stored `salt:hash` (64-byte or legacy 32-byte) in constant time. */
export function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex || !/^[0-9a-f]+$/i.test(expectedHex)) return false;

  const expected = Buffer.from(expectedHex, 'hex');
  if (expected.length === 0) return false;

  const scryptActual = scryptSync(password, salt, expected.length);
  if (scryptActual.length === expected.length && timingSafeEqual(scryptActual, expected)) {
    return true;
  }

  if (expected.length === 32) {
    for (const iterations of [100000, 10000, 1000]) {
      const pbkdf = pbkdf2Sync(password, salt, iterations, 32, 'sha256');
      if (timingSafeEqual(pbkdf, expected)) return true;
    }
    const shaSaltFirst = createHash('sha256').update(`${salt}:${password}`).digest();
    if (timingSafeEqual(shaSaltFirst, expected)) return true;
    const shaConcat = createHash('sha256').update(`${salt}${password}`).digest();
    if (timingSafeEqual(shaConcat, expected)) return true;
    const hmac = createHmac('sha256', salt).update(password).digest();
    if (timingSafeEqual(hmac, expected)) return true;
  }

  return false;
}
