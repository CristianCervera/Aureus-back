import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { ClientIp, CurrentUser, Public } from '../common/decorators/index.js';
import { SameOriginGuard } from '../common/guards/same-origin.guard.js';
import { CryptoService } from '../common/crypto/crypto.service.js';
import { ENV, type AppEnv } from '../config/env.js';
import type { User } from '../database/entities/index.js';
import { toProfile } from '../users/user-profile.js';
import { AuthService, type SessionTokens } from './auth.service.js';
import { LoginDto, MfaCodeDto, MfaDisableDto, MfaLoginDto, RegisterDto } from './dto/auth.dto.js';

const STRICT = { default: { limit: 5, ttl: 60_000 } };

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly crypto: CryptoService,
    @Inject(ENV) private readonly env: AppEnv,
  ) {}

  private get cookieName() {
    return this.env.NODE_ENV === 'production' ? '__Secure-aureus_rt' : 'aureus_rt';
  }

  private send(res: Response, s: SessionTokens) {
    res.cookie(this.cookieName, s.refreshToken, {
      httpOnly: true,
      secure: this.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/api/auth',
      expires: s.refreshExpires,
    });
    return { accessToken: s.accessToken, expiresIn: s.expiresIn, user: s.user };
  }

  private clear(res: Response) {
    res.clearCookie(this.cookieName, {
      httpOnly: true,
      secure: this.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/api/auth',
    });
  }

  private meta(req: Request, ip: string) {
    return { ip, userAgent: req.headers['user-agent'] };
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @Post('register')
  async register(@Body() dto: RegisterDto, @Req() req: Request, @Res({ passthrough: true }) res: Response, @ClientIp() ip: string) {
    return this.send(res, await this.auth.register(dto, this.meta(req, ip)));
  }

  @Public()
  @Throttle(STRICT)
  @HttpCode(200)
  @Post('login')
  async login(@Body() dto: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response, @ClientIp() ip: string) {
    const result = await this.auth.login(dto, this.meta(req, ip));
    return 'mfaRequired' in result ? result : this.send(res, result);
  }

  @Public()
  @Throttle(STRICT)
  @HttpCode(200)
  @Post('login/mfa')
  async loginMfa(@Body() dto: MfaLoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response, @ClientIp() ip: string) {
    return this.send(res, await this.auth.loginMfa(dto.mfaToken, dto.code, this.meta(req, ip)));
  }

  @Public()
  @UseGuards(SameOriginGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(200)
  @Post('refresh')
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response, @ClientIp() ip: string) {
    try {
      return this.send(res, await this.auth.refresh(req.cookies?.[this.cookieName], this.meta(req, ip)));
    } catch (e) {
      this.clear(res);
      throw e;
    }
  }

  @Public()
  @UseGuards(SameOriginGuard)
  @HttpCode(204)
  @Post('logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(req.cookies?.[this.cookieName]);
    this.clear(res);
  }

  @HttpCode(204)
  @Post('logout-all')
  async logoutAll(@CurrentUser() user: User, @Res({ passthrough: true }) res: Response) {
    await this.auth.revokeAll(user.id);
    this.clear(res);
  }

  @Get('me')
  me(@CurrentUser() user: User) {
    return toProfile(user, this.crypto);
  }

  @Throttle(STRICT)
  @Post('mfa/setup')
  mfaSetup(@CurrentUser() user: User) {
    return this.auth.mfaSetup(user);
  }

  @Throttle(STRICT)
  @HttpCode(204)
  @Post('mfa/enable')
  async mfaEnable(@CurrentUser() user: User, @Body() dto: MfaCodeDto, @ClientIp() ip: string) {
    await this.auth.mfaEnable(user, dto.code, ip);
  }

  @Throttle(STRICT)
  @HttpCode(204)
  @Post('mfa/disable')
  async mfaDisable(@CurrentUser() user: User, @Body() dto: MfaDisableDto, @ClientIp() ip: string) {
    await this.auth.mfaDisable(user, dto.password, dto.code, ip);
  }
}
