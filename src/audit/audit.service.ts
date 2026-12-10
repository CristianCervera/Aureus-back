import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { CryptoService } from '../common/crypto/crypto.service.js';
import { AuditLog } from '../database/entities/index.js';

export interface AuditEntry {
  action: string;
  userId?: string | null;
  actorId?: string | null;
  ip?: string | null;
  meta?: Record<string, unknown>;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    @InjectRepository(AuditLog) private readonly repo: Repository<AuditLog>,
    private readonly crypto: CryptoService,
  ) {}

  async log(entry: AuditEntry): Promise<void> {
    try {
      await this.repo.insert({
        action: entry.action,
        userId: entry.userId ?? null,
        actorId: entry.actorId ?? null,
        ipHash: entry.ip ? this.crypto.blindIndex(entry.ip, 'ip').slice(0, 64) : null,
        meta: (entry.meta ?? null) as never,
      });
    } catch (err) {
      // Auditing must never break the request, but it must be visible.
      this.logger.error(`Audit write failed for ${entry.action}: ${(err as Error).message}`);
    }
  }
}
