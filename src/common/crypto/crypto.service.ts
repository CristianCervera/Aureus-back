import { Inject, Injectable } from '@nestjs/common';
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { ENV, type AppEnv } from '../../config/env.js';

const VERSION = 'v1';
const DEK_CACHE_TTL_MS = 5 * 60 * 1000;

/**
 * Envelope encryption:
 *  - A master key (KEK, DATA_ENCRYPTION_KEY) lives only in the environment.
 *  - Every user owns a random 256-bit data key (DEK), stored wrapped by the KEK.
 *  - Every sensitive field (amounts, descriptions, e-mail, name...) is encrypted
 *    with AES-256-GCM using the owner's DEK. A database dump alone is useless.
 *  - Deleting the user deletes the DEK, which crypto-shreds every leftover copy
 *    (backups included).
 */
@Injectable()
export class CryptoService {
  private readonly dekCache = new Map<string, { key: Buffer; expires: number }>();

  constructor(@Inject(ENV) private readonly env: AppEnv) {}

  // ---- low level AES-GCM ----
  encryptWithKey(plain: string, key: Buffer, aad?: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    if (aad) cipher.setAAD(Buffer.from(aad, 'utf8'));
    const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return [VERSION, iv.toString('base64'), tag.toString('base64'), ct.toString('base64')].join(':');
  }

  decryptWithKey(payload: string, key: Buffer, aad?: string): string {
    const [version, ivB64, tagB64, ctB64] = payload.split(':');
    if (version !== VERSION || !ivB64 || !tagB64 || ctB64 === undefined) {
      throw new Error('Invalid ciphertext');
    }
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64'));
    if (aad) decipher.setAAD(Buffer.from(aad, 'utf8'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(ctB64, 'base64')), decipher.final()]).toString('utf8');
  }

  // ---- system level (KEK) ----
  encryptSystem(plain: string, aad?: string): string {
    return this.encryptWithKey(plain, this.env.DATA_ENCRYPTION_KEY, aad);
  }

  decryptSystem(payload: string, aad?: string): string {
    return this.decryptWithKey(payload, this.env.DATA_ENCRYPTION_KEY, aad);
  }

  // ---- user data keys ----
  generateWrappedDek(userId: string): string {
    return this.encryptSystem(randomBytes(32).toString('base64'), `dek:${userId}`);
  }

  unwrapDek(userId: string, wrapped: string): Buffer {
    const now = Date.now();
    const cached = this.dekCache.get(userId);
    if (cached && cached.expires > now) return cached.key;
    const key = Buffer.from(this.decryptSystem(wrapped, `dek:${userId}`), 'base64');
    this.dekCache.set(userId, { key, expires: now + DEK_CACHE_TTL_MS });
    if (this.dekCache.size > 5000) this.pruneCache(now);
    return key;
  }

  forgetDek(userId: string): void {
    const c = this.dekCache.get(userId);
    if (c) c.key.fill(0);
    this.dekCache.delete(userId);
  }

  private pruneCache(now: number) {
    for (const [k, v] of this.dekCache) if (v.expires <= now) this.dekCache.delete(k);
  }

  // ---- hashing ----
  /** Deterministic keyed hash (blind index) used to look up encrypted values. */
  blindIndex(value: string, context: string): string {
    return createHmac('sha256', this.env.HMAC_KEY).update(`${context}:${value}`).digest('base64url');
  }

  /** Per-user keyed hash, e.g. to detect duplicated transactions without revealing them. */
  userHmac(dek: Buffer, value: string): string {
    return createHmac('sha256', dek).update(value).digest('base64url');
  }

  sha256(value: string | Buffer): string {
    return createHash('sha256').update(value).digest('base64url');
  }

  randomToken(bytes = 48): string {
    return randomBytes(bytes).toString('base64url');
  }

  safeEqual(a: string, b: string): boolean {
    const ab = Buffer.from(a);
    const bb = Buffer.from(b);
    return ab.length === bb.length && timingSafeEqual(ab, bb);
  }
}
