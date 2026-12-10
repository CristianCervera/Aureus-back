import { randomUUID } from 'node:crypto';
import { BadRequestException, Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, type Repository } from 'typeorm';
import { CryptoService } from '../common/crypto/crypto.service.js';
import { CurrentUser } from '../common/decorators/index.js';
import { Category, CategoryRule, Transaction, type User } from '../database/entities/index.js';
import { TransactionsService } from '../transactions/transactions.service.js';
import { userRuleAad } from './categorizer.service.js';
import { CreateCategoryDto } from './dto/category.dto.js';

export function categoryView(c: Category) {
  return {
    id: c.id, key: c.key, nameEs: c.nameEs, nameEn: c.nameEn, icon: c.icon, color: c.color,
    type: c.type, custom: !!c.userId, isFallback: c.isFallback,
  };
}

@Controller('categories')
export class CategoriesController {
  constructor(
    @InjectRepository(Category) private readonly categories: Repository<Category>,
    @InjectRepository(CategoryRule) private readonly rules: Repository<CategoryRule>,
    @InjectRepository(Transaction) private readonly txs: Repository<Transaction>,
    private readonly transactions: TransactionsService,
    private readonly crypto: CryptoService,
  ) {}

  @Get()
  async list(@CurrentUser() user: User) {
    const rows = await this.categories.find({ where: [{ userId: IsNull() }, { userId: user.id }], order: { type: 'ASC', nameEs: 'ASC' } });
    return rows.map(categoryView);
  }

  @Post()
  async create(@CurrentUser() user: User, @Body() dto: CreateCategoryDto) {
    if ((await this.categories.count({ where: { userId: user.id } })) >= 50) throw new BadRequestException('CATEGORY_LIMIT');
    const c = await this.categories.save(
      this.categories.create({
        key: `custom_${randomUUID().slice(0, 8)}`,
        nameEs: dto.name, nameEn: dto.name, type: dto.type, color: dto.color, icon: dto.icon, userId: user.id,
      }),
    );
    return categoryView(c);
  }

  @HttpCode(204)
  @Delete(':id')
  async remove(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    const c = await this.categories.findOne({ where: { id, userId: user.id } });
    if (!c) throw new NotFoundException('CATEGORY_NOT_FOUND');
    await this.txs.update({ userId: user.id, categoryId: id }, { categoryId: null, manualCategory: false });
    await this.categories.delete({ id, userId: user.id });
    await this.transactions.recategorize(user);
  }

  @Get('rules/mine')
  async myRules(@CurrentUser() user: User) {
    const dek = this.transactions.dek(user);
    const rows = await this.rules.find({ where: { userId: user.id }, order: { createdAt: 'DESC' } });
    return rows.map((r) => ({
      id: r.id,
      categoryId: r.categoryId,
      pattern: this.crypto.decryptWithKey(r.pattern, dek, userRuleAad(user.id)),
      createdAt: r.createdAt.toISOString(),
    }));
  }

  @HttpCode(204)
  @Delete('rules/mine/:id')
  async deleteRule(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    const res = await this.rules.delete({ id, userId: user.id });
    if (!res.affected) throw new NotFoundException('RULE_NOT_FOUND');
    await this.transactions.recategorize(user);
  }
}
