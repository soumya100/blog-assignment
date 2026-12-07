const request = require('supertest');
const app = require('../../src/app');
const env = require('../../src/config/env');

describe('API health smoke test', () => {
  test('reports the API as healthy through the versioned route', async () => {
    const response = await request(app).get('/api/v1/health');

    expect(response.statusCode).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.status).toBe('UP');
    expect(response.body.data.environment).toBe('test');
    expect(response.body.data.serviceOrigin).toBeUndefined();
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body.data.timestamp).toBeTruthy();
    expect(response.body.data.uptime).toEqual(expect.any(Number));
  });

  test('keeps the compatibility health route available', async () => {
    const response = await request(app).get('/api/health');

    expect(response.statusCode).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.status).toBe('UP');
  });
  test('staging health identifies the exact configured API origin', async () => {
    const original = { STAGING_MODE: env.STAGING_MODE, BACKEND_URL: env.BACKEND_URL };
    Object.assign(env, { STAGING_MODE: true, BACKEND_URL: 'https://staging.example.invalid' });
    try {
      const response = await request(app).get('/api/v1/health');
      expect(response.statusCode).toBe(200);
      expect(response.body.data).toMatchObject({
        environment: 'staging', serviceOrigin: 'https://staging.example.invalid',
      });
    } finally { Object.assign(env, original); }
  });
});
