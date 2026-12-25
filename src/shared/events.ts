/** AI Ofis olay protokolü. Eklenti, sunucu ve arayüz yalnızca bu şemayı konuşur. */

export const DEFAULT_PORT = 43123;
export const MANAGER_ID = 'manager';

export type Department = 'research' | 'dev' | 'design' | 'qa';
export type ManagerState = 'planning' | 'delegating' | 'waiting_decision' | 'idle';
export type AgentStateName = 'working' | 'thinking' | 'qa_review' | 'coffee_break' | 'library' | 'idle';
export type BashStatus = 'running' | 'done' | 'error';
export type SystemAction = 'add_server' | 'pulse' | 'remove_server';

export type OfficeEvent =
  | { type: 'session_start'; id?: string; title?: string }
  | { type: 'session_title'; title: string }
  | { type: 'session_end'; id?: string; summary?: string }
  | { type: 'manager_state'; state: ManagerState; label?: string }
  | { type: 'agent_spawn'; id: string; name: string; role: string; department: Department }
  | { type: 'agent_state'; id: string; state: AgentStateName; label?: string }
  | { type: 'task_delegate'; fromId: string; toId: string; title: string }
  | { type: 'decision_required'; title: string; summary: string }
  | { type: 'tool_bash'; id: string; command: string; status: BashStatus }
  | { type: 'tool_system'; id: string; label: string; action: SystemAction }
  | { type: 'thinking'; targetId: string; active: boolean; summary?: string }
  | { type: 'knowledge_archive'; id: string; title: string };

export type EventType = OfficeEvent['type'];

/** Sunucu -> arayüz iletileri. */
export type HostMessage =
  | { kind: 'event'; event: OfficeEvent }
  | { kind: 'snapshot'; events: OfficeEvent[] };

/** Arayüz -> sunucu iletileri. */
export type ClientMessage = { kind: 'snapshot_request' };

export type ParseResult = { ok: true; event: OfficeEvent } | { ok: false; error: string };

const MANAGER_STATES: readonly ManagerState[] = ['planning', 'delegating', 'waiting_decision', 'idle'];
const AGENT_STATES: readonly AgentStateName[] = ['working', 'thinking', 'qa_review', 'coffee_break', 'library', 'idle'];
const BASH_STATUSES: readonly BashStatus[] = ['running', 'done', 'error'];
const SYSTEM_ACTIONS: readonly SystemAction[] = ['add_server', 'pulse', 'remove_server'];

const DEPARTMENT_WORDS: [Department, RegExp][] = [
  ['qa', /qa|test|denet|review|kalite|audit|security|güven/],
  ['design', /design|tasar|content|içerik|icerik|ui|ux|doc|yaz/],
  ['research', /research|araş|aras|plan|explore|analy|analiz/],
  ['dev', /dev|geliş|gelis|uygul|impl|code|kod|build|engineer/],
];

/** Serbest metinli departman adını dört alandan birine eşler; tanınmazsa Geliştirme. */
export function normalizeDepartment(value: unknown): Department {
  const text = typeof value === 'string' ? value.toLocaleLowerCase('tr') : '';
  return DEPARTMENT_WORDS.find(([, words]) => words.test(text))?.[0] ?? 'dev';
}

class FieldError extends Error {}

export function parseEvent(raw: unknown): ParseResult {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, error: 'Olay bir JSON nesnesi olmalı.' };
  }
  const src = raw as Record<string, unknown>;

  const optional = (key: string, max = 240): string | undefined => {
    const v = src[key];
    if (typeof v === 'number') return String(v);
    if (typeof v !== 'string') return undefined;
    const clean = v.replace(/\s+/g, ' ').trim();
    if (!clean) return undefined;
    return clean.length > max ? clean.slice(0, max - 1) + '…' : clean;
  };
  const required = (key: string, max?: number): string => {
    const v = optional(key, max);
    if (v === undefined) throw new FieldError(`"${key}" alanı zorunlu.`);
    return v;
  };
  const oneOf = <T extends string>(key: string, allowed: readonly T[]): T => {
    const v = src[key];
    if (!allowed.includes(v as T)) throw new FieldError(`"${key}" şunlardan biri olmalı: ${allowed.join(', ')}.`);
    return v as T;
  };

  try {
    return { ok: true, event: build() };
  } catch (e) {
    if (e instanceof FieldError) return { ok: false, error: `${String(src.type)}: ${e.message}` };
    throw e;
  }

  function build(): OfficeEvent {
    switch (src.type) {
      case 'session_start': return { type: 'session_start', id: optional('id'), title: optional('title') };
      case 'session_title': return { type: 'session_title', title: required('title') };
      case 'session_end': return { type: 'session_end', id: optional('id'), summary: optional('summary') };
      case 'manager_state': return { type: 'manager_state', state: oneOf('state', MANAGER_STATES), label: optional('label') };
      case 'agent_spawn': {
        const id = required('id', 80);
        if (id === MANAGER_ID) throw new FieldError(`"${MANAGER_ID}" kimliği Müdür için ayrılmıştır.`);
        const role = optional('role', 80) ?? 'Subagent';
        return {
          type: 'agent_spawn', id, role, name: optional('name', 40) ?? id,
          department: normalizeDepartment(src.department ?? role),
        };
      }
      case 'agent_state': return { type: 'agent_state', id: required('id', 80), state: oneOf('state', AGENT_STATES), label: optional('label') };
      case 'task_delegate': return { type: 'task_delegate', fromId: optional('fromId', 80) ?? MANAGER_ID, toId: required('toId', 80), title: required('title') };
      case 'decision_required': return { type: 'decision_required', title: required('title'), summary: optional('summary', 600) ?? '' };
      case 'tool_bash': {
        const status = oneOf('status', BASH_STATUSES);
        return { type: 'tool_bash', id: required('id', 80), status, command: status === 'running' ? required('command') : optional('command') ?? '' };
      }
      case 'tool_system': return { type: 'tool_system', id: required('id', 80), label: optional('label', 80) ?? 'Sunucu', action: oneOf('action', SYSTEM_ACTIONS) };
      case 'thinking': {
        if (typeof src.active !== 'boolean') throw new FieldError('"active" true ya da false olmalı.');
        return { type: 'thinking', targetId: optional('targetId', 80) ?? MANAGER_ID, active: src.active, summary: optional('summary') };
      }
      case 'knowledge_archive': return { type: 'knowledge_archive', id: required('id', 80), title: required('title') };
      default: throw new FieldError('bilinmeyen olay tipi.');
    }
  }
}
