import { expect, test } from '@playwright/test';
import { fresh, go } from './helpers';

test('progress compares against the starting baseline and lists charts', async ({ page }) => {
  await fresh(page, '2026-12-07T09:00:00');
  await go(page, '#/progress');
  await page.getByRole('button', { name: 'vs Start' }).click();
  const row = page.getByTestId('cmp-Weight');
  await expect(row).toContainText('85.7');
  await expect(page.getByRole('heading', { name: 'Strength' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Weekly running volume' })).toBeVisible();
  await expect(page.getByTestId('milestones')).toContainText('No milestones yet');
});
