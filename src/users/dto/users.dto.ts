import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';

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
