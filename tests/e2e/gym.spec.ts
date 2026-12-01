import { expect, test } from '@playwright/test';
import { fresh, go } from './helpers';

test.beforeEach(async ({ page }) => {
  await fresh(page);
  await go(page, '#/training');
});

test('start upper A shows last performance', async ({ page }) => {
  await page.getByRole('button', { name: "Start today's workout" }).click();
  const card = page.getByTestId('exercise-bench-press');
  await expect(card).toContainText('Last: 70 × 8 · 8 · 8 · 8');
  await expect(card.getByLabel('Bench press set 1 weight', { exact: true })).toHaveValue('70');
});

test('complete a set starts rest timer', async ({ page }) => {
  await page.getByRole('button', { name: "Start today's workout" }).click();
  await page.getByRole('button', { name: 'Bench press set 1 done' }).click();
  await expect(page.getByTestId('rest-timer')).toBeVisible();
  await expect(page.getByTestId('rest-remaining')).toHaveText(/^(1:5\d|2:00)$/);
});

test('session survives reload (decimal comma weight)', async ({ page }) => {
  await page.getByRole('button', { name: "Start today's workout" }).click();
  await page.getByLabel('Bench press set 1 weight', { exact: true }).fill('72,5');
  await page.getByRole('button', { name: 'Bench press set 1 done' }).click();
  await expect(page.getByRole('button', { name: 'Bench press set 1 done' })).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await page.getByRole('heading', { level: 1 }).first().waitFor();
  await go(page, '#/training');
  await page.getByRole('link', { name: /Resume workout/ }).click();
  await expect(page.getByLabel('Bench press set 1 weight', { exact: true })).toHaveValue('72.5');
  await expect(page.getByRole('button', { name: 'Bench press set 1 done' })).toHaveAttribute('aria-pressed', 'true');
});

test('finish shows summary vs 30 Nov with new PR', async ({ page }) => {
  await page.getByRole('button', { name: "Start today's workout" }).click();
  await page.getByLabel('Bench press set 1 weight', { exact: true }).fill('72.5');
  const ticks = page.getByRole('button', { name: /set \d+ done$/ });
  const n = await ticks.count();
  expect(n).toBe(26);
  for (let i = 0; i < n; i++) await ticks.nth(i).click();
  await page.getByRole('button', { name: 'Finish workout' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Workout summary' })).toBeVisible();
  await expect(page.getByTestId('summary-sets')).toContainText('26');
  await expect(page.getByTestId('summary-compare')).toContainText('vs 30 Nov');
  await expect(page.getByTestId('summary-compare')).toContainText('+20 kg');
  await expect(page.getByTestId('summary-prs')).toContainText('Bench press');
});

test('template edit persists', async ({ page }) => {
  await page.getByRole('link', { name: 'Edit Lower' }).click();
  await page.getByRole('button', { name: 'Add exercise' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Hip thrust' }).click();
  await expect(page.getByTestId('template-exercises')).toContainText('Hip thrust');
  await page.reload();
  await expect(page.getByTestId('template-exercises')).toContainText('Hip thrust');
});
