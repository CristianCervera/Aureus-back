import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, Min } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateCategoryDto {
  @Transform(trim)
  @IsString()
  @Length(2, 40)
  name: string;

  @IsIn(['income', 'expense'])
  type: 'income' | 'expense';

  @Matches(/^#[0-9a-fA-F]{6}$/)
  color: string;

  @Matches(/^[a-z0-9-]{2,32}$/)
  icon: string;
}

export class AdminCategoryDto {
  @Matches(/^[a-z0-9_]{2,48}$/)
  key: string;

  @Transform(trim)
  @IsString()
  @Length(2, 60)
  nameEs: string;

  @Transform(trim)
  @IsString()
  @Length(2, 60)
  nameEn: string;

  @IsIn(['income', 'expense'])
  type: 'income' | 'expense';

  @Matches(/^#[0-9a-fA-F]{6}$/)
  color: string;

  @Matches(/^[a-z0-9-]{2,32}$/)
  icon: string;

  @IsOptional()
  @IsBoolean()
  isFallback?: boolean;
}

export class AdminRuleDto {
  @IsUUID()
  categoryId: string;

  @Transform(trim)
  @IsString()
  @Length(2, 80)
  pattern: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  priority?: number;
}
