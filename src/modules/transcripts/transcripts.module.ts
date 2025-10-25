import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TranscriptsService } from './transcripts.service';
import { TranscriptIngestGateway } from './gateways/transcript-ingest.gateway';
import { TranscriptFrame } from './entities/transcript-frame.entity';
import { Order } from '../orders/entities/order.entity';
import { TranscriptsRepository } from './repositories/transcripts.repository';
import { OrdersRepository } from '../orders/repositories/orders.repository';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([TranscriptFrame, Order]),
    AuthModule,
  ],
  providers: [
    TranscriptsService,
    TranscriptIngestGateway,
    TranscriptsRepository,
    OrdersRepository,
  ],
  exports: [TranscriptsService],
})
export class TranscriptsModule {}
