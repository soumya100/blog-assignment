import { test, expect } from '@playwright/test';

test('staging account can authenticate and retain its session after reload', async ({ page }) => {
  const email = process.env.STAGING_E2E_EMAIL;
  const password = process.env.STAGING_E2E_PASSWORD;
  test.skip(!email || !password, 'Runs only when the dedicated staging account secrets are configured.');

  const expectedOrigin = 'https://devlog-staging-client-c6u8-c6u8.onrender.com';
  expect(new URL(process.env.PLAYWRIGHT_BASE_URL).origin).toBe(expectedOrigin);
  // Never send synthetic credentials to an unexpected API origin.
  await page.route('**/api/**', async route => {
    if (new URL(route.request().url()).origin !== expectedOrigin) return route.abort();
    return route.continue();
  });
  await page.goto('/login');
  expect(new URL(page.url()).origin).toBe(expectedOrigin);
  await page.getByPlaceholder('name@example.com').fill(email);
  await page.locator('input[type="password"]').fill(password);

  const loginResponsePromise = page.waitForResponse((response) =>
    new URL(response.url()).origin === expectedOrigin &&
    new URL(response.url()).pathname === '/api/v1/auth/login' && response.request().method() === 'POST'
  );
  await page.getByRole('button', { name: 'Sign In' }).click();
  const loginResponse = await loginResponsePromise;
  expect(loginResponse.ok(), 'staging login API should accept the dedicated test account').toBeTruthy();

  await expect(page).toHaveURL(/\/$/);
  await page.reload();
  await expect(page.locator('#main-content')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Log In' })).toHaveCount(0);
});
