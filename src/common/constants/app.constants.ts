export const APP_CONSTANTS = {
  API_PREFIX: 'api/v1',
  DEFAULT_PAGE_SIZE: 20,
  MAX_PAGE_SIZE: 100,
  MIN_PAGE_SIZE: 1,
  DEFAULT_PAGE: 1,

  WEBSOCKET: {
    MAX_FRAMES_PER_SESSION: 10000,
    BUFFER_SIZE: 100,
    BUFFER_TIMEOUT: 5000,
    BACKPRESSURE_THRESHOLD: 100,
    RATE_LIMIT_WINDOW: 100,
    SESSION_TIMEOUT: 30 * 60 * 1000,
    HEARTBEAT_INTERVAL: 30000,
  },

  CACHE: {
    DEFAULT_TTL: 300,
    MAX_ITEMS: 1000,
  },

  JWT: {
    ACCESS_TOKEN_EXPIRATION: 900,
    REFRESH_TOKEN_EXPIRATION: 604800,
  },

  RATE_LIMIT: {
    ANONYMOUS_LIMIT: 10,
    AUTHENTICATED_LIMIT: 100,
    PREMIUM_LIMIT: 1000,
    TTL: 60,
  },

  DATABASE: {
    CONNECTION_POOL_MIN: 10,
    CONNECTION_POOL_MAX: 100,
    IDLE_TIMEOUT: 30000,
  },

  REDIS: {
    MAX_RETRY_ATTEMPTS: 3,
    RETRY_DELAY: 1000,
  },

  ORDERS: {
    MAX_ITEMS_PER_ORDER: 50,
    MIN_ORDER_TOTAL: 0,
    MAX_ORDER_TOTAL: 10000,
    ORDER_NUMBER_PREFIX: 'ORD',
  },
};

export const ERROR_MESSAGES = {
  UNAUTHORIZED: 'Unauthorized access',
  FORBIDDEN: 'Forbidden resource',
  NOT_FOUND: 'Resource not found',
  BAD_REQUEST: 'Invalid request',
  INTERNAL_ERROR: 'Internal server error',
  RATE_LIMIT_EXCEEDED: 'Rate limit exceeded',
  INVALID_TOKEN: 'Invalid or expired token',
  SESSION_EXPIRED: 'Session has expired',
  BUFFER_OVERFLOW: 'Buffer overflow, please slow down',
  ORDER_NOT_FOUND: 'Order not found',
  USER_NOT_FOUND: 'User not found',
  INVALID_CREDENTIALS: 'Invalid email or password',
  USER_ALREADY_EXISTS: 'User with this email already exists',
  INVALID_ORDER_STATUS: 'Invalid order status',
  WEBSOCKET_CONNECTION_ERROR: 'WebSocket connection error',
  DATABASE_CONNECTION_ERROR: 'Database connection error',
  REDIS_CONNECTION_ERROR: 'Redis connection error',
};

export const SUCCESS_MESSAGES = {
  ORDER_CREATED: 'Order created successfully',
  ORDER_UPDATED: 'Order updated successfully',
  ORDER_DELETED: 'Order deleted successfully',
  USER_REGISTERED: 'User registered successfully',
  USER_LOGGED_IN: 'User logged in successfully',
  USER_LOGGED_OUT: 'User logged out successfully',
  SESSION_STARTED: 'Session started successfully',
  SESSION_ENDED: 'Session ended successfully',
  FRAME_PROCESSED: 'Frame processed successfully',
  SUBSCRIPTION_CONFIRMED: 'Subscription confirmed',
};
