# Architecture Decision Records (ADRs)

## ADR-001: NestJS Framework Selection

**Status**: Accepted
**Date**: 2025-10-25
**Context**: Need to select a Node.js framework for building a production-ready streaming backend with WebSocket support, clean architecture, and enterprise features.

**Decision**: Use NestJS as the primary framework.

**Consequences**:
- **Positive**:
  - Built-in dependency injection promotes testability and maintainability
  - Native TypeScript support with decorators
  - Modular architecture enforces separation of concerns
  - Excellent WebSocket support via @nestjs/platform-ws
  - Large ecosystem with official packages for common needs
  - Enterprise-grade patterns out of the box

- **Negative**:
  - Steeper learning curve for developers unfamiliar with Angular-style architecture
  - More opinionated than Express, less flexibility
  - Slightly higher memory footprint

**Alternatives Considered**:
- Express.js: Too minimal, would require building all infrastructure
- Fastify: Less mature ecosystem, fewer enterprise patterns
- Koa: Similar issues to Express, less community support

---

## ADR-002: Raw WebSocket Protocol Over Socket.IO

**Status**: Accepted
**Date**: 2025-10-25
**Context**: Need to implement real-time bidirectional communication for transcript ingest and order event broadcasting.

**Decision**: Use raw WebSocket protocol (ws) instead of Socket.IO.

**Consequences**:
- **Positive**:
  - Lower overhead and better performance
  - Standard protocol, works with any WebSocket client
  - No additional client library required
  - Simpler debugging with standard tools
  - Direct control over connection handling

- **Negative**:
  - No automatic reconnection logic
  - Manual implementation of heartbeat/ping-pong
  - No built-in rooms or namespaces
  - No automatic fallback to long-polling

**Alternatives Considered**:
- Socket.IO: Additional overhead, requires specific client library
- Server-Sent Events (SSE): Unidirectional only, not suitable for ingest
- Long-polling: Higher latency, more resource intensive

---

## ADR-003: Redis Pub/Sub for Event Broadcasting

**Status**: Accepted
**Date**: 2025-10-25
**Context**: Order events need to be broadcast to multiple WebSocket clients, and the system must support horizontal scaling across multiple server instances.

**Decision**: Implement Redis Pub/Sub for distributing events across server instances.

**Consequences**:
- **Positive**:
  - Enables horizontal scaling of WebSocket servers
  - Low latency event distribution (<10ms)
  - Built-in reliability with Redis persistence
  - Supports pattern-based subscriptions
  - Decouples event producers from consumers

- **Negative**:
  - Additional infrastructure dependency
  - Requires Redis cluster for high availability
  - Message delivery not guaranteed if subscriber is offline

**Implementation Details**:
```typescript
// Publish to specific channels based on event context
channels: ['orders:global', `orders:restaurant:${id}`, `orders:customer:${id}`]
```

**Alternatives Considered**:
- In-memory events: Cannot scale horizontally
- RabbitMQ: Overkill for simple pub/sub, higher complexity
- Kafka: Too heavy for this use case, higher latency

---

## ADR-004: Dual Pagination Strategy

**Status**: Accepted
**Date**: 2025-10-25
**Context**: The API needs to support both simple pagination for admin interfaces and efficient pagination for mobile apps with infinite scroll.

**Decision**: Implement both offset-based and cursor-based pagination.

**Consequences**:
- **Positive**:
  - Offset pagination simple for page-based UIs
  - Cursor pagination efficient for large datasets
  - Consistent results during concurrent modifications
  - Better performance for deep pagination

- **Negative**:
  - Increased API complexity
  - Two code paths to maintain
  - Developers need to understand both approaches

**Implementation**:
```typescript
// Offset-based
GET /orders?page=2&limit=20

// Cursor-based
GET /orders/cursor?cursor=eyJpZCI6IjEyMyIsImNyZWF0ZWRBdCI6IjIwMjUtMDEtMDEifQ==&limit=20
```

**Alternatives Considered**:
- Offset-only: Poor performance at scale, inconsistent results
- Cursor-only: Complex for simple page navigation
- Keyset pagination: Similar to cursor but less flexible

---

## ADR-005: WebSocket Frame Buffering with Backpressure

**Status**: Accepted
**Date**: 2025-10-25
**Context**: Transcript frames arrive at high frequency and need to be persisted to database efficiently without overwhelming the system.

**Decision**: Implement frame buffering with automatic flushing and backpressure signaling.

**Consequences**:
- **Positive**:
  - Reduces database write operations by batching
  - Prevents memory overflow with buffer limits
  - Graceful degradation under load
  - Better throughput (100x improvement)

- **Negative**:
  - Slight delay in frame persistence (up to 5 seconds)
  - Potential data loss if server crashes before flush
  - More complex error handling

**Configuration**:
```typescript
BUFFER_SIZE = 100 frames
BUFFER_TIMEOUT = 5000ms
BACKPRESSURE_THRESHOLD = 100 frames
MAX_SESSION_FRAMES = 10000
```

**Alternatives Considered**:
- Direct writes: Too many database operations, poor performance
- Message queue: Additional infrastructure complexity
- Write-ahead log: Complex implementation, similar benefits

---

## ADR-006: PostgreSQL Table Partitioning

**Status**: Accepted
**Date**: 2025-10-25
**Context**: System needs to handle 100k+ orders with potential growth to millions, maintaining query performance.

**Decision**: Implement table partitioning by date range (quarterly).

**Consequences**:
- **Positive**:
  - Improved query performance for date-range queries
  - Easier archival of old data
  - Maintenance operations faster (vacuum, reindex)
  - Parallel query execution across partitions

- **Negative**:
  - Complex migration strategy
  - Partition management overhead
  - Cross-partition queries slower

**Implementation**:
```sql
CREATE TABLE orders (...) PARTITION BY RANGE (created_at);
CREATE TABLE orders_2024_q4 PARTITION OF orders
  FOR VALUES FROM ('2024-10-01') TO ('2025-01-01');
```

**Alternatives Considered**:
- No partitioning: Poor performance at scale
- Sharding: Too complex for current scale
- Separate archive tables: Manual process, complex queries

---

## ADR-007: Repository Pattern for Data Access

**Status**: Accepted
**Date**: 2025-10-25
**Context**: Need abstraction layer between business logic and database implementation for testability and flexibility.

**Decision**: Implement repository pattern with TypeORM.

**Consequences**:
- **Positive**:
  - Database implementation details hidden from business logic
  - Easy to mock for testing
  - Centralized query logic
  - Potential to switch ORMs or databases

- **Negative**:
  - Additional abstraction layer
  - Potential for leaky abstractions
  - More boilerplate code

**Structure**:
```
Controller → Service → Repository → Database
```

**Alternatives Considered**:
- Active Record: Tight coupling, harder to test
- Direct ORM usage: No abstraction, scattered queries
- CQRS: Overkill for current complexity

---

## ADR-008: JWT with Refresh Tokens

**Status**: Accepted
**Date**: 2025-10-25
**Context**: Need secure, scalable authentication for REST API and WebSocket connections.

**Decision**: Use JWT with short-lived access tokens (15 min) and longer refresh tokens (7 days).

**Consequences**:
- **Positive**:
  - Stateless authentication scales horizontally
  - No database lookup for each request
  - Works with WebSocket connections
  - Standard implementation, good library support

- **Negative**:
  - Cannot revoke tokens immediately
  - Token size larger than session IDs
  - Requires refresh token rotation logic

**Security Measures**:
- Access tokens: 15 minutes expiry
- Refresh tokens: 7 days, HTTP-only cookies
- Token blacklist in Redis for logout
- Role-based access control (RBAC)

**Alternatives Considered**:
- Session-based: Requires sticky sessions or shared storage
- OAuth2: Overkill for single application
- API keys: Less secure for user authentication

---

## ADR-009: Composite Indexing Strategy

**Status**: Accepted
**Date**: 2025-10-25
**Context**: Complex queries with multiple filter combinations need to perform under 300ms with 100k+ records.

**Decision**: Create composite indexes for common query patterns.

**Consequences**:
- **Positive**:
  - Query performance improved 10-100x
  - Predictable response times
  - Supports complex filtering

- **Negative**:
  - Increased storage requirements (15-20%)
  - Slower writes (5-10% overhead)
  - Index maintenance overhead

**Key Indexes**:
```sql
-- Single column for foreign keys
CREATE INDEX idx_orders_customer_id ON orders(customer_id);

-- Composite for common filters
CREATE INDEX idx_orders_status_created ON orders(status, created_at DESC);

-- GIN for JSONB search
CREATE INDEX idx_orders_items_gin ON orders USING GIN (items jsonb_path_ops);

-- Full-text search
CREATE INDEX idx_transcript_text_gin ON transcript_frames
  USING GIN (to_tsvector('english', text));
```

**Alternatives Considered**:
- No indexes: Unacceptable performance
- All possible combinations: Too much storage
- Elasticsearch: Additional infrastructure complexity

---

## ADR-010: Graceful Shutdown Strategy

**Status**: Accepted
**Date**: 2025-10-25
**Context**: Kubernetes deployments require graceful shutdown to prevent data loss and connection errors.

**Decision**: Implement multi-phase shutdown with 30-second timeout.

**Consequences**:
- **Positive**:
  - Zero data loss during deployments
  - Clean connection termination
  - Proper resource cleanup
  - Kubernetes-compatible

- **Negative**:
  - Slower deployment rollouts
  - Complex shutdown sequence
  - Potential for hanging connections

**Shutdown Sequence**:
1. Stop accepting new connections
2. Close WebSocket connections with notice
3. Complete in-flight requests (30s timeout)
4. Flush all buffers
5. Close database connections
6. Close Redis connections
7. Exit process

**Alternatives Considered**:
- Immediate shutdown: Data loss risk
- Longer timeout: Slower deployments
- Connection draining only: Incomplete cleanup

---

## ADR-011: Monitoring and Observability Stack

**Status**: Accepted
**Date**: 2025-10-25
**Context**: Production system requires comprehensive monitoring for performance, errors, and business metrics.

**Decision**: Structured JSON logging with metrics exposition.

**Consequences**:
- **Positive**:
  - Machine-readable logs for analysis
  - Prometheus-compatible metrics
  - Distributed tracing ready
  - Easy integration with ELK/Datadog/New Relic

- **Negative**:
  - Verbose log output
  - Additional performance overhead (2-3%)
  - Storage requirements for logs

**Implementation**:
- Winston for structured logging
- Prometheus metrics at `/metrics`
- Health checks at `/healthz` and `/readyz`
- Custom business metrics (orders created, frames processed)

**Alternatives Considered**:
- Console.log: Not structured, hard to analyze
- APM agents: Vendor lock-in, cost
- Custom solution: Maintenance overhead

---

## Trade-offs and Constraints

### Current Implementation Trade-offs

The following design decisions were made to balance complexity with functionality:

1. **Simplified Order Parsing**: Transcript-to-order conversion uses pattern matching rather than NLU
2. **Basic Rate Limiting**: Simple throttling rather than sophisticated per-user tiers
3. **Single Region**: No multi-region considerations in current implementation
4. **Basic Security**: Standard JWT authentication without advanced threat protection

### Scaling Considerations for 1M+ Orders

To scale beyond 1M orders, the following changes would be needed:

1. **Database Sharding**: Partition by customer or restaurant
2. **Read Replicas**: Separate read and write traffic
3. **Caching Layer**: Add Redis caching for hot data
4. **CDN**: Cache static responses at edge
5. **Microservices**: Split into smaller services
6. **Event Sourcing**: For audit trail and replay capability
7. **Data Warehouse**: Move analytics to separate system

### Future Improvements

Priority improvements for production deployment:

1. **High Priority**:
   - Implement actual NLU for transcript parsing
   - Add comprehensive test suite (80%+ coverage)
   - Set up CI/CD pipeline
   - Add distributed tracing

2. **Medium Priority**:
   - Implement rate limiting tiers
   - Add data encryption at rest
   - Set up automated backups
   - Implement API versioning

3. **Low Priority**:
   - GraphQL API option
   - Webhook system for integrations
   - Multi-tenancy support
   - Advanced analytics dashboard