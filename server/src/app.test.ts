import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { healthResponseSchema } from '@office-pulse/shared';
import { createApp } from './app.js';
import { loadConfig } from './config/env.js';

function createTestApp() {
  return createApp(
    loadConfig({
      NODE_ENV: 'test',
      PORT: '5000',
      CORS_ORIGINS: 'http://localhost:5173',
      MONGODB_URI: '',
    }),
  );
}

describe('server baseline', () => {
  it('returns valid health payload with UTC/IST time and security headers', async () => {
    const app = createTestApp();
    const res = await request(app).get('/api/health').set('x-request-id', 'test-req-123456');

    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBe('test-req-123456');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.body.success).toBe(true);

    const parsed = healthResponseSchema.parse(res.body.data);
    expect(parsed.status).toBe('ok');
    expect(parsed.timezone).toBe('Asia/Kolkata');
    expect(parsed.currency).toBe('INR');
    expect(parsed.database).toEqual({ status: 'disconnected', configured: false });
  });

  it('reports degraded status when MONGODB_URI is configured but disconnected', async () => {
    const app = createApp(
      loadConfig({
        NODE_ENV: 'test',
        MONGODB_URI: 'mongodb://127.0.0.1:27017/office_pulse_test',
      }),
    );
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('degraded');
    expect(res.body.data.database.configured).toBe(true);
  });

  it('allows configured CORS origin and denies unknown origins', async () => {
    const app = createTestApp();
    const allowed = await request(app).get('/api/health').set('Origin', 'http://localhost:5173');
    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');

    const denied = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(denied.status).toBe(403);
    expect(denied.body.success).toBe(false);
    expect(denied.body.error.code).toBe('CORS_DENIED');
  });

  it('returns standard JSON envelope on 404 routes', async () => {
    const app = createTestApp();
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(res.body.meta.requestId).toBeTruthy();
  });
});
