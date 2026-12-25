/** Gerçek kare hızı, uyarlamalı kalite kapalı: node scripts/perf.mjs [url]. Tek başına çalıştırın. */
import { chromium } from 'playwright';
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 860 } });
await page.goto(process.argv[2] ?? 'http://127.0.0.1:5178/');
await page.waitForSelector('.tag.on');
await page.evaluate(() => { window.app.stage.adapt = () => {}; window.app.startDemo(); window.app.speed = 4; });
await page.waitForFunction(() => window.app.demo.time > 45, null, { timeout: 40000 });
await page.evaluate(() => { window.app.speed = 0.01; });
const CASES = JSON.parse(process.env.CASES ?? '[["gündüz","app.setTheme(\'day\', true)"],["gece","app.setTheme(\'night\', true)"]]');
for (let round = 1; round <= 2; round++) {
  for (const [name, setup] of CASES) {
    const fps = await page.evaluate(async (setup) => {
      new Function('app', 'stage', setup)(window.app, window.app.stage);
      await new Promise((f) => setTimeout(f, 700));
      let n = 0;
      const t0 = performance.now();
      await new Promise((d) => { const k = () => (performance.now() - t0 < 2500 ? (n++, requestAnimationFrame(k)) : d()); k(); });
      return n / 2.5;
    }, setup);
    console.log(`${round}. ${name.padEnd(24)} ${fps.toFixed(1)} fps`);
  }
}
await browser.close();
