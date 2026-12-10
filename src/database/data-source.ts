import { DataSource, type DataSourceOptions } from 'typeorm';
import { ENTITIES } from './entities/index.js';

export function buildDataSourceOptions(url: string, ssl: boolean): DataSourceOptions {
  return {
    type: 'postgres',
    url,
    ssl: ssl ? { rejectUnauthorized: true } : false,
    entities: ENTITIES,
    migrations: [`${import.meta.dirname}/migrations/*.js`],
    synchronize: false,
    logging: ['error'],
  };
}

/** Used by the TypeORM CLI (npm run migration:generate / migration:run). */
if (process.env.TYPEORM_CLI === '1') {
  try {
    process.loadEnvFile();
  } catch {
    /* .env optional */
  }
}
export default new DataSource(
  buildDataSourceOptions(process.env.DATABASE_URL ?? '', process.env.DATABASE_SSL === 'true'),
);
