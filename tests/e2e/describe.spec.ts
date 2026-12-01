import { expect, test } from '@playwright/test';
import { fresh, go } from './helpers';

// TEST DATA ONLY — CIQUAL-shaped rows with invented values, served instead of the real table.
const FIXTURE = [
  { c: '5000', fr: 'Bière blonde', en: 'Beer, lager', kcal: 40, p: 0.4, cg: 3, f: 0 },
  { c: '5001', fr: 'Bière sans alcool', en: 'Beer, alcohol-free', kcal: 20, p: 0.3, cg: 4, f: 0 },
  { c: '6000', fr: 'Huître creuse, crue', en: 'Oyster, Pacific, raw', kcal: 70, p: 9, cg: 3, f: 2 },
  { c: '7000', fr: 'Pain baguette', en: 'Bread, French baguette', kcal: 270, p: 9, cg: 55, f: 1.5 },
  { c: '7001', fr: 'Pain complet', en: 'Bread, wholemeal', kcal: 240, p: 9, cg: 45, f: 2.5 },
];

test.beforeEach(async ({ page }) => {
  await page.route('**/ciqual.json', (r) => r.fulfill({ json: { source: 'TEST', version: 'test', foods: FIXTURE } }));
  await fresh(page, '2026-12-07T20:00:00');
  await go(page, '#/nutrition');
});

test('describe a meal, answer the size question, add it', async ({ page }) => {
  await page.getByRole('button', { name: 'Add to Dinner' }).click();
  await page.getByLabel('What did you have?').fill('a beer and 3 oysters');
  await page.getByRole('button', { name: 'Find' }).click();
  const beer = page.getByTestId('describe-item-0');
  await expect(beer).toContainText('Bière blonde');
  await beer.getByRole('button', { name: '33 cl' }).click();
  await expect(beer).toContainText('132 kcal');
  const oysters = page.getByTestId('describe-item-1');
  await expect(oysters).toContainText('Huître creuse');
  await expect(oysters).toContainText('≈ 15 g each');
  await expect(oysters).toContainText('32 kcal');
  await expect(page.getByTestId('describe-total')).toContainText('164 kcal');
  await page.getByRole('button', { name: 'Add 2 items' }).click();
  await expect(page.getByTestId('slot-dinner')).toContainText('Bière blonde');
  await expect(page.getByTestId('slot-dinner')).toContainText('Huître creuse');
  await expect(page.getByTestId('slot-dinner')).toContainText('164 kcal');
});

test('ambiguous food asks which one; unknown food offers manual entry', async ({ page }) => {
  await page.getByRole('button', { name: 'Add to Lunch' }).click();
  await page.getByLabel('What did you have?').fill('100 g bread, mum’s lasagne');
  await page.getByRole('button', { name: 'Find' }).click();
  const bread = page.getByTestId('describe-item-0');
  await expect(bread).toContainText('Which one?');
  await bread.getByRole('button', { name: /Pain complet/ }).click();
  await expect(bread).toContainText('240 kcal');
  const unknown = page.getByTestId('describe-item-1');
  await expect(unknown).toContainText('Not found');
  await unknown.getByLabel('Calories (kcal)').fill('450');
  await expect(page.getByTestId('describe-total')).toContainText('690 kcal');
  await page.getByRole('button', { name: 'Add 2 items' }).click();
  await expect(page.getByTestId('slot-lunch')).toContainText('690 kcal');
});

test('remembers my choice next time', async ({ page }) => {
  await page.getByRole('button', { name: 'Add to Dinner' }).click();
  await page.getByLabel('What did you have?').fill('a beer');
  await page.getByRole('button', { name: 'Find' }).click();
  await page.getByTestId('describe-item-0').getByRole('button', { name: '50 cl' }).click();
  await page.getByRole('button', { name: 'Add 1 item' }).click();
  await page.getByRole('button', { name: 'Add to Dinner' }).click();
  await page.getByLabel('What did you have?').fill('a beer');
  await page.getByRole('button', { name: 'Find' }).click();
  await expect(page.getByTestId('describe-item-0')).toContainText('200 kcal');
});
