/** Görsel duman testi: node scripts/shots.mjs <çıktı-klasörü> [url]. Kurulu Chrome'u kullanır. */
import fs from 'node:fs';
import { chromium } from 'playwright';

const out = process.argv[2] ?? 'shots';
const url = process.argv[3] ?? 'http://127.0.0.1:5178/';
fs.mkdirSync(out, { recursive: true });
const errors = [];
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });

async function open(viewport) {
  const context = await browser.newContext({ viewport, locale: 'tr-TR' });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.text()); });
  await page.goto(url);
  await page.waitForSelector('.tag.on');
  await page.evaluate(() => { window.app.stage.adapt = () => {}; });
  return page;
}
const button = (page, name) => page.getByRole('button', { name });
/** Demo saatini t saniyesine kadar 4x ile bekler. */
const until = (page, t) => page.waitForFunction((v) => window.app.demo.time >= v, t, { timeout: 60000 });

const runs = {
  async day() {
    const page = await open({ width: 1440, height: 860 });
    const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
    await page.waitForTimeout(600);
    await shot('01-bos');
    await page.evaluate(() => window.app.startDemo());
    await page.evaluate(() => { window.app.speed = 8; });
    await until(page, 15); await shot('02-gorev');
    await until(page, 45);
    await button(page, 'Hız 1x').click();
    await shot('03-is');
    for (const [key, n] of [['2', 'mudur'], ['3', 'departman'], ['4', 'teknik']]) {
      await page.keyboard.press(key); await page.waitForTimeout(1300); await shot(`04-${n}`);
    }
    await page.keyboard.press('1');
    await page.evaluate(() => { window.app.speed = 8; });
    await until(page, 57); await button(page, 'Hız 1x').click(); await page.waitForTimeout(900); await shot('05-karar');
    await page.evaluate(() => { window.app.speed = 8; });
    await until(page, 80); await button(page, 'Hız 1x').click();
    await page.keyboard.press('6'); await page.waitForTimeout(1300); await shot('06-kahve');
    await page.keyboard.press('5'); await page.waitForTimeout(3500); await shot('07-kutuphane');
  },
  async night() {
    const page = await open({ width: 1440, height: 860 });
    const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
    await button(page, 'Gece mesaisi').click();
    await page.evaluate(() => window.app.startDemo());
    await page.evaluate(() => { window.app.speed = 8; });
    await until(page, 45); await button(page, 'Hız 1x').click(); await page.waitForTimeout(300); await shot('11-gece');
    for (const [key, n] of [['3', 'departman'], ['4', 'teknik'], ['5', 'kutuphane'], ['6', 'kahve']]) {
      await page.keyboard.press(key); await page.waitForTimeout(1300); await shot(`12-gece-${n}`);
    }
    await page.keyboard.press('2'); await page.evaluate(() => { window.app.speed = 8; }); await until(page, 57); await page.waitForTimeout(800); await shot('13-gece-karar');
    const stats = await page.evaluate(async () => {
      const { stage } = window.app, r = stage.renderer;
      window.app.stage.rig.fly('overview');
      await new Promise((f) => setTimeout(f, 1500));
      let n = 0; const t0 = performance.now();
      await new Promise((f) => { const tick = () => { n++; performance.now() - t0 < 3000 ? requestAnimationFrame(tick) : f(); }; tick(); });
      r.info.autoReset = false; r.info.reset();
      await new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f)));
      return { fps: Math.round(n / 3), ratio: r.getPixelRatio(), calls: r.info.render.calls, triangles: r.info.render.triangles, geometries: r.info.memory.geometries,
        gpu: (() => { const g = r.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e && g.getParameter(e.UNMASKED_RENDERER_WEBGL); })() };
    });
    console.log(JSON.stringify(stats));
  },
  async narrow() {
    for (const [n, viewport] of [['21-dar', { width: 520, height: 820 }], ['22-orta', { width: 900, height: 620 }]]) {
      const page = await open(viewport);
      await page.evaluate(() => window.app.startDemo());
      await page.evaluate(() => { window.app.speed = 8; });
      await until(page, 53);
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${out}/${n}.png` });
    }
  },
};
const results = await Promise.allSettled(Object.values(runs).map((f) => f()));
await browser.close();
for (const r of results) if (r.status === 'rejected') errors.push(String(r.reason));
console.log(JSON.stringify({ errors: [...new Set(errors)] }, null, 1));
process.exitCode = errors.length ? 1 : 0;
