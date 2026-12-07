const request = require('supertest');
const app = require('../../src/app');
const Post = require('../../src/models/Post');
const User = require('../../src/models/User');
const env = require('../../src/config/env');

describe('SEO sitemap and crawler isolation', () => {
  let original;
  beforeEach(async () => {
    original = { CLIENT_URL: env.CLIENT_URL, STAGING_MODE: env.STAGING_MODE };
    Object.assign(env, { CLIENT_URL: 'https://frontend.example.invalid', STAGING_MODE: false });
    const author = await User.create({ username: 'seo_author', email: 'seo@example.invalid', password: 'Password123!' });
    const base = { title: 'Search discovery fixture', content: 'A sufficiently long article body.', author: author._id };
    await Post.create([
      { ...base, slug: 'public-article' },
      { ...base, slug: 'scheduled-article', status: 'scheduled' },
      { ...base, slug: 'deleted-article', isDeleted: true },
      { ...base, slug: 'noindex-article', noIndex: true },
      { ...base, slug: 'duplicate-article', canonicalUrl: 'https://other.example.invalid/article' },
      { ...base, slug: 'self-canonical', canonicalUrl: 'https://frontend.example.invalid/posts/self-canonical' },
    ]);
  });
  afterEach(() => Object.assign(env, original));
  test.each(['/sitemap.xml', '/api/v1/sitemap.xml'])('lists only indexable canonical published articles at %s', async (path) => {
    const response = await request(app).get(path).set('Host', 'untrusted.example.invalid');
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/xml');
    expect(response.text).toContain('https://frontend.example.invalid/posts/public-article');
    expect(response.text).toContain('https://frontend.example.invalid/posts/self-canonical');
    expect(response.text).toContain('<lastmod>');
    for (const value of ['scheduled-article','deleted-article','noindex-article','duplicate-article','untrusted.example.invalid','/login','/register']) expect(response.text).not.toContain(value);
  });
  test('staging never returns a public sitemap', async () => {
    env.STAGING_MODE = true;
    const response = await request(app).get('/api/v1/sitemap.xml');
    expect(response.status).toBe(404);
    expect(response.headers['x-robots-tag']).toContain('noindex');
  });
  test('API JSON has noindex without blocking crawler access', async () => {
    const response = await request(app).get('/api/v1/posts');
    expect(response.status).toBe(200);
    expect(response.headers['x-robots-tag']).toBe('noindex');
  });
});
