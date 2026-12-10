import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ENV, type AppEnv } from '../config/env.js';
import { buildDataSourceOptions } from './data-source.js';
import { ENTITIES } from './entities/index.js';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ENV],
      useFactory: (env: AppEnv) => ({
        ...buildDataSourceOptions(env.DATABASE_URL, env.DATABASE_SSL),
        migrationsRun: true,
      }),
    }),
    TypeOrmModule.forFeature(ENTITIES),
  ],
  exports: [TypeOrmModule],
})
export class DatabaseModule {}
