import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { fresh, go } from './helpers';

const payload = readFileSync('tests/fixtures/health-payload.json', 'utf8');

test('sync from clipboard previews then imports', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await fresh(page);
  await page.evaluate((t) => navigator.clipboard.writeText(t), payload);
  await go(page, '#/health/sync');
  await page.getByRole('button', { name: 'Sync from Apple Health' }).click();
  await expect(page.getByTestId('import-preview')).toContainText('3 body measurements');
  await expect(page.getByTestId('import-preview')).toContainText('1 workout');
  await page.getByRole('button', { name: 'Import' }).click();
  await expect(page.getByTestId('import-done')).toBeVisible();
  await go(page, '#/health');
  await expect(page.getByTestId('card-steps')).toContainText('2,104');
  await expect(page.getByTestId('card-steps')).toContainText('Apple Health');
  await go(page, '#/training?tab=run');
  await expect(page.getByText('Add details')).toBeVisible();
});

test('paste fallback rejects junk without changing data', async ({ page }) => {
  await fresh(page);
  await go(page, '#/health/sync');
  await page.getByText('Paste manually').click();
  await page.getByLabel('Or paste the payload here').fill('not json');
  await page.getByRole('button', { name: 'Check pasted text' }).click();
  await expect(page.getByRole('alert')).toContainText("isn't a TRAINING HQ Sync payload");
});
