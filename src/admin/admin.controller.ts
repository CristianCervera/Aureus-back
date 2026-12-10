import {
  BadRequestException, Body, Controller, Delete, ForbiddenException, Get, HttpCode, NotFoundException, Param,
  ParseUUIDPipe, Patch, Post, Query, UseGuards,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, IsNull, type FindOptionsWhere, type Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service.js';
import { AuthService } from '../auth/auth.service.js';
import { AdminCategoryDto, AdminRuleDto } from '../categories/dto/category.dto.js';
import { categoryView } from '../categories/categories.controller.js';
import { CryptoService } from '../common/crypto/crypto.service.js';
import { ClientIp, CurrentUser, Roles } from '../common/decorators/index.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { AuditLog, Category, CategoryRule, ImportBatch, Transaction, User } from '../database/entities/index.js';
import { normalizeText } from '../imports/parsers/normalize.js';
import { deleteUserData } from '../users/users.controller.js';
import { toProfile } from '../users/user-profile.js';
import { AdminMfaGuard } from './admin-mfa.guard.js';
import { AdminAuditDto, AdminListDto, AdminUpdateUserDto } from './dto/admin.dto.js';

/**
 * Superadmin console. By design it manages accounts, categories, rules and the
 * audit trail, but it can NOT read anybody's movements: those are encrypted
 * with each user's own key and no endpoint exposes them to admins.
 */
@Controller('admin')
@Roles('superadmin')
@UseGuards(RolesGuard, AdminMfaGuard)
export class AdminController {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Transaction) private readonly txs: Repository<Transaction>,
    @InjectRepository(ImportBatch) private readonly batches: Repository<ImportBatch>,
    @InjectRepository(Category) private readonly categories: Repository<Category>,
    @InjectRepository(CategoryRule) private readonly rules: Repository<CategoryRule>,
    @InjectRepository(AuditLog) private readonly logs: Repository<AuditLog>,
    private readonly crypto: CryptoService,
    private readonly auth: AuthService,
    private readonly audit: AuditService,
  ) {}

  // ------------------------------------------------------------------ stats
  @Get('stats')
  async stats() {
    const since = new Date(Date.now() - 30 * 86_400_000);
    const [users, active, disabled, admins, mfa, transactions, imports, signups, failedLogins] = await Promise.all([
      this.users.count(),
      this.users.createQueryBuilder('u').where('u.last_login_at > :since', { since }).getCount(),
      this.users.count({ where: { status: 'disabled' } }),
      this.users.count({ where: { role: 'superadmin' } }),
      this.users.count({ where: { totpEnabled: true } }),
      this.txs.count(),
      this.batches.count(),
      this.users.createQueryBuilder('u').where('u.created_at > :since', { since }).getCount(),
      this.logs.createQueryBuilder('l').where('l.action IN (:...a)', { a: ['auth.login_failed', 'auth.account_locked'] })
        .andWhere('l.created_at > :since', { since }).getCount(),
    ]);
    const growth = await this.users.query(
      `SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month, COUNT(*)::int AS count
         FROM users WHERE created_at > now() - interval '12 months' GROUP BY 1 ORDER BY 1`,
    );
    return { users, active30d: active, disabled, admins, mfaEnabled: mfa, transactions, imports, signups30d: signups, failedLogins30d: failedLogins, growth };
  }

  // ------------------------------------------------------------------ users
  @Get('users')
  async listUsers(@Query() q: AdminListDto) {
    const rows = await this.users.find({ order: { createdAt: 'DESC' }, take: 10_000 });
    let profiles = rows.map((u) => toProfile(u, this.crypto));
    if (q.q) {
      const needle = normalizeText(q.q);
      profiles = profiles.filter((p) => normalizeText(`${p.email} ${p.name}`).includes(needle));
    }
    const counts: { user_id: string; count: number }[] = await this.txs.query(
      'SELECT user_id, COUNT(*)::int AS count FROM transactions GROUP BY user_id',
    );
    const byUser = new Map(counts.map((c) => [c.user_id, c.count]));
    const pageSize = q.pageSize ?? 20;
    const page = q.page ?? 1;
    return {
      total: profiles.length,
      page,
      pageSize,
      items: profiles.slice((page - 1) * pageSize, page * pageSize).map((p) => ({ ...p, transactions: byUser.get(p.id) ?? 0 })),
    };
  }

  private async target(id: string, actor: User) {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException('USER_NOT_FOUND');
    if (user.id === actor.id) throw new ForbiddenException('CANNOT_MODIFY_SELF');
    return user;
  }

  @Patch('users/:id')
  async updateUser(@CurrentUser() actor: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AdminUpdateUserDto, @ClientIp() ip: string) {
    const user = await this.target(id, actor);
    const patch: Partial<User> = {};
    if (dto.role && dto.role !== user.role) patch.role = dto.role;
    if (dto.status && dto.status !== user.status) patch.status = dto.status;
    if (!Object.keys(patch).length) return toProfile(user, this.crypto);
    await this.users.update(id, patch);
    // Any privilege or status change invalidates current sessions.
    await this.auth.revokeAll(id);
    await this.audit.log({ action: 'admin.user_updated', userId: id, actorId: actor.id, ip, meta: { ...patch } });
    return toProfile({ ...user, ...patch } as User, this.crypto);
  }

  @HttpCode(204)
  @Post('users/:id/revoke-sessions')
  async revoke(@CurrentUser() actor: User, @Param('id', ParseUUIDPipe) id: string, @ClientIp() ip: string) {
    await this.target(id, actor);
    await this.auth.revokeAll(id);
    await this.audit.log({ action: 'admin.sessions_revoked', userId: id, actorId: actor.id, ip });
  }

  @HttpCode(204)
  @Post('users/:id/reset-mfa')
  async resetMfa(@CurrentUser() actor: User, @Param('id', ParseUUIDPipe) id: string, @ClientIp() ip: string) {
    await this.target(id, actor);
    await this.users.update(id, { totpEnabled: false, totpSecretEnc: null, totpLastStep: null });
    await this.auth.revokeAll(id);
    await this.audit.log({ action: 'admin.mfa_reset', userId: id, actorId: actor.id, ip });
  }

  @HttpCode(204)
  @Post('users/:id/unlock')
  async unlock(@CurrentUser() actor: User, @Param('id', ParseUUIDPipe) id: string, @ClientIp() ip: string) {
    await this.target(id, actor);
    await this.users.update(id, { lockedUntil: null, failedLogins: 0 });
    await this.audit.log({ action: 'admin.user_unlocked', userId: id, actorId: actor.id, ip });
  }

  @HttpCode(204)
  @Delete('users/:id')
  async deleteUser(@CurrentUser() actor: User, @Param('id', ParseUUIDPipe) id: string, @ClientIp() ip: string) {
    const user = await this.target(id, actor);
    if (user.role === 'superadmin' && (await this.users.count({ where: { role: 'superadmin' } })) <= 1) {
      throw new ForbiddenException('LAST_SUPERADMIN');
    }
    await deleteUserData(this.users, id);
    this.crypto.forgetDek(id);
    await this.audit.log({ action: 'admin.user_deleted', userId: null, actorId: actor.id, ip, meta: { deletedUserId: id } });
  }

  // ------------------------------------------------------------- categories
  @Get('categories')
  async listCategories() {
    const cats = await this.categories.find({ where: { userId: IsNull() }, order: { type: 'ASC', nameEs: 'ASC' } });
    const rules = await this.rules.find({ where: { userId: IsNull() }, order: { pattern: 'ASC' } });
    return cats.map((c) => ({
      ...categoryView(c),
      rules: rules.filter((r) => r.categoryId === c.id).map((r) => ({ id: r.id, pattern: r.pattern, priority: r.priority })),
    }));
  }

  @Post('categories')
  async createCategory(@CurrentUser() actor: User, @Body() dto: AdminCategoryDto, @ClientIp() ip: string) {
    if (await this.categories.exists({ where: { key: dto.key, userId: IsNull() } })) throw new BadRequestException('CATEGORY_KEY_TAKEN');
    const c = await this.categories.save(this.categories.create({ ...dto, isFallback: false, userId: null }));
    await this.audit.log({ action: 'admin.category_created', actorId: actor.id, ip, meta: { key: dto.key } });
    return categoryView(c);
  }

  @Patch('categories/:id')
  async updateCategory(@CurrentUser() actor: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AdminCategoryDto, @ClientIp() ip: string) {
    const c = await this.categories.findOne({ where: { id, userId: IsNull() } });
    if (!c) throw new NotFoundException('CATEGORY_NOT_FOUND');
    await this.categories.update(id, { nameEs: dto.nameEs, nameEn: dto.nameEn, color: dto.color, icon: dto.icon });
    await this.audit.log({ action: 'admin.category_updated', actorId: actor.id, ip, meta: { key: c.key } });
    return categoryView({ ...c, ...dto, key: c.key, type: c.type, isFallback: c.isFallback } as Category);
  }

  @HttpCode(204)
  @Delete('categories/:id')
  async deleteCategory(@CurrentUser() actor: User, @Param('id', ParseUUIDPipe) id: string, @ClientIp() ip: string) {
    const c = await this.categories.findOne({ where: { id, userId: IsNull() } });
    if (!c) throw new NotFoundException('CATEGORY_NOT_FOUND');
    if (c.isFallback) throw new ForbiddenException('FALLBACK_CATEGORY');
    const fallback = await this.categories.findOne({ where: { userId: IsNull(), isFallback: true, type: c.type } });
    await this.txs.update({ categoryId: id }, { categoryId: fallback?.id ?? null, manualCategory: false });
    await this.categories.delete(id);
    await this.audit.log({ action: 'admin.category_deleted', actorId: actor.id, ip, meta: { key: c.key } });
  }

  @Post('rules')
  async createRule(@CurrentUser() actor: User, @Body() dto: AdminRuleDto, @ClientIp() ip: string) {
    const c = await this.categories.findOne({ where: { id: dto.categoryId, userId: IsNull() } });
    if (!c) throw new NotFoundException('CATEGORY_NOT_FOUND');
    const pattern = normalizeText(dto.pattern);
    const r = await this.rules.save(this.rules.create({ categoryId: c.id, pattern, priority: dto.priority ?? 100, userId: null }));
    await this.audit.log({ action: 'admin.rule_created', actorId: actor.id, ip, meta: { category: c.key, pattern } });
    return { id: r.id, pattern: r.pattern, priority: r.priority, categoryId: c.id };
  }

  @HttpCode(204)
  @Delete('rules/:id')
  async deleteRule(@CurrentUser() actor: User, @Param('id', ParseUUIDPipe) id: string, @ClientIp() ip: string) {
    const res = await this.rules.delete({ id, userId: IsNull() });
    if (!res.affected) throw new NotFoundException('RULE_NOT_FOUND');
    await this.audit.log({ action: 'admin.rule_deleted', actorId: actor.id, ip, meta: { ruleId: id } });
  }

  // ------------------------------------------------------------------ audit
  @Get('audit')
  async auditLog(@Query() q: AdminAuditDto) {
    const where: FindOptionsWhere<AuditLog> = {};
    if (q.action) where.action = ILike(`${q.action.replace(/[%_\\]/g, '')}%`);
    if (q.userId) where.userId = q.userId;
    const pageSize = q.pageSize ?? 50;
    const page = q.page ?? 1;
    const [items, total] = await this.logs.findAndCount({
      where, order: { createdAt: 'DESC' }, skip: (page - 1) * pageSize, take: pageSize,
    });
    return {
      total, page, pageSize,
      items: items.map((l) => ({
        id: l.id, action: l.action, userId: l.userId, actorId: l.actorId,
        ipHash: l.ipHash?.slice(0, 10) ?? null, meta: l.meta, createdAt: l.createdAt.toISOString(),
      })),
    };
  }
}
