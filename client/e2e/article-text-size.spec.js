import { test, expect } from '@playwright/test';

const post = {
  _id: '507f1f77bcf86cd799439011', slug: 'text-size-fixture', title: 'Reading size test article',
  excerpt: 'A fixture excerpt for accessible reading.',
  content: '## First section\n\nA sample paragraph with **bold text** and `inline code`.\n\n- List item\n\n## Second section\n\n> A quotation\n\n| Key | Value |\n| --- | --- |\n| sample | example |\n\n```js\nconst example = 123;\n```',
  author: { _id: '507f1f77bcf86cd799439012', username: 'fixture_author' },
  createdAt: '2026-01-01T00:00:00Z', tags: [], status: 'published',
};

async function openArticle(page) {
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname;
    const data = path.endsWith('/posts/' + post.slug) ? post : path.endsWith('/auth/me') ? null : [];
    await route.fulfill({ json: { success: true, data, pagination: { page: 1, totalPages: 1 } } });
  });
  await page.goto('/posts/' + post.slug);
  await expect(page.getByRole('heading', { name: post.title })).toBeVisible();
}

test('reader text size scales the title, excerpt, headings, paragraphs, lists, code and table cells', async ({ page }) => {
  await openArticle(page);
  const sizes = () => page.evaluate(() => [
    '.article-reading-title', '.article-excerpt', '.article-toc h2',
    '.published-article-body h2', '.published-article-body p',
    '.published-article-body li', '.published-article-body blockquote',
    '.published-article-body pre code', '.published-article-body td',
    '.published-article-body .article-inline-code',
  ].map(selector => parseFloat(getComputedStyle(document.querySelector(selector)).fontSize)));
  const base = await sizes();
  const slider = page.getByRole('slider', { name: 'Article text size', exact: true });
  await slider.fill('150');
  await expect(slider).toHaveValue('150');
  const larger = await sizes();
  larger.forEach((size, index) => expect(size / base[index]).toBeCloseTo(1.5, 1));
  await slider.fill('80');
  const smaller = await sizes();
  smaller.forEach((size, index) => expect(size / base[index]).toBeCloseTo(.8, 1));
  await page.reload();
  await expect(slider).toHaveValue('80');
  await page.getByRole('button', { name: 'Reset article text size to 100 percent' }).click();
  await expect(slider).toHaveValue('100');
});

test('largest reader size stays within the mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openArticle(page);
  await page.getByRole('slider', { name: 'Article text size', exact: true }).fill('150');
  const dimensions = await page.evaluate(() => ({
    width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth,
  }));
  expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.width + 1);
});
