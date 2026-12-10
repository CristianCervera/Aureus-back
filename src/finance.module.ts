import { Module } from '@nestjs/common';
import { AdminController } from './admin/admin.controller.js';
import { AuthModule } from './auth/auth.module.js';
import { CategoriesController } from './categories/categories.controller.js';
import { CategorizerService } from './categories/categorizer.service.js';
import { DashboardController } from './dashboard/dashboard.controller.js';
import { DashboardService } from './dashboard/dashboard.service.js';
import { DatabaseModule } from './database/database.module.js';
import { SeedService } from './database/seed/seed.service.js';
import { ImportsController } from './imports/imports.controller.js';
import { ImportsService } from './imports/imports.service.js';
import { TransactionsController } from './transactions/transactions.controller.js';
import { TransactionsService } from './transactions/transactions.service.js';
import { UsersController } from './users/users.controller.js';

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [
    UsersController, CategoriesController, ImportsController, TransactionsController, DashboardController, AdminController,
  ],
  providers: [CategorizerService, TransactionsService, ImportsService, DashboardService, SeedService],
})
export class FinanceModule {}
