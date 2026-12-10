import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import { resolvePeriod } from '../common/dto/period.dto.js';
import { CurrentUser } from '../common/decorators/index.js';
import type { User } from '../database/entities/index.js';
import { normalizeText } from '../imports/parsers/normalize.js';
import { ListTransactionsDto, UpdateTransactionDto } from './dto/transactions.dto.js';
import { TransactionsService } from './transactions.service.js';

@Controller('transactions')
export class TransactionsController {
  constructor(private readonly txs: TransactionsService) {}

  @Get()
  async list(@CurrentUser() user: User, @Query() q: ListTransactionsDto) {
    const { from, to } = resolvePeriod(q);
    let rows = await this.txs.load(user, from, to);
    if (q.categoryId) rows = rows.filter((r) => r.categoryId === q.categoryId);
    if (q.type) rows = rows.filter((r) => (q.type === 'income' ? r.amountCents > 0 : r.amountCents < 0));
    if (q.q) {
      const needle = normalizeText(q.q);
      rows = rows.filter((r) => normalizeText(r.description).includes(needle));
    }
    const sort = q.sort ?? '-date';
    const dir = sort.startsWith('-') ? -1 : 1;
    rows.sort((a, b) =>
      sort.endsWith('amount') ? (a.amountCents - b.amountCents) * dir : a.date.localeCompare(b.date) * dir,
    );
    const pageSize = q.pageSize ?? 25;
    const page = q.page ?? 1;
    return {
      from,
      to,
      total: rows.length,
      page,
      pageSize,
      items: rows.slice((page - 1) * pageSize, page * pageSize),
    };
  }

  @Patch(':id')
  update(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTransactionDto) {
    return this.txs.updateCategory(user, id, dto.categoryId, dto.rulePattern, dto.applyToSimilar);
  }

  @HttpCode(204)
  @Delete(':id')
  remove(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.txs.remove(user, id);
  }
}
