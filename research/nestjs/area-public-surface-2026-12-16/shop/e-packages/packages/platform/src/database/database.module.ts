import { type DynamicModule, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { Logger as TypeOrmLogger } from 'typeorm';
import type { PostgresDataSourceOptions } from 'typeorm/driver/postgres/PostgresDataSourceOptions';
import { DatabaseConfig } from './database.config';

/** The connection settings every program of the service uses, built from the DB_ section. */
export function connectionOptions(cfg: DatabaseConfig): PostgresDataSourceOptions {
  return {
    type: 'postgres',
    host: cfg.host,
    port: cfg.port,
    database: cfg.name,
    username: cfg.user,
    password: cfg.password.reveal(),
    poolSize: cfg.poolSize,
    extra: { options: `-c search_path=${cfg.schema}` },
    synchronize: false,
  };
}

/**
 * One connection pool for the program. Entities are not listed here: each
 * area registers its own with TypeOrmModule.forFeature and autoLoadEntities
 * collects them, so this module never imports an area.
 */
@Module({})
export class DatabaseModule {
  static forRoot(options: { logger?: TypeOrmLogger } = {}): DynamicModule {
    return {
      module: DatabaseModule,
      imports: [
        TypeOrmModule.forRootAsync({
          inject: [DatabaseConfig],
          useFactory: (cfg: DatabaseConfig) => ({
            ...connectionOptions(cfg),
            autoLoadEntities: true,
            retryAttempts: 1,
            logging: options.logger ? true : false,
            logger: options.logger,
          }),
        }),
      ],
    };
  }
}
