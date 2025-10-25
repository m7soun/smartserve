import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder, Between, In } from 'typeorm';
import { TranscriptFrame, TranscriptFrameType } from '../entities/transcript-frame.entity';
import { PaginationDto } from '../../../shared/interfaces/pagination.interface';

export interface TranscriptFilters {
  sessionId?: string;
  orderId?: string;
  agentId?: string;
  customerId?: string;
  type?: TranscriptFrameType;
  startTime?: Date;
  endTime?: Date;
  search?: string;
}

export interface SessionStats {
  totalFrames: number;
  totalDuration: number;
  avgConfidence: number;
  framesByType: Record<TranscriptFrameType, number>;
  sentiment: {
    positive: number;
    negative: number;
    neutral: number;
  };
}

@Injectable()
export class TranscriptsRepository {
  constructor(
    @InjectRepository(TranscriptFrame)
    private readonly repository: Repository<TranscriptFrame>,
  ) {}

  async create(data: Partial<TranscriptFrame>): Promise<TranscriptFrame> {
    const frame = this.repository.create(data);
    return this.repository.save(frame);
  }

  async bulkCreate(frames: Partial<TranscriptFrame>[]): Promise<TranscriptFrame[]> {
    const entities = frames.map(frame => this.repository.create(frame));
    return this.repository.save(entities);
  }

  async findAll(
    filters?: TranscriptFilters,
    pagination?: PaginationDto,
  ): Promise<{ items: TranscriptFrame[]; total: number }> {
    const query = this.buildQuery(filters);

    if (pagination) {
      const page = pagination.page || 1;
      const limit = pagination.limit || 50;
      query.skip((page - 1) * limit).take(limit);
    }

    query.orderBy('frame.timestamp', 'DESC');

    const [items, total] = await query.getManyAndCount();
    return { items, total };
  }

  async findBySessionId(
    sessionId: string,
    limit?: number,
  ): Promise<TranscriptFrame[]> {
    const query = this.repository
      .createQueryBuilder('frame')
      .where('frame.sessionId = :sessionId', { sessionId })
      .orderBy('frame.timestamp', 'ASC')
      .addOrderBy('frame.sequenceNumber', 'ASC');

    if (limit) {
      query.limit(limit);
    }

    return query.getMany();
  }

  async findByOrderId(orderId: string): Promise<TranscriptFrame[]> {
    return this.repository.find({
      where: { orderId },
      order: {
        timestamp: 'ASC',
        sequenceNumber: 'ASC',
      },
    });
  }

  async findById(id: string): Promise<TranscriptFrame | null> {
    return this.repository.findOne({ where: { id } });
  }

  async findLatestBySession(sessionId: string): Promise<TranscriptFrame | null> {
    return this.repository.findOne({
      where: { sessionId },
      order: { timestamp: 'DESC' },
    });
  }

  async findByTimeRange(
    startTime: Date,
    endTime: Date,
    filters?: Partial<TranscriptFilters>,
  ): Promise<TranscriptFrame[]> {
    const query = this.repository
      .createQueryBuilder('frame')
      .where('frame.timestamp BETWEEN :startTime AND :endTime', {
        startTime,
        endTime,
      });

    if (filters?.agentId) {
      query.andWhere('frame.agentId = :agentId', { agentId: filters.agentId });
    }

    if (filters?.customerId) {
      query.andWhere('frame.customerId = :customerId', {
        customerId: filters.customerId,
      });
    }

    if (filters?.type) {
      query.andWhere('frame.type = :type', { type: filters.type });
    }

    return query.orderBy('frame.timestamp', 'ASC').getMany();
  }

  async update(id: string, data: Partial<TranscriptFrame>): Promise<TranscriptFrame | null> {
    const result = await this.repository.update(id, data);
    if (result.affected === 0) {
      return null;
    }
    return this.findById(id);
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.repository.delete(id);
    return (result.affected || 0) > 0;
  }

  async deleteBySessionId(sessionId: string): Promise<number> {
    const result = await this.repository.delete({ sessionId });
    return result.affected || 0;
  }

  async count(filters?: TranscriptFilters): Promise<number> {
    const query = this.buildQuery(filters);
    return query.getCount();
  }

  async countBySession(sessionId: string): Promise<number> {
    return this.repository.count({ where: { sessionId } });
  }

  async getSessionStats(sessionId: string): Promise<SessionStats> {
    const frames = await this.findBySessionId(sessionId);

    const framesByType: Partial<Record<TranscriptFrameType, number>> = {};
    let totalDuration = 0;
    let totalConfidence = 0;
    let confidenceCount = 0;
    const sentiment = { positive: 0, negative: 0, neutral: 0 };

    frames.forEach((frame) => {
      
      framesByType[frame.type] = (framesByType[frame.type] || 0) + 1;

      if (frame.duration) {
        totalDuration += frame.duration;
      }

      if (frame.confidence) {
        totalConfidence += frame.confidence;
        confidenceCount++;
      }

      const frameSentiment = frame.getSentiment();
      sentiment[frameSentiment]++;
    });

    Object.values(TranscriptFrameType).forEach((type) => {
      if (!framesByType[type]) {
        framesByType[type] = 0;
      }
    });

    return {
      totalFrames: frames.length,
      totalDuration,
      avgConfidence: confidenceCount > 0 ? totalConfidence / confidenceCount : 0,
      framesByType: framesByType as Record<TranscriptFrameType, number>,
      sentiment,
    };
  }

  async searchTranscripts(
    searchTerm: string,
    limit = 50,
  ): Promise<TranscriptFrame[]> {
    return this.repository
      .createQueryBuilder('frame')
      .where('frame.text ILIKE :search', { search: `%${searchTerm}%` })
      .orderBy('frame.timestamp', 'DESC')
      .limit(limit)
      .getMany();
  }

  async searchWithFullText(
    searchTerm: string,
    filters?: TranscriptFilters,
    limit = 50,
  ): Promise<TranscriptFrame[]> {
    const query = this.repository
      .createQueryBuilder('frame')
      .where("to_tsvector('english', frame.text) @@ plainto_tsquery('english', :search)", {
        search: searchTerm,
      });

    if (filters?.sessionId) {
      query.andWhere('frame.sessionId = :sessionId', {
        sessionId: filters.sessionId,
      });
    }

    if (filters?.agentId) {
      query.andWhere('frame.agentId = :agentId', {
        agentId: filters.agentId,
      });
    }

    return query
      .orderBy('frame.timestamp', 'DESC')
      .limit(limit)
      .getMany();
  }

  async getActiveSessionIds(since: Date): Promise<string[]> {
    const result = await this.repository
      .createQueryBuilder('frame')
      .select('DISTINCT frame.sessionId', 'sessionId')
      .where('frame.timestamp >= :since', { since })
      .getRawMany();

    return result.map(r => r.sessionId);
  }

  async getLastSequenceNumber(sessionId: string): Promise<number> {
    const result = await this.repository
      .createQueryBuilder('frame')
      .select('MAX(frame.sequenceNumber)', 'max')
      .where('frame.sessionId = :sessionId', { sessionId })
      .getRawOne();

    return result?.max || 0;
  }

  async markSessionComplete(sessionId: string): Promise<void> {
    await this.repository
      .createQueryBuilder()
      .update(TranscriptFrame)
      .set({ isFinal: true })
      .where('sessionId = :sessionId', { sessionId })
      .andWhere('type = :type', { type: TranscriptFrameType.TRANSCRIPT })
      .execute();
  }

  async getSessionTranscript(sessionId: string): Promise<string> {
    const frames = await this.findBySessionId(sessionId);
    return frames
      .filter(f => f.type === TranscriptFrameType.TRANSCRIPT)
      .map(f => f.text)
      .join(' ');
  }

  async getAgentPerformanceMetrics(
    agentId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<{
    totalSessions: number;
    totalFrames: number;
    avgFramesPerSession: number;
    avgConfidence: number;
    totalDuration: number;
  }> {
    const sessions = await this.repository
      .createQueryBuilder('frame')
      .select('COUNT(DISTINCT frame.sessionId)', 'totalSessions')
      .addSelect('COUNT(*)', 'totalFrames')
      .addSelect('AVG(frame.confidence)', 'avgConfidence')
      .addSelect('SUM(frame.duration)', 'totalDuration')
      .where('frame.agentId = :agentId', { agentId })
      .andWhere('frame.timestamp BETWEEN :startDate AND :endDate', {
        startDate,
        endDate,
      })
      .getRawOne();

    return {
      totalSessions: parseInt(sessions.totalSessions, 10) || 0,
      totalFrames: parseInt(sessions.totalFrames, 10) || 0,
      avgFramesPerSession: sessions.totalSessions > 0
        ? sessions.totalFrames / sessions.totalSessions
        : 0,
      avgConfidence: parseFloat(sessions.avgConfidence) || 0,
      totalDuration: parseInt(sessions.totalDuration, 10) || 0,
    };
  }

  private buildQuery(filters?: TranscriptFilters): SelectQueryBuilder<TranscriptFrame> {
    const query = this.repository.createQueryBuilder('frame');

    if (filters?.sessionId) {
      query.andWhere('frame.sessionId = :sessionId', {
        sessionId: filters.sessionId,
      });
    }

    if (filters?.orderId) {
      query.andWhere('frame.orderId = :orderId', {
        orderId: filters.orderId,
      });
    }

    if (filters?.agentId) {
      query.andWhere('frame.agentId = :agentId', {
        agentId: filters.agentId,
      });
    }

    if (filters?.customerId) {
      query.andWhere('frame.customerId = :customerId', {
        customerId: filters.customerId,
      });
    }

    if (filters?.type) {
      query.andWhere('frame.type = :type', { type: filters.type });
    }

    if (filters?.startTime && filters?.endTime) {
      query.andWhere('frame.timestamp BETWEEN :startTime AND :endTime', {
        startTime: filters.startTime,
        endTime: filters.endTime,
      });
    }

    if (filters?.search) {
      query.andWhere('frame.text ILIKE :search', {
        search: `%${filters.search}%`,
      });
    }

    return query;
  }
}
