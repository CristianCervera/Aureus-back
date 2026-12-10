import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, type Repository } from 'typeorm';
import { Category, type User } from '../database/entities/index.js';
import { normalizeText } from '../imports/parsers/normalize.js';
import { TransactionsService, type PlainTransaction } from '../transactions/transactions.service.js';

interface Totals {
  income: number;
  expenses: number;
  net: number;
  savingsRate: number;
  count: number;
}

function totals(rows: PlainTransaction[]): Totals {
  let income = 0;
  let expenses = 0;
  for (const r of rows) {
    if (r.amountCents > 0) income += r.amountCents;
    else expenses += -r.amountCents;
  }
  const net = income - expenses;
  return { income, expenses, net, savingsRate: income > 0 ? Math.round((net / income) * 1000) / 10 : 0, count: rows.length };
}

/** Groups a description into a "merchant" label: drops dates, card numbers, references. */
export function merchantOf(description: string): string {
  const cleaned = normalizeText(description)
    .replace(/\b(compra|pago|tarjeta|tarj|card|purchase|recibo|adeudo|cargo|en|con|de|contactless|apple pay|google pay)\b/g, ' ')
    .replace(/[*#]+\w*/g, ' ')
    .replace(/\b\d[\d./:-]*\b/g, ' ')
    .replace(/[^a-z& ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.split(' ').slice(0, 3).join(' ') || '—';
}

function shiftPeriod(from: string, to: string) {
  const f = Date.parse(`${from}T00:00:00Z`);
  const t = Date.parse(`${to}T00:00:00Z`);
  const span = t - f + 86_400_000;
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  return { from: iso(f - span), to: iso(f - 86_400_000) };
}

@Injectable()
export class DashboardService {
  constructor(
    private readonly txs: TransactionsService,
    @InjectRepository(Category) private readonly categories: Repository<Category>,
  ) {}

  async summary(user: User, from: string, to: string) {
    const prev = shiftPeriod(from, to);
    const all = await this.txs.load(user, prev.from, to);
    const current = all.filter((r) => r.date >= from);
    const previous = all.filter((r) => r.date < from);
    const cats = await this.categories.find({ where: [{ userId: IsNull() }, { userId: user.id }] });
    const catById = new Map(cats.map((c) => [c.id, c]));

    // ---- by category
    const byCat = new Map<string, { total: number; count: number }>();
    for (const r of current) {
      const key = r.categoryId ?? 'none';
      const agg = byCat.get(key) ?? { total: 0, count: 0 };
      agg.total += r.amountCents;
      agg.count++;
      byCat.set(key, agg);
    }
    const t = totals(current);
    const categories = [...byCat.entries()]
      .map(([id, agg]) => {
        const c = catById.get(id);
        const type = c?.type ?? (agg.total >= 0 ? 'income' : 'expense');
        const base = type === 'income' ? t.income : t.expenses;
        return {
          categoryId: c?.id ?? null,
          key: c?.key ?? 'uncategorized',
          nameEs: c?.nameEs ?? 'Sin categoría',
          nameEn: c?.nameEn ?? 'Uncategorized',
          icon: c?.icon ?? 'tag',
          color: c?.color ?? '#9ca3af',
          type,
          total: Math.abs(agg.total),
          count: agg.count,
          share: base ? Math.round((Math.abs(agg.total) / base) * 1000) / 10 : 0,
        };
      })
      .sort((a, b) => b.total - a.total);

    // ---- monthly evolution (inside the period)
    const months = new Map<string, { income: number; expenses: number }>();
    for (let d = new Date(`${from.slice(0, 7)}-01T00:00:00Z`); d.toISOString().slice(0, 10) <= to; d.setUTCMonth(d.getUTCMonth() + 1)) {
      months.set(d.toISOString().slice(0, 7), { income: 0, expenses: 0 });
    }
    for (const r of current) {
      const m = months.get(r.date.slice(0, 7));
      if (!m) continue;
      if (r.amountCents > 0) m.income += r.amountCents;
      else m.expenses += -r.amountCents;
    }
    const monthly = [...months.entries()].map(([month, v]) => ({ month, ...v, net: v.income - v.expenses }));

    // ---- daily cumulative cash flow
    const daily = new Map<string, number>();
    for (const r of current) daily.set(r.date, (daily.get(r.date) ?? 0) + r.amountCents);
    let running = 0;
    const cashflow = [...daily.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, delta]) => ({ date, delta, cumulative: (running += delta) }));

    // ---- top merchants (expenses)
    const merchants = new Map<string, { total: number; count: number; categoryId: string | null }>();
    for (const r of current) {
      if (r.amountCents >= 0) continue;
      const name = merchantOf(r.description);
      const m = merchants.get(name) ?? { total: 0, count: 0, categoryId: r.categoryId };
      m.total += -r.amountCents;
      m.count++;
      merchants.set(name, m);
    }
    const topMerchants = [...merchants.entries()]
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);

    const largestExpenses = current
      .filter((r) => r.amountCents < 0)
      .sort((a, b) => a.amountCents - b.amountCents)
      .slice(0, 6);

    const days = Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1);
    return {
      from,
      to,
      totals: { ...t, avgDailySpend: Math.round(t.expenses / days) },
      previous: { from: prev.from, to: prev.to, ...totals(previous) },
      categories,
      monthly,
      cashflow,
      topMerchants,
      largestExpenses,
      recent: current.slice(0, 8),
    };
  }
}
