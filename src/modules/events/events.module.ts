import { Module } from '@nestjs/common';
import { CacheModule } from '@nestjs/cache-manager';
import { OrderEventsGateway } from './gateways/order-events.gateway';
import { AuthModule } from '../auth/auth.module';
import { redisProviders } from '../../config/redis.provider';

@Module({
  imports: [
    CacheModule.register({
      ttl: 60,
      max: 1000,
    }),
    AuthModule,
  ],
  providers: [OrderEventsGateway, ...redisProviders],
  exports: [],
})
export class EventsModule {}
