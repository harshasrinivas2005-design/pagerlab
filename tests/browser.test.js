import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { temporaryDatabase } from '../scripts/temp-db.js';
import { start } from '../server/start.js';

test('production build with Chromium, Express and MongoDB', async (t) => {
  const db = await temporaryDatabase();
  let app, browser;
  t.after(async () => {
    await browser?.close();
    await app?.close();
    await db.stop();
  });
  app = await start({ uri: db.getUri('pagerlab_ui'), port: 0 });
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const page = await browser.newPage({ viewport: { width: 1360, height: 940 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.setDefaultTimeout(8000);
  const button = (name) => page.getByRole('button', { name }).first();
  const text = (label) => page.getByText(label, { exact: true }).first();
  const choose = async (name, citation, reason) => {
    await page.getByRole('radio', { name }).check();
    await button('Review fix').click();
    if (citation !== undefined) await page.getByRole('combobox').selectOption(String(citation));
    if (reason) await page.getByPlaceholder('What led you to this decision?').fill(reason);
    await button('Apply fix').click();
    await page.locator('dialog').waitFor({ state: 'hidden' });
  };
  await page.goto(app.url);
  await t.test('desktop investigation survives refresh, including a failed response', async () => {
    await button('How to play').click();
    await page.keyboard.press('Escape');
    await button('Compare release').click();
    await text('18.4%').waitFor();
    await choose('Roll back');
    await text('Still unresolved').waitFor();
    await page.reload();
    await text('Still unresolved').waitFor();
    assert.equal(await page.getByRole('radio', { name: /Roll back/ }).isDisabled(), true);
    await button('Inspect database').click();
    await text('02:15').waitFor();
    await choose('Pause the reporting', 1, 'A shared bottleneck');
    await text('Service restored').waitFor();
    assert.equal(await page.locator('.debrief .met').count(), 2);
  });
  await t.test('Markdown export captures the final decision and the evidence', async () => {
    const download = page.waitForEvent('download');
    await button('Export debrief').click();
    const result = await download;
    const md = await readFile(await result.path(), 'utf8');
    assert.match(md, /A shared bottleneck/);
    assert.match(md, /Cited check — Inspect database connections/);
    assert.match(md, /03:00/);
    assert.match(md, /## Prevention/);
  });
  await t.test('paired case reveals a different cause, then opens the comparison', async () => {
    assert.equal(await button('Compare both cases').count(), 0);
    await button('Try the paired case').click();
    await text('Case B').waitFor();
    await button('Compare release').click();
    await text('37.0%').waitFor();
    await choose('Roll back', 0);
    await button('Compare both cases').click();
    await text('Same alert, different causes').waitFor();
    assert.equal(await page.locator('.pair section').count(), 2);
    await button('Close').click();
    await button('Run history').click();
    await page.locator('.history-line').first().waitFor();
    assert.equal(await page.locator('.history-line').count(), 2);
    await page.locator('.history-line').last().click();
    await text('Case A').waitFor();
  });
  await t.test('phone layout, required author fields and a saved custom scenario', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await button('New drill').click();
    await button('Save and simulate').click();
    assert.ok((await page.locator('input:invalid').count()) > 0);
    await button('Load example').click();
    await page.getByLabel('Drill title').fill('Mobile profile outage');
    await button('Save and simulate').click();
    await text('Mobile profile outage').waitFor();
    await button('Inspect cache').click();
    await text('1 of 2 checks').waitFor();
    await choose('Resume cache', 1);
    await text('Service restored').waitFor();
    for (const width of [320, 390, 768, 820, 1024, 1360]) {
      await page.setViewportSize({ width, height: 840 });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        true,
        'overflow at ' + width,
      );
    }
    await button('Drill library').click();
    await text('Mobile profile outage').waitFor();
    assert.deepEqual(errors, []);
  });
});
