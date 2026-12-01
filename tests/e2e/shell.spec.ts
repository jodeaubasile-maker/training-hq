import { test, expect } from '@playwright/test';

test('bottom nav switches between five sections', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
  for (const [label, hash] of [
    ['Training', '#/training'],
    ['Health', '#/health'],
    ['Nutrition', '#/nutrition'],
    ['Progress', '#/progress'],
    ['Overview', '#/overview'],
  ] as const) {
    await page.getByRole('navigation').getByRole('link', { name: label }).click();
    await expect(page).toHaveURL(new RegExp(hash.replace('/', '\\/') + '$'));
    await expect(page.getByRole('heading', { level: 1, name: label })).toBeVisible();
    await expect(page.getByRole('navigation').getByRole('link', { name: label })).toHaveAttribute('aria-current', 'page');
  }
});

test('manifest is linked and valid', async ({ page, request }) => {
  await page.goto('./');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBeTruthy();
  const res = await request.get(href!);
  const m = await res.json();
  expect(m.name).toBe('TRAINING HQ');
  expect(m.display).toBe('standalone');
});
