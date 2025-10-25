import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

describe('Application (e2e)', () => {
  let app: INestApplication<App>;
  let accessToken: string;
  let testUserEmail: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    // Generate unique email for test user
    testUserEmail = `test-${Date.now()}@example.com`;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Health Endpoints', () => {
    it('/healthz (GET) - liveness probe should return ok', () => {
      return request(app.getHttpServer())
        .get('/healthz')
        .expect(200)
        .expect((res) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data).toHaveProperty('status', 'ok');
          expect(res.body.data).toHaveProperty('timestamp');
        });
    });

    it('/readyz (GET) - readiness probe should check database', () => {
      return request(app.getHttpServer())
        .get('/readyz')
        .expect(200)
        .expect((res) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data).toHaveProperty('status', 'ok');
          expect(res.body.data).toHaveProperty('info');
          expect(res.body.data.info).toHaveProperty('database');
        });
    });

    it('/health (GET) - full health check should return indicators', () => {
      return request(app.getHttpServer())
        .get('/health')
        .expect((res) => {
          // Health check can return 200 (ok) or 503 (degraded) depending on thresholds
          expect([200, 503]).toContain(res.status);

          if (res.status === 200) {
            // Successful health check
            expect(res.body.success).toBe(true);
            expect(res.body.data).toHaveProperty('status', 'ok');
            expect(res.body.data).toHaveProperty('details');
            expect(res.body.data.details).toHaveProperty('database');
          } else {
            // Degraded health check
            expect(res.body).toHaveProperty('statusCode', 503);
            expect(res.body).toHaveProperty('message');
            expect(res.body.message).toHaveProperty('status', 'error');
            expect(res.body.message).toHaveProperty('details');
            expect(res.body.message.details).toHaveProperty('database');
          }
        });
    });
  });

  describe('Auth Endpoints', () => {
    it('/auth/register (POST) - should register a new user', () => {
      return request(app.getHttpServer())
        .post('/auth/register')
        .send({
          email: testUserEmail,
          password: 'Test123!@#',
          role: 'customer',
        })
        .expect(201)
        .expect((res) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data).toHaveProperty('accessToken');
          expect(res.body.data).toHaveProperty('refreshToken');
          expect(res.body.data).toHaveProperty('user');
          expect(res.body.data.user.email).toBe(testUserEmail);
          expect(res.body.data.user.role).toBe('customer');
          expect(res.body.data.user).not.toHaveProperty('password');
        });
    });

    it('/auth/register (POST) - should fail with duplicate email', () => {
      return request(app.getHttpServer())
        .post('/auth/register')
        .send({
          email: testUserEmail,
          password: 'Test123!@#',
          role: 'customer',
        })
        .expect(409);
    });

    it('/auth/login (POST) - should login with valid credentials', () => {
      return request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: testUserEmail,
          password: 'Test123!@#',
        })
        .expect(200)
        .expect((res) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data).toHaveProperty('accessToken');
          expect(res.body.data).toHaveProperty('refreshToken');
          expect(res.body.data).toHaveProperty('user');
          accessToken = res.body.data.accessToken;
        });
    });

    it('/auth/login (POST) - should fail with invalid credentials', () => {
      return request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: testUserEmail,
          password: 'WrongPassword123',
        })
        .expect(401);
    });

    it('/auth/users (GET) - should return list of users', () => {
      return request(app.getHttpServer())
        .get('/auth/users')
        .expect(200)
        .expect((res) => {
          expect(res.body.success).toBe(true);
          expect(Array.isArray(res.body.data)).toBe(true);
          expect(res.body.data.length).toBeGreaterThan(0);
          expect(res.body.data[0]).toHaveProperty('id');
          expect(res.body.data[0]).toHaveProperty('email');
          expect(res.body.data[0]).toHaveProperty('role');
          expect(res.body.data[0]).not.toHaveProperty('password');
        });
    });
  });

  describe('Orders Endpoints', () => {
    it('/orders (GET) - should fail without authentication', () => {
      return request(app.getHttpServer())
        .get('/orders')
        .expect(401);
    });

    it('/orders (GET) - should return orders with valid token', () => {
      return request(app.getHttpServer())
        .get('/orders')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200)
        .expect((res) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data).toHaveProperty('data');
          expect(res.body.data).toHaveProperty('meta');
          expect(Array.isArray(res.body.data.data)).toBe(true);
          expect(res.body.data.meta).toHaveProperty('total');
          expect(res.body.data.meta).toHaveProperty('page');
          expect(res.body.data.meta).toHaveProperty('limit');
          expect(res.body.data.meta).toHaveProperty('totalPages');
        });
    });

    it('/orders (GET) - should support pagination', () => {
      return request(app.getHttpServer())
        .get('/orders?page=1&limit=10')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200)
        .expect((res) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data.meta.page).toBe(1);
          expect(res.body.data.meta.limit).toBe(10);
          expect(res.body.data.data.length).toBeLessThanOrEqual(10);
        });
    });

    it('/orders (GET) - should support filtering by status', () => {
      return request(app.getHttpServer())
        .get('/orders?status=pending')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200)
        .expect((res) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data).toHaveProperty('data');
          if (res.body.data.data.length > 0) {
            expect(res.body.data.data[0]).toHaveProperty('status', 'pending');
          }
        });
    });
  });
});
