import { isPublicSeoPath, safeSeoUrl } from '../components/SEO';

describe('SEO route safety', () => {
  test.each(['/', '/community', '/newsletter', '/posts/a-blog-post'])('permits public page %s', path => expect(isPublicSeoPath(path)).toBe(true));
  test.each(['/posts/new', '/posts/123/edit', '/drafts', '/admin', '/login', '/register', '/reset-password/token', '/oauth/callback', '/profile', '/missing'])('excludes private or unknown route %s', path => expect(isPublicSeoPath(path)).toBe(false));
  test.each(['javascript:alert(1)', 'data:text/html,abc', 'https://user:pass@example.invalid/'])('rejects unsafe SEO URL %s', value => expect(safeSeoUrl(value)).toBeNull());
  test('resolves canonical URLs without fragments', () => {
    expect(safeSeoUrl('/posts/hello#section')).toBe('https://devlog-client-rq1y.onrender.com/posts/hello');
  });
});
