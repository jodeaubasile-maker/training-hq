import { writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { fresh, go } from './helpers';

async function logRun(page: import('@playwright/test').Page) {
  await go(page, '#/training/run/new');
  await page.getByLabel('Distance (km)').fill('6');
  await page.getByLabel('Duration').fill('36:00');
  await page.getByRole('button', { name: 'Save run' }).click();
  await expect(page.getByTestId('run-list')).toContainText('6.0 km');
}

test('export, delete everything, restore', async ({ page }, info) => {
  await fresh(page);
  await logRun(page);
  await go(page, '#/overview');
  await expect(page.getByText('Back up your data')).toBeVisible();
  await go(page, '#/settings');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export backup' }).click()]);
  expect(dl.suggestedFilename()).toMatch(/^training-hq-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const file = info.outputPath('backup.json');
  await dl.saveAs(file);
  await go(page, '#/overview');
  await expect(page.getByText('Back up your data')).toBeHidden();

  await go(page, '#/settings');
  await page.getByRole('button', { name: 'Delete everything' }).click();
  await page.getByLabel('Type DELETE to confirm').fill('DELETE');
  await page.getByRole('button', { name: 'Delete all data' }).click();
  await page.getByRole('heading', { level: 1, name: 'Overview' }).waitFor();
  await go(page, '#/training?tab=run');
  await expect(page.getByText('No runs yet. Log one')).toBeVisible();

  await go(page, '#/settings');
  await page.getByLabel('Choose backup file').setInputFiles(file);
  await expect(page.getByTestId('restore-preview')).toContainText('runs: 1');
  await page.getByRole('button', { name: 'Merge into current data' }).click();
  await expect(page.getByTestId('restore-done')).toBeVisible();
  await go(page, '#/training?tab=run');
  await expect(page.getByTestId('run-list')).toContainText('6.0 km');
});

test('restoring a non-backup file shows an error and changes nothing', async ({ page }, info) => {
  await fresh(page);
  await logRun(page);
  await go(page, '#/settings');
  const bad = info.outputPath('hello.json');
  writeFileSync(bad, 'hello');
  await page.getByLabel('Choose backup file').setInputFiles(bad);
  await expect(page.getByRole('alert')).toContainText('not a TRAINING HQ backup');
  await go(page, '#/training?tab=run');
  await expect(page.getByTestId('run-list')).toContainText('6.0 km');
});
