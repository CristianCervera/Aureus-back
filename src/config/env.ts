/**
 * Strict environment validation. The app refuses to start if any security
 * critical value is missing or weak, so a misconfigured deploy fails loudly
 * instead of running with insecure defaults.
 */
export interface AppEnv {
  NODE_ENV: 'development' | 'production' | 'test';
  PORT: number;
  CORS_ORIGINS: string[];
  TRUST_PROXY: number;
  DATABASE_URL: string;
  DATABASE_SSL: boolean;
  JWT_ACCESS_SECRET: string;
  JWT_ACCESS_TTL: number;
  REFRESH_TTL_DAYS: number;
  DATA_ENCRYPTION_KEY: Buffer;
  HMAC_KEY: Buffer;
  PASSWORD_PEPPER: Buffer;
  SUPERADMIN_EMAIL?: string;
  SUPERADMIN_PASSWORD?: string;
  MAX_UPLOAD_MB: number;
  WEB_DIR: string;
}

function required(raw: Record<string, unknown>, key: string): string {
  const v = raw[key];
  if (typeof v !== 'string' || v.trim() === '') {
    throw new Error(`Missing required environment variable ${key}`);
  }
  return v.trim();
}

function key32(raw: Record<string, unknown>, name: string): Buffer {
  const buf = Buffer.from(required(raw, name), 'base64');
  if (buf.length !== 32) {
    throw new Error(
      `${name} must be 32 random bytes encoded in base64 (generate with: openssl rand -base64 32)`,
    );
  }
  return buf;
}

export function validateEnv(raw: Record<string, unknown>): AppEnv {
  const nodeEnv = (raw.NODE_ENV as AppEnv['NODE_ENV']) ?? 'development';
  const jwtSecret = required(raw, 'JWT_ACCESS_SECRET');
  if (jwtSecret.length < 43) {
    throw new Error('JWT_ACCESS_SECRET must be at least 43 characters long (256 bits)');
  }
  const keys = ['DATA_ENCRYPTION_KEY', 'HMAC_KEY', 'PASSWORD_PEPPER', 'JWT_ACCESS_SECRET'];
  const values = keys.map((k) => required(raw, k));
  if (new Set(values).size !== values.length) {
    throw new Error('Each secret (encryption, HMAC, pepper, JWT) must be different');
  }
  // Render exposes the public URL of the service as RENDER_EXTERNAL_URL.
  const fallbackOrigin = (raw.RENDER_EXTERNAL_URL as string | undefined)?.trim() || 'http://localhost:4200';
  const configured = String(raw.CORS_ORIGINS ?? '').trim();
  const origins = (configured || fallbackOrigin)
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  if (nodeEnv === 'production') {
    const bad = origins.filter((o) => !/^https:\/\/[^/\s]+$/.test(o));
    if (bad.length) {
      throw new Error(
        `In production every CORS origin must look like https://host (got: ${bad.join(', ')}). ` +
          'Fix CORS_ORIGINS or leave it empty to use RENDER_EXTERNAL_URL.',
      );
    }
  }
  return {
    NODE_ENV: nodeEnv,
    PORT: Number(raw.PORT ?? 3000),
    CORS_ORIGINS: origins,
    TRUST_PROXY: Number(raw.TRUST_PROXY ?? 0),
    DATABASE_URL: required(raw, 'DATABASE_URL'),
    DATABASE_SSL: String(raw.DATABASE_SSL ?? 'false') === 'true',
    JWT_ACCESS_SECRET: jwtSecret,
    JWT_ACCESS_TTL: Number(raw.JWT_ACCESS_TTL ?? 600),
    REFRESH_TTL_DAYS: Number(raw.REFRESH_TTL_DAYS ?? 7),
    DATA_ENCRYPTION_KEY: key32(raw, 'DATA_ENCRYPTION_KEY'),
    HMAC_KEY: key32(raw, 'HMAC_KEY'),
    PASSWORD_PEPPER: key32(raw, 'PASSWORD_PEPPER'),
    SUPERADMIN_EMAIL: (raw.SUPERADMIN_EMAIL as string | undefined)?.trim().toLowerCase(),
    SUPERADMIN_PASSWORD: raw.SUPERADMIN_PASSWORD as string | undefined,
    MAX_UPLOAD_MB: Number(raw.MAX_UPLOAD_MB ?? 10),
    WEB_DIR: String(raw.WEB_DIR ?? 'web'),
  };
}

export const ENV = Symbol('APP_ENV');
