import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, beforeEach, test } from 'node:test';
// @ts-expect-error Eklenti betikleri tipsizdir.
import { Notes, department, translate } from '../plugin/scripts/translate.mjs';
import { parseEvent, type OfficeEvent } from '../src/shared/events.ts';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-ofis-hook-'));
const notes = new Notes(path.join(dir, 's'));
beforeEach(() => notes.clear());
after(() => fs.rmSync(dir, { recursive: true, force: true }));

/** Hook'u çevirir ve çıkan her olayın şemaya uyduğunu denetler. */
function hook(name: string, extra: Record<string, unknown> = {}): OfficeEvent[] {
  const events = translate({ session_id: 's', cwd: 'C:\\işler\\proje', hook_event_name: name, ...extra }, notes) as unknown[];
  return events.map((e) => { const r = parseEvent(e); assert.ok(r.ok, r.ok ? '' : r.error); return r.event; });
}
const types = (events: OfficeEvent[]) => events.map((e) => e.type);
const find = <T extends OfficeEvent['type']>(events: OfficeEvent[], type: T) => events.find((e) => e.type === type) as Extract<OfficeEvent, { type: T }> | undefined;

test('oturum: başlangıç klasör adını alır, sıkıştırma ofisi boşaltmaz', () => {
  assert.equal(find(hook('SessionStart', { source: 'startup' }), 'session_start')?.title, 'proje');
  assert.deepEqual(hook('SessionStart', { source: 'compact' }), []);
  assert.deepEqual(types(hook('SessionEnd')), ['session_end']);
});

test('istek müdürü düşündürür, ilk araç düşünmeyi bir kez kapatır', () => {
  assert.deepEqual(types(hook('UserPromptSubmit', { prompt: 'Hatayı\n düzelt' })), ['manager_state', 'thinking']);
  const read = { tool_name: 'Read', tool_input: { file_path: 'C:\\a\\b.ts' } };
  const first = hook('PreToolUse', { ...read, tool_use_id: '1' });
  assert.equal(find(first, 'thinking')?.active, false);
  assert.equal(find(first, 'manager_state')?.label, 'Okuyor: b.ts');
  assert.equal(find(hook('PreToolUse', { ...read, tool_use_id: '2' }), 'thinking'), undefined);
});

test('paralel ajanlar kendi türlerindeki görevle eşleşir', () => {
  const call = (id: string, subagent_type: string | undefined, description: string) => hook('PreToolUse', { tool_name: 'Agent', tool_use_id: id, tool_input: { subagent_type, description, prompt: 'x' } });
  call('t1', undefined, 'Ödeme servisini yaz');
  call('t2', 'Explore', 'Uç noktaları tara');
  const b = hook('SubagentStart', { agent_id: 'B', agent_type: 'Explore' });
  const a = hook('SubagentStart', { agent_id: 'A', agent_type: 'general-purpose' });
  assert.equal(find(b, 'task_delegate')?.title, 'Uç noktaları tara');
  assert.equal(find(b, 'agent_spawn')?.department, 'research');
  assert.equal(find(a, 'task_delegate')?.title, 'Ödeme servisini yaz');
  assert.equal(find(a, 'agent_spawn')?.department, 'dev');
  assert.equal(find(hook('SubagentStop', { agent_id: 'A' }), 'agent_state')?.state, 'coffee_break');
  assert.equal(find(hook('SubagentStart', { agent_id: 'A', agent_type: 'general-purpose' }), 'task_delegate')?.title, 'Ödeme servisini yaz');
  assert.deepEqual(hook('SubagentStop', { agent_id: 'hic-gorulmedi' }), []);
});

test('bash: başarı, hata ve izni reddedilip yarıda kalan komut kapanır', () => {
  const bash = (id: string, agent_id?: string) => ({ tool_name: 'Bash', tool_use_id: id, tool_input: { command: 'npm test' }, agent_id });
  assert.equal(find(hook('PreToolUse', bash('1')), 'tool_bash')?.status, 'running');
  assert.equal(find(hook('PostToolUse', bash('1')), 'tool_bash')?.status, 'done');
  hook('PreToolUse', bash('2'));
  assert.equal(find(hook('PostToolUseFailure', bash('2')), 'tool_bash')?.status, 'error');
  hook('PreToolUse', bash('3'));
  hook('PreToolUse', bash('4', 'arka-plan'));
  const closed = hook('Stop').filter((e) => e.type === 'tool_bash');
  assert.deepEqual(closed.map((e) => e.id), ['3'], 'arka plandaki ajanın komutu açık kalmalı');
  assert.equal(find(hook('SubagentStop', { agent_id: 'arka-plan' }), 'tool_bash')?.id, '4');
});

test('izin ve soru: uyarı yalnızca kendi çağrısı sonuçlanınca kalkar', () => {
  const push = { tool_name: 'Bash', tool_input: { command: 'git push' } };
  hook('PreToolUse', { ...push, tool_use_id: '1' });
  const ask = find(hook('PermissionRequest', push), 'decision_required');
  assert.equal(ask?.title, 'İzin gerekli: Bash');
  assert.equal(ask?.summary, 'git push');
  assert.equal(find(hook('PostToolUse', { tool_name: 'Read', tool_use_id: '9', tool_input: { file_path: 'a' } }), 'manager_state'), undefined);
  assert.equal(find(hook('PostToolUse', { ...push, tool_use_id: '1' }), 'manager_state')?.state, 'planning');

  const questions = [{ question: 'Hangi port?', options: [{ label: '80' }, { label: '8080' }] }];
  const q = { tool_name: 'AskUserQuestion', tool_use_id: '2', tool_input: { questions } };
  assert.equal(find(hook('PreToolUse', q), 'decision_required')?.summary, '80 / 8080');
  assert.deepEqual(hook('PermissionRequest', q), []);
  // Yanıt gelince tool_input'a "answers" eklenir; eşleşme yine de tutmalı.
  assert.equal(find(hook('PostToolUse', { ...q, tool_input: { questions, answers: { 'Hangi port?': '80' } } }), 'manager_state')?.state, 'planning');
});

test('MCP sunucusu rafa bağlanır, belge yazımı arşive gider, bilinmeyen hook susar', () => {
  assert.equal(find(hook('PreToolUse', { tool_name: 'mcp__github__list_issues', tool_use_id: '1', tool_input: {} }), 'tool_system')?.id, 'mcp-github');
  assert.equal(find(hook('PostToolUse', { tool_name: 'Write', tool_use_id: '2', tool_input: { file_path: '/x/README.md' } }), 'knowledge_archive')?.title, 'README.md');
  assert.deepEqual(hook('PostToolUse', { tool_name: 'Write', tool_use_id: '3', tool_input: { file_path: '/x/a.ts' } }), []);
  assert.deepEqual(hook('CwdChanged'), []);
  assert.equal(department('code-reviewer'), 'qa');
});
