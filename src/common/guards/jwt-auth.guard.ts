import { CanActivate, ExecutionContext, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { ENV, type AppEnv } from '../../config/env.js';
import { User } from '../../database/entities/index.js';
import { IS_PUBLIC, type AuthedRequest } from '../decorators/index.js';

export interface AccessTokenPayload {
  sub: string;
  role: string;
  tv: number;
  typ: 'access';
}

/**
 * Global guard: every route requires a valid access token unless marked @Public().
 * The user is re-read on every request so disabling an account, changing the
 * password or revoking sessions takes effect immediately (tokenVersion).
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    @Inject(ENV) private readonly env: AppEnv,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]);
    if (isPublic) return true;

    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedException('AUTH_REQUIRED');

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(header.slice(7), {
        secret: this.env.JWT_ACCESS_SECRET,
        algorithms: ['HS256'],
        issuer: 'aureus',
        audience: 'aureus-web',
      });
    } catch {
      throw new UnauthorizedException('TOKEN_INVALID');
    }
    if (payload.typ !== 'access') throw new UnauthorizedException('TOKEN_INVALID');

    const user = await this.users.findOne({ where: { id: payload.sub } });
    if (!user || user.status !== 'active' || user.tokenVersion !== payload.tv) {
      throw new UnauthorizedException('TOKEN_INVALID');
    }
    req.user = user;
    return true;
  }
}
