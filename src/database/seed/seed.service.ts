import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, type Repository } from 'typeorm';
import { AuthService } from '../../auth/auth.service.js';
import { PASSWORD_REGEX } from '../../auth/dto/auth.dto.js';
import { ENV, type AppEnv } from '../../config/env.js';
import { Category, CategoryRule, User } from '../entities/index.js';
import { DEFAULT_CATEGORIES } from './default-categories.js';

/** Idempotent bootstrap: default categories/rules and the first superadmin. */
@Injectable()
export class SeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SeedService.name);

  constructor(
    @InjectRepository(Category) private readonly categories: Repository<Category>,
    @InjectRepository(CategoryRule) private readonly rules: Repository<CategoryRule>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly auth: AuthService,
    @Inject(ENV) private readonly env: AppEnv,
  ) {}

  async onApplicationBootstrap() {
    await this.seedCategories();
    await this.seedSuperadmin();
  }

  private async seedCategories() {
    for (const c of DEFAULT_CATEGORIES) {
      const existing = await this.categories.findOne({ where: { key: c.key, userId: IsNull() } });
      if (existing) continue;
      const cat = await this.categories.save(
        this.categories.create({
          key: c.key, nameEs: c.es, nameEn: c.en, type: c.type, icon: c.icon, color: c.color,
          isFallback: !!c.fallback, userId: null,
        }),
      );
      if (c.rules.length) {
        await this.rules.insert(c.rules.map((pattern) => ({ categoryId: cat.id, pattern, priority: 100, userId: null })));
      }
      this.logger.log(`Seeded category ${c.key}`);
    }
  }

  private async seedSuperadmin() {
    const { SUPERADMIN_EMAIL: email, SUPERADMIN_PASSWORD: password } = this.env;
    if (await this.users.exists({ where: { role: 'superadmin' } })) return;
    if (!email || !password) {
      this.logger.warn('No superadmin exists. Set SUPERADMIN_EMAIL and SUPERADMIN_PASSWORD to create one.');
      return;
    }
    if (!PASSWORD_REGEX.test(password)) {
      throw new Error('SUPERADMIN_PASSWORD does not meet the password policy (12+ chars, upper, lower, digit, symbol)');
    }
    await this.auth.createUser({ email, password, name: 'Superadmin', language: 'es', role: 'superadmin' });
    this.logger.log('Superadmin created. Remove SUPERADMIN_PASSWORD from the environment now.');
  }
}
