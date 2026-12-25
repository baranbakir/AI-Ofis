/** README görselleri: örnek senaryoyu canlı köprüden oynatır, docs/ altına yazar. Önce `npm run dev`. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { chromium } from 'playwright';
import { demoTimeline } from '../src/webview/simulation/demo.ts';

const SPEED = 6;
fs.mkdirSync('docs', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });

async function shoot(locale, theme, port, until, name) {
  const bridge = spawn(process.execPath, ['scripts/bridge.ts', String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    await new Promise((r) => bridge.stdout.once('data', r));
    const context = await browser.newContext({ viewport: { width: 1440, height: 860 }, locale });
    await context.addInitScript((t) => localStorage.setItem('ai-ofis-theme', t), theme);
    const page = await context.newPage();
    await page.goto(`http://127.0.0.1:5178/?port=${port}`);
    await page.waitForSelector('.tag.on');
    await page.evaluate((s) => { window.app.stage.adapt = () => {}; window.app.speed = s; }, SPEED);
    const start = Date.now();
    for (const [time, event] of demoTimeline(0)) {
      if (time > until) break;
      await new Promise((r) => setTimeout(r, Math.max(0, start + (time * 1000) / SPEED - Date.now())));
      await fetch(`http://127.0.0.1:${port}/events`, { method: 'POST', body: JSON.stringify(event) });
    }
    await page.evaluate(() => { window.app.speed = 1; });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `docs/${name}.jpg`, type: 'jpeg', quality: 88 });
  } finally { bridge.kill(); }
}

await Promise.all([
  shoot('en-US', 'day', 43201, 45, 'office-day'), shoot('en-US', 'night', 43202, 50, 'office-night'),
  shoot('tr-TR', 'day', 43203, 45, 'ofis-gunduz'), shoot('tr-TR', 'night', 43204, 50, 'ofis-gece'),
]);
await browser.close();
