import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class AdminListDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(100)
  pageSize?: number;
}

export class AdminAuditDto extends AdminListDto {
  @IsOptional()
  @IsString()
  @MaxLength(48)
  action?: string;

  @IsOptional()
  @IsUUID()
  userId?: string;
}

export class AdminUpdateUserDto {
  @IsOptional()
  @IsIn(['user', 'superadmin'])
  role?: 'user' | 'superadmin';

  @IsOptional()
  @IsIn(['active', 'disabled'])
  status?: 'active' | 'disabled';
}
