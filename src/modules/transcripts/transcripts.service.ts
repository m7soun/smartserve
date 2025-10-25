import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { TranscriptsRepository } from './repositories/transcripts.repository';
import { OrdersRepository } from '../orders/repositories/orders.repository';
import { TranscriptFrameDto } from './dto/transcript-frame.dto';
import { TranscriptFrame, TranscriptFrameType } from './entities/transcript-frame.entity';
import { OrderStatus } from '../orders/entities/order.entity';

export interface SessionContext {
  sessionId: string;
  agentId?: string | null;
  customerId?: string | null;
  orderId?: string;
  restaurantId?: string;
  startTime: Date;
  lastActivity: Date;
  frameCount: number;
  status: 'active' | 'ended' | 'error';
}

@Injectable()
export class TranscriptsService {
  private readonly logger = new Logger(TranscriptsService.name);
  private readonly sessions: Map<string, SessionContext> = new Map();
  private readonly MAX_SESSION_FRAMES = 10000;
  private readonly SESSION_TIMEOUT = 30 * 60 * 1000;

  constructor(
    private readonly transcriptRepository: TranscriptsRepository,
    private readonly orderRepository: OrdersRepository,
    private readonly eventEmitter: EventEmitter2,
  ) {
    setInterval(() => this.cleanupSessions(), 60000);
  }

  async processFrame(frameDto: TranscriptFrameDto, clientMetadata?: any): Promise<void> {
    const { sessionId, type, text } = frameDto;

    this.logger.log(`Processing frame - sessionId: ${sessionId}, type: ${type}, text: "${text?.substring(0, 50)}..."`);

    let session = this.sessions.get(sessionId);
    if (!session) {
      this.logger.log(`Session ${sessionId} not found, creating new session`);
      session = await this.initializeSession(sessionId, frameDto, clientMetadata);
    }

    if (session.frameCount >= this.MAX_SESSION_FRAMES) {
      throw new Error(`Session ${sessionId} has reached maximum frame limit`);
    }

    session.lastActivity = new Date();
    session.frameCount++;

    const frame: Partial<TranscriptFrame> = {
      sessionId,
      type,
      text,
      agentId: frameDto.agentId || session.agentId || undefined,
      customerId: frameDto.customerId || session.customerId || undefined,
      orderId: session.orderId,
      timestamp: frameDto.timestamp ? new Date(frameDto.timestamp) : new Date(),
    };

    this.logger.log(`Saving transcript frame to database - agentId: ${frame.agentId}, customerId: ${frame.customerId}`);
    await this.transcriptRepository.create(frame);

    if (type === TranscriptFrameType.TRANSCRIPT || type === TranscriptFrameType.END) {
      this.logger.log(`Frame type is ${type}, processing for potential order creation`);
      await this.processTranscriptComplete(session, frame);
    }

    if (type === TranscriptFrameType.END) {
      await this.endSession(sessionId);
    }

    this.eventEmitter.emit('transcript.frame', {
      sessionId,
      type,
      frameCount: session.frameCount,
    });
  }

  async initializeSession(
    sessionId: string,
    frameDto: TranscriptFrameDto,
    clientMetadata?: any,
  ): Promise<SessionContext> {
    const session: SessionContext = {
      sessionId,
      agentId: frameDto.agentId || clientMetadata?.agentId || null,
      customerId: frameDto.customerId || clientMetadata?.customerId || null,
      startTime: new Date(),
      lastActivity: new Date(),
      frameCount: 0,
      status: 'active',
    };

    this.sessions.set(sessionId, session);
    this.logger.log(`Session initialized: ${sessionId}, agentId: ${session.agentId}, customerId: ${session.customerId}`);

    this.eventEmitter.emit('session.started', {
      sessionId,
      agentId: session.agentId,
      customerId: session.customerId,
    });

    return session;
  }

  async processTranscriptComplete(
    session: SessionContext,
    frame: Partial<TranscriptFrame>,
  ): Promise<void> {
    this.logger.log(`processTranscriptComplete called - sessionId: ${session.sessionId}, text: "${frame.text?.substring(0, 50)}..."`);

    const orderText = frame.text ? this.extractOrderFromTranscript(frame.text) : null;
    this.logger.log(`Order text extraction result: ${orderText ? `"${orderText.substring(0, 50)}..."` : 'null'}`);

    if (orderText && !session.orderId) {
      this.logger.log(`Order text found and no existing order, attempting to create order`);
      const order = await this.createOrderFromTranscript(session, orderText);
      if (order) {
        session.orderId = order.id;
        session.restaurantId = order.restaurantId;

        this.logger.log(`Order created successfully! Order ID: ${order.id}, emitting order.created event`);

        const eventData = {
          orderId: order.id,
          sessionId: session.sessionId,
          customerId: order.customerId,
          restaurantId: order.restaurantId,
          source: 'transcript',
          at: new Date().toISOString(),
        };

        this.logger.log(`Emitting order.created event with data: ${JSON.stringify(eventData)}`);
        this.eventEmitter.emit('order.created', eventData);
      } else {
        this.logger.warn(`Failed to create order from transcript`);
      }
    } else if (session.orderId) {
      this.logger.log(`Session already has an order: ${session.orderId}`);
    } else {
      this.logger.log(`No order keywords found in transcript`);
    }
  }

  async endSession(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) return;

    

    session.status = 'ended';
    this.logger.log(`Session ended: ${sessionId} (${session.frameCount} frames)`);

    this.eventEmitter.emit('session.ended', {
      sessionId,
      frameCount: session.frameCount,
      duration: Date.now() - session.startTime.getTime(),
    });

    setTimeout(() => {
      this.sessions.delete(sessionId);
      
    }, 5000);
  }

  async getSessionFrames(sessionId: string): Promise<TranscriptFrame[]> {
    return this.transcriptRepository.findBySessionId(sessionId);
  }

  async getOrderFrames(orderId: string): Promise<TranscriptFrame[]> {
    return this.transcriptRepository.findByOrderId(orderId);
  }

  getActiveSessionCount(): number {
    return Array.from(this.sessions.values()).filter(s => s.status === 'active').length;
  }

  getSessionStatus(sessionId: string): SessionContext | undefined {
    return this.sessions.get(sessionId);
  }

  getAllSessions(): SessionContext[] {
    return Array.from(this.sessions.values());
  }

  getBufferStatus() {
    return new Map();
  }

  private cleanupSessions(): void {
    const now = Date.now();
    for (const [sessionId, session] of this.sessions.entries()) {
      const inactiveTime = now - session.lastActivity.getTime();
      if (inactiveTime > this.SESSION_TIMEOUT && session.status === 'active') {
        this.logger.warn(`Session ${sessionId} timed out`);
        session.status = 'error';
        this.endSession(sessionId);
      }
    }
  }

  private extractOrderFromTranscript(text: string): string | null {
    const orderKeywords = ['order', 'purchase', 'buy', 'want', 'need', 'like to have', 'get'];
    const foodKeywords = ['pizza', 'burger', 'sandwich', 'salad', 'drink', 'fries', 'pasta', 'chicken', 'beef'];

    const lowerText = text.toLowerCase();
    const hasOrderIntent = orderKeywords.some(keyword => lowerText.includes(keyword));
    const hasFoodMention = foodKeywords.some(keyword => lowerText.includes(keyword));

    this.logger.log(`Extracting order from text: "${text?.substring(0, 50)}..." - hasOrderIntent: ${hasOrderIntent}, hasFoodMention: ${hasFoodMention}`);

    return (hasOrderIntent || hasFoodMention) ? text : null;
  }

  private async createOrderFromTranscript(
    session: SessionContext,
    orderText: string,
  ): Promise<any> {
    try {
      this.logger.log(`Creating order from transcript for session: ${session.sessionId}`);

      const items = this.parseOrderItems(orderText);
      this.logger.log(`Parsed ${items.length} items: ${JSON.stringify(items)}`);

      const totalPrice = items.reduce((sum, item) => sum + (item.price * item.quantity), 0);

      if (!session.customerId) {
        throw new Error('Customer ID is required to create an order');
      }

      const randomRestaurantId = '00000000-0000-0000-0000-0000000000' + (Math.floor(Math.random() * 20) + 1).toString().padStart(2, '0');

      const orderData = {
        sessionId: session.sessionId,
        customerId: session.customerId,
        agentId: session.agentId || undefined,
        restaurantId: session.restaurantId || randomRestaurantId,
        orderNumber: `ORD-${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`,
        items: items,
        totalPrice: totalPrice,
        status: OrderStatus.PENDING,
        currency: 'USD',
        metadata: {
          source: 'transcript',
          originalText: orderText,
          extractedAt: new Date().toISOString(),
          confidence: this.calculateConfidence(orderText, items),
        },
      };

      this.logger.log(`Creating order with data: ${JSON.stringify(orderData)}`);
      const createdOrder = await this.orderRepository.create(orderData);
      this.logger.log(`Order created successfully with ID: ${createdOrder.id}`);

      return createdOrder;
    } catch (error) {
      this.logger.error(`Failed to create order from transcript: ${error.message}`, error.stack);
      return null;
    }
  }

  private parseOrderItems(text: string): any[] {
    const items = [];
    const lowerText = text.toLowerCase();

    const menuItems = [
      { pattern: /(\d+)?\s*(large|medium|small)?\s*pizza/gi, name: 'Pizza', basePrice: 15.99 },
      { pattern: /(\d+)?\s*(cheese|bacon|classic)?\s*burger/gi, name: 'Burger', basePrice: 12.99 },
      { pattern: /(\d+)?\s*chicken sandwich/gi, name: 'Chicken Sandwich', basePrice: 10.99 },
      { pattern: /(\d+)?\s*salad/gi, name: 'Salad', basePrice: 8.99 },
      { pattern: /(\d+)?\s*(large|medium|small)?\s*(coke|pepsi|soda|drink)/gi, name: 'Drink', basePrice: 2.99 },
      { pattern: /(\d+)?\s*fries/gi, name: 'Fries', basePrice: 4.99 },
      { pattern: /(\d+)?\s*pasta/gi, name: 'Pasta', basePrice: 13.99 },
      { pattern: /(\d+)?\s*wings/gi, name: 'Chicken Wings', basePrice: 11.99 },
    ];

    for (const menuItem of menuItems) {
      const matches = text.match(menuItem.pattern);
      if (matches) {
        for (const match of matches) {
          const quantityMatch = match.match(/(\d+)/);
          const quantity = quantityMatch ? parseInt(quantityMatch[1]) : 1;

          const sizeMatch = match.match(/(large|medium|small)/i);
          let priceMultiplier = 1;
          if (sizeMatch) {
            priceMultiplier = sizeMatch[1].toLowerCase() === 'large' ? 1.3 :
                            sizeMatch[1].toLowerCase() === 'small' ? 0.8 : 1;
          }

          items.push({
            id: `item-${items.length + 1}-${Date.now()}`,
            name: `${sizeMatch ? sizeMatch[1].charAt(0).toUpperCase() + sizeMatch[1].slice(1) + ' ' : ''}${menuItem.name}`,
            quantity: quantity,
            price: parseFloat((menuItem.basePrice * priceMultiplier).toFixed(2)),
            modifiers: this.extractModifiers(text, menuItem.name),
          });
        }
      }
    }

    if (items.length === 0) {
      items.push({
        id: `item-generic-${Date.now()}`,
        name: 'Custom Order',
        quantity: 1,
        price: 9.99,
        notes: 'Extracted from transcript',
      });
    }

    return items;
  }

  private extractModifiers(text: string, itemName: string): string[] {
    const modifiers: string[] = [];
    const modifierPatterns = [
      { pattern: /no\s+(onions?|tomatoes?|lettuce|cheese|pickles?)/gi, prefix: 'No ' },
      { pattern: /extra\s+(cheese|bacon|sauce|meat)/gi, prefix: 'Extra ' },
      { pattern: /(spicy|mild|hot)/gi, prefix: '' },
      { pattern: /(well[- ]done|medium|rare)/gi, prefix: '' },
    ];

    for (const { pattern, prefix } of modifierPatterns) {
      const matches = text.match(pattern);
      if (matches) {
        matches.forEach(match => {
          const modifier = prefix + match.replace(/^(no|extra)\s+/i, '');
          modifiers.push(modifier.charAt(0).toUpperCase() + modifier.slice(1));
        });
      }
    }

    return modifiers;
  }

  private calculateConfidence(text: string, items: any[]): number {
    let confidence = 0;

    if (items.length > 0 && items[0].name !== 'Custom Order') confidence += 40;

    if (text.match(/\$[\d.]+|\d+\.\d{2}/)) confidence += 20;

    if (text.match(/\b(order|want|like|need|have)\b/i)) confidence += 20;

    if (text.match(/\b(please|thanks|thank you)\b/i)) confidence += 10;

    if (items.some(item => item.modifiers && item.modifiers.length > 0)) confidence += 10;

    return Math.min(confidence, 100);
  }
}
