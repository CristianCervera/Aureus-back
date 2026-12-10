import { Transform } from 'class-transformer';
import { Equals, IsEmail, IsIn, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';

const trimLower = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** 12-128 chars with at least one lower case, one upper case, one digit and one symbol. */
export const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{12,128}$/;

export class RegisterDto {
  @Transform(trimLower)
  @IsEmail({}, { message: 'EMAIL_INVALID' })
  @MaxLength(254)
  email: string;

  @IsString()
  @Matches(PASSWORD_REGEX, { message: 'PASSWORD_WEAK' })
  password: string;

  @Transform(trim)
  @IsString()
  @Length(2, 80, { message: 'NAME_INVALID' })
  name: string;

  @IsIn(['es', 'en'])
  language: 'es' | 'en';

  @Equals(true, { message: 'TERMS_REQUIRED' })
  acceptTerms: boolean;
}

export class LoginDto {
  @Transform(trimLower)
  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsString()
  @MaxLength(128)
  password: string;
}

export class MfaLoginDto {
  @IsString()
  @MaxLength(1024)
  mfaToken: string;

  @Matches(/^\d{6}$/)
  code: string;
}

export class MfaCodeDto {
  @Matches(/^\d{6}$/)
  code: string;
}

export class MfaDisableDto {
  @IsString()
  @MaxLength(128)
  password: string;

  @Matches(/^\d{6}$/)
  code: string;
}

export class ChangePasswordDto {
  @IsString()
  @MaxLength(128)
  currentPassword: string;

  @IsString()
  @Matches(PASSWORD_REGEX, { message: 'PASSWORD_WEAK' })
  newPassword: string;

  @IsOptional()
  @Matches(/^\d{6}$/)
  code?: string;
}
