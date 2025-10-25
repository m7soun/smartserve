import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  Index,
  JoinColumn,
} from 'typeorm';
import { Order } from '../../orders/entities/order.entity';
import { User } from '../../auth/entities/user.entity';

export enum TranscriptFrameType {
  TRANSCRIPT = 'transcript',
  PARTIAL = 'partial',
  END = 'end',
  SYSTEM = 'system',
  ERROR = 'error',
}

@Entity('transcript_frames')
@Index(['orderId'])
@Index(['sessionId'])
@Index(['agentId'])
@Index(['customerId'])
@Index(['timestamp'])
@Index(['type'])
export class TranscriptFrame {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' })
  id: string;

  @Column({ type: 'uuid', nullable: true, name: 'order_id' })
  orderId?: string;

  @Column({ type: 'varchar', length: 255, name: 'session_id' })
  sessionId: string;

  @Column({ type: 'uuid', name: 'agent_id', nullable: true })
  agentId?: string;

  @Column({ type: 'uuid', name: 'customer_id', nullable: true })
  customerId?: string;

  @Column({
    type: 'enum',
    enum: TranscriptFrameType,
    default: TranscriptFrameType.TRANSCRIPT,
  })
  type: TranscriptFrameType;

  @Column({ type: 'text' })
  text: string;

  @Column({ type: 'timestamptz' })
  timestamp: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata?: any;

  @Column({ type: 'float', nullable: true })
  confidence?: number;

  @Column({ type: 'varchar', length: 10, nullable: true })
  language?: string;

  @Column({ type: 'integer', nullable: true, name: 'sequence_number' })
  sequenceNumber?: number;

  @Column({ type: 'integer', nullable: true })
  duration?: number;

  @Column({ type: 'boolean', default: false, name: 'is_final' })
  isFinal: boolean;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @ManyToOne(() => Order, (order) => order.transcriptFrames, {
    onDelete: 'CASCADE',
    nullable: true,
  })
  @JoinColumn({ name: 'order_id' })
  order?: Order;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'agent_id' })
  agent?: User;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'customer_id' })
  customer?: User;

  isTranscript(): boolean {
    return this.type === TranscriptFrameType.TRANSCRIPT;
  }

  isPartial(): boolean {
    return this.type === TranscriptFrameType.PARTIAL;
  }

  isEnd(): boolean {
    return this.type === TranscriptFrameType.END;
  }

  isSystem(): boolean {
    return this.type === TranscriptFrameType.SYSTEM;
  }

  isError(): boolean {
    return this.type === TranscriptFrameType.ERROR;
  }

  getWordCount(): number {
    return this.text.trim().split(/\s+/).length;
  }

  getCharacterCount(): number {
    return this.text.length;
  }

  containsKeywords(keywords: string[]): boolean {
    const lowerText = this.text.toLowerCase();
    return keywords.some(keyword => lowerText.includes(keyword.toLowerCase()));
  }

  extractNumbers(): number[] {
    const numbers = this.text.match(/\d+(\.\d+)?/g);
    return numbers ? numbers.map(n => parseFloat(n)) : [];
  }

  extractPhoneNumbers(): string[] {
    const phoneRegex = /(\+?\d{1,3}[-.\s]?)?\(?\d{1,4}\)?[-.\s]?\d{1,4}[-.\s]?\d{1,4}/g;
    const matches = this.text.match(phoneRegex);
    return matches || [];
  }

  extractEmails(): string[] {
    const emailRegex = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g;
    const matches = this.text.match(emailRegex);
    return matches || [];
  }

  getSentiment(): 'positive' | 'negative' | 'neutral' {
    const positiveWords = ['thank', 'great', 'good', 'excellent', 'perfect', 'wonderful', 'love', 'best'];
    const negativeWords = ['bad', 'terrible', 'awful', 'horrible', 'worst', 'hate', 'disappoint', 'wrong'];

    const lowerText = this.text.toLowerCase();
    const positiveCount = positiveWords.filter(word => lowerText.includes(word)).length;
    const negativeCount = negativeWords.filter(word => lowerText.includes(word)).length;

    if (positiveCount > negativeCount) return 'positive';
    if (negativeCount > positiveCount) return 'negative';
    return 'neutral';
  }
}
