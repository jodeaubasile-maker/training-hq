import { expect, test } from '@playwright/test';
import { fresh, go } from './helpers';

test.beforeEach(async ({ page }) => { await fresh(page); });

test('log outdoor run shows pace and speed', async ({ page }) => {
  await go(page, '#/training?tab=run');
  await page.getByRole('link', { name: 'Log a run' }).click();
  await page.getByLabel('Distance (km)').fill('10');
  await page.getByLabel('Duration').fill('51:00');
  await expect(page.getByTestId('live-pace')).toHaveText('5:06 /km');
  await expect(page.getByTestId('live-speed')).toHaveText('11.8 km/h');
  await page.getByRole('button', { name: 'Save run' }).click();
  await expect(page.getByTestId('run-list')).toContainText('10.0 km');
  await expect(page.getByTestId('run-list')).toContainText('5:06 /km');
});

test('treadmill interval session', async ({ page }) => {
  await go(page, '#/training?tab=run');
  await page.getByRole('link', { name: 'Interval session' }).click();
  await page.getByRole('button', { name: '5 × 800 m' }).click();
  await page.getByRole('button', { name: 'Treadmill' }).click();
  await page.getByLabel('Target speed (km/h)').fill('12,8');
  await page.getByRole('button', { name: 'Start session' }).click();
  await expect(page.getByTestId('rep-card')).toContainText('Rep 1 of 5');
  await expect(page.getByTestId('rep-card')).toContainText('4:41 /km');
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Rep done' }).click();
  await page.getByLabel('Duration').fill('30:00');
  await page.getByRole('button', { name: 'Save run' }).click();
  await expect(page.getByTestId('run-list')).toContainText('Intervals');
  await expect(page.getByTestId('run-list')).toContainText('5/5 reps');
});

test('log indoor ride appears in Bike list', async ({ page }) => {
  await go(page, '#/training?tab=bike');
  await page.getByRole('link', { name: 'Log a ride' }).click();
  await page.getByLabel('Duration').fill('45');
  await page.getByRole('button', { name: 'Save ride' }).click();
  await expect(page.getByTestId('ride-list')).toContainText('Indoor');
  await expect(page.getByTestId('ride-list')).toContainText('45:00');
});
