import { Injectable, NestMiddleware, Logger } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class RequestLoggingMiddleware implements NestMiddleware {
  private logger = new Logger('HTTP');

  use(req: Request & { requestId?: string }, res: Response, next: NextFunction) {
    const requestId = uuidv4();
    const startTime = Date.now();

    req.requestId = requestId;

    const { method, url, body, headers } = req;
    const userAgent = headers['user-agent'] || '';
    const contentLength = headers['content-length'] || '0';

    this.logger.log(
      JSON.stringify({
        type: 'request',
        requestId,
        method,
        url,
        userAgent,
        contentLength,
        body: this.sanitizeBody(body),
        timestamp: new Date().toISOString(),
      }),
    );

    res.on('finish', () => {
      const { statusCode } = res;
      const responseTime = Date.now() - startTime;

      this.logger.log(
        JSON.stringify({
          type: 'response',
          requestId,
          method,
          url,
          statusCode,
          responseTime,
          timestamp: new Date().toISOString(),
        }),
      );
    });

    next();
  }

  private sanitizeBody(body: any): any {
    if (!body) return body;

    const sanitized = { ...body };

    const sensitiveFields = ['password', 'passwordHash', 'token', 'refreshToken', 'secret'];

    for (const field of sensitiveFields) {
      if (field in sanitized) {
        sanitized[field] = '[REDACTED]';
      }
    }

    return sanitized;
  }
}
