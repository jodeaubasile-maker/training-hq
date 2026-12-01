import { expect, test } from '@playwright/test';
import { fresh, go } from './helpers';

test('a meal added after midnight on a page left open lands on the new day', async ({ page }) => {
  await fresh(page, '2026-12-06T23:00:00');
  await go(page, '#/nutrition');
  await expect(page.getByTestId('kcal-target')).toContainText('2,900');
  await page.clock.setFixedTime(new Date('2026-12-07T00:30:00'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByTestId('kcal-target')).toContainText('2,500');
  await page.getByRole('button', { name: 'Add to Snack' }).click();
  await page.getByRole('button', { name: 'Quick add' }).click();
  await page.getByLabel('Name').fill('Late toast');
  await page.getByLabel('Calories (kcal)').fill('200');
  await page.getByRole('button', { name: 'Add food' }).click();
  await expect(page.getByTestId('slot-snack')).toContainText('Late toast');
  await go(page, '#/overview');
  await expect(page.getByText('Monday 7 December')).toBeVisible();
});
