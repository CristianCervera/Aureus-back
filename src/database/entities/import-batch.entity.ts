import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('import_batches')
export class ImportBatch {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'file_name_enc', type: 'text' })
  fileNameEnc: string;

  @Column({ name: 'file_type', type: 'varchar', length: 8 })
  fileType: 'pdf' | 'xlsx' | 'xls' | 'csv';

  /** Keyed hash of the file contents: re-uploading the same file is detected. */
  @Column({ name: 'file_hash', type: 'varchar', length: 64 })
  fileHash: string;

  @Column({ name: 'rows_total', type: 'int', default: 0 })
  rowsTotal: number;

  @Column({ name: 'rows_imported', type: 'int', default: 0 })
  rowsImported: number;

  @Column({ name: 'rows_duplicated', type: 'int', default: 0 })
  rowsDuplicated: number;

  @Column({ name: 'period_start', type: 'date', nullable: true })
  periodStart: string | null;

  @Column({ name: 'period_end', type: 'date', nullable: true })
  periodEnd: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
