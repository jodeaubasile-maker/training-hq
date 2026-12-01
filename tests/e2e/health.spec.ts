import { expect, test } from '@playwright/test';
import { fresh, go } from './helpers';

test('add a weigh-in with decimal comma; missing metrics stay blank', async ({ page }) => {
  await fresh(page);
  await go(page, '#/health');
  await page.getByRole('button', { name: 'Add measurement' }).click();
  await page.getByLabel('Weight (kg)').fill('84,9');
  await page.getByRole('button', { name: 'Save measurement' }).click();
  const w = page.getByTestId('card-weight');
  await expect(w).toContainText('84.9');
  await expect(w).toContainText('Trend after 3 weigh-ins');
  const rhr = page.getByTestId('card-restingHr');
  await expect(rhr).toContainText('—');
  await expect(page.getByText('Sync from Apple Health or add manually').first()).toBeVisible();
  await expect(page.getByTestId('card-bmi')).toContainText('26.2');
});

test('manual daily metrics show with a source badge', async ({ page }) => {
  await fresh(page);
  await go(page, '#/health');
  await page.getByRole('button', { name: 'Add daily metrics' }).click();
  await page.getByLabel('Steps').fill('10234');
  await page.getByLabel('Resting HR (bpm)').fill('54');
  await page.getByRole('button', { name: 'Save daily metrics' }).click();
  await expect(page.getByTestId('card-steps')).toContainText('10,234');
  await expect(page.getByTestId('card-restingHr')).toContainText('54');
  await expect(page.getByTestId('card-restingHr')).toContainText('Manual');
});

test('morning check-in gives a reasoned suggestion', async ({ page }) => {
  await fresh(page);
  await go(page, '#/health');
  const card = page.getByTestId('checkin');
  await card.getByRole('button', { name: 'Soreness 4' }).click();
  await card.getByRole('button', { name: 'Save check-in' }).click();
  await expect(card).toContainText('Reduce intensity');
  await expect(card).toContainText('Soreness 4/5');
});
