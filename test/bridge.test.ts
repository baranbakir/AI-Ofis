import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import WebSocket from 'ws';
import { EventBridge } from '../src/server/bridge.ts';
import { EventHub } from '../src/server/hub.ts';
import { JsonlWatcher } from '../src/server/jsonlWatcher.ts';
import { normalizeDepartment, parseEvent, type HostMessage } from '../src/shared/events.ts';
import { SessionSnapshot } from '../src/shared/snapshot.ts';

const hub = new EventHub();
const bridge = new EventBridge(hub);
let port = 0;
before(async () => { port = await bridge.start(0); });
after(() => bridge.stop());

/** fetch Host ve Origin başlıklarını değiştirmeye izin vermediği için ham istek. */
function request(method: string, url: string, body = '', headers: Record<string, string> = {}): Promise<{ status: number; body: string; headers: http.IncomingHttpHeaders }> {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: url, headers: { 'content-length': Buffer.byteLength(body), ...headers } }, (res) => {
      let text = '';
      res.setEncoding('utf8').on('data', (c: string) => { text += c; }).on('end', () => resolve({ status: res.statusCode!, body: text, headers: res.headers }));
    });
    req.on('error', reject);
    req.end(body);
  });
}
const pulse = { type: 'manager_state', state: 'planning' };

test('HTTP: tek olay, dizi ve JSONL gövdesi kabul edilir', async () => {
  assert.deepEqual(JSON.parse((await request('POST', '/events', JSON.stringify(pulse))).body), { ok: true, accepted: 1 });
  assert.equal(JSON.parse((await request('POST', '/events', JSON.stringify([pulse, pulse]))).body).accepted, 2);
  assert.equal(JSON.parse((await request('POST', '/events', `${JSON.stringify(pulse)}\n${JSON.stringify(pulse)}\n`)).body).accepted, 2);
});

test('HTTP: hatalı olay açıklamalı 400 döner, geçerliler yine işlenir', async () => {
  const r = await request('POST', '/events', JSON.stringify([pulse, { type: 'agent_state', id: 'a', state: 'ucuyor' }]));
  assert.equal(r.status, 400);
  const body = JSON.parse(r.body);
  assert.equal(body.accepted, 1);
  assert.match(body.errors[0], /state/);
  assert.equal((await request('POST', '/events', '{bozuk')).status, 400);
  assert.equal((await request('POST', '/events', 'x'.repeat(300 * 1024))).status, 413);
  assert.equal((await request('GET', '/events')).status, 405);
  assert.equal((await request('GET', '/health')).status, 200);
});

test('yabancı web siteleri ve DNS rebinding reddedilir, yerel sayfalar kabul edilir', async () => {
  const body = JSON.stringify(pulse);
  assert.equal((await request('POST', '/events', body, { origin: 'https://kotu.example' })).status, 403);
  assert.equal((await request('POST', '/events', body, { origin: 'null' })).status, 403);
  assert.equal((await request('POST', '/events', body, { host: 'kotu.example' })).status, 403);
  const ok = await request('POST', '/events', body, { origin: 'http://localhost:5178' });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers['access-control-allow-origin'], 'http://localhost:5178');
  await assert.rejects(new Promise((resolve, reject) => {
    new WebSocket(`ws://127.0.0.1:${port}`, { origin: 'https://kotu.example' }).on('open', resolve).on('error', reject);
  }), /403/);
});

test('WebSocket: özet istenir, olay gönderilir ve tüm istemcilere yayılır', async () => {
  hub.submit({ type: 'session_start', title: 'ws' });
  const a = new WebSocket(`ws://127.0.0.1:${port}`), b = new WebSocket(`ws://127.0.0.1:${port}`);
  const inbox: HostMessage[] = [];
  b.on('message', (d) => inbox.push(JSON.parse(d.toString())));
  await Promise.all([a, b].map((s) => new Promise((r) => s.on('open', r))));
  b.send(JSON.stringify({ kind: 'snapshot_request' }));
  a.send(JSON.stringify({ type: 'agent_spawn', id: 'x', name: 'X', role: 'Tester' }));
  for (let i = 0; i < 100 && inbox.length < 2; i++) await new Promise((r) => setTimeout(r, 10));
  a.close(); b.close();
  assert.ok(inbox.some((m) => m.kind === 'snapshot' && m.events[0].type === 'session_start'));
  assert.ok(inbox.some((m) => m.kind === 'event' && m.event.type === 'agent_spawn' && m.event.department === 'qa'));
});

test('port doluysa başlatma EADDRINUSE ile reddedilir', async () => {
  await assert.rejects(new EventBridge(new EventHub()).start(port), { code: 'EADDRINUSE' });
});

test('JSONL: sonradan oluşan dosya, yarım satır, bölünmüş UTF-8, kısalma ve bozuk satır', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-ofis-'));
  const file = path.join(dir, 'olaylar.jsonl');
  const seen: unknown[] = [], errors: string[] = [];
  const watcher = new JsonlWatcher(file, (v) => seen.push(v), (m) => errors.push(m));
  const until = async (n: number) => {
    for (let i = 0; i < 200 && seen.length < n; i++) await new Promise((r) => setTimeout(r, 20));
    assert.equal(seen.length, n);
  };
  try {
    watcher.start(false);
    const line = Buffer.from('{"t":"çğış"}\n');
    fs.writeFileSync(file, line.subarray(0, 7)); // "ç" karakterinin ortasından böl
    await new Promise((r) => setTimeout(r, 500));
    assert.equal(seen.length, 0);
    fs.appendFileSync(file, line.subarray(7));
    await until(1);
    assert.deepEqual(seen[0], { t: 'çğış' });
    fs.appendFileSync(file, 'bozuk\n{"t":2}\n');
    await until(2);
    assert.equal(errors.length, 1);
    fs.writeFileSync(file, '{"t":3}\n');
    await until(3);
  } finally {
    watcher.stop();
    fs.rmSync(dir, { recursive: true });
  }
});

test('şema: varsayılanlar, eşleme ve sınırlar', () => {
  assert.equal(normalizeDepartment('Araştırma/Planlama'), 'research');
  assert.equal(normalizeDepartment('Tasarım'), 'design');
  assert.equal(normalizeDepartment(undefined), 'dev');
  assert.equal(parseEvent({ type: 'agent_spawn', id: 'manager' }).ok, false);
  assert.equal(parseEvent({ type: 'yok' }).ok, false);
  assert.equal(parseEvent(null).ok, false);
  assert.equal(parseEvent({ type: 'tool_bash', id: 1, status: 'done' }).ok, true);
  const long = parseEvent({ type: 'decision_required', title: 'x'.repeat(5000) });
  assert.ok(long.ok && long.event.type === 'decision_required' && long.event.title.length === 240);
});

test('özet: biten işler düşer, sunucular oturumdan sonra kalır, karar müdür durumundan sonra gelir', () => {
  const s = new SessionSnapshot();
  s.apply({ type: 'session_start' });
  s.apply({ type: 'agent_spawn', id: 'a', name: 'A', role: 'r', department: 'dev' });
  s.apply({ type: 'decision_required', title: 't', summary: '' });
  s.apply({ type: 'manager_state', state: 'waiting_decision' });
  assert.ok(s.events().some((e) => e.type === 'decision_required'));
  s.apply({ type: 'tool_bash', id: 'b', command: 'ls', status: 'running' });
  s.apply({ type: 'tool_bash', id: 'b', command: 'ls', status: 'done' });
  s.apply({ type: 'tool_system', id: 's', label: 'x', action: 'add_server' });
  s.apply({ type: 'agent_state', id: 'a', state: 'idle' });
  assert.ok(!s.events().some((e) => e.type === 'tool_bash' || e.type === 'agent_spawn'));
  s.apply({ type: 'session_end' });
  assert.deepEqual(s.events().map((e) => e.type), ['tool_system']);
});
