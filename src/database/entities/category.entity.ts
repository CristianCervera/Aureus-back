import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export type CategoryType = 'income' | 'expense';

@Entity('categories')
@Index(['userId', 'key'], { unique: true })
export class Category {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Stable identifier used by the front-end for translations (system categories). */
  @Column({ type: 'varchar', length: 48 })
  key: string;

  @Column({ name: 'name_es', type: 'varchar', length: 60 })
  nameEs: string;

  @Column({ name: 'name_en', type: 'varchar', length: 60 })
  nameEn: string;

  @Column({ type: 'varchar', length: 32, default: 'tag' })
  icon: string;

  @Column({ type: 'varchar', length: 7, default: '#8b9cff' })
  color: string;

  @Column({ type: 'varchar', length: 8 })
  type: CategoryType;

  /** null = global category managed by the superadmin. */
  @Index()
  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId: string | null;

  /** Fallback category used when no rule matches. */
  @Column({ name: 'is_fallback', type: 'boolean', default: false })
  isFallback: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
