import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import WebSocket from 'ws';
// @ts-expect-error Eklenti betikleri tipsizdir.
import { roomOf } from '../plugin/scripts/office.mjs';
import type { HostMessage } from '../src/shared/events.ts';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-ofis-eklenti-'));
const data = path.join(root, 'veri');
let port = 0;
before(async () => {
  const s = net.createServer().listen(0, '127.0.0.1');
  await new Promise((r) => s.once('listening', r));
  port = (s.address() as net.AddressInfo).port;
  await new Promise((r) => s.close(r));
});
const server = () => JSON.parse(fs.readFileSync(path.join(data, 'sunucu.json'), 'utf8')) as { pid: number; port: number; version: string };
const base = () => `http://127.0.0.1:${server().port}`;
after(async () => {
  await fetch(`${base()}/kapat`, { method: 'POST' });
  await new Promise((r) => setTimeout(r, 300));
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 });
});

function hook(project: string, name: string, extra: object = {}): Promise<{ code: number | null; out: string }> {
  return new Promise((resolve) => {
    const env: NodeJS.ProcessEnv = { ...process.env, AI_OFIS_PORT: String(port) };
    delete env.CLAUDE_PROJECT_DIR;
    const p = spawn(process.execPath, ['plugin/scripts/hook.mjs', data], { env });
    let out = '';
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { out += d; });
    p.on('close', (code) => resolve({ code, out }));
    p.stdin.end(name === 'BOZUK' ? '{bozuk' : JSON.stringify({ session_id: `o-${path.basename(project)}`, cwd: project, hook_event_name: name, ...extra }));
  });
}
async function office(project: string): Promise<string[]> {
  const ws = new WebSocket(`${base().replace('http', 'ws')}/?proje=${roomOf(project)}`);
  await new Promise((r) => ws.once('open', r));
  ws.send(JSON.stringify({ kind: 'snapshot_request' }));
  const m = await new Promise<HostMessage>((r) => ws.once('message', (d) => r(JSON.parse(d.toString()) as HostMessage)));
  ws.close();
  return m.kind === 'snapshot' ? m.events.map((e) => (e.type === 'session_start' ? `oturum:${e.title}` : e.type)) : [];
}
const A = path.join(root, 'proje-a'), B = path.join(root, 'proje-b');

test('araç hook’u sunucuyu başlatmaz; aynı anda başlayan oturumlar tek sunucuyu paylaşır', async () => {
  assert.deepEqual(await hook(A, 'PreToolUse', { tool_name: 'Read', tool_input: {}, tool_use_id: '1' }), { code: 0, out: '' });
  assert.equal(fs.existsSync(path.join(data, 'sunucu.json')), false);
  assert.deepEqual(await hook(A, 'BOZUK'), { code: 0, out: '' });
  const done = await Promise.all([hook(A, 'SessionStart', { source: 'startup' }), hook(B, 'SessionStart', { source: 'startup' })]);
  assert.deepEqual(done, [{ code: 0, out: '' }, { code: 0, out: '' }]);
  assert.equal(server().port, port);
});

test('her proje klasörünün kendi ofisi var', async () => {
  await hook(A, 'UserPromptSubmit', { prompt: 'merhaba' });
  assert.deepEqual(await office(A), ['oturum:proje-a', 'manager_state', 'thinking']);
  assert.deepEqual(await office(B), ['oturum:proje-b']);
});

test('arayüz sunulur; çıplak adres son projeye gider; başka dosya verilmez', async () => {
  const bare = await fetch(base(), { redirect: 'manual' });
  assert.equal(bare.headers.get('location'), `/?proje=${roomOf(A)}`);
  const page = await fetch(base());
  assert.match(page.headers.get('content-security-policy') ?? '', /default-src 'none'/);
  assert.match(await page.text(), /webview\.js/);
  assert.equal((await fetch(`${base()}/webview.js`)).status, 200);
  assert.equal((await fetch(`${base()}/..%2fscripts/server.mjs`)).status, 404);
  assert.equal((await fetch(`${base()}/kapat`, { method: 'POST', headers: { origin: 'http://localhost:3000' } })).status, 404);
});

test('sunucu kapandıysa sıradaki istek onu geri getirir ve oturumu yeniden tanıtır', async () => {
  const old = server().pid;
  await fetch(`${base()}/kapat`, { method: 'POST' });
  await new Promise((r) => setTimeout(r, 300));
  await hook(A, 'UserPromptSubmit', { prompt: 'devam' });
  assert.notEqual(server().pid, old);
  assert.deepEqual(await office(A), ['oturum:proje-a', 'manager_state', 'thinking']);
});
