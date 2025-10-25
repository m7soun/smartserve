import {
  Injectable,
} from '@nestjs/common';
import { OrdersRepository } from './repositories/orders.repository';
import { OrderFiltersDto } from './dto/order-filters.dto';
import { Order } from './entities/order.entity';

@Injectable()
export class OrdersService {
  constructor(
    private readonly ordersRepository: OrdersRepository,
  ) {}

  async findAll(filters: OrderFiltersDto): Promise<{
    data: Order[];
    meta: any;
  }> {
    const processedFilters = this.processFilters(filters);

    if (filters.cursor) {
      const { items, nextCursor } = await this.ordersRepository.findWithCursor(
        processedFilters,
        filters.cursor,
        filters.limit || 20,
        filters.sortBy,
        filters.sortOrder,
      );

      return {
        data: items,
        meta: {
          limit: filters.limit || 20,
          nextCursor,
          hasNextPage: !!nextCursor,
        },
      };
    }

    const { items: orders, total } = await this.ordersRepository.findAll(
      processedFilters,
      {
        page: filters.page || 1,
        limit: filters.limit || 20,
      },
      filters.sortBy,
      filters.sortOrder,
    );

    const result = {
      data: orders,
      meta: {
        total,
        page: filters.page || 1,
        limit: filters.limit || 20,
        totalPages: Math.ceil(total / (filters.limit || 20)),
        hasNextPage: (filters.page || 1) * (filters.limit || 20) < total,
        hasPrevPage: (filters.page || 1) > 1,
      },
    };

    return result;
  }

  private processFilters(filters: OrderFiltersDto) {
    return {
      ...filters,
      search: filters.q,
      dateFrom: filters.dateFrom ? new Date(filters.dateFrom) : undefined,
      dateTo: filters.dateTo ? new Date(filters.dateTo) : undefined,
      minPrice: filters.minPrice,
      maxPrice: filters.maxPrice,
    };
  }
}
