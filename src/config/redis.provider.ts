import { Provider, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as Redis from 'redis';

export const REDIS_PUBLISHER = 'REDIS_PUBLISHER';
export const REDIS_SUBSCRIBER = 'REDIS_SUBSCRIBER';

export const redisProviders: Provider[] = [
  {
    provide: REDIS_PUBLISHER,
    useFactory: async (configService: ConfigService) => {
      const logger = new Logger('RedisPublisher');
      const client = Redis.createClient({
        socket: {
          host: configService.get('redis.host'),
          port: configService.get('redis.port'),
        },
        password: configService.get('redis.password') || undefined,
        database: configService.get('redis.db'),
      });

      client.on('error', (err) => logger.error('Redis Publisher Error:', err));
      client.on('connect', () => logger.log('Redis Publisher Connected'));

      await client.connect();
      return client;
    },
    inject: [ConfigService],
  },
  {
    provide: REDIS_SUBSCRIBER,
    useFactory: async (configService: ConfigService) => {
      const logger = new Logger('RedisSubscriber');
      const client = Redis.createClient({
        socket: {
          host: configService.get('redis.host'),
          port: configService.get('redis.port'),
        },
        password: configService.get('redis.password') || undefined,
        database: configService.get('redis.db'),
      });

      client.on('error', (err) => logger.error('Redis Subscriber Error:', err));
      client.on('connect', () => logger.log('Redis Subscriber Connected'));

      await client.connect();
      return client;
    },
    inject: [ConfigService],
  },
];
