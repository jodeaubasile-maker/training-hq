import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'allow' });

test('works fully offline after first load', async ({ page, context }) => {
  await page.goto('./');
  await page.getByRole('heading', { level: 1, name: 'Overview' }).waitFor();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();

  await page.evaluate(() => (location.hash = '#/nutrition'));
  await page.getByRole('button', { name: 'Add to Snack' }).click();
  await page.getByRole('button', { name: 'Quick add' }).click();
  await page.getByLabel('Name').fill('Offline banana');
  await page.getByLabel('Calories (kcal)').fill('105');
  await page.getByRole('button', { name: 'Add food' }).click();
  await expect(page.getByTestId('slot-snack')).toContainText('Offline banana');
  await page.reload();
  await page.evaluate(() => (location.hash = '#/nutrition'));
  await expect(page.getByTestId('slot-snack')).toContainText('Offline banana');
});
