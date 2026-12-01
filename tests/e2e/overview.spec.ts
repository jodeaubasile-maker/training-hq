import { expect, test } from '@playwright/test';
import { fresh } from './helpers';

test('first-launch overview shows only real data', async ({ page }) => {
  await fresh(page, '2026-12-01T08:00:00');
  await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
  await expect(page.getByText('Tuesday 1 December')).toBeVisible();
  await expect(page.getByTestId('ov-weight')).toContainText('85.7');
  await expect(page.getByTestId('ov-steps')).toContainText('—');
  await expect(page.getByTestId('ov-today')).toContainText('Intervals · 6 × 400 m');
  await expect(page.getByTestId('race-card')).toContainText('75');
  await expect(page.getByTestId('race-card')).toContainText('1:52:32');
  await expect(page.getByTestId('ov-insights')).toContainText('Insights appear as you log data');
  await expect(page.getByTestId('ov-week')).toContainText('Long run · 12 km');
  await expect(page.getByTestId('ov-nutrition')).toContainText('2,750');
});

test('logging a run updates weekly distance on overview', async ({ page }) => {
  await fresh(page, '2026-12-01T19:00:00');
  await page.evaluate(() => (location.hash = '#/training/run/new'));
  await page.getByLabel('Distance (km)').fill('6');
  await page.getByLabel('Duration').fill('36:00');
  await page.getByRole('button', { name: 'Save run' }).click();
  await page.getByRole('navigation').getByRole('link', { name: 'Overview' }).click();
  await expect(page.getByTestId('ov-activity')).toContainText('6.0');
  await expect(page.getByTestId('ov-today')).toContainText('Done');
});
