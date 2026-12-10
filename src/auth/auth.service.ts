import {
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import QRCode from 'qrcode';
import { IsNull, type Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service.js';
import { CryptoService } from '../common/crypto/crypto.service.js';
import type { AccessTokenPayload } from '../common/guards/jwt-auth.guard.js';
import { ENV, type AppEnv } from '../config/env.js';
import { RefreshSession, User } from '../database/entities/index.js';
import { emailAad, nameAad, toProfile, type UserProfile } from '../users/user-profile.js';
import type { LoginDto, RegisterDto } from './dto/auth.dto.js';
import { PasswordService } from './password.service.js';
import { checkTotp, newTotpSecret, totpUri } from './totp.js';

const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;
const ROTATION_GRACE_MS = 10_000;

export interface SessionTokens {
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
  refreshExpires: Date;
  user: UserProfile;
}

export interface RequestMeta {
  ip: string;
  userAgent?: string;
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(RefreshSession) private readonly sessions: Repository<RefreshSession>,
    private readonly jwt: JwtService,
    private readonly crypto: CryptoService,
    private readonly passwords: PasswordService,
    private readonly audit: AuditService,
    @Inject(ENV) private readonly env: AppEnv,
  ) {}

  // ------------------------------------------------------------------ users
  async createUser(input: {
    email: string;
    password: string;
    name: string;
    language: 'es' | 'en';
    role?: User['role'];
  }): Promise<User> {
    const email = input.email.trim().toLowerCase();
    const emailHash = this.crypto.blindIndex(email, 'email');
    if (await this.users.exists({ where: { emailHash } })) throw new ConflictException('EMAIL_TAKEN');
    const id = randomUUID();
    const user = this.users.create({
      id,
      emailHash,
      emailEnc: this.crypto.encryptSystem(email, emailAad(id)),
      nameEnc: this.crypto.encryptSystem(input.name.trim(), nameAad(id)),
      passwordHash: await this.passwords.hash(input.password),
      passwordChangedAt: new Date(),
      role: input.role ?? 'user',
      language: input.language,
      dekWrapped: this.crypto.generateWrappedDek(id),
    });
    return this.users.save(user);
  }

  async register(dto: RegisterDto, meta: RequestMeta): Promise<SessionTokens> {
    const user = await this.createUser(dto);
    user.lastLoginAt = new Date();
    await this.users.update(user.id, { lastLoginAt: user.lastLoginAt });
    await this.audit.log({ action: 'user.register', userId: user.id, actorId: user.id, ip: meta.ip });
    return this.startSession(user, meta);
  }

  // ------------------------------------------------------------------ login
  async login(dto: LoginDto, meta: RequestMeta): Promise<SessionTokens | { mfaRequired: true; mfaToken: string }> {
    const user = await this.users.findOne({ where: { emailHash: this.crypto.blindIndex(dto.email, 'email') } });
    if (!user) {
      await this.passwords.fakeVerify(dto.password);
      await this.audit.log({ action: 'auth.login_failed', ip: meta.ip, meta: { reason: 'unknown_user' } });
      throw new UnauthorizedException('INVALID_CREDENTIALS');
    }
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      await this.passwords.fakeVerify(dto.password);
      throw new HttpException('ACCOUNT_LOCKED', HttpStatus.TOO_MANY_REQUESTS);
    }
    const ok = await this.passwords.verify(user.passwordHash, dto.password);
    if (!ok) {
      await this.registerFailure(user, meta.ip, 'bad_password');
      throw new UnauthorizedException('INVALID_CREDENTIALS');
    }
    if (user.status !== 'active') {
      await this.audit.log({ action: 'auth.login_blocked', userId: user.id, ip: meta.ip });
      throw new ForbiddenException('ACCOUNT_DISABLED');
    }
    if (user.totpEnabled) {
      const mfaToken = await this.jwt.signAsync(
        { sub: user.id, typ: 'mfa', tv: user.tokenVersion },
        { secret: this.env.JWT_ACCESS_SECRET, expiresIn: 300, issuer: 'aureus', audience: 'aureus-mfa' },
      );
      return { mfaRequired: true, mfaToken };
    }
    return this.completeLogin(user, meta);
  }

  async loginMfa(mfaToken: string, code: string, meta: RequestMeta): Promise<SessionTokens> {
    let payload: { sub: string; typ: string; tv: number };
    try {
      payload = await this.jwt.verifyAsync(mfaToken, {
        secret: this.env.JWT_ACCESS_SECRET,
        algorithms: ['HS256'],
        issuer: 'aureus',
        audience: 'aureus-mfa',
      });
    } catch {
      throw new UnauthorizedException('MFA_EXPIRED');
    }
    const user = await this.users.findOne({ where: { id: payload.sub } });
    if (!user || payload.typ !== 'mfa' || user.tokenVersion !== payload.tv || !user.totpEnabled) {
      throw new UnauthorizedException('MFA_EXPIRED');
    }
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new HttpException('ACCOUNT_LOCKED', HttpStatus.TOO_MANY_REQUESTS);
    }
    if (!(await this.consumeTotp(user, code))) {
      await this.registerFailure(user, meta.ip, 'bad_totp');
      throw new UnauthorizedException('MFA_INVALID');
    }
    return this.completeLogin(user, meta);
  }

  private async completeLogin(user: User, meta: RequestMeta): Promise<SessionTokens> {
    user.failedLogins = 0;
    user.lockedUntil = null;
    user.lastLoginAt = new Date();
    await this.users.update(user.id, { failedLogins: 0, lockedUntil: null, lastLoginAt: user.lastLoginAt });
    await this.audit.log({ action: 'auth.login', userId: user.id, actorId: user.id, ip: meta.ip });
    return this.startSession(user, meta);
  }

  private async registerFailure(user: User, ip: string, reason: string) {
    const failed = user.failedLogins + 1;
    const lock = failed >= MAX_FAILED_LOGINS;
    await this.users.update(user.id, {
      failedLogins: lock ? 0 : failed,
      lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60_000) : user.lockedUntil,
    });
    await this.audit.log({ action: lock ? 'auth.account_locked' : 'auth.login_failed', userId: user.id, ip, meta: { reason } });
  }

  // --------------------------------------------------------------- sessions
  private async signAccess(user: User): Promise<string> {
    const payload: AccessTokenPayload = { sub: user.id, role: user.role, tv: user.tokenVersion, typ: 'access' };
    return this.jwt.signAsync(payload, {
      secret: this.env.JWT_ACCESS_SECRET,
      expiresIn: this.env.JWT_ACCESS_TTL,
      issuer: 'aureus',
      audience: 'aureus-web',
      algorithm: 'HS256',
    });
  }

  private async startSession(user: User, meta: RequestMeta, familyId: string = randomUUID()): Promise<SessionTokens> {
    const refreshToken = this.crypto.randomToken();
    const refreshExpires = new Date(Date.now() + this.env.REFRESH_TTL_DAYS * 86_400_000);
    await this.sessions.insert({
      userId: user.id,
      tokenHash: this.crypto.sha256(refreshToken),
      familyId,
      expiresAt: refreshExpires,
      userAgent: meta.userAgent?.slice(0, 200) ?? null,
    });
    return {
      accessToken: await this.signAccess(user),
      expiresIn: this.env.JWT_ACCESS_TTL,
      refreshToken,
      refreshExpires,
      user: toProfile(user, this.crypto),
    };
  }

  async refresh(refreshToken: string | undefined, meta: RequestMeta): Promise<SessionTokens> {
    if (!refreshToken || refreshToken.length > 128) throw new UnauthorizedException('SESSION_EXPIRED');
    const session = await this.sessions.findOne({ where: { tokenHash: this.crypto.sha256(refreshToken) } });
    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      throw new UnauthorizedException('SESSION_EXPIRED');
    }
    if (session.rotatedAt) {
      const sinceRotation = Date.now() - session.rotatedAt.getTime();
      if (sinceRotation > ROTATION_GRACE_MS) {
        // A token that was already exchanged is being used again: likely stolen.
        await this.sessions.update({ familyId: session.familyId, revokedAt: IsNull() }, { revokedAt: new Date() });
        await this.audit.log({ action: 'auth.refresh_reuse_detected', userId: session.userId, ip: meta.ip });
        throw new UnauthorizedException('SESSION_EXPIRED');
      }
    } else {
      // Atomic claim so two concurrent requests cannot both rotate the same token.
      const res = await this.sessions.update({ id: session.id, rotatedAt: IsNull() }, { rotatedAt: new Date() });
      if (!res.affected) throw new UnauthorizedException('SESSION_EXPIRED');
    }
    const user = await this.users.findOne({ where: { id: session.userId } });
    if (!user || user.status !== 'active') throw new UnauthorizedException('SESSION_EXPIRED');
    return this.startSession(user, meta, session.familyId);
  }

  async logout(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken || refreshToken.length > 128) return;
    const session = await this.sessions.findOne({ where: { tokenHash: this.crypto.sha256(refreshToken) } });
    if (session) {
      await this.sessions.update({ familyId: session.familyId, revokedAt: IsNull() }, { revokedAt: new Date() });
    }
  }

  /** Kills every refresh session and every outstanding access token of a user. */
  async revokeAll(userId: string): Promise<void> {
    await this.sessions.update({ userId, revokedAt: IsNull() }, { revokedAt: new Date() });
    await this.users.increment({ id: userId }, 'tokenVersion', 1);
  }

  // -------------------------------------------------------------------- MFA
  async consumeTotp(user: User, code: string): Promise<boolean> {
    if (!user.totpSecretEnc) return false;
    const secret = this.crypto.decryptSystem(user.totpSecretEnc, `totp:${user.id}`);
    const step = await checkTotp(secret, code, user.totpLastStep ? Number(user.totpLastStep) : null);
    if (step === null) return false;
    await this.users.update(user.id, { totpLastStep: String(step) });
    user.totpLastStep = String(step);
    return true;
  }

  async mfaSetup(user: User): Promise<{ otpauthUrl: string; qrDataUrl: string; secret: string }> {
    if (user.totpEnabled) throw new ConflictException('MFA_ALREADY_ENABLED');
    const secret = newTotpSecret();
    await this.users.update(user.id, { totpSecretEnc: this.crypto.encryptSystem(secret, `totp:${user.id}`) });
    const email = this.crypto.decryptSystem(user.emailEnc, emailAad(user.id));
    const otpauthUrl = totpUri(secret, email);
    const qrDataUrl = await QRCode.toDataURL(otpauthUrl, { margin: 1, width: 240 });
    return { otpauthUrl, qrDataUrl, secret };
  }

  async mfaEnable(user: User, code: string, ip: string): Promise<void> {
    if (user.totpEnabled) throw new ConflictException('MFA_ALREADY_ENABLED');
    if (!(await this.consumeTotp(user, code))) throw new UnauthorizedException('MFA_INVALID');
    await this.users.update(user.id, { totpEnabled: true });
    await this.audit.log({ action: 'auth.mfa_enabled', userId: user.id, actorId: user.id, ip });
  }

  async mfaDisable(user: User, password: string, code: string, ip: string): Promise<void> {
    if (!user.totpEnabled) return;
    if (!(await this.passwords.verify(user.passwordHash, password))) throw new UnauthorizedException('INVALID_CREDENTIALS');
    if (!(await this.consumeTotp(user, code))) throw new UnauthorizedException('MFA_INVALID');
    await this.users.update(user.id, { totpEnabled: false, totpSecretEnc: null, totpLastStep: null });
    await this.audit.log({ action: 'auth.mfa_disabled', userId: user.id, actorId: user.id, ip });
  }
}
