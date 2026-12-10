import { BadRequestException, ConflictException, Injectable, NotFoundException, PayloadTooLargeException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, type Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service.js';
import { CategorizerService } from '../categories/categorizer.service.js';
import { CryptoService } from '../common/crypto/crypto.service.js';
import { ImportBatch, Transaction, User } from '../database/entities/index.js';
import { TransactionsService, txAad } from '../transactions/transactions.service.js';
import { evaluateOnboarding, type OnboardingStatus } from './onboarding.js';
import { detectFileKind } from './parsers/detect.js';
import { normalizeText } from './parsers/normalize.js';
import { parsePdf } from './parsers/pdf.js';
import { parseSpreadsheet } from './parsers/spreadsheet.js';
import { ParseError, type ParsedTransaction } from './parsers/types.js';

export interface UploadedFileLike {
  buffer: Buffer;
  originalname: string;
  size: number;
}

@Injectable()
export class ImportsService {
  constructor(
    @InjectRepository(ImportBatch) private readonly batches: Repository<ImportBatch>,
    @InjectRepository(Transaction) private readonly txs: Repository<Transaction>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly crypto: CryptoService,
    private readonly categorizer: CategorizerService,
    private readonly transactions: TransactionsService,
    private readonly audit: AuditService,
  ) {}

  async onboardingStatus(user: User): Promise<OnboardingStatus> {
    return evaluateOnboarding(await this.transactions.coverage(user.id));
  }

  private async parse(file: UploadedFileLike) {
    const kind = detectFileKind(file.buffer);
    if (!kind) throw new BadRequestException('FILE_TYPE_NOT_SUPPORTED');
    try {
      const rows = kind === 'pdf' ? await parsePdf(file.buffer) : parseSpreadsheet(file.buffer, kind === 'csv');
      return { kind, rows };
    } catch (e) {
      if (e instanceof ParseError) throw new BadRequestException(e.code);
      throw new BadRequestException('FILE_UNREADABLE');
    }
  }

  async import(user: User, file: UploadedFileLike, ip: string) {
    if (!file?.buffer?.length) throw new BadRequestException('FILE_REQUIRED');
    if (file.size > 10 * 1024 * 1024) throw new PayloadTooLargeException('FILE_TOO_LARGE');

    const dek = this.transactions.dek(user);
    const fileHash = this.crypto.userHmac(dek, file.buffer.toString('base64'));
    if (await this.batches.exists({ where: { userId: user.id, fileHash } })) {
      throw new ConflictException('FILE_ALREADY_IMPORTED');
    }

    const { kind, rows } = await this.parse(file);
    const today = new Date().toISOString().slice(0, 10);
    const valid = rows.filter((r) => r.date <= today);
    if (!valid.length) throw new BadRequestException('NO_TRANSACTIONS');

    const dates = valid.map((r) => r.date).sort();
    const periodStart = dates[0];
    const periodEnd = dates[dates.length - 1];

    // Duplicates: same (date, amount, description, n-th occurrence) already stored.
    const occurrences = new Map<string, number>();
    const withHash = valid.map((r: ParsedTransaction) => {
      const base = `${r.date}|${r.amountCents}|${normalizeText(r.description)}`;
      const n = (occurrences.get(base) ?? 0) + 1;
      occurrences.set(base, n);
      return { ...r, dedupHash: this.crypto.userHmac(dek, `${base}|${n}`) };
    });
    const existing = await this.txs.find({
      select: { dedupHash: true },
      where: { userId: user.id, date: Between(periodStart, periodEnd) },
    });
    const seen = new Set(existing.map((e) => e.dedupHash));
    const fresh = withHash.filter((r) => !seen.has(r.dedupHash));

    const engine = await this.categorizer.forUser(user.id, dek);
    const aad = txAad(user.id);

    const batch = await this.txs.manager.transaction(async (em) => {
      const b = await em.save(
        em.create(ImportBatch, {
          userId: user.id,
          fileNameEnc: this.crypto.encryptWithKey(file.originalname.slice(0, 200), dek, `file:${user.id}`),
          fileType: kind,
          fileHash,
          rowsTotal: valid.length,
          rowsImported: fresh.length,
          rowsDuplicated: valid.length - fresh.length,
          periodStart,
          periodEnd,
        }),
      );
      for (let i = 0; i < fresh.length; i += 500) {
        await em.insert(
          Transaction,
          fresh.slice(i, i + 500).map((r) => ({
            userId: user.id,
            importId: b.id,
            date: r.date,
            amountEnc: this.crypto.encryptWithKey(String(r.amountCents), dek, aad),
            descriptionEnc: this.crypto.encryptWithKey(r.description, dek, aad),
            categoryId: engine.categorize(r.description, r.amountCents),
            dedupHash: r.dedupHash,
          })),
        );
      }
      return b;
    });

    const onboarding = await this.onboardingStatus(user);
    if (onboarding.completed && !user.onboardingCompleted) {
      await this.users.update(user.id, { onboardingCompleted: true });
    }
    await this.audit.log({
      action: 'import.created',
      userId: user.id,
      actorId: user.id,
      ip,
      meta: { importId: batch.id, kind, rows: valid.length, imported: fresh.length },
    });
    return {
      id: batch.id,
      fileType: kind,
      rowsTotal: batch.rowsTotal,
      rowsImported: batch.rowsImported,
      rowsDuplicated: batch.rowsDuplicated,
      periodStart,
      periodEnd,
      onboarding,
    };
  }

  async list(user: User) {
    const dek = this.transactions.dek(user);
    const rows = await this.batches.find({ where: { userId: user.id }, order: { createdAt: 'DESC' }, take: 200 });
    return rows.map((b) => ({
      id: b.id,
      fileName: this.crypto.decryptWithKey(b.fileNameEnc, dek, `file:${user.id}`),
      fileType: b.fileType,
      rowsTotal: b.rowsTotal,
      rowsImported: b.rowsImported,
      rowsDuplicated: b.rowsDuplicated,
      periodStart: b.periodStart,
      periodEnd: b.periodEnd,
      createdAt: b.createdAt.toISOString(),
    }));
  }

  async remove(user: User, id: string, ip: string) {
    const batch = await this.batches.findOne({ where: { id, userId: user.id } });
    if (!batch) throw new NotFoundException('IMPORT_NOT_FOUND');
    await this.txs.manager.transaction(async (em) => {
      await em.delete(Transaction, { userId: user.id, importId: id });
      await em.delete(ImportBatch, { id, userId: user.id });
    });
    const onboarding = await this.onboardingStatus(user);
    if (!onboarding.completed && user.onboardingCompleted) {
      await this.users.update(user.id, { onboardingCompleted: false });
    }
    await this.audit.log({ action: 'import.deleted', userId: user.id, actorId: user.id, ip, meta: { importId: id } });
  }
}
