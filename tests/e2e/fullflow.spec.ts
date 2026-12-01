import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { fresh, go } from './helpers';

test('a full Monday: check-in, gym, run, intervals, ride, food, sync, backup round-trip', async ({ page, context }, info) => {
  test.setTimeout(90_000);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await fresh(page, '2026-12-07T08:00:00');

  // Check-in
  await go(page, '#/health');
  await page.getByTestId('checkin').getByRole('button', { name: 'Fatigue 2' }).click();
  await page.getByTestId('checkin').getByRole('button', { name: 'Save check-in' }).click();
  await expect(page.getByTestId('checkin')).toContainText('Train as planned');

  // Gym: Upper A
  await go(page, '#/training');
  await page.getByRole('button', { name: "Start today's workout" }).click();
  await expect(page.getByTestId('exercise-bench-press')).toBeVisible();
  const ticks = page.getByRole('button', { name: /set \d+ done$/ });
  for (let i = 0, n = await ticks.count(); i < n; i++) await ticks.nth(i).click();
  await page.getByRole('button', { name: 'Finish workout' }).click();
  await expect(page.getByTestId('summary-sets')).toContainText('26');

  // Run + ride
  await go(page, '#/training/run/new');
  await page.getByLabel('Distance (km)').fill('5');
  await page.getByLabel('Duration').fill('29:30');
  await page.getByRole('button', { name: 'Save run' }).click();
  await expect(page.getByTestId('run-list')).toContainText('5.0 km');
  await go(page, '#/training/intervals');
  await page.getByRole('button', { name: '6 × 400 m' }).click();
  await page.getByRole('button', { name: 'Start session' }).click();
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Rep done' }).click();
  await page.getByLabel('Duration').fill('35:00');
  await page.getByRole('button', { name: 'Save run' }).click();
  await expect(page.getByTestId('run-list')).toContainText('6/6 reps');
  await go(page, '#/training/ride/new');
  await page.getByLabel('Duration').fill('30');
  await page.getByRole('button', { name: 'Save ride' }).click();
  await expect(page.getByTestId('ride-list')).toContainText('30:00');

  // Food + water
  await go(page, '#/nutrition');
  await page.getByRole('button', { name: 'Add to Breakfast' }).click();
  await page.getByRole('button', { name: 'Quick add' }).click();
  await page.getByLabel('Name').fill('Oats & skyr');
  await page.getByLabel('Calories (kcal)').fill('520');
  await page.getByLabel('Protein (g)').fill('42');
  await page.getByRole('button', { name: 'Add food' }).click();
  await page.getByRole('button', { name: '+250 ml' }).click();
  await expect(page.getByTestId('water-total')).toContainText('250 ml');

  // Apple Health sync
  await page.evaluate((t) => navigator.clipboard.writeText(t), readFileSync('tests/fixtures/health-payload.json', 'utf8'));
  await go(page, '#/health/sync');
  await page.getByRole('button', { name: 'Sync from Apple Health' }).click();
  await page.getByRole('button', { name: 'Import' }).click();
  await expect(page.getByTestId('import-done')).toBeVisible();

  // Overview & Progress reflect it
  await go(page, '#/overview');
  await expect(page.getByTestId('ov-today')).toContainText('Done');
  await expect(page.getByTestId('ov-steps')).toContainText('2,104');
  await go(page, '#/progress');
  await page.getByRole('button', { name: 'vs Start' }).click();
  await expect(page.getByTestId('cmp-Weight')).toContainText('85.0');

  // Backup → wipe → restore
  await go(page, '#/settings');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export backup' }).click()]);
  const file = info.outputPath('full.json');
  await dl.saveAs(file);
  await page.getByRole('button', { name: 'Delete everything' }).click();
  await page.getByLabel('Type DELETE to confirm').fill('DELETE');
  await page.getByRole('button', { name: 'Delete all data' }).click();
  await page.getByRole('heading', { level: 1, name: 'Overview' }).waitFor();
  await go(page, '#/settings');
  await page.getByLabel('Choose backup file').setInputFiles(file);
  await page.getByRole('button', { name: 'Merge into current data' }).click();
  await expect(page.getByTestId('restore-done')).toBeVisible();
  await go(page, '#/training');
  await expect(page.getByText(/Mon 7 Dec · 26 sets/)).toBeVisible();
  await go(page, '#/training?tab=run');
  await expect(page.getByTestId('run-list')).toContainText('6/6 reps');
});
