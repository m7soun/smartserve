import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayInit,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server } from 'ws';
import * as WebSocket from 'ws';
import { TranscriptsService } from '../transcripts.service';
import { TranscriptFrameType } from '../entities/transcript-frame.entity';

interface ClientMetadata {
  userId: string;
  role: string;
  sessionId?: string;
  connectedAt: Date;
  framesSent: number;
  lastActivity: Date;
}

interface TranscriptFrame {
  session_id: string;
  type: 'transcript' | 'partial' | 'end' | 'system' | 'error';
  text: string;
  order_id?: string;
  agent_id?: string;
  customer_id?: string;
  timestamp?: string;
  is_final?: boolean;
  metadata?: any;
  confidence?: number;
  language?: string;
  sequence_number?: number;
  duration?: number;
}

@WebSocketGateway({ path: '/ws/ingest' })
export class TranscriptIngestGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer() server: Server;
  private readonly logger = new Logger(TranscriptIngestGateway.name);
  private clients: Map<WebSocket, ClientMetadata> = new Map();
  private readonly MAX_FRAMES_PER_SECOND = 10;
  private readonly BACKPRESSURE_THRESHOLD = 100;

  constructor(private readonly transcriptsService: TranscriptsService) {}

  afterInit(server: Server) {
    this.logger.log('Transcript Ingest Gateway initialized (raw WebSocket)');
  }

  async handleConnection(client: WebSocket) {
    this.logger.log('Client connected');

    const metadata: ClientMetadata = {
      userId: 'anonymous',
      role: 'user',
      connectedAt: new Date(),
      framesSent: 0,
      lastActivity: new Date(),
    };

    this.clients.set(client, metadata);

    this.sendMessage(client, {
      type: 'connected',
      timestamp: new Date().toISOString(),
      limits: {
        maxFramesPerSecond: this.MAX_FRAMES_PER_SECOND,
        backpressureThreshold: this.BACKPRESSURE_THRESHOLD,
      },
    });

    client.on('message', async (data: WebSocket.Data) => {
      try {
        const message = JSON.parse(data.toString());
        await this.handleMessage(client, message);
      } catch (error) {
        this.logger.error(`Failed to parse message: ${error.message}`);
        this.sendError(client, 'Invalid JSON format');
      }
    });

    client.on('error', (error) => {
      this.logger.error(`WebSocket error: ${error.message}`);
    });
  }

  async handleDisconnect(client: WebSocket) {
    this.logger.log('Client disconnected');
    this.clients.delete(client);
  }

  private async handleMessage(client: WebSocket, frame: TranscriptFrame) {
    this.logger.log(`Received message: ${JSON.stringify(frame)}`);

    const metadata = this.clients.get(client);
    if (!metadata) {
      return this.sendError(client, 'Client metadata not found');
    }

    if (!frame.session_id || !frame.type || !frame.text) {
      this.logger.error(`Missing required fields - session_id: ${frame.session_id}, type: ${frame.type}, text: ${frame.text}`);
      return this.sendError(client, 'Missing required fields: session_id, type, text');
    }

    this.logger.log(`Processing frame for session: ${frame.session_id}, type: ${frame.type}, text: "${frame.text?.substring(0, 50)}..."`);

    if (!this.checkRateLimit(client)) {
      return this.sendError(client, 'Rate limit exceeded');
    }

    const bufferStatus = this.transcriptsService.getBufferStatus();
    const sessionBuffer = bufferStatus.get(frame.session_id);
    if (sessionBuffer && sessionBuffer.frameCount > this.BACKPRESSURE_THRESHOLD) {
      this.sendMessage(client, {
        type: 'backpressure',
        session_id: frame.session_id,
        frameCount: sessionBuffer.frameCount,
        message: 'Buffer full, please slow down',
      });
      return this.sendError(client, 'Buffer full, applying backpressure');
    }

    try {
      metadata.sessionId = frame.session_id;
      metadata.framesSent++;
      metadata.lastActivity = new Date();

      const typeMap: Record<string, TranscriptFrameType> = {
        'transcript': TranscriptFrameType.TRANSCRIPT,
        'partial': TranscriptFrameType.PARTIAL,
        'end': TranscriptFrameType.END,
        'system': TranscriptFrameType.SYSTEM,
        'error': TranscriptFrameType.ERROR,
      };

      const frameType = typeMap[frame.type];
      if (!frameType) {
        return this.sendError(client, `Invalid frame type: ${frame.type}`);
      }

      const internalFrame = {
        type: frameType,
        orderId: frame.order_id,
        sessionId: frame.session_id,
        agentId: frame.agent_id,
        customerId: frame.customer_id,
        text: frame.text,
        timestamp: frame.timestamp || new Date().toISOString(),
        isFinal: frame.is_final ?? (frame.type === 'transcript' || frame.type === 'end'),
        metadata: frame.metadata,
        confidence: frame.confidence,
        language: frame.language,
        sequenceNumber: frame.sequence_number,
        duration: frame.duration,
      };

      await this.transcriptsService.processFrame(internalFrame, {
        clientId: 'ws-client',
        userId: metadata.userId,
        role: metadata.role,
      });

      this.sendMessage(client, {
        type: 'frame-ack',
        session_id: frame.session_id,
        timestamp: new Date().toISOString(),
        frameCount: metadata.framesSent,
      });

      if (frame.type === 'transcript' || frame.type === 'end') {
        this.broadcast({
          type: 'transcript-update',
          session_id: frame.session_id,
          frame_type: frame.type,
          timestamp: new Date().toISOString(),
        });
      }
    } catch (error) {
      this.logger.error(`Error processing frame: ${error.message}`);
      this.sendMessage(client, {
        type: 'frame-error',
        session_id: frame.session_id,
        error: error.message,
        timestamp: new Date().toISOString(),
      });
    }
  }

  private sendMessage(client: WebSocket, message: any) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(message));
    }
  }

  private sendError(client: WebSocket, error: string) {
    this.sendMessage(client, {
      type: 'error',
      error,
      timestamp: new Date().toISOString(),
    });
  }

  private broadcast(message: any) {
    const data = JSON.stringify(message);
    this.clients.forEach((metadata, client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(data);
      }
    });
  }

  private checkRateLimit(client: WebSocket): boolean {
    const metadata = this.clients.get(client);
    if (!metadata) return false;

    if (metadata.framesSent === 0) {
      return true;
    }

    const now = Date.now();
    const timeSinceLastActivity = now - metadata.lastActivity.getTime();

    if (timeSinceLastActivity < 100) {
      return false;
    }

    return true;
  }

  getConnectedClients(): number {
    return this.clients.size;
  }
}
