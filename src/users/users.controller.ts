import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, HttpCode, Patch, Post, Res, UnauthorizedException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { InjectRepository } from '@nestjs/typeorm';
import type { Response } from 'express';
import type { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service.js';
import { AuthService } from '../auth/auth.service.js';
import { ChangePasswordDto } from '../auth/dto/auth.dto.js';
import { PasswordService } from '../auth/password.service.js';
import { CryptoService } from '../common/crypto/crypto.service.js';
import { ClientIp, CurrentUser } from '../common/decorators/index.js';
import { User } from '../database/entities/index.js';
import { ImportsService } from '../imports/imports.service.js';
import { TransactionsService } from '../transactions/transactions.service.js';
import { DeleteAccountDto, PurgeDataDto, UpdateProfileDto } from './dto/users.dto.js';
import { nameAad, toProfile } from './user-profile.js';

@Controller('me')
export class UsersController {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly crypto: CryptoService,
    private readonly passwords: PasswordService,
    private readonly auth: AuthService,
    private readonly audit: AuditService,
    private readonly txs: TransactionsService,
    private readonly imports: ImportsService,
  ) {}

  @Get()
  me(@CurrentUser() user: User) {
    return toProfile(user, this.crypto);
  }

  @Patch()
  async update(@CurrentUser() user: User, @Body() dto: UpdateProfileDto) {
    if (dto.name) user.nameEnc = this.crypto.encryptSystem(dto.name, nameAad(user.id));
    if (dto.language) user.language = dto.language;
    await this.users.update(user.id, { nameEnc: user.nameEnc, language: user.language });
    return toProfile(user, this.crypto);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(204)
  @Post('password')
  async changePassword(@CurrentUser() user: User, @Body() dto: ChangePasswordDto, @ClientIp() ip: string) {
    if (!(await this.passwords.verify(user.passwordHash, dto.currentPassword))) throw new UnauthorizedException('INVALID_CREDENTIALS');
    if (user.totpEnabled && !(dto.code && (await this.auth.consumeTotp(user, dto.code)))) throw new UnauthorizedException('MFA_INVALID');
    if (dto.newPassword === dto.currentPassword) throw new ForbiddenException('PASSWORD_REUSED');
    await this.users.update(user.id, { passwordHash: await this.passwords.hash(dto.newPassword), passwordChangedAt: new Date() });
    await this.auth.revokeAll(user.id);
    await this.audit.log({ action: 'user.password_changed', userId: user.id, actorId: user.id, ip });
  }

  /** GDPR: full export of the user's own data, decrypted only for them. */
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @Get('export')
  async export(@CurrentUser() user: User, @ClientIp() ip: string) {
    await this.audit.log({ action: 'user.data_exported', userId: user.id, actorId: user.id, ip });
    return { profile: toProfile(user, this.crypto), transactions: await this.txs.load(user) };
  }

  /** Deletes the user's movements (all, or a date range) but keeps the account. Needs the password again. */
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('data/delete')
  async purgeData(@CurrentUser() user: User, @Body() dto: PurgeDataDto, @ClientIp() ip: string) {
    if (!(await this.passwords.verify(user.passwordHash, dto.password))) throw new UnauthorizedException('INVALID_CREDENTIALS');
    if (user.totpEnabled && !(dto.code && (await this.auth.consumeTotp(user, dto.code)))) throw new UnauthorizedException('MFA_INVALID');
    let range: { from: string; to: string } | null = null;
    if (dto.scope === 'range') {
      if (!dto.from || !dto.to || dto.from > dto.to) throw new BadRequestException('INVALID_RANGE');
      range = { from: dto.from, to: dto.to };
    }
    return this.imports.purge(user, range, ip);
  }

  /** GDPR: right to erasure. Deleting the wrapped key crypto-shreds any backup copy. */
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @HttpCode(204)
  @Delete()
  async remove(@CurrentUser() user: User, @Body() dto: DeleteAccountDto, @ClientIp() ip: string, @Res({ passthrough: true }) res: Response) {
    if (user.role === 'superadmin') throw new ForbiddenException('SUPERADMIN_CANNOT_SELF_DELETE');
    if (!(await this.passwords.verify(user.passwordHash, dto.password))) throw new UnauthorizedException('INVALID_CREDENTIALS');
    if (user.totpEnabled && !(dto.code && (await this.auth.consumeTotp(user, dto.code)))) throw new UnauthorizedException('MFA_INVALID');
    await deleteUserData(this.users, user.id);
    this.crypto.forgetDek(user.id);
    await this.audit.log({ action: 'user.deleted', userId: null, actorId: null, ip, meta: { self: true } });
    res.clearCookie('aureus_rt', { path: '/api/auth' });
    res.clearCookie('__Secure-aureus_rt', { path: '/api/auth' });
  }
}

export async function deleteUserData(users: Repository<User>, userId: string) {
  await users.manager.transaction(async (em) => {
    await em.query('DELETE FROM transactions WHERE user_id = $1', [userId]);
    await em.query('DELETE FROM import_batches WHERE user_id = $1', [userId]);
    await em.query('DELETE FROM category_rules WHERE user_id = $1', [userId]);
    await em.query('DELETE FROM categories WHERE user_id = $1', [userId]);
    await em.query('UPDATE audit_logs SET user_id = NULL WHERE user_id = $1', [userId]);
    await em.query('UPDATE audit_logs SET actor_id = NULL WHERE actor_id = $1', [userId]);
    await em.delete(User, { id: userId });
  });
}
