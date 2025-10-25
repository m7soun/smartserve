export interface TranscriptFrame {
  sessionId: string;
  type: 'transcript' | 'partial' | 'end' | 'system' | 'error';
  text: string;
  agentId?: string;
  customerId?: string;
  timestamp?: string;
}

export interface SessionContext {
  sessionId: string;
  agentId: string;
  customerId: string;
  orderId?: string;
  restaurantId?: string;
  startTime: Date;
  lastActivity: Date;
  frameCount: number;
  status: 'active' | 'ended' | 'error';
}

export interface OrderEventPayload {
  type: 'order.created' | 'order.updated' | 'order.deleted' | 'order.status_changed';
  orderId: string;
  sessionId?: string;
  customerId?: string;
  restaurantId?: string;
  agentId?: string;
  status?: string;
  timestamp: Date;
  data?: any;
}

export interface WebSocketMessage<T = any> {
  type: string;
  data: T;
  timestamp?: Date;
}

export interface ConnectionMetadata {
  userId: string;
  role: string;
  sessionId?: string;
  connectedAt: Date;
  framesSent: number;
  lastActivity: Date;
}

export interface SubscriptionFilters {
  restaurantIds?: string[];
  customerIds?: string[];
  agentIds?: string[];
  eventTypes?: string[];
}

export interface BackpressureSignal {
  sessionId: string;
  frameCount: number;
  message: string;
}

export interface FrameAcknowledgment {
  sessionId: string;
  timestamp: Date;
  frameCount: number;
}

export interface EventSubscription {
  clientId: string;
  userId: string;
  filters: SubscriptionFilters;
  subscribedAt: Date;
}
