import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Category } from './category.entity.js';

@Entity('category_rules')
export class CategoryRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'category_id', type: 'uuid' })
  categoryId: string;

  @ManyToOne(() => Category, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'category_id' })
  category?: Category;

  /**
   * Keyword matched against the normalised description.
   * Global rules: plain text. User rules: encrypted with the user's DEK because
   * they usually contain personal merchants or people's names.
   */
  @Column({ type: 'text' })
  pattern: string;

  @Column({ type: 'int', default: 100 })
  priority: number;

  @Index()
  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
