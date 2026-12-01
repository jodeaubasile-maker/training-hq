import type { Page } from '@playwright/test';

/** Fresh app (new context storage per test) with a fixed local clock. */
export async function fresh(page: Page, isoLocal = '2026-12-07T09:00:00') {
  await page.clock.setFixedTime(new Date(isoLocal));
  await page.goto('./');
  await page.getByRole('heading', { level: 1 }).first().waitFor();
}

export async function go(page: Page, hash: string) {
  await page.evaluate((h) => (location.hash = h), hash);
}
