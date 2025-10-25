import { Test, TestingModule } from '@nestjs/testing';
import { OrdersService } from './orders.service';
import { OrdersRepository } from './repositories/orders.repository';
import { OrderFiltersDto } from './dto/order-filters.dto';
import { OrderStatus } from './entities/order.entity';

describe('OrdersService', () => {
  let service: OrdersService;
  let ordersRepository: jest.Mocked<OrdersRepository>;

  const mockOrder = {
    id: 'order-id-123',
    orderNumber: 'ORD-123',
    sessionId: 'session-123',
    customerId: 'customer-id',
    agentId: 'agent-id',
    restaurantId: 'restaurant-id',
    status: OrderStatus.PENDING,
    items: [
      { id: 'item-1', name: 'Pizza', quantity: 2, price: 15.99 },
    ],
    totalPrice: 31.98,
    currency: 'USD',
    metadata: {},
    customerPhone: '+1234567890',
    deliveryAddress: '123 Main St',
    notes: null,
    confirmedAt: null,
    preparingAt: null,
    readyAt: null,
    deliveredAt: null,
    cancelledAt: null,
    estimatedMinutes: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
  };

  beforeEach(async () => {
    const mockOrdersRepository = {
      findAll: jest.fn(),
      create: jest.fn(),
      findById: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        {
          provide: OrdersRepository,
          useValue: mockOrdersRepository,
        },
      ],
    }).compile();

    service = module.get<OrdersService>(OrdersService);
    ordersRepository = module.get(OrdersRepository);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findAll', () => {
    it('should return paginated orders with default pagination', async () => {
      const filters: OrderFiltersDto = {};
      const orders = [mockOrder];
      const total = 100;

      ordersRepository.findAll.mockResolvedValue({ items: orders, total });

      const result = await service.findAll(filters);

      expect(result).toEqual({
        data: orders,
        meta: {
          total: 100,
          page: 1,
          limit: 20,
          totalPages: 5,
          hasNextPage: true,
          hasPrevPage: false,
        },
      });
      expect(ordersRepository.findAll).toHaveBeenCalledWith(
        {},
        { page: 1, limit: 20 },
      );
    });

    it('should return paginated orders with custom pagination', async () => {
      const filters: OrderFiltersDto = { page: 2, limit: 10 };
      const orders = [mockOrder];
      const total = 100;

      ordersRepository.findAll.mockResolvedValue({ items: orders, total });

      const result = await service.findAll(filters);

      expect(result).toEqual({
        data: orders,
        meta: {
          total: 100,
          page: 2,
          limit: 10,
          totalPages: 10,
          hasNextPage: true,
          hasPrevPage: true,
        },
      });
      expect(ordersRepository.findAll).toHaveBeenCalledWith(
        {},
        { page: 2, limit: 10 },
      );
    });

    it('should filter orders by status', async () => {
      const filters: OrderFiltersDto = { status: OrderStatus.PENDING };
      const orders = [mockOrder];
      const total = 25;

      ordersRepository.findAll.mockResolvedValue({ items: orders, total });

      const result = await service.findAll(filters);

      expect(result.data).toEqual(orders);
      expect(result.meta.total).toBe(25);
      expect(ordersRepository.findAll).toHaveBeenCalledWith(
        { status: OrderStatus.PENDING },
        { page: 1, limit: 20 },
      );
    });

    it('should filter orders by customer ID', async () => {
      const filters: OrderFiltersDto = { customerId: 'customer-id' };
      const orders = [mockOrder];
      const total = 10;

      ordersRepository.findAll.mockResolvedValue({ items: orders, total });

      const result = await service.findAll(filters);

      expect(result.data).toEqual(orders);
      expect(ordersRepository.findAll).toHaveBeenCalledWith(
        { customerId: 'customer-id' },
        { page: 1, limit: 20 },
      );
    });

    it('should filter orders by agent ID', async () => {
      const filters: OrderFiltersDto = { agentId: 'agent-id' };
      const orders = [mockOrder];
      const total = 15;

      ordersRepository.findAll.mockResolvedValue({ items: orders, total });

      const result = await service.findAll(filters);

      expect(result.data).toEqual(orders);
      expect(ordersRepository.findAll).toHaveBeenCalledWith(
        { agentId: 'agent-id' },
        { page: 1, limit: 20 },
      );
    });

    it('should filter orders by restaurant ID', async () => {
      const filters: OrderFiltersDto = { restaurantId: 'restaurant-id' };
      const orders = [mockOrder];
      const total = 30;

      ordersRepository.findAll.mockResolvedValue({ items: orders, total });

      const result = await service.findAll(filters);

      expect(result.data).toEqual(orders);
      expect(ordersRepository.findAll).toHaveBeenCalledWith(
        { restaurantId: 'restaurant-id' },
        { page: 1, limit: 20 },
      );
    });

    it('should filter orders by date range', async () => {
      const dateFrom = '2025-01-01';
      const dateTo = '2025-01-31';
      const filters: OrderFiltersDto = { dateFrom, dateTo };
      const orders = [mockOrder];
      const total = 20;

      ordersRepository.findAll.mockResolvedValue({ items: orders, total });

      const result = await service.findAll(filters);

      expect(result.data).toEqual(orders);
      expect(ordersRepository.findAll).toHaveBeenCalledWith(
        {
          dateFrom: new Date(dateFrom),
          dateTo: new Date(dateTo),
        },
        { page: 1, limit: 20 },
      );
    });

    it('should handle empty results', async () => {
      const filters: OrderFiltersDto = {};
      ordersRepository.findAll.mockResolvedValue({ items: [], total: 0 });

      const result = await service.findAll(filters);

      expect(result).toEqual({
        data: [],
        meta: {
          total: 0,
          page: 1,
          limit: 20,
          totalPages: 0,
          hasNextPage: false,
          hasPrevPage: false,
        },
      });
    });

    it('should correctly calculate hasNextPage and hasPrevPage', async () => {
      const filters: OrderFiltersDto = { page: 3, limit: 10 };
      ordersRepository.findAll.mockResolvedValue({ items: [mockOrder], total: 50 });

      const result = await service.findAll(filters);

      expect(result.meta).toEqual({
        total: 50,
        page: 3,
        limit: 10,
        totalPages: 5,
        hasNextPage: true,
        hasPrevPage: true,
      });
    });

    it('should handle last page correctly', async () => {
      const filters: OrderFiltersDto = { page: 5, limit: 10 };
      ordersRepository.findAll.mockResolvedValue({ items: [mockOrder], total: 50 });

      const result = await service.findAll(filters);

      expect(result.meta).toEqual({
        total: 50,
        page: 5,
        limit: 10,
        totalPages: 5,
        hasNextPage: false,
        hasPrevPage: true,
      });
    });
  });
});
