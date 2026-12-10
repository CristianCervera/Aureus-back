import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, type Repository } from 'typeorm';
import { CryptoService } from '../common/crypto/crypto.service.js';
import { Category, CategoryRule } from '../database/entities/index.js';
import { normalizeText } from '../imports/parsers/normalize.js';

export interface CompiledRule {
  pattern: string;
  categoryId: string;
  type: Category['type'];
  user: boolean;
  priority: number;
}

export interface Categorizer {
  categorize(description: string, amountCents: number): string | null;
}

export function userRuleAad(userId: string) {
  return `rule:${userId}`;
}

/** Pure matching logic, kept separate so it can be unit tested. */
export function buildCategorizer(rules: CompiledRule[], fallback: { income?: string; expense?: string }): Categorizer {
  const sorted = [...rules].sort(
    (a, b) => Number(b.user) - Number(a.user) || a.priority - b.priority || b.pattern.length - a.pattern.length,
  );
  return {
    categorize(description, amountCents) {
      const text = ` ${normalizeText(description)} `;
      const type = amountCents >= 0 ? 'income' : 'expense';
      for (const r of sorted) {
        if (r.type === type && text.includes(r.pattern)) return r.categoryId;
      }
      return fallback[type] ?? null;
    },
  };
}

@Injectable()
export class CategorizerService {
  constructor(
    @InjectRepository(Category) private readonly categories: Repository<Category>,
    @InjectRepository(CategoryRule) private readonly rules: Repository<CategoryRule>,
    private readonly crypto: CryptoService,
  ) {}

  async forUser(userId: string, dek: Buffer): Promise<Categorizer> {
    const [cats, globalRules, userRules] = await Promise.all([
      this.categories.find({ where: [{ userId: IsNull() }, { userId }] }),
      this.rules.find({ where: { userId: IsNull() } }),
      this.rules.find({ where: { userId } }),
    ]);
    const byId = new Map(cats.map((c) => [c.id, c]));
    const compiled: CompiledRule[] = [];
    for (const r of globalRules) {
      const c = byId.get(r.categoryId);
      if (c) compiled.push({ pattern: normalizeText(r.pattern), categoryId: c.id, type: c.type, user: false, priority: r.priority });
    }
    for (const r of userRules) {
      const c = byId.get(r.categoryId);
      if (!c) continue;
      const pattern = normalizeText(this.crypto.decryptWithKey(r.pattern, dek, userRuleAad(userId)));
      if (pattern) compiled.push({ pattern, categoryId: c.id, type: c.type, user: true, priority: r.priority });
    }
    const fallbackIncome = cats.find((c) => c.isFallback && c.type === 'income' && !c.userId)?.id;
    const fallbackExpense = cats.find((c) => c.isFallback && c.type === 'expense' && !c.userId)?.id;
    return buildCategorizer(compiled, { income: fallbackIncome, expense: fallbackExpense });
  }
}
