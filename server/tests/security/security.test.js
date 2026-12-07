const request = require('supertest');
const app = require('../../src/app');
const { sanitizeNoSql } = require('../../src/middleware/security');
const env = require('../../src/config/env');
const logger = require('../../src/utils/logger');

describe('VAPT Security & Injection Tests', () => {
  test('NoSQL Injection: Sanitizes $gt operators from request body', async () => {
    // Malicious payload attempting to bypass authentication via Mongo operators
    const payload = {
      email: { $gt: '' },
      password: { $gt: '' },
    };

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send(payload);

    // Should fail validation because operator was stripped or rejected, NOT crash or authenticate
    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('Security Headers: Helmet sets appropriate defensive headers', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['x-dns-prefetch-control']).toBe('off');
  });

  test('Malformed JSON Handling: Returns clean 400 without stack trace leakage', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": "test@test.com", "password": invalid_json_here}');

    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('INVALID_JSON');
    // Ensure no stack traces or server internals leaked
    expect(res.body.stack).toBeUndefined();
  });

  test('Broken Authentication: Rejects forged signature on JWT', async () => {
    const fakeToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI1MDdmMWY3N2JjZjg2Y2Q3OTk0MzkwMTEiLCJyb2xlIjoiQURNSU4ifQ.FAKESIGNATURE_1234567890';

    const res = await request(app)
      .get('/api/v1/admin/stats')
      .set('Authorization', `Bearer ${fakeToken}`);

    expect(res.statusCode).toBe(401);
    expect(res.body.error.code).toBe('INVALID_TOKEN');
  });

  test('CORS Policy: Blocks requests from unauthorized origins', async () => {
    const res = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'https://malicious-attacker-domain.evil.com');

    expect(res.statusCode).toBe(403);
    expect(res.body.error.code).toBe('CORS_ERROR');
  });
});

describe('Security alert remediation regressions', () => {
  test('removes prototype keys and NoSQL operators recursively', () => {
    const input = JSON.parse('{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},"safe":[{"$gt":1,"a.b":2,"prototype":3,"value":"ok"}]}');
    expect(sanitizeNoSql(input)).toEqual({ safe: [{ value: 'ok' }] });
    expect({}.polluted).toBeUndefined();
  });

  test('rejects browser cross-site mutation without a trusted origin', async () => {
    const response = await request(app).post('/api/v1/auth/logout')
      .set('Sec-Fetch-Site', 'cross-site').set('Cookie', 'refreshToken=fixture');
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('CSRF_ORIGIN_REJECTED');
  });

  test('OAuth setup never redirects to an arbitrary hosting tenant', async () => {
    const original = { CLIENT_URL: env.CLIENT_URL, GOOGLE_CLIENT_ID: env.GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET: env.GOOGLE_CLIENT_SECRET };
    Object.assign(env, { CLIENT_URL: 'https://frontend.example.invalid', GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' });
    try {
      const response = await request(app).get('/api/v1/auth/google')
        .query({ client_url: 'https://untrusted-tenant.onrender.com' });
      expect(response.status).toBe(302);
      expect(new URL(response.headers.location).origin).toBe('https://frontend.example.invalid');
    } finally { Object.assign(env, original); }
  });

  test('OAuth callback rejects missing browser state cookie before token exchange', async () => {
    const original = { GOOGLE_CLIENT_ID: env.GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET: env.GOOGLE_CLIENT_SECRET };
    Object.assign(env, { GOOGLE_CLIENT_ID: 'fixture-client', GOOGLE_CLIENT_SECRET: 'fixture-value' });
    try {
      const initiation = await request(app).get('/api/v1/auth/google');
      const state = new URL(initiation.headers.location).searchParams.get('state');
      expect(state).toBeTruthy();
      const callback = await request(app).get('/api/v1/auth/google/callback').query({ state, code: 'fixture' });
      expect(callback.status).toBe(302);
      expect(new URL(callback.headers.location).searchParams.get('error')).toBe('INVALID_OAUTH_STATE');
    } finally { Object.assign(env, original); }
  });

  test('logger strips line and terminal control characters', () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      logger.warn('first\nforged\rline\x1b[31m');
      expect(spy.mock.calls[0][0]).not.toMatch(/[\r\n]/);
      expect(spy.mock.calls[0][0]).toContain('first forged line [31m');
    } finally { spy.mockRestore(); }
  });
});
