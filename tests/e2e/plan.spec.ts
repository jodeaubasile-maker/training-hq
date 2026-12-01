import { expect, test } from '@playwright/test';
import { fresh, go } from './helpers';

test('plan shows today and an edit persists', async ({ page }) => {
  await fresh(page, '2026-12-07T09:00:00');
  await go(page, '#/training?tab=plan');
  await expect(page.getByTestId('plan-day-2026-12-07')).toContainText('Upper-body strength');
  await expect(page.getByTestId('plan-day-2026-12-07')).toContainText('Today');
  await expect(page.getByTestId('plan-day-2026-12-08')).toContainText('5 × 800 m');
  await expect(page.getByTestId('plan-day-2026-12-13')).toContainText('13 km');
  await page.getByTestId('plan-day-2026-12-10').click();
  await page.getByLabel('Run distance (km)').fill('7,5');
  await page.getByRole('button', { name: 'Save day' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.reload();
  await go(page, '#/training?tab=plan');
  await expect(page.getByTestId('plan-day-2026-12-10')).toContainText('7.5 km');
  await expect(page.getByTestId('plan-day-2026-12-10')).toContainText('Edited');
});

test('week navigation reaches race week', async ({ page }) => {
  await fresh(page, '2026-12-07T09:00:00');
  await go(page, '#/training?tab=plan');
  for (let i = 0; i < 9; i++) await page.getByRole('button', { name: 'Next week' }).click();
  await expect(page.getByTestId('plan-day-2027-02-14')).toContainText('Barcelona Half Marathon');
  await expect(page.getByTestId('plan-day-2027-02-13')).toContainText('shakeout');
  await page.getByRole('button', { name: 'Previous week' }).click();
  await expect(page.getByTestId('plan-day-2027-02-07')).toContainText('13 km');
});
