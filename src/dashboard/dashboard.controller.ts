import { Controller, Get, Query } from '@nestjs/common';
import { PeriodQueryDto, resolvePeriod } from '../common/dto/period.dto.js';
import { CurrentUser } from '../common/decorators/index.js';
import type { User } from '../database/entities/index.js';
import { DashboardService } from './dashboard.service.js';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  summary(@CurrentUser() user: User, @Query() q: PeriodQueryDto) {
    const { from, to } = resolvePeriod(q);
    return this.dashboard.summary(user, from, to);
  }
}
