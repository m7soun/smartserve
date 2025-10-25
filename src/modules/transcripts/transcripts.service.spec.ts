import { Test, TestingModule } from '@nestjs/testing';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { TranscriptsService } from './transcripts.service';
import { TranscriptsRepository } from './repositories/transcripts.repository';
import { OrdersRepository } from '../orders/repositories/orders.repository';
import { TranscriptFrameType } from './entities/transcript-frame.entity';
import { OrderStatus } from '../orders/entities/order.entity';

describe('TranscriptsService', () => {
  let service: TranscriptsService;
  let transcriptRepository: jest.Mocked<TranscriptsRepository>;
  let orderRepository: jest.Mocked<OrdersRepository>;
  let eventEmitter: jest.Mocked<EventEmitter2>;

  const mockOrder = {
    id: 'order-id-123',
    orderNumber: 'ORD-123',
    sessionId: 'session-123',
    customerId: 'customer-id',
    agentId: 'agent-id',
    restaurantId: 'restaurant-id',
    status: OrderStatus.PENDING,
    items: [{ id: 'item-1', name: 'Pizza', quantity: 2, price: 15.99 }],
    totalPrice: 31.98,
    currency: 'USD',
    metadata: {},
    customerPhone: '+1234567890',
    deliveryAddress: '123 Main St',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    const mockTranscriptRepository = {
      create: jest.fn(),
      findBySessionId: jest.fn(),
      findByOrderId: jest.fn(),
    };

    const mockOrderRepository = {
      create: jest.fn(),
      findAll: jest.fn(),
    };

    const mockEventEmitter = {
      emit: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TranscriptsService,
        {
          provide: TranscriptsRepository,
          useValue: mockTranscriptRepository,
        },
        {
          provide: OrdersRepository,
          useValue: mockOrderRepository,
        },
        {
          provide: EventEmitter2,
          useValue: mockEventEmitter,
        },
      ],
    }).compile();

    service = module.get<TranscriptsService>(TranscriptsService);
    transcriptRepository = module.get(TranscriptsRepository);
    orderRepository = module.get(OrdersRepository);
    eventEmitter = module.get(EventEmitter2);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('processFrame', () => {
    const frameDto = {
      sessionId: 'session-123',
      type: TranscriptFrameType.TRANSCRIPT,
      text: 'I want to order a large pizza',
      customerId: 'customer-id',
      agentId: 'agent-id',
    };

    it('should process a new frame and create session if not exists', async () => {
      await service.processFrame(frameDto);

      expect(transcriptRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          sessionId: frameDto.sessionId,
          type: frameDto.type,
          text: frameDto.text,
          customerId: frameDto.customerId,
          agentId: frameDto.agentId,
        }),
      );
      expect(eventEmitter.emit).toHaveBeenCalledWith('transcript.frame', {
        sessionId: frameDto.sessionId,
        type: frameDto.type,
        frameCount: 1,
      });
    });

    it('should create order from transcript with food keywords', async () => {
      orderRepository.create.mockResolvedValue(mockOrder);

      await service.processFrame(frameDto);

      expect(orderRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          sessionId: frameDto.sessionId,
          customerId: frameDto.customerId,
          agentId: frameDto.agentId,
          status: OrderStatus.PENDING,
          currency: 'USD',
        }),
      );
      expect(eventEmitter.emit).toHaveBeenCalledWith('order.created', expect.objectContaining({
        orderId: mockOrder.id,
        sessionId: frameDto.sessionId,
        customerId: mockOrder.customerId,
        source: 'transcript',
      }));
    });

    it('should not create duplicate orders for same session', async () => {
      orderRepository.create.mockResolvedValue(mockOrder);

      await service.processFrame(frameDto);
      await service.processFrame(frameDto);

      expect(orderRepository.create).toHaveBeenCalledTimes(1);
    });

    it('should handle END frame type', async () => {
      const endFrame = {
        ...frameDto,
        type: TranscriptFrameType.END,
      };

      await service.processFrame(endFrame);

      expect(eventEmitter.emit).toHaveBeenCalledWith('session.ended', expect.objectContaining({
        sessionId: endFrame.sessionId,
      }));
    });

    it('should throw error when session exceeds max frame limit', async () => {
      const maxFrames = 10000;

      for (let i = 0; i < maxFrames; i++) {
        await service.processFrame({ ...frameDto, sessionId: 'limited-session' });
      }

      await expect(
        service.processFrame({ ...frameDto, sessionId: 'limited-session' })
      ).rejects.toThrow('Session limited-session has reached maximum frame limit');
    });
  });

  describe('initializeSession', () => {
    it('should initialize a new session with provided data', async () => {
      const frameDto = {
        sessionId: 'new-session',
        type: TranscriptFrameType.START,
        text: '',
        customerId: 'customer-id',
        agentId: 'agent-id',
      };

      const session = await service.initializeSession(frameDto.sessionId, frameDto);

      expect(session).toEqual({
        sessionId: frameDto.sessionId,
        customerId: frameDto.customerId,
        agentId: frameDto.agentId,
        startTime: expect.any(Date),
        lastActivity: expect.any(Date),
        frameCount: 0,
        status: 'active',
      });
      expect(eventEmitter.emit).toHaveBeenCalledWith('session.started', {
        sessionId: frameDto.sessionId,
        agentId: frameDto.agentId,
        customerId: frameDto.customerId,
      });
    });

    it('should initialize session with metadata when provided', async () => {
      const frameDto = {
        sessionId: 'new-session',
        type: TranscriptFrameType.START,
        text: '',
      };
      const metadata = { customerId: 'meta-customer', agentId: 'meta-agent' };

      const session = await service.initializeSession(frameDto.sessionId, frameDto, metadata);

      expect(session.customerId).toBe(metadata.customerId);
      expect(session.agentId).toBe(metadata.agentId);
    });
  });

  describe('endSession', () => {
    it('should end an active session', async () => {
      const frameDto = {
        sessionId: 'test-session',
        type: TranscriptFrameType.TRANSCRIPT,
        text: 'Test',
        customerId: 'customer-id',
      };

      await service.processFrame(frameDto);
      await service.endSession(frameDto.sessionId);

      const status = service.getSessionStatus(frameDto.sessionId);
      expect(status?.status).toBe('ended');
      expect(eventEmitter.emit).toHaveBeenCalledWith('session.ended', expect.objectContaining({
        sessionId: frameDto.sessionId,
      }));
    });

    it('should handle ending non-existent session gracefully', async () => {
      await expect(service.endSession('non-existent')).resolves.not.toThrow();
    });
  });

  describe('getSessionFrames', () => {
    it('should retrieve all frames for a session', async () => {
      const frames = [
        { sessionId: 'session-123', type: TranscriptFrameType.TRANSCRIPT, text: 'Hello' },
        { sessionId: 'session-123', type: TranscriptFrameType.TRANSCRIPT, text: 'World' },
      ];
      transcriptRepository.findBySessionId.mockResolvedValue(frames as any);

      const result = await service.getSessionFrames('session-123');

      expect(result).toEqual(frames);
      expect(transcriptRepository.findBySessionId).toHaveBeenCalledWith('session-123');
    });
  });

  describe('getOrderFrames', () => {
    it('should retrieve all frames for an order', async () => {
      const frames = [
        { orderId: 'order-123', type: TranscriptFrameType.TRANSCRIPT, text: 'I want pizza' },
      ];
      transcriptRepository.findByOrderId.mockResolvedValue(frames as any);

      const result = await service.getOrderFrames('order-123');

      expect(result).toEqual(frames);
      expect(transcriptRepository.findByOrderId).toHaveBeenCalledWith('order-123');
    });
  });

  describe('getActiveSessionCount', () => {
    it('should return count of active sessions', async () => {
      const frame1 = {
        sessionId: 'session-1',
        type: TranscriptFrameType.TRANSCRIPT,
        text: 'Test 1',
        customerId: 'customer-1',
      };
      const frame2 = {
        sessionId: 'session-2',
        type: TranscriptFrameType.TRANSCRIPT,
        text: 'Test 2',
        customerId: 'customer-2',
      };

      await service.processFrame(frame1);
      await service.processFrame(frame2);

      const count = service.getActiveSessionCount();
      expect(count).toBe(2);
    });

    it('should not count ended sessions', async () => {
      const frame = {
        sessionId: 'session-1',
        type: TranscriptFrameType.TRANSCRIPT,
        text: 'Test',
        customerId: 'customer-1',
      };

      await service.processFrame(frame);
      await service.endSession(frame.sessionId);

      const count = service.getActiveSessionCount();
      expect(count).toBe(0);
    });
  });

  describe('getAllSessions', () => {
    it('should return all sessions', async () => {
      const frame1 = {
        sessionId: 'session-1',
        type: TranscriptFrameType.TRANSCRIPT,
        text: 'Test 1',
        customerId: 'customer-1',
      };
      const frame2 = {
        sessionId: 'session-2',
        type: TranscriptFrameType.TRANSCRIPT,
        text: 'Test 2',
        customerId: 'customer-2',
      };

      await service.processFrame(frame1);
      await service.processFrame(frame2);

      const sessions = service.getAllSessions();
      expect(sessions).toHaveLength(2);
      expect(sessions.find(s => s.sessionId === 'session-1')).toBeDefined();
      expect(sessions.find(s => s.sessionId === 'session-2')).toBeDefined();
    });
  });

  describe('order extraction logic', () => {
    it('should extract order from text with order keywords', async () => {
      const frame = {
        sessionId: 'session-test',
        type: TranscriptFrameType.TRANSCRIPT,
        text: 'I want to order a burger',
        customerId: 'customer-id',
      };

      orderRepository.create.mockResolvedValue(mockOrder);
      await service.processFrame(frame);

      expect(orderRepository.create).toHaveBeenCalled();
    });

    it('should extract order from text with food keywords only', async () => {
      const frame = {
        sessionId: 'session-test',
        type: TranscriptFrameType.TRANSCRIPT,
        text: 'I need pizza please',
        customerId: 'customer-id',
      };

      orderRepository.create.mockResolvedValue(mockOrder);
      await service.processFrame(frame);

      expect(orderRepository.create).toHaveBeenCalled();
    });

    it('should not create order without relevant keywords', async () => {
      const frame = {
        sessionId: 'session-test',
        type: TranscriptFrameType.TRANSCRIPT,
        text: 'Hello, how are you?',
        customerId: 'customer-id',
      };

      await service.processFrame(frame);

      expect(orderRepository.create).not.toHaveBeenCalled();
    });

    it('should parse multiple items from transcript', async () => {
      const frame = {
        sessionId: 'session-test',
        type: TranscriptFrameType.TRANSCRIPT,
        text: 'I want 2 large pizzas and 3 burgers',
        customerId: 'customer-id',
      };

      orderRepository.create.mockResolvedValue(mockOrder);
      await service.processFrame(frame);

      expect(orderRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          items: expect.arrayContaining([
            expect.objectContaining({ name: expect.stringContaining('Pizza') }),
            expect.objectContaining({ name: expect.stringContaining('Burger') }),
          ]),
        }),
      );
    });
  });
});
