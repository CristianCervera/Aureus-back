import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { PeriodQueryDto } from '../../common/dto/period.dto.js';

export class ListTransactionsDto extends PeriodQueryDto {
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsIn(['income', 'expense'])
  type?: 'income' | 'expense';

  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string;

  @IsOptional()
  @IsIn(['date', '-date', 'amount', '-amount'])
  sort?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(200)
  pageSize?: number;
}

export class UpdateTransactionDto {
  @IsUUID()
  categoryId: string;

  /** Optional keyword to learn a rule ("always put X in this category"). */
  @IsOptional()
  @IsString()
  @MaxLength(80)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  rulePattern?: string;

  @IsOptional()
  @IsBoolean()
  applyToSimilar?: boolean;
}
