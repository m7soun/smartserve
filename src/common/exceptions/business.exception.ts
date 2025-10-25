import { HttpException, HttpStatus } from '@nestjs/common';

export class BusinessException extends HttpException {
  constructor(message: string, statusCode: HttpStatus = HttpStatus.BAD_REQUEST) {
    super(
      {
        statusCode,
        message,
        error: 'Business Logic Error',
        timestamp: new Date().toISOString(),
      },
      statusCode,
    );
  }
}

export class OrderNotFoundException extends BusinessException {
  constructor(orderId: string) {
    super(`Order with ID ${orderId} not found`, HttpStatus.NOT_FOUND);
  }
}

export class UserNotFoundException extends BusinessException {
  constructor(userId: string) {
    super(`User with ID ${userId} not found`, HttpStatus.NOT_FOUND);
  }
}

export class InvalidOrderStatusException extends BusinessException {
  constructor(status: string) {
    super(`Invalid order status: ${status}`, HttpStatus.BAD_REQUEST);
  }
}

export class SessionExpiredException extends BusinessException {
  constructor(sessionId: string) {
    super(`Session ${sessionId} has expired`, HttpStatus.GONE);
  }
}

export class BufferOverflowException extends BusinessException {
  constructor(sessionId: string) {
    super(`Buffer overflow for session ${sessionId}`, HttpStatus.TOO_MANY_REQUESTS);
  }
}

export class RateLimitExceededException extends BusinessException {
  constructor(limit: number, window: number) {
    super(`Rate limit exceeded: ${limit} requests per ${window} seconds`, HttpStatus.TOO_MANY_REQUESTS);
  }
}

export class WebSocketConnectionException extends BusinessException {
  constructor(message: string) {
    super(`WebSocket connection error: ${message}`, HttpStatus.BAD_GATEWAY);
  }
}

export class DatabaseConnectionException extends BusinessException {
  constructor(message: string) {
    super(`Database connection error: ${message}`, HttpStatus.SERVICE_UNAVAILABLE);
  }
}

export class RedisConnectionException extends BusinessException {
  constructor(message: string) {
    super(`Redis connection error: ${message}`, HttpStatus.SERVICE_UNAVAILABLE);
  }
}

export class InvalidCredentialsException extends BusinessException {
  constructor() {
    super('Invalid email or password', HttpStatus.UNAUTHORIZED);
  }
}

export class UserAlreadyExistsException extends BusinessException {
  constructor(email: string) {
    super(`User with email ${email} already exists`, HttpStatus.CONFLICT);
  }
}

export class InsufficientPermissionsException extends BusinessException {
  constructor(resource: string) {
    super(`Insufficient permissions to access ${resource}`, HttpStatus.FORBIDDEN);
  }
}
