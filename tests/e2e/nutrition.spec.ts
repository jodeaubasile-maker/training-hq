import { expect, test } from '@playwright/test';
import { fresh, go } from './helpers';

test('quick-add a meal updates ring, protein and water', async ({ page }) => {
  await fresh(page, '2026-12-07T13:00:00');
  await go(page, '#/nutrition');
  await expect(page.getByTestId('kcal-target')).toContainText('2,500');
  await page.getByRole('button', { name: 'Add to Lunch' }).click();
  await page.getByRole('button', { name: 'Quick add' }).click();
  await page.getByLabel('Name').fill('Chicken rice');
  await page.getByLabel('Calories (kcal)').fill('650');
  await page.getByLabel('Protein (g)').fill('55');
  await page.getByLabel('Carbs (g)').fill('70');
  await page.getByLabel('Fat (g)').fill('12');
  await page.getByRole('button', { name: 'Add food' }).click();
  await expect(page.getByTestId('kcal-remaining')).toContainText('1,850');
  await expect(page.getByTestId('macro-protein')).toContainText('55 / 170 g');
  await expect(page.getByTestId('slot-lunch')).toContainText('Chicken rice');
  await page.getByRole('button', { name: '+500 ml' }).click();
  await expect(page.getByTestId('water-total')).toContainText('500 ml');
});

test('saved food can be re-added from My foods', async ({ page }) => {
  await fresh(page, '2026-12-07T08:00:00');
  await go(page, '#/nutrition');
  await page.getByRole('button', { name: 'Add to Breakfast' }).click();
  await page.getByRole('button', { name: 'Quick add' }).click();
  await page.getByLabel('Name').fill('Skyr bowl');
  await page.getByLabel('Calories (kcal)').fill('420');
  await page.getByLabel('Protein (g)').fill('40');
  await page.getByLabel('Save to My foods').check();
  await page.getByRole('button', { name: 'Add food' }).click();
  await page.getByRole('button', { name: 'Add to Snack' }).click();
  await page.getByRole('button', { name: 'My foods' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /Skyr bowl/ }).click();
  await page.getByRole('button', { name: 'Add food' }).click();
  await expect(page.getByTestId('slot-snack')).toContainText('Skyr bowl');
  await expect(page.getByTestId('macro-protein')).toContainText('80 / 170 g');
});
