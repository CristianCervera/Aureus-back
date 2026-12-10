# Aureus API

Back-end of **Aureus**, a personal finance dashboard: users upload the PDF / Excel / CSV
statement exported from their bank and get their income and expenses summarised by category.

Stack: **NestJS 12** (TypeScript, ESM) · **PostgreSQL 16** · TypeORM · Argon2id · AES-256-GCM.

## Quick start

```bash
cp .env.example .env              # fill in every secret (see below)
docker compose up -d              # local PostgreSQL 16 (or point DATABASE_URL to yours)
npm install
npm run start:dev                 # migrations run automatically on boot
```

Generate secrets with `openssl rand -base64 32` (and `openssl rand -base64 48` for `JWT_ACCESS_SECRET`).
On first boot the superadmin from `SUPERADMIN_EMAIL` / `SUPERADMIN_PASSWORD` is created; delete the password
from the environment afterwards. The superadmin **must enable 2FA** before the admin API answers.

Scripts: `npm test` (unit tests), `npm run build`, `npm run migration:generate`, `npm run migration:run`.

## Security model

| Area | Measure |
|---|---|
| Passwords | Argon2id (19 MiB, t=2) + server-side pepper; policy 12+ chars with upper, lower, digit and symbol |
| Brute force | Global rate limiting, 5 req/min on login, account lock 15 min after 5 failures, constant-time answer for unknown e-mails |
| Sessions | 10-minute JWT access token kept in memory by the SPA; opaque refresh token in an `HttpOnly; Secure; SameSite=Strict` cookie scoped to `/api/auth`, stored hashed, rotated on every use, reuse detection revokes the whole family |
| Instant revocation | `tokenVersion` checked on every request: password change, disable, role change or "log out everywhere" kill all tokens |
| 2FA | TOTP (RFC 6238) with replay protection; mandatory for the superadmin |
| CSRF | SameSite=Strict + Origin allow-list + mandatory `X-Requested-With` header on cookie routes |
| Encryption at rest | Envelope encryption: each user has a random AES-256 key wrapped by the master key. Amounts, descriptions, file names and personal rules are encrypted with it; e-mail, name and TOTP secret with the master key. AAD binds every ciphertext to its owner |
| Look-ups | E-mails are found through an HMAC blind index; duplicates through a per-user HMAC |
| Right to erasure | Deleting the account deletes the user key: any copy in backups becomes unreadable |
| Uploads | 10 MB, one file, kept in memory only (never written to disk), type detected by magic bytes, row/page limits, formulas/macros ignored |
| Admin | Can manage users, categories, rules and read the audit trail, but **no endpoint lets an admin read anyone's movements** |
| HTTP | Helmet (strict CSP, HSTS, frame-ancestors none), `Cache-Control: no-store`, CORS allow-list, 64 KB JSON limit, strict DTO validation (`whitelist` + `forbidNonWhitelisted`) |
| Audit | Logins, failures, locks, MFA, imports, admin actions. IPs stored as keyed hashes; never financial data |

Production checklist: serve behind HTTPS (set `NODE_ENV=production`, `TRUST_PROXY=1`), keep the master key in a
secrets manager / KMS, enable `DATABASE_SSL`, restrict the DB user, and back up the database encrypted.

## API overview (`/api`)

- `auth`: `register`, `login`, `login/mfa`, `refresh`, `logout`, `logout-all`, `me`, `mfa/setup|enable|disable`
- `me`: profile, `password`, `export` (GDPR), `DELETE` account
- `imports`: upload (`multipart/form-data`, field `file`), list, delete, `onboarding` status (3 months required)
- `transactions`: list with filters/search/pagination, re-categorise (optionally learning a rule), delete
- `dashboard`: totals, comparison with the previous period, categories, monthly evolution, cash flow, top merchants
- `categories`: global + own categories, own rules
- `admin` (superadmin + 2FA): stats, users (role, enable/disable, unlock, reset 2FA, revoke sessions, delete), global categories and rules, audit log

## Supported files

Excel (`.xlsx`, `.xls`, including the HTML "xls" many banks produce), CSV and PDF statements.
Column headers are detected automatically in Spanish and English (`Fecha`, `Concepto`, `Importe`, `Cargo/Abono`,
`Debit/Credit`, `Saldo`...). In PDFs, movements are rebuilt line by line and the sign is inferred from the running balance.

## Deploy

Free deploy on Render + Neon: see [DEPLOY.md](DEPLOY.md) (`render.yaml` blueprint, single service serving API + web).
