import { Transform } from 'class-transformer';
import { IsIn, IsISO8601, IsOptional, IsString, Length, Matches, MaxLength, ValidateIf } from 'class-validator';

export class UpdateProfileDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(2, 80)
  name?: string;

  @IsOptional()
  @IsIn(['es', 'en'])
  language?: 'es' | 'en';
}

export class DeleteAccountDto {
  @IsString()
  @MaxLength(128)
  password: string;

  @IsOptional()
  @Matches(/^\d{6}$/)
  code?: string;
}

export class PurgeDataDto {
  @IsIn(['all', 'range'])
  scope: 'all' | 'range';

  @ValidateIf((o: PurgeDataDto) => o.scope === 'range')
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from?: string;

  @ValidateIf((o: PurgeDataDto) => o.scope === 'range')
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to?: string;

  @IsString()
  @MaxLength(128)
  password: string;

  @IsOptional()
  @Matches(/^\d{6}$/)
  code?: string;
}
