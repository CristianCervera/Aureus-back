import { validateEnv } from './env.js';

const base = {
  DATABASE_URL: 'postgres://x',
  DATA_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
  HMAC_KEY: Buffer.alloc(32, 2).toString('base64'),
  PASSWORD_PEPPER: Buffer.alloc(32, 3).toString('base64'),
  JWT_ACCESS_SECRET: 'j'.repeat(44),
};

describe('validateEnv CORS origins', () => {
  it('uses RENDER_EXTERNAL_URL when CORS_ORIGINS is empty', () => {
    const env = validateEnv({ ...base, NODE_ENV: 'production', CORS_ORIGINS: '', RENDER_EXTERNAL_URL: 'https://aureus-x.onrender.com' });
    expect(env.CORS_ORIGINS).toEqual(['https://aureus-x.onrender.com']);
  });
  it('strips trailing slashes', () => {
    const env = validateEnv({ ...base, NODE_ENV: 'production', CORS_ORIGINS: 'https://a.com/, https://b.com' });
    expect(env.CORS_ORIGINS).toEqual(['https://a.com', 'https://b.com']);
  });
  it('rejects non https origins in production and says which', () => {
    expect(() => validateEnv({ ...base, NODE_ENV: 'production', CORS_ORIGINS: 'aureus.onrender.com' })).toThrow(/got: aureus.onrender.com/);
  });
  it('defaults to localhost in development', () => {
    expect(validateEnv({ ...base }).CORS_ORIGINS).toEqual(['http://localhost:4200']);
  });
});
