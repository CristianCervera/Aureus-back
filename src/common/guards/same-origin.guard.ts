import { CanActivate, ExecutionContext, ForbiddenException, Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { ENV, type AppEnv } from '../../config/env.js';

/**
 * Defence in depth against CSRF on the cookie-authenticated endpoints
 * (refresh / logout). The cookie is already SameSite=Strict; on top of that
 * the request must come from an allowed Origin and carry a custom header
 * that browsers cannot send cross-site without a CORS pre-flight.
 */
@Injectable()
export class SameOriginGuard implements CanActivate {
  constructor(@Inject(ENV) private readonly env: AppEnv) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<Request>();
    const origin = req.headers.origin;
    if (origin && !this.env.CORS_ORIGINS.includes(origin)) throw new ForbiddenException('ORIGIN_REJECTED');
    if (req.headers['x-requested-with'] !== 'aureus') throw new ForbiddenException('ORIGIN_REJECTED');
    return true;
  }
}
