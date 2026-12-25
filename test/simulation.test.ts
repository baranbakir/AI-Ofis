import { SessionSnapshot } from '../src/shared/snapshot.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseEvent, type OfficeEvent } from '../src/shared/events.ts';
import { GLASS_WALLS, SPOTS, getSpot, wallSegments } from '../src/webview/scene/layout.ts';
import type { Actor } from '../src/webview/simulation/actor.ts';
import { DEMO_LENGTH, DemoPlayer, demoTimeline } from '../src/webview/simulation/demo.ts';
import { Director } from '../src/webview/simulation/director.ts';
import { NavGrid } from '../src/webview/simulation/nav.ts';
import { CAPACITY, ServerPool } from '../src/webview/simulation/serverPool.ts';

const SOLID = GLASS_WALLS.flatMap((w) => wallSegments(w).map(([a, b]) => ({ ...w, a, b })));

/** (x0,z0)->(x1,z1) adımı dolu bir cam parçasını kesiyor mu? */
function crossesGlass(x0: number, z0: number, x1: number, z1: number): boolean {
  return SOLID.some((w) => {
    const [u0, v0, u1, v1] = w.axis === 'x' ? [z0, x0, z1, x1] : [x0, z0, x1, z1];
    if ((u0 - w.at) * (u1 - w.at) > 0 || u0 === u1) return false;
    const v = v0 + ((w.at - u0) / (u1 - u0)) * (v1 - v0);
    return v > w.a && v < w.b;
  });
}

function run(d: Director, seconds: number, dt = 1 / 30, each?: () => void): void {
  for (let t = 0; t < seconds; t += dt) { d.update(dt); each?.(); }
}

const spawn = (id: string, department = 'dev'): OfficeEvent =>
  ({ type: 'agent_spawn', id, name: id, role: 'r', department } as OfficeEvent);

test('her durağın yaklaşma noktası yürünebilir ve girişten erişilebilir', () => {
  const nav = new NavGrid();
  const start = getSpot('entrance');
  for (const s of SPOTS.values()) {
    assert.ok(nav.isFree(s.approach.x, s.approach.z), `${s.id} yaklaşma noktası dolu`);
    const path = nav.findPath(start, s.approach);
    assert.ok(path, `${s.id} erişilemez`);
    let p = { x: start.x, z: start.z };
    for (const q of path) {
      assert.ok(!crossesGlass(p.x, p.z, q.x, q.z), `${s.id} yolu camdan geçiyor`);
      p = q;
    }
  }
});

for (const [round, speed] of [[0, 1], [1, 1], [0, 4]] as const) {
  test(`demo turu ${round} (${speed}x): beklenen durumların hepsi yaşanır, kimse camdan geçmez`, () => {
    const d = new Director();
    const seen = new Set<string>();
    const bySub = new Set<string>();
    const fx = new Set<string>();
    d.onFx = (f) => fx.add(f.type === 'packet' ? f.kind : `${f.type}:${f.action}`);
    const cues = demoTimeline(round);
    const last = new Map<Actor, [number, number]>();
    const dt = speed / 60;
    let maxServers = 0, sawDecision = false;
    for (let t = 0; t < DEMO_LENGTH + 45; t += dt) {
      while (cues.length && cues[0][0] <= t) d.apply(cues.shift()![1]);
      d.update(dt);
      maxServers = Math.max(maxServers, d.servers.units.size);
      sawDecision ||= d.decision !== null;
      for (const a of d.actors.values()) {
        const p = last.get(a);
        if (p) assert.ok(!crossesGlass(p[0], p[1], a.x, a.z), `${a.name} camdan geçti (${a.x.toFixed(2)}, ${a.z.toFixed(2)})`);
        last.set(a, [a.x, a.z]);
        seen.add(`${a.kind}:${a.state}`);
        if (a.kind === 'subagent') bySub.add(a.state);
      }
    }
    for (const s of ['SPAWNING', 'WALKING_TO_DESK', 'WORKING', 'THINKING', 'QA_REVIEW', 'WALKING_TO_COFFEE', 'COFFEE_BREAK', 'WALKING_TO_LIBRARY', 'ARCHIVING', 'DESPAWNING']) {
      assert.ok(bySub.has(s), `subagent ${s} görülmedi`);
    }
    for (const s of ['technician:WORKING', 'technician:ARCHIVING', 'analyst:THINKING', 'analyst:ARCHIVING', 'archivist:ARCHIVING', 'manager:THINKING']) {
      assert.ok(seen.has(s), `${s} görülmedi`);
    }
    assert.deepEqual([...fx].sort(), ['confirm', 'server:add', 'server:pulse', 'server:remove', 'task']);
    assert.ok(maxServers >= 5 && sawDecision);
    assert.deepEqual([...d.actors.keys()], ['manager'], 'oturum sonunda ofis boşalmalı');
  });
}

test('çok kısa bir bash komutu bile teknisyeni çalıştırır ve kütüphaneye götürür', () => {
  const d = new Director();
  d.apply({ type: 'tool_bash', id: 'b', command: 'ls', status: 'running' });
  d.apply({ type: 'tool_bash', id: 'b', command: 'ls', status: 'done' });
  const states = new Set<string>();
  run(d, 40, 1 / 30, () => { for (const a of d.actors.values()) if (a.kind === 'technician') states.add(a.state); });
  assert.ok(states.has('WORKING') && states.has('ARCHIVING'), [...states].join());
  assert.equal(d.actors.size, 1);
});

test('aynı anda çok sayıda bash komutu dört teknisyene paylaştırılır', () => {
  const d = new Director();
  for (let i = 0; i < 10; i++) d.apply({ type: 'tool_bash', id: `b${i}`, command: `c${i}`, status: 'running' });
  run(d, 10);
  const techs = [...d.actors.values()].filter((a) => a.kind === 'technician');
  assert.equal(techs.length, 4);
  assert.ok(techs.every((a) => a.state === 'WORKING'));
  for (let i = 0; i < 10; i++) d.apply({ type: 'tool_bash', id: `b${i}`, command: '', status: 'done' });
  run(d, 60);
  assert.equal(d.actors.size, 1);
});

test('masalar tekil atanır; 22 masadan fazlası lobiye taşar', () => {
  const d = new Director();
  for (let i = 0; i < 26; i++) d.apply(spawn(`a${i}`, 'research'));
  run(d, 40);
  const desks = [...d.actors.values()].filter((a) => a.kind === 'subagent').map((a) => a.desk);
  assert.equal(new Set(desks).size, 26);
  assert.ok([...d.actors.values()].every((a) => a.kind !== 'subagent' || a.state === 'WORKING'));
});

test('ayrılan bir ajan yeni işle geri döner, tanınmayan ajan yine de çalışır', () => {
  const d = new Director();
  d.apply(spawn('x', 'qa'));
  run(d, 15);
  d.apply({ type: 'agent_state', id: 'x', state: 'idle' });
  run(d, 40);
  assert.ok(!d.actors.has('x'));
  d.apply({ type: 'agent_state', id: 'x', state: 'working' });
  assert.equal(d.actors.get('x')?.dept, 'qa');
  d.apply({ type: 'agent_state', id: 'yeni', state: 'thinking' });
  run(d, 20);
  assert.equal(d.actors.get('yeni')?.state, 'THINKING');
  d.apply({ type: 'agent_state', id: 'hic-yok', state: 'idle' });
  assert.ok(!d.actors.has('hic-yok'));
});

test('çalışan ajanın arşiv işi bitince masasına döner', () => {
  const d = new Director();
  d.apply(spawn('x'));
  run(d, 15);
  d.apply({ type: 'knowledge_archive', id: 'x', title: 'not' });
  let archived = false;
  run(d, 50, 1 / 30, () => { archived ||= d.actors.get('x')?.state === 'ARCHIVING'; });
  assert.ok(archived);
  assert.equal(d.actors.get('x')?.state, 'WORKING');
});

test('karar uyarısı müdür başka duruma geçince kalkar', () => {
  const d = new Director();
  d.apply({ type: 'decision_required', title: 't', summary: 's' });
  assert.equal(d.managerState, 'waiting_decision');
  d.apply({ type: 'manager_state', state: 'delegating' });
  assert.equal(d.decision, null);
});

test('rastgele olay yağmurunda durum bozulmaz', () => {
  let seed = 7;
  const rnd = (n: number) => { seed = (seed * 16807) % 2147483647; return seed % n; };
  const pick = <T,>(xs: readonly T[]): T => xs[rnd(xs.length)];
  const d = new Director();
  const last = new Map<Actor, [number, number]>();
  for (let i = 0; i < 6000; i++) {
    if (i % 5 === 0) {
      const id = `a${rnd(12)}`;
      d.apply(pick<OfficeEvent>([
        spawn(id, pick(['research', 'dev', 'design', 'qa'])),
        { type: 'agent_state', id, state: pick(['working', 'thinking', 'qa_review', 'coffee_break', 'library', 'idle'] as const) },
        { type: 'task_delegate', fromId: pick(['manager', 'a1', 'yok']), toId: id, title: 't' },
        { type: 'tool_bash', id: `b${rnd(8)}`, command: 'x', status: pick(['running', 'done', 'error'] as const) },
        { type: 'tool_system', id: `s${rnd(30)}`, label: 'l', action: pick(['add_server', 'pulse', 'remove_server'] as const) },
        { type: 'thinking', targetId: pick([id, 'manager', 'tech', 'b1']), active: rnd(2) === 0 },
        { type: 'knowledge_archive', id: pick([id, 'k']), title: 'k' },
        { type: 'manager_state', state: pick(['planning', 'delegating', 'waiting_decision', 'idle'] as const) },
        { type: 'decision_required', title: 't', summary: '' },
        rnd(12) === 0 ? { type: 'session_start' } : { type: 'manager_state', state: 'idle' },
      ]));
    }
    d.update(1 / 15);
    for (const a of d.actors.values()) {
      const p = last.get(a);
      assert.ok(Number.isFinite(a.x + a.z + a.heading));
      if (p) assert.ok(!crossesGlass(p[0], p[1], a.x, a.z), `${a.id} camdan geçti`);
      last.set(a, [a.x, a.z]);
    }
  }
});

test('özet oynatıldığında ajanlar yürümeden masasında olur', () => {
  const d = new Director();
  let fx = 0;
  d.onFx = () => { fx++; };
  d.restore([{ type: 'session_start', title: 's' }, spawn('x'), { type: 'agent_state', id: 'x', state: 'thinking' }, { type: 'tool_bash', id: 'b', command: 'ls', status: 'running' }]);
  assert.equal(d.actors.get('x')?.state, 'THINKING');
  assert.equal(d.actors.get('x')?.presence, 1);
  assert.equal(fx, 0);
});

test('sunucu havuzu: denge, taşma, terfi ve ısı', () => {
  const p = new ServerPool();
  for (let i = 0; i < 4; i++) p.add(`s${i}`, 'x');
  assert.equal(new Set([...p.units.values()].map((u) => Math.floor(u.slot! / 5))).size, 4);
  p.update(20);
  const cool = p.heat;
  for (let i = 4; i < CAPACITY + 3; i++) p.add(`s${i}`, 'x');
  assert.equal(p.overflow, 3);
  p.update(20);
  assert.ok(p.heat > cool + 0.3);
  p.remove('s0');
  assert.equal(p.overflow, 2);
  assert.equal(new Set([...p.units.values()].filter((u) => u.slot !== null).map((u) => u.slot)).size, CAPACITY);
});

test('demo oynatıcı turdan tura geçer ve ürettiği her olay şemaya uyar', () => {
  let starts = 0;
  const p = new DemoPlayer((e) => {
    assert.ok(parseEvent(e).ok);
    if (e.type === 'session_start') starts++;
  });
  p.start();
  for (let t = 0; t < DEMO_LENGTH * 2.5; t += 0.1) p.update(0.1);
  assert.equal(starts, 3);
});

test('oturum adı ofisi boşaltmadan değişir ve özete işlenir', () => {
  const d = new Director(), s = new SessionSnapshot();
  const events: OfficeEvent[] = [{ type: 'session_start', title: 'Yeni oturum' }, spawn('x'), { type: 'session_title', title: 'Asıl ad' }];
  for (const e of events) { d.apply(e); s.apply(e); }
  assert.equal(d.session.title, 'Asıl ad');
  assert.ok(d.actors.has('x'));
  assert.deepEqual(s.events()[0], { type: 'session_start', title: 'Asıl ad' });
});
