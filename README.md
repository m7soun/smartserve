# Smartserve Backend

Real-time order management system with WebSocket streaming, REST API, and JWT authentication built with NestJS.

## What is this?

A high-performance backend system that:
- Processes real-time transcripts via WebSocket and automatically creates orders
- Provides REST API for order management with JWT authentication
- Broadcasts order events to connected clients in real-time
- Handles 100k+ orders with optimized database queries

## Tech Stack

- **Framework:** NestJS with TypeScript
- **Database:** PostgreSQL
- **Cache:** Redis
- **WebSocket:** Native ws protocol
- **Auth:** JWT tokens

## Setup

### 1. Copy environment file

```bash
cp .env.example .env
```

### 2. Generate JWT secret

```bash
openssl rand -hex 32
```

Copy the output and paste it into your `.env` file as the `JWT_SECRET` value.

### 3. Start Docker containers

```bash
docker-compose up -d
```

### 4. Run database migrations

```bash
docker-compose exec app-dev npm run migration:run
```

### 5. Seed the database (optional)

```bash
docker-compose exec app-dev npm run seed
```

This creates 1,000 customers, 100 agents, and 100,000 orders.

### 6. Verify the app is running

```bash
curl http://localhost:3000/healthz
```

You should see: `{"success":true,"data":{"status":"ok","timestamp":"..."}}`

## API Documentation

### Swagger UI

Open in your browser: **http://localhost:3000/api/docs**

### Authentication

#### Register a new user
```bash
POST http://localhost:3000/auth/register
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "password123",
  "role": "customer"
}
```

#### Login
```bash
POST http://localhost:3000/auth/login
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "password123"
}
```

Response includes `accessToken` and `refreshToken`.

#### Get all users
```bash
GET http://localhost:3000/auth/users
```

### Orders

All order endpoints require authentication. Include the token in the Authorization header:
```
Authorization: Bearer YOUR_ACCESS_TOKEN
```

#### Get orders (with filters)
```bash
GET http://localhost:3000/orders?page=1&limit=20&status=pending
```

Query parameters:
- `page` - Page number (default: 1)
- `limit` - Items per page (default: 20, max: 100)
- `cursor` - Cursor token for cursor-based pagination (alternative to page)
- `status` - Filter by status (pending, confirmed, preparing, ready, delivered, cancelled)
- `customerId` - Filter by customer ID
- `agentId` - Filter by agent ID
- `restaurantId` - Filter by restaurant ID
- `dateFrom` - Filter by date from (YYYY-MM-DD)
- `dateTo` - Filter by date to (YYYY-MM-DD)
- `minPrice` - Filter by minimum price
- `maxPrice` - Filter by maximum price
- `q` - Search query (order number, items, notes, phone)
- `sortBy` - Sort field (createdAt, updatedAt, totalPrice, orderNumber)
- `sortOrder` - Sort direction (ASC, DESC)

#### Get order by ID
```bash
GET http://localhost:3000/orders/:id
```

## WebSocket Testing

### Using HTML Interface (Recommended)

Open `websocket-tester.html` in your browser:
```bash
open websocket-tester.html
```

This provides a visual interface with:
- Two panels: Transcript Ingest and Order Events
- Quick test buttons for common orders
- Real-time message logging

### Using Node.js Script

```bash
node test-order-creation.js
```

This script:
1. Connects to both WebSocket endpoints
2. Sends a transcript: "I want to order a large pizza and a burger"
3. Listens for the order.created event
4. Prints the order details

Expected output:
```
✅ Connected to Order Events WebSocket
✅ Connected to Transcript Ingest WebSocket
📤 Sending transcript...
📨 Order Event: order.created
🎉 SUCCESS! Order created
```

### WebSocket Endpoints

**Transcript Ingest:** `ws://localhost:3000/ws/ingest`

Send transcript frames:
```json
{
  "session_id": "session-123",
  "type": "transcript",
  "text": "I want to order 2 large pizzas and a burger"
}
```

**Order Events:** `ws://localhost:3000/ws/order-events`

Receive order events:
```json
{
  "type": "order.created",
  "order_id": "uuid",
  "session_id": "session-123",
  "order_number": "ORD-123"
}
```

## Using Bruno API Client

### Install Bruno

Download from: https://www.usebruno.com/downloads

### Import Collection

1. Open Bruno
2. Click "Open Collection"
3. Navigate to `smartserve-backend/bruno-collection`
4. Select the folder

### Using the Collection

The collection includes:
- **Auth** - Register, Login, Refresh Token, Get Users
- **Orders** - Get All Orders, Filter by Status, Filter by Date Range, Search Query, Filter by Price Range, Cursor Pagination, Sort by Price, Multiple Filters Combined
- **Health** - Healthz (Liveness), Readyz (Readiness), Full Health Check

Authentication is automatic once you login - the access token is stored in collection variables.

## Running Tests

### Unit Tests
```bash
docker-compose exec app-dev npm run test
```

### E2E Tests
```bash
docker-compose exec app-dev npm run test:e2e
```

### Test Coverage
```bash
docker-compose exec app-dev npm run test:cov
```

## Health Checks

- **Liveness:** http://localhost:3000/healthz
- **Readiness:** http://localhost:3000/readyz
- **Full Health:** http://localhost:3000/health

## Stopping the App

```bash
docker-compose down
```

To remove all data:
```bash
docker-compose down -v
```

## Troubleshooting

**App not starting?**
```bash
docker-compose logs app-dev --tail 50
```

**Database connection failed?**
```bash
docker-compose ps
docker-compose logs postgres
```

**WebSocket not connecting?**
- Ensure app is running: `docker-compose ps`
- Check app logs: `docker-compose logs app-dev`
- Verify port 3000 is available: `lsof -i :3000`

**No orders created from transcripts?**
- Ensure migrations ran: `docker-compose exec app-dev npm run migration:run`
- Check that transcript contains food keywords: pizza, burger, sandwich, salad, fries, etc.
- Use order intent keywords: order, want, need, buy, purchase, etc.
