import { IsString, IsNotEmpty, IsUUID, IsEnum, IsDateString, IsOptional } from 'class-validator';
import { TranscriptFrameType } from '../../transcripts/entities/transcript-frame.entity';

export class TranscriptFrameDto {
  @IsString()
  @IsNotEmpty()
  sessionId: string;

  @IsEnum(TranscriptFrameType)
  type: TranscriptFrameType;

  @IsString()
  @IsNotEmpty()
  text: string;

  @IsOptional()
  @IsUUID()
  agentId?: string;

  @IsOptional()
  @IsUUID()
  customerId?: string;

  @IsOptional()
  @IsDateString()
  timestamp?: string;
}

export class SessionContextDto {
  @IsString()
  @IsNotEmpty()
  sessionId: string;

  @IsUUID()
  agentId: string;

  @IsUUID()
  customerId: string;

  @IsOptional()
  @IsUUID()
  orderId?: string;
}
