import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  ManyToOne,
  OneToMany,
  Index,
  JoinColumn,
} from 'typeorm';
import { User } from '../../auth/entities/user.entity';
import { TranscriptFrame } from '../../transcripts/entities/transcript-frame.entity';

export enum OrderStatus {
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
  PREPARING = 'preparing',
  READY = 'ready',
  DELIVERED = 'delivered',
  CANCELLED = 'cancelled',
}

@Entity('orders')
@Index(['orderNumber'], { unique: true })
@Index(['sessionId'])
@Index(['status'])
@Index(['createdAt'])
@Index(['totalPrice'])
@Index(['restaurantId'])
@Index(['customerId'])
@Index(['agentId'])
@Index(['status', 'createdAt'])
@Index(['restaurantId', 'status'])
@Index(['customerId', 'status'])
@Index(['deletedAt'], { where: '"deleted_at" IS NULL' })
export class Order {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50, unique: true, name: 'order_number' })
  orderNumber: string;

  @Column({ type: 'varchar', length: 255, nullable: true, name: 'session_id' })
  sessionId?: string;

  @Column({ type: 'uuid', name: 'customer_id' })
  customerId: string;

  @Column({ type: 'uuid', nullable: true, name: 'agent_id' })
  agentId?: string;

  @Column({ type: 'uuid', name: 'restaurant_id' })
  restaurantId: string;

  @Column({
    type: 'enum',
    enum: OrderStatus,
    default: OrderStatus.PENDING,
  })
  status: OrderStatus;

  @Column({ type: 'jsonb' })
  items: any;

  @Column({ type: 'decimal', precision: 10, scale: 2, name: 'total_price' })
  totalPrice: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata?: any;

  @Column({ type: 'varchar', length: 255, nullable: true, name: 'customer_phone' })
  customerPhone?: string;

  @Column({ type: 'text', nullable: true, name: 'delivery_address' })
  deliveryAddress?: string;

  @Column({ type: 'text', nullable: true, name: 'notes' })
  notes?: string;

  @Column({ type: 'timestamp', nullable: true, name: 'confirmed_at' })
  confirmedAt?: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'preparing_at' })
  preparingAt?: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'ready_at' })
  readyAt?: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'delivered_at' })
  deliveredAt?: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'cancelled_at' })
  cancelledAt?: Date;

  @Column({ type: 'integer', nullable: true, name: 'estimated_minutes' })
  estimatedMinutes?: number;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;

  @DeleteDateColumn({ type: 'timestamptz', nullable: true, name: 'deleted_at' })
  deletedAt?: Date;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'customer_id' })
  customer?: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'agent_id' })
  agent?: User;

  @OneToMany(() => TranscriptFrame, (frame) => frame.order)
  transcriptFrames?: TranscriptFrame[];

  isPending(): boolean {
    return this.status === OrderStatus.PENDING;
  }

  isConfirmed(): boolean {
    return this.status === OrderStatus.CONFIRMED;
  }

  isPreparing(): boolean {
    return this.status === OrderStatus.PREPARING;
  }

  isReady(): boolean {
    return this.status === OrderStatus.READY;
  }

  isDelivered(): boolean {
    return this.status === OrderStatus.DELIVERED;
  }

  isCancelled(): boolean {
    return this.status === OrderStatus.CANCELLED;
  }

  isActive(): boolean {
    return !this.isCancelled() && !this.isDelivered();
  }

  canTransitionTo(newStatus: OrderStatus): boolean {
    const transitions: Record<OrderStatus, OrderStatus[]> = {
      [OrderStatus.PENDING]: [OrderStatus.CONFIRMED, OrderStatus.CANCELLED],
      [OrderStatus.CONFIRMED]: [OrderStatus.PREPARING, OrderStatus.CANCELLED],
      [OrderStatus.PREPARING]: [OrderStatus.READY, OrderStatus.CANCELLED],
      [OrderStatus.READY]: [OrderStatus.DELIVERED, OrderStatus.CANCELLED],
      [OrderStatus.DELIVERED]: [],
      [OrderStatus.CANCELLED]: [],
    };

    return transitions[this.status]?.includes(newStatus) || false;
  }

  updateStatusTimestamp(status: OrderStatus): void {
    const now = new Date();
    switch (status) {
      case OrderStatus.CONFIRMED:
        this.confirmedAt = now;
        break;
      case OrderStatus.PREPARING:
        this.preparingAt = now;
        break;
      case OrderStatus.READY:
        this.readyAt = now;
        break;
      case OrderStatus.DELIVERED:
        this.deliveredAt = now;
        break;
      case OrderStatus.CANCELLED:
        this.cancelledAt = now;
        break;
    }
  }

  getElapsedTime(): number {
    return Date.now() - this.createdAt.getTime();
  }

  getEstimatedDeliveryTime(): Date | null {
    if (!this.estimatedMinutes) {
      return null;
    }
    const baseTime = this.confirmedAt || this.createdAt;
    return new Date(baseTime.getTime() + this.estimatedMinutes * 60000);
  }
}
