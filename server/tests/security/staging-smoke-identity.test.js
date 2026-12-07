const { spawnSync } = require('child_process');
const path = require('path');

describe('staging smoke routing identity', () => {
  const root = path.resolve(__dirname, '../../..');
  const frontend = 'https://devlog-staging-client-c6u8-c6u8.onrender.com';
  const api = 'https://devlog-staging-api-c6u8-c6u8.onrender.com';
  const run = (mode, frontendOverride = frontend) => spawnSync(process.execPath, ['--input-type=module', '-e', `
    globalThis.fetch = async (url) => {
      const target = new URL(url);
      if (!target.pathname.startsWith('/api/')) return new Response('<div id="root"></div>', {headers: {'content-type': 'text/html'}});
      if (process.env.FIXTURE_MODE === 'redirect') return new Response(null, {status: 302, headers: {location: 'https://example.invalid'}});
      const wrong = target.origin === process.env.STAGING_FRONTEND_URL && process.env.FIXTURE_MODE === 'wrong-proxy';
      return Response.json({success: true, data: {status: 'UP', environment: wrong ? 'production' : 'staging', serviceOrigin: wrong ? 'https://example.invalid' : process.env.STAGING_API_URL}});
    };
    await import('./qa/smoke/staging-smoke.mjs');
  `], { cwd: root, encoding: 'utf8', timeout: 10000, env: { ...process.env, STAGING_FRONTEND_URL: frontendOverride, STAGING_API_URL: api, FIXTURE_MODE: mode } });

  test('passes only for the exact approved staging identity', () => {
    expect(run('valid').status).toBe(0);
  });
  test('rejects a healthy production API behind a staging frontend proxy', () => {
    const result = run('wrong-proxy');
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('Frontend /api proxy');
  });
  test('rejects redirects before proceeding', () => {
    const result = run('redirect');
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('Unexpected redirect');
  });
  test('rejects an unapproved similarly named hosting tenant', () => {
    const result = run('valid', 'https://devlog-staging-other.onrender.com');
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('Refusing unsafe');
  });
});
