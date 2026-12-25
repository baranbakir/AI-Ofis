import assert from 'node:assert/strict';
import fs from 'node:fs';
import { afterEach, test } from 'node:test';
import type { OfficeEvent } from '../src/shared/events.ts';
import { getLang, known, langOf, localize, setLang, t } from '../src/shared/i18n.ts';
import { demoTimeline } from '../src/webview/simulation/demo.ts';
import { Director } from '../src/webview/simulation/director.ts';
import { describe } from '../src/webview/ui/describe.ts';

const TURKISH = /[çğıöşüÇĞİÖŞÜ]/;
afterEach(() => setLang('tr'));

test('dil seçimi: yalnızca Türkçe etiketler Türkçe açar', () => {
  assert.deepEqual(['tr', 'tr-TR', 'TR', 'en-US', 'de', 'trv', '', null].map(langOf), ['tr', 'tr', 'tr', 'en', 'en', 'en', 'en', 'en']);
  assert.equal(getLang(), 'tr');
});

test('değerler doğru yere girer, içlerindeki {0} yeniden işlenmez', () => {
  assert.equal(t('%{0}', 40), '%40');
  setLang('en');
  assert.equal(t('%{0}', 40), '40%');
  assert.equal(t('{0} görevi aldı: {1}', 'Ada', 'Fix {0} & $&'), 'Ada took the task: Fix {0} & $&');
});

test('sabit sözler ve ekler çevrilir, kullanıcının metni ve kimlikler değişmez', () => {
  setLang('en');
  assert.equal(known('Okuyor: app.ts'), 'Reading: app.ts');
  assert.equal(known('İzin gerekli: Bash'), 'Permission needed: Bash');
  for (const own of ['Ödeme servisini yaz', 'Okuyorum: x', 'toString', '']) assert.equal(known(own), own);
  const e: OfficeEvent = { type: 'agent_state', id: 'Bitti', state: 'coffee_break', label: 'Görev bitti, mola' };
  assert.deepEqual(localize(e), { ...e, label: 'Task done, taking a break' });
  setLang('tr');
  assert.equal(localize(e), e);
});

test('çevirmenlerin yazdığı her sabit metnin İngilizcesi vardır', () => {
  const source = fs.readFileSync(new URL('../plugin/scripts/translate.mjs', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\/|\/\/ .*|\/[^/\n]+\/\.test/g, '');
  const texts = [...source.matchAll(/'([^'\n]*)'|`([^`$\n]*)/g)].map((m) => (m[1] ?? m[2]).trim()).filter((s) => TURKISH.test(s));
  assert.ok(texts.length > 15);
  setLang('en');
  for (const s of texts) assert.notEqual(known(s), s, `İngilizcesi yok: ${s}`);
});

test('İngilizcede örnek senaryonun hiçbir yerinde Türkçe kalmaz', () => {
  setLang('en');
  for (const round of [0, 1]) {
    const d = new Director();
    for (const [, raw] of demoTimeline(round)) {
      const e = localize(raw);
      d.apply(e);
      for (let i = 0; i < 20; i++) d.update(0.05);
      const seen = [describe(e, (id) => d.actors.get(id)?.name ?? id).text, d.session.title, d.managerLabel, d.decision?.title, d.decision?.summary,
        ...[...d.actors.values()].flatMap((a) => [a.name, a.role, a.task, a.lastEvent]), ...[...d.servers.units.values()].map((u) => u.lastEvent),
        ...[...d.terminals.values()].flat().map((l) => l.text)];
      for (const s of seen) assert.ok(!TURKISH.test(s ?? ''), `Türkçe kaldı: ${s}`);
    }
  }
});
