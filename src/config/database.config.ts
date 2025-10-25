import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';

export const getDatabaseConfig = (
  configService: ConfigService,
): TypeOrmModuleOptions => ({
  type: 'postgres',
  host: configService.get('database.host'),
  port: configService.get('database.port'),
  database: configService.get('database.name'),
  username: configService.get('database.user'),
  password: configService.get('database.password'),
  synchronize: configService.get('database.synchronize'),
  logging: configService.get('database.logging'),
  entities: [__dirname + '/..*.entity{.ts,.js}'],
  migrations: [__dirname + '/../database/migrations/*{.ts,.js}'],
  subscribers: [],
  extra: {
    max: configService.get('database.poolSize'),
    min: configService.get('database.poolMin'),
    idleTimeoutMillis: configService.get('database.poolIdleTimeout'),
  },
  autoLoadEntities: true,
  ssl: configService.get('env') === 'production' ? { rejectUnauthorized: false } : false,
});
