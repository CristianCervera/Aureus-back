import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import type { AuthedRequest } from '../common/decorators/index.js';

/** The superadmin can only use the admin API with two-factor authentication enabled. */
@Injectable()
export class AdminMfaGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const { user } = ctx.switchToHttp().getRequest<AuthedRequest>();
    if (!user?.totpEnabled) throw new ForbiddenException('ADMIN_MFA_REQUIRED');
    return true;
  }
}
