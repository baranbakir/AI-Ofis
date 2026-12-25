/** Uçtan uca etkileşim testi: gerçek fare/klavye + gerçek köprü. Önce `npm run dev`. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { chromium } from 'playwright';

const out = process.argv[2] ?? 'shots';
fs.mkdirSync(out, { recursive: true });
const PORT = 43199;
const jsonl = `${out}/olaylar.jsonl`;
fs.writeFileSync(jsonl, '');
const bridge = spawn(process.execPath, ['scripts/bridge.ts', String(PORT), jsonl], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((r) => bridge.stdout.once('data', r));
const post = async (e) => { const r = await fetch(`http://127.0.0.1:${PORT}/events`, { method: 'POST', body: JSON.stringify(e) }); assert.equal(r.status, 200, await r.text()); };

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const errors = [];
const newPage = async (query, locale = 'tr-TR') => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, locale });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:5178/${query}`);
  await page.waitForSelector('.tag.on');
  return page;
};
/** Bir dünya noktasının ekran konumu. */
const at = (page, x, y, z) => page.evaluate(([x, y, z]) => {
  const c = window.app.stage.rig.camera, v = c.position.clone().set(x, y, z).project(c);
  return [(v.x / 2 + 0.5) * innerWidth, (0.5 - v.y / 2) * innerHeight];
}, [x, y, z]);
const camera = (page) => page.evaluate(() => { const r = window.app.stage.rig, v = r.current(); return { az: v.azimuth, polar: v.polar, half: v.half, x: v.target.x, z: v.target.z, y: r.camera.position.y }; });

const suites = {
  async kamera() {
    const page = await newPage('');
    const a = await camera(page);
    await page.mouse.move(640, 420); await page.mouse.down(); await page.mouse.move(840, 120, { steps: 6 }); await page.mouse.up();
    await page.waitForTimeout(700);
    const b = await camera(page);
    assert.ok(Math.abs(b.az - a.az) > 0.3, 'döndürme');
    await page.mouse.down(); await page.mouse.move(840, -2000, { steps: 8 }); await page.mouse.up();
    await page.waitForTimeout(700);
    const low = await camera(page);
    assert.ok(low.polar <= 1.381 && low.y > 0, `zemin altına inmemeli (${low.polar})`);
    await page.mouse.move(640, 400); await page.mouse.wheel(0, -600); await page.waitForTimeout(600);
    assert.ok((await camera(page)).half < low.half * 0.95, 'yakınlaşma');
    await page.mouse.down({ button: 'right' }); await page.mouse.move(100, 400, { steps: 6 }); await page.mouse.up({ button: 'right' });
    await page.waitForTimeout(600);
    const pan = await camera(page);
    assert.ok(Math.hypot(pan.x - low.x, pan.z - low.z) > 0.5, 'kaydırma');
    assert.ok(Math.abs(pan.x) <= 16 && Math.abs(pan.z) <= 11, 'hedef platformda kalmalı');
    const before = await camera(page);
    await page.getByRole('button', { name: /İzometrik kamera/ }).click();
    await page.waitForTimeout(200);
    const after = await camera(page);
    assert.ok(Math.abs(after.half - before.half) < 0.3 && Math.abs(after.az - before.az) < 0.02, 'perspektif aynı kadrajda açılmalı');
    await page.getByRole('button', { name: 'Kütüphane (5)' }).click(); await page.waitForTimeout(1500);
    assert.ok((await camera(page)).x > 9, 'kamera kısayolu');
    await page.screenshot({ path: `${out}/e1-perspektif.png` });
    await page.getByRole('button', { name: 'Gece mesaisi temasına geç' }).click();
    await page.reload(); await page.waitForSelector('.tag.on');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'night', 'tema hatırlanmalı');
  },
  async canli() {
    await post({ type: 'session_start', title: 'Canlı test' });
    await post({ type: 'agent_spawn', id: 'a1', name: 'Zeynep', role: 'Geliştirici', department: 'dev' });
    const page = await newPage(`?port=${PORT}`);
    await page.getByText(`Canlı: 127.0.0.1:${PORT}`).waitFor();
    await page.waitForFunction(() => window.app.director.actors.get('a1')?.state === 'WORKING');
    await post([{ type: 'task_delegate', toId: 'a1', title: 'Giriş ekranı <img src=x onerror=alert(1)>' }, { type: 'thinking', targetId: 'a1', active: true, summary: 'Seçenekler tartılıyor' }]);
    fs.appendFileSync(jsonl, [{ type: 'tool_system', id: 's1', label: 'redis', action: 'add_server' }, { type: 'tool_bash', id: 'b1', command: 'npm run build', status: 'running' }, { type: 'decision_required', title: 'Yayına alınsın mı?', summary: 'Testler geçti.' }].map((e) => JSON.stringify(e) + '\n').join(''));
    await page.getByText('Yayına alınsın mı?').first().waitFor();
    await page.waitForFunction(() => window.app.director.servers.units.size === 1 && [...window.app.director.actors.values()].some((a) => a.kind === 'technician' && a.state === 'WORKING'), null, { timeout: 20000 });
    assert.equal(await page.locator('.hud img').count(), 0, 'olay metni HTML olarak işlenmemeli');
    // Karakter, sunucu ve boş masa tıklaması.
    const pos = await page.evaluate(() => { const a = window.app.director.actors.get('a1'); return [a.x, a.z]; });
    await page.mouse.click(...await at(page, pos[0], 1, pos[1]));
    await page.locator('.card strong', { hasText: 'Zeynep' }).waitFor({ timeout: 3000 });
    assert.match(await page.locator('.card').innerText(), /Düşünüyor[\s\S]*Giriş ekranı/);
    await page.screenshot({ path: `${out}/e2-kart.png` });
    const s = await page.evaluate(() => window.app.racks.locate('s1').toArray());
    await page.mouse.click(...await at(page, s[0], s[1], s[2]));
    await page.locator('.card strong', { hasText: 'redis' }).waitFor({ timeout: 3000 });
    await page.mouse.click(...await at(page, 4.9, 0.9, 0.3));
    await page.locator('.card strong', { hasText: 'Masa 1' }).waitFor({ timeout: 3000 });
    await page.keyboard.press('Escape');
    await page.locator('.card').waitFor({ state: 'hidden' });
    // Demo canlı oturumu bozmamalı: demo -> gerçek olay -> canlı hal geri gelir.
    assert.equal(await page.getByRole('button', { name: /Demoyu/ }).count(), 0, 'canlı görünümde demo düğmesi olmamalı');
    await page.evaluate(() => window.app.startDemo());
    await page.waitForFunction(() => window.app.demo.running);
    await post({ type: 'manager_state', state: 'planning' });
    await page.waitForFunction(() => !window.app.demo.running && window.app.director.actors.get('a1')?.state === 'THINKING' && window.app.director.managerState === 'planning' && !window.app.director.decision);
    // Kapasite aşımı ve ısı.
    await post(Array.from({ length: 24 }, (_, i) => ({ type: 'tool_system', id: `x${i}`, label: `node-${i}`, action: 'add_server' })));
    await page.getByText('20+5').waitFor();
    await page.keyboard.press('4'); await page.waitForTimeout(3500);
    await page.screenshot({ path: `${out}/e3-dolu-raf.png` });
  },
  async dil() {
    // Türkçe olmayan tarayıcı İngilizce açılır; örnek senaryo boyunca ekranda Türkçe kalmaz.
    const page = await newPage('?demo', 'de-DE');
    const texts = () => page.evaluate(() => [document.querySelector('#app').innerText, ...[...document.querySelectorAll('#app [aria-label], #app [title]')].flatMap((e) => [e.ariaLabel, e.title])].join('\n').replaceAll('Türkçe', ''));
    await page.evaluate(() => { window.app.speed = 8; });
    for (const time of [12, 35, 52, 70, 88]) {
      await page.waitForFunction((v) => window.app.demo.time > v, time, { timeout: 40000 });
      assert.doesNotMatch(await texts(), /[çğıöşüÇĞİÖŞÜ]/);
    }
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'en');
    await page.getByRole('button', { name: 'Overview (1)' }).waitFor();
    await page.getByRole('button', { name: 'Türkçe' }).click();
    await page.getByRole('button', { name: 'Genel Bakış (1)' }).waitFor();
    await page.reload();
    await page.getByRole('button', { name: 'Genel Bakış (1)' }).waitFor();
    await page.getByRole('button', { name: 'English' }).click();
    await page.getByRole('button', { name: 'Overview (1)' }).waitFor();
  },
  async akis() {
    const page = await newPage('?demo');
    await page.setViewportSize({ width: 1300, height: 800 });
    await page.evaluate(() => { window.app.speed = 8; });
    await page.waitForFunction(() => window.app.demo.time > 90, null, { timeout: 40000 });
    assert.equal(await page.locator('.rows li').count(), 20);
    await page.getByRole('button', { name: 'Olay akışını aç ya da kapat' }).click();
    assert.equal(await page.locator('.rows').isVisible(), false);
    await page.getByRole('button', { name: 'Demoyu durdur' }).click();
    await page.waitForFunction(() => window.app.director.actors.size === 1);
  },
};
const results = await Promise.allSettled(Object.entries(suites).map(async ([n, f]) => { await f(); return n; }));
await browser.close();
bridge.kill();
let bad = errors.length;
Object.keys(suites).forEach((n, i) => { const r = results[i]; if (r.status === 'rejected') { bad++; console.log(`✖ ${n}: ${r.reason.stack ?? r.reason}`); } else console.log(`✔ ${n}`); });
if (errors.length) console.log([...new Set(errors)]);
process.exitCode = bad ? 1 : 0;
