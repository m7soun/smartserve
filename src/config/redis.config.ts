import { ConfigService } from '@nestjs/config';
import * as redisStore from 'cache-manager-redis-store';

export const getRedisConfig = (configService: ConfigService) => ({
  store: redisStore,
  host: configService.get('redis.host'),
  port: configService.get('redis.port'),
  db: configService.get('redis.db'),
  password: configService.get('redis.password'),
  ttl: configService.get('cache.ttl'),
  max: configService.get('cache.max'),
});
