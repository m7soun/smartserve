import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayInit,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Inject, Logger } from '@nestjs/common';
import { Server } from 'ws';
import * as WebSocket from 'ws';
import { OnEvent } from '@nestjs/event-emitter';
import { REDIS_SUBSCRIBER } from '../../../config/redis.provider';
import type { RedisClientType } from 'redis';

export interface OrderEvent {
  type: string;
  order_id: string;
  session_id?: string;
  customer_id?: string;
  restaurant_id?: string;
  at: string;
  data?: any;
}

@WebSocketGateway({ path: '/ws/order-events' })
export class OrderEventsGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer() server: Server;
  private readonly logger = new Logger(OrderEventsGateway.name);
  private clients: Set<WebSocket> = new Set();

  constructor(
    @Inject(REDIS_SUBSCRIBER) private redisSubscriber: RedisClientType,
  ) {}

  afterInit(server: Server) {
    this.logger.log('Order Events Gateway initialized (raw WebSocket)');
    this.setupRedisSubscriptions();
  }

  private async setupRedisSubscriptions() {
    this.redisSubscriber.subscribe('orders:global', (message: string) => {
      try {
        const event = JSON.parse(message);

        const orderEvent: OrderEvent = {
          type: event.type || 'order.created',
          order_id: event.orderId,
          session_id: event.sessionId,
          customer_id: event.customerId,
          restaurant_id: event.restaurantId,
          at: event.timestamp || event.at || new Date().toISOString(),
          data: event.data,
        };

        this.logger.log(`Broadcasting event: ${orderEvent.type} for order ${orderEvent.order_id}`);
        this.broadcast(orderEvent);
      } catch (error) {
        this.logger.error(`Failed to process Redis message:`, error);
      }
    });

    this.logger.log('Subscribed to Redis channel: orders:global');
  }

  handleConnection(client: WebSocket) {
    this.logger.log('Client connected to order events');
    this.clients.add(client);

    this.sendMessage(client, {
      type: 'connected',
      timestamp: new Date().toISOString(),
    });

    client.on('error', (error) => {
      this.logger.error(`WebSocket error: ${error.message}`);
    });
  }

  handleDisconnect(client: WebSocket) {
    this.logger.log('Client disconnected from order events');
    this.clients.delete(client);
  }

  @OnEvent('order.created')
  async handleOrderCreatedEvent(event: any) {
    const orderEvent: OrderEvent = {
      type: 'order.created',
      order_id: event.orderId,
      session_id: event.sessionId,
      customer_id: event.customerId,
      restaurant_id: event.restaurantId,
      at: event.at || new Date().toISOString(),
      data: event,
    };

    this.broadcast(orderEvent);
    this.logger.log(`Broadcasted order.created event for order ${orderEvent.order_id}`);
  }

  private sendMessage(client: WebSocket, message: any) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(message));
    }
  }

  private broadcast(event: OrderEvent) {
    const data = JSON.stringify(event);
    let sentCount = 0;

    this.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(data);
        sentCount++;
      }
    });

    if (sentCount > 0) {
      this.logger.log(`Broadcasted to ${sentCount} client(s)`);
    }
  }

  getConnectedClients(): number {
    return this.clients.size;
  }
}
