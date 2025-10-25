import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder, Between, In, IsNull, Not } from 'typeorm';
import { Order, OrderStatus } from '../entities/order.entity';
import { PaginationDto } from '../../../shared/interfaces/pagination.interface';

export interface OrderFilters {
  dateFrom?: Date;
  dateTo?: Date;
  status?: OrderStatus;
  customerId?: string;
  agentId?: string;
  restaurantId?: string;
  search?: string;
  sessionId?: string;
  includeDeleted?: boolean;
  minPrice?: number;
  maxPrice?: number;
}

export interface OrderStats {
  totalOrders: number;
  totalRevenue: number;
  averageOrderValue: number;
  ordersByStatus: Record<OrderStatus, number>;
  ordersByHour: Record<number, number>;
  topItems: Array<{ name: string; quantity: number; revenue: number }>;
}

@Injectable()
export class OrdersRepository {
  constructor(
    @InjectRepository(Order)
    private readonly repository: Repository<Order>,
  ) {}

  async create(data: Partial<Order>): Promise<Order> {
    const order = this.repository.create(data);
    return this.repository.save(order);
  }

  async findAll(
    filters?: OrderFilters,
    pagination?: PaginationDto,
    sortBy: string = 'createdAt',
    sortOrder: 'ASC' | 'DESC' = 'DESC',
  ): Promise<{ items: Order[]; total: number }> {
    const query = this.buildQuery(filters);

    if (pagination) {
      const page = pagination.page || 1;
      const limit = pagination.limit || 20;
      query.skip((page - 1) * limit).take(limit);
    }

    const validSortFields = ['createdAt', 'updatedAt', 'totalPrice', 'orderNumber'];
    const sortField = validSortFields.includes(sortBy) ? sortBy : 'createdAt';
    query.orderBy(`order.${sortField}`, sortOrder);

    const [items, total] = await query.getManyAndCount();
    return { items, total };
  }

  async findWithCursor(
    filters?: OrderFilters,
    cursor?: string,
    limit = 20,
    sortBy: string = 'createdAt',
    sortOrder: 'ASC' | 'DESC' = 'DESC',
  ): Promise<{ items: Order[]; nextCursor: string | null }> {
    const query = this.buildQuery(filters);

    const validSortFields = ['createdAt', 'updatedAt', 'totalPrice', 'orderNumber'];
    const sortField = validSortFields.includes(sortBy) ? sortBy : 'createdAt';

    if (cursor) {
      const decodedCursor = Buffer.from(cursor, 'base64').toString('utf-8');
      const [sortValue, id] = decodedCursor.split('|');

      const operator = sortOrder === 'DESC' ? '<' : '>';
      const equalOperator = sortOrder === 'DESC' ? '<' : '>';

      if (sortField === 'createdAt' || sortField === 'updatedAt') {
        query.andWhere(
          `(order.${sortField} ${operator} :sortValue OR (order.${sortField} = :sortValue AND order.id ${equalOperator} :id))`,
          { sortValue: new Date(sortValue), id },
        );
      } else {
        query.andWhere(
          `(order.${sortField} ${operator} :sortValue OR (order.${sortField} = :sortValue AND order.id ${equalOperator} :id))`,
          { sortValue, id },
        );
      }
    }

    query.orderBy(`order.${sortField}`, sortOrder);
    query.addOrderBy('order.id', sortOrder);
    query.limit(limit + 1);

    const items = await query.getMany();

    let nextCursor: string | null = null;
    if (items.length > limit) {
      const lastItem = items[limit - 1];
      let sortValue: string;
      if (sortField === 'createdAt' || sortField === 'updatedAt') {
        sortValue = (lastItem as any)[sortField].toISOString();
      } else {
        sortValue = String((lastItem as any)[sortField]);
      }
      const cursorData = `${sortValue}|${lastItem.id}`;
      nextCursor = Buffer.from(cursorData).toString('base64');
      items.pop();
    }

    return { items, nextCursor };
  }

  async findById(id: string, includeRelations = false): Promise<Order | null> {
    const query = this.repository.createQueryBuilder('order');

    if (includeRelations) {
      query.leftJoinAndSelect('order.customer', 'customer');
      query.leftJoinAndSelect('order.agent', 'agent');
      query.leftJoinAndSelect('order.transcriptFrames', 'transcriptFrames');
    }

    query.where('order.id = :id', { id });

    return query.getOne();
  }

  async findByOrderNumber(orderNumber: string): Promise<Order | null> {
    return this.repository.findOne({ where: { orderNumber } });
  }

  async findBySessionId(sessionId: string): Promise<Order[]> {
    return this.repository.find({
      where: { sessionId },
      order: { createdAt: 'DESC' },
    });
  }

  async findActiveOrders(restaurantId?: string): Promise<Order[]> {
    const where: any = {
      status: In([
        OrderStatus.PENDING,
        OrderStatus.CONFIRMED,
        OrderStatus.PREPARING,
        OrderStatus.READY,
      ]),
    };

    if (restaurantId) {
      where.restaurantId = restaurantId;
    }

    return this.repository.find({
      where,
      order: { createdAt: 'DESC' },
    });
  }

  async update(id: string, data: Partial<Order>): Promise<Order | null> {
    const result = await this.repository.update(id, data);
    if (result.affected === 0) {
      return null;
    }
    return this.findById(id);
  }

  async updateStatus(id: string, status: OrderStatus): Promise<Order | null> {
    const order = await this.findById(id);
    if (!order) {
      return null;
    }

    order.updateStatusTimestamp(status);
    order.status = status;

    return this.repository.save(order);
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.repository.delete(id);
    return (result.affected || 0) > 0;
  }

  async softDelete(id: string): Promise<boolean> {
    const result = await this.repository.softDelete(id);
    return (result.affected || 0) > 0;
  }

  async restore(id: string): Promise<boolean> {
    const result = await this.repository.restore(id);
    return (result.affected || 0) > 0;
  }

  async count(filters?: OrderFilters): Promise<number> {
    const query = this.buildQuery(filters);
    return query.getCount();
  }

  async getStats(
    restaurantId?: string,
    dateFrom?: Date,
    dateTo?: Date,
  ): Promise<OrderStats> {
    const baseQuery = this.repository.createQueryBuilder('order');

    if (restaurantId) {
      baseQuery.where('order.restaurantId = :restaurantId', { restaurantId });
    }

    if (dateFrom && dateTo) {
      baseQuery.andWhere('order.createdAt BETWEEN :dateFrom AND :dateTo', {
        dateFrom,
        dateTo,
      });
    }

    const totals = await baseQuery
      .select('COUNT(*)', 'totalOrders')
      .addSelect('SUM(order.totalPrice)', 'totalRevenue')
      .addSelect('AVG(order.totalPrice)', 'averageOrderValue')
      .getRawOne();

    const statusQuery = baseQuery.clone();
    const statusStats = await statusQuery
      .select('order.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('order.status')
      .getRawMany();

    const ordersByStatus: Partial<Record<OrderStatus, number>> = {};
    statusStats.forEach((stat) => {
      ordersByStatus[stat.status as OrderStatus] = parseInt(stat.count, 10);
    });

    Object.values(OrderStatus).forEach((status) => {
      if (!ordersByStatus[status]) {
        ordersByStatus[status] = 0;
      }
    });

    const hourQuery = baseQuery.clone();
    const hourStats = await hourQuery
      .select('EXTRACT(HOUR FROM order.createdAt)', 'hour')
      .addSelect('COUNT(*)', 'count')
      .groupBy('hour')
      .getRawMany();

    const ordersByHour: Record<number, number> = {};
    for (let i = 0; i < 24; i++) {
      ordersByHour[i] = 0;
    }
    hourStats.forEach((stat) => {
      ordersByHour[parseInt(stat.hour, 10)] = parseInt(stat.count, 10);
    });

    const topItems: Array<{ name: string; quantity: number; revenue: number }> = [];

    return {
      totalOrders: parseInt(totals.totalOrders, 10) || 0,
      totalRevenue: parseFloat(totals.totalRevenue) || 0,
      averageOrderValue: parseFloat(totals.averageOrderValue) || 0,
      ordersByStatus: ordersByStatus as Record<OrderStatus, number>,
      ordersByHour,
      topItems,
    };
  }

  async generateOrderNumber(): Promise<string> {
    const date = new Date();
    const year = date.getFullYear().toString().slice(-2);
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');

    const todayPrefix = `ORD${year}${month}${day}`;

    const lastOrder = await this.repository
      .createQueryBuilder('order')
      .where('order.orderNumber LIKE :prefix', { prefix: `${todayPrefix}%` })
      .orderBy('order.orderNumber', 'DESC')
      .getOne();

    let sequence = 1;
    if (lastOrder) {
      const lastSequence = parseInt(lastOrder.orderNumber.slice(-4), 10);
      sequence = lastSequence + 1;
    }

    return `${todayPrefix}${sequence.toString().padStart(4, '0')}`;
  }

  async bulkCreate(orders: Partial<Order>[]): Promise<Order[]> {
    const entities = orders.map(order => this.repository.create(order));
    return this.repository.save(entities);
  }

  async searchOrders(searchTerm: string, limit = 20): Promise<Order[]> {
    return this.repository
      .createQueryBuilder('order')
      .where('order.orderNumber ILIKE :search', { search: `%${searchTerm}%` })
      .orWhere('order.customerPhone ILIKE :search', { search: `%${searchTerm}%` })
      .orWhere('order.notes ILIKE :search', { search: `%${searchTerm}%` })
      .orWhere("order.items::text ILIKE :search", { search: `%${searchTerm}%` })
      .limit(limit)
      .orderBy('order.createdAt', 'DESC')
      .getMany();
  }

  private buildQuery(filters?: OrderFilters): SelectQueryBuilder<Order> {
    const query = this.repository.createQueryBuilder('order');

    if (!filters?.includeDeleted) {
      query.where('order.deletedAt IS NULL');
    }

    if (filters?.dateFrom && filters?.dateTo) {
      query.andWhere('order.createdAt BETWEEN :dateFrom AND :dateTo', {
        dateFrom: filters.dateFrom,
        dateTo: filters.dateTo,
      });
    } else if (filters?.dateFrom) {
      query.andWhere('order.createdAt >= :dateFrom', {
        dateFrom: filters.dateFrom,
      });
    } else if (filters?.dateTo) {
      query.andWhere('order.createdAt <= :dateTo', {
        dateTo: filters.dateTo,
      });
    }

    if (filters?.status) {
      query.andWhere('order.status = :status', { status: filters.status });
    }

    if (filters?.customerId) {
      query.andWhere('order.customerId = :customerId', {
        customerId: filters.customerId,
      });
    }

    if (filters?.agentId) {
      query.andWhere('order.agentId = :agentId', {
        agentId: filters.agentId,
      });
    }

    if (filters?.restaurantId) {
      query.andWhere('order.restaurantId = :restaurantId', {
        restaurantId: filters.restaurantId,
      });
    }

    if (filters?.sessionId) {
      query.andWhere('order.sessionId = :sessionId', {
        sessionId: filters.sessionId,
      });
    }

    if (filters?.search) {
      query.andWhere(
        '(order.orderNumber ILIKE :search OR order.customerPhone ILIKE :search OR order.notes ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }

    if (filters?.minPrice !== undefined) {
      query.andWhere('order.totalPrice >= :minPrice', {
        minPrice: filters.minPrice,
      });
    }

    if (filters?.maxPrice !== undefined) {
      query.andWhere('order.totalPrice <= :maxPrice', {
        maxPrice: filters.maxPrice,
      });
    }

    return query;
  }
}
