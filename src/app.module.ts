import { Controller, Get, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { UnhandledErrorFilter } from './common/filters/unhandled.filter.js';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuditModule } from './audit/audit.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CryptoModule } from './common/crypto/crypto.module.js';
import { Public } from './common/decorators/index.js';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard.js';
import { AppConfigModule } from './config/config.module.js';
import { DatabaseModule } from './database/database.module.js';
import { FinanceModule } from './finance.module.js';

@Controller('health')
class HealthController {
  @Public()
  @Get()
  health() {
    return { status: 'ok' };
  }
}

@Module({
  imports: [
    AppConfigModule,
    CryptoModule,
    DatabaseModule,
    AuditModule,
    // Global rate limit; sensitive routes define stricter ones.
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 120 }]),
    AuthModule,
    FinanceModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_FILTER, useClass: UnhandledErrorFilter },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
})
export class AppModule {}
