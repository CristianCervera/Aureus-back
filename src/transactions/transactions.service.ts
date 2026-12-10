import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, IsNull, type FindOptionsWhere, In, type Repository } from 'typeorm';
import { CategorizerService, userRuleAad } from '../categories/categorizer.service.js';
import { CryptoService } from '../common/crypto/crypto.service.js';
import { Category, CategoryRule, Transaction, type User } from '../database/entities/index.js';
import { normalizeText } from '../imports/parsers/normalize.js';

export interface PlainTransaction {
  id: string;
  date: string;
  description: string;
  amountCents: number;
  categoryId: string | null;
  manualCategory: boolean;
  importId: string | null;
}

export function txAad(userId: string) {
  return `tx:${userId}`;
}

@Injectable()
export class TransactionsService {
  constructor(
    @InjectRepository(Transaction) private readonly txs: Repository<Transaction>,
    @InjectRepository(Category) private readonly categories: Repository<Category>,
    @InjectRepository(CategoryRule) private readonly rules: Repository<CategoryRule>,
    private readonly crypto: CryptoService,
    private readonly categorizer: CategorizerService,
  ) {}

  dek(user: User): Buffer {
    return this.crypto.unwrapDek(user.id, user.dekWrapped);
  }

  decrypt(user: User, t: Transaction, dek = this.dek(user)): PlainTransaction {
    const aad = txAad(user.id);
    return {
      id: t.id,
      date: t.date,
      description: this.crypto.decryptWithKey(t.descriptionEnc, dek, aad),
      amountCents: Number(this.crypto.decryptWithKey(t.amountEnc, dek, aad)),
      categoryId: t.categoryId,
      manualCategory: t.manualCategory,
      importId: t.importId,
    };
  }

  async load(user: User, from?: string, to?: string): Promise<PlainTransaction[]> {
    const where: FindOptionsWhere<Transaction> = { userId: user.id };
    if (from && to) where.date = Between(from, to);
    const rows = await this.txs.find({ where, order: { date: 'DESC', createdAt: 'DESC' }, take: 100_000 });
    const dek = this.dek(user);
    return rows.map((r) => this.decrypt(user, r, dek));
  }

  async coverage(userId: string): Promise<{ earliest: string | null; latest: string | null; count: number }> {
    const r = await this.txs
      .createQueryBuilder('t')
      .select('MIN(t.date)::text', 'earliest')
      .addSelect('MAX(t.date)::text', 'latest')
      .addSelect('COUNT(*)', 'count')
      .where('t.user_id = :userId', { userId })
      .getRawOne<{ earliest: string | null; latest: string | null; count: string }>();
    return { earliest: r?.earliest ?? null, latest: r?.latest ?? null, count: Number(r?.count ?? 0) };
  }

  async visibleCategory(user: User, categoryId: string): Promise<Category> {
    const cat = await this.categories.findOne({ where: [{ id: categoryId, userId: IsNull() }, { id: categoryId, userId: user.id }] });
    if (!cat) throw new BadRequestException('CATEGORY_NOT_FOUND');
    return cat;
  }

  /** Changes the category of one movement, optionally learning a rule for the future. */
  async updateCategory(user: User, id: string, categoryId: string, rulePattern?: string, applyToSimilar?: boolean) {
    const tx = await this.txs.findOne({ where: { id, userId: user.id } });
    if (!tx) throw new NotFoundException('TRANSACTION_NOT_FOUND');
    const cat = await this.visibleCategory(user, categoryId);
    const dek = this.dek(user);
    const plain = this.decrypt(user, tx, dek);
    const isIncome = plain.amountCents >= 0;
    if ((cat.type === 'income') !== isIncome) throw new BadRequestException('CATEGORY_TYPE_MISMATCH');
    await this.txs.update({ id, userId: user.id }, { categoryId, manualCategory: true });

    let updated = 1;
    const pattern = rulePattern ? normalizeText(rulePattern).slice(0, 80) : '';
    if (pattern.length >= 3) {
      await this.rules.insert({
        categoryId,
        userId: user.id,
        priority: 50,
        pattern: this.crypto.encryptWithKey(pattern, dek, userRuleAad(user.id)),
      });
      if (applyToSimilar) updated += await this.recategorize(user, true);
    }
    return { updated };
  }

  /** Re-runs the rules over every movement that was not categorised by hand. */
  async recategorize(user: User, onlyAuto = true): Promise<number> {
    const dek = this.dek(user);
    const engine = await this.categorizer.forUser(user.id, dek);
    const rows = await this.txs.find({ where: { userId: user.id, ...(onlyAuto ? { manualCategory: false } : {}) } });
    const changes = new Map<string, string[]>();
    for (const r of rows) {
      const p = this.decrypt(user, r, dek);
      const next = engine.categorize(p.description, p.amountCents);
      if (next && next !== r.categoryId) changes.set(next, [...(changes.get(next) ?? []), r.id]);
    }
    let n = 0;
    for (const [categoryId, ids] of changes) {
      for (let i = 0; i < ids.length; i += 500) {
        const chunk = ids.slice(i, i + 500);
        await this.txs.update({ id: In(chunk), userId: user.id }, { categoryId });
        n += chunk.length;
      }
    }
    return n;
  }

  async remove(user: User, id: string) {
    const res = await this.txs.delete({ id, userId: user.id });
    if (!res.affected) throw new NotFoundException('TRANSACTION_NOT_FOUND');
  }
}
