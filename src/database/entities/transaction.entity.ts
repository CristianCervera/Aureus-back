import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('transactions')
@Index(['userId', 'dedupHash'], { unique: true })
@Index(['userId', 'date'])
export class Transaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Index()
  @Column({ name: 'import_id', type: 'uuid', nullable: true })
  importId: string | null;

  /** Kept in clear (day precision) so periods can be queried. */
  @Column({ type: 'date' })
  date: string;

  /** Amount in cents, encrypted with the user's DEK. */
  @Column({ name: 'amount_enc', type: 'text' })
  amountEnc: string;

  @Column({ name: 'description_enc', type: 'text' })
  descriptionEnc: string;

  @Column({ name: 'category_id', type: 'uuid', nullable: true })
  categoryId: string | null;

  /** True when the user picked the category by hand; rules never override it. */
  @Column({ name: 'manual_category', type: 'boolean', default: false })
  manualCategory: boolean;

  /** Per-user HMAC of (date, amount, description, occurrence) to skip duplicates. */
  @Column({ name: 'dedup_hash', type: 'varchar', length: 64 })
  dedupHash: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
