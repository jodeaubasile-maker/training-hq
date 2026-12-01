import { expect, test, type Browser } from '@playwright/test';
import { fresh, go } from './helpers';

// Synthetic screenshots in the style of the user's scale app and Apple Health (values are made up).
const SCALE = `<body style="margin:0;width:462px;height:1000px;background:linear-gradient(#1f8fe0,#0f6fd0);font-family:-apple-system,Helvetica,Arial,sans-serif;color:#fff;position:relative">
<div style="position:absolute;top:22px;left:40px;font-size:20px">18:22</div>
<div style="position:absolute;top:140px;left:20px;font-size:34px;font-weight:700">Poids</div>
<div style="position:absolute;top:200px;left:30px;font-size:17px;opacity:.55">01/12/2026</div>
<div style="position:absolute;top:200px;left:186px;font-size:17px">02/12/2026</div>
<div style="position:absolute;top:248px;left:208px;font-size:17px">07:58</div>
<div style="position:absolute;top:320px;left:42px;font-size:16px;text-align:center">-0,6<br>kg</div>
<div style="position:absolute;top:320px;right:42px;font-size:16px;text-align:center">IMC<br>26</div>
<div style="position:absolute;top:410px;left:114px;width:234px;height:234px;border-radius:50%;background:#fff;color:#111;text-align:center">
  <div style="margin-top:80px;font-size:40px;font-weight:600">83,9</div><div style="font-size:16px;font-weight:600">kg</div></div>
<div style="position:absolute;top:812px;left:0;width:154px;text-align:center;font-size:22px">19,7<br>%</div>
<div style="position:absolute;top:812px;left:154px;width:154px;text-align:center;font-size:22px">58,2<br>%</div>
<div style="position:absolute;top:812px;left:308px;width:154px;text-align:center;font-size:22px">42<br>%</div>
<div style="position:absolute;top:908px;left:0;width:154px;text-align:center;font-size:18px">Graisse c...</div>
<div style="position:absolute;top:908px;left:154px;width:154px;text-align:center;font-size:18px">Eau</div>
<div style="position:absolute;top:908px;left:308px;width:154px;text-align:center;font-size:18px">Muscles</div></body>`;

const HEALTH = `<body style="margin:0;width:462px;height:700px;background:#fff;font-family:-apple-system,Helvetica,Arial,sans-serif;color:#111;padding:24px;box-sizing:border-box">
<div style="font-size:18px">18:21</div>
<div style="font-size:20px;font-weight:600;margin:30px 0 20px">Distance (marche et course)</div>
<div style="font-size:15px;color:#666;margin:24px 0 4px">TOTAL</div>
<div style="font-size:36px;font-weight:600">6,8 <span style="font-size:20px;color:#666">km</span></div>
<div style="font-size:18px;color:#666;margin-top:6px">2 déc. 2026</div>
<div style="font-size:18px;margin-top:60px">Tendance Non disponible</div></body>`;

async function shot(browser: Browser, html: string): Promise<Buffer> {
  const p = await browser.newPage({ deviceScaleFactor: 2 });
  await p.setContent(html);
  const b = await p.screenshot({ fullPage: true });
  await p.close();
  return b;
}

test('import a scale and a Health screenshot, review, save', async ({ page, browser }) => {
  test.setTimeout(90_000);
  const [scale, health] = [await shot(browser, SCALE), await shot(browser, HEALTH)];
  await fresh(page, '2026-12-02T09:00:00');
  await go(page, '#/health');
  await page.getByRole('link', { name: 'Import screenshots' }).click();
  await page.getByLabel('Choose screenshots').setInputFiles([
    { name: 'scale.png', mimeType: 'image/png', buffer: scale },
    { name: 'health.png', mimeType: 'image/png', buffer: health },
  ]);
  const scaleCard = page.getByTestId('shot-scale');
  await expect(scaleCard).toBeVisible({ timeout: 60_000 });
  await expect(scaleCard.getByLabel('Weight (kg)')).toHaveValue('83.9');
  await expect(scaleCard.getByLabel('Body fat (%)')).toHaveValue('19.7');
  await expect(scaleCard.getByLabel('Water (%)')).toHaveValue('58.2');
  await expect(scaleCard.getByLabel('Muscle (%)')).toHaveValue('42');
  await expect(scaleCard.getByLabel('Date')).toHaveValue('2026-12-02');
  await expect(scaleCard.getByLabel('Time')).toHaveValue('07:58');
  const healthCard = page.getByTestId('shot-health');
  await expect(healthCard).toContainText('Distance (marche et course)');
  await expect(healthCard.getByLabel('Value (km)')).toHaveValue('6.8');
  await expect(healthCard.getByLabel('Date')).toHaveValue('2026-12-02');

  await scaleCard.getByLabel('Water (%)').fill('58,1');
  await page.getByRole('button', { name: 'Save 2 readings' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Health' })).toBeVisible();
  await expect(page.getByTestId('card-weight')).toContainText('83.9');
  await expect(page.getByTestId('card-musclePct')).toContainText('42');
  await expect(page.getByTestId('card-water')).toContainText('58.1');
});

test('a random image is reported, not guessed', async ({ page, browser }) => {
  test.setTimeout(90_000);
  const junk = await shot(browser, '<body style="margin:0;width:400px;height:400px;background:#2a9d8f"><div style="font-size:30px;padding:40px">Hello there</div></body>');
  await fresh(page, '2026-12-02T09:00:00');
  await go(page, '#/health/screenshots');
  await page.getByLabel('Choose screenshots').setInputFiles([{ name: 'photo.png', mimeType: 'image/png', buffer: junk }]);
  await expect(page.getByTestId('shot-error')).toContainText('photo.png', { timeout: 60_000 });
  await expect(page.getByRole('button', { name: /Save/ })).toBeDisabled();
});
