/** Claude Code hook girdilerini AI Ofis olaylarına çevirir. Bağımlılığı yoktur. */
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';

const SHELLS = new Set(['Bash', 'PowerShell']);
const SPAWNERS = new Set(['Agent', 'Task']);
const DEFAULT_AGENT = 'general-purpose';

/**
 * Hook'lar ayrı süreçlerde çalıştığı için aradaki küçük notlar dosyada tutulur.
 * Aynı anda çalışan hook'lar çakışmasın diye her not ayrı dosyadır; bir notu
 * "almak" tek bir unlink/rename olduğundan yalnızca bir süreç başarabilir.
 */
export class Notes {
  constructor(dir) { this.dir = dir; }

  put(name, value = {}) {
    fs.mkdirSync(this.dir, { recursive: true });
    fs.writeFileSync(this.file(name), JSON.stringify(value));
  }

  get(name) {
    try { return JSON.parse(fs.readFileSync(this.file(name), 'utf8')); } catch { return null; }
  }

  /** Notu okur ve siler; başka bir süreç önce aldıysa null. */
  take(name) {
    const value = this.get(name);
    try { fs.unlinkSync(this.file(name)); } catch { return null; }
    return value;
  }

  /** Önekle başlayan notlar, eskiden yeniye. */
  list(prefix) {
    let names;
    try { names = fs.readdirSync(this.dir); } catch { return []; }
    return names.filter((n) => n.startsWith(prefix) && n.endsWith('.json'))
      .flatMap((n) => {
        try { return [{ name: n.slice(0, -5), time: fs.statSync(path.join(this.dir, n)).mtimeMs }]; } catch { return []; }
      })
      .sort((a, b) => a.time - b.time).map((n) => n.name);
  }

  clear() { fs.rmSync(this.dir, { recursive: true, force: true }); }

  file(name) { return path.join(this.dir, `${name.replace(/[^\w.-]/g, '_')}.json`); }
}

/** Bir hook girdisini sıfır ya da daha çok ofis olayına çevirir. */
export function translate(input, notes) {
  const agent = input.agent_id;
  const tool = input.tool_name ?? '';
  const args = input.tool_input ?? {};
  const out = [];

  switch (input.hook_event_name) {
    case 'SessionStart':
      // Sıkıştırma aynı oturumu sürdürür; ofisi boşaltmamalı.
      if (input.source === 'compact') break;
      notes.clear();
      out.push({ type: 'session_start', id: input.session_id, title: input.session_title || path.basename(input.cwd ?? '') || 'Claude Code' });
      break;
    case 'SessionEnd':
      notes.clear();
      out.push({ type: 'session_end', id: input.session_id, summary: 'Oturum kapandı' });
      break;
    case 'UserPromptSubmit':
      notes.take('decision');
      notes.put('thinking');
      out.push({ type: 'manager_state', state: 'planning', label: short(input.prompt, 90) || 'Yeni istek' });
      out.push({ type: 'thinking', targetId: 'manager', active: true, summary: 'İstek değerlendiriliyor' });
      break;
    case 'Stop': case 'StopFailure': case 'Interrupt':
      notes.take('decision');
      out.push(...stopThinking(notes), ...closeShells(notes, null));
      out.push({ type: 'manager_state', state: 'idle', label: { Stop: 'Yanıt hazır', StopFailure: 'API hatası', Interrupt: 'Durduruldu' }[input.hook_event_name] });
      break;
    case 'PreCompact': out.push({ type: 'thinking', targetId: 'tech', active: true, summary: 'Bağlam sıkıştırılıyor' }); break;
    case 'PostCompact': out.push({ type: 'thinking', targetId: 'tech', active: false }); break;
    case 'SubagentStart': out.push(...startAgent(input, notes)); break;
    case 'SubagentStop':
      if (!agent || !notes.get(`agent-${agent}`)) break;
      out.push(...closeShells(notes, agent), { type: 'agent_state', id: agent, state: 'coffee_break', label: 'Görev bitti, mola' });
      break;
    case 'PreToolUse': out.push(...beforeTool()); break;
    case 'PostToolUse': case 'PostToolUseFailure': case 'PermissionDenied': out.push(...afterTool()); break;
    case 'PermissionRequest':
      // Sorunun kartını AskUserQuestion'ın kendisi açar.
      if (tool === 'AskUserQuestion') break;
      notes.put('decision', { key: callKey(tool, args) });
      out.push({ type: 'decision_required', title: tool === 'ExitPlanMode' ? 'Plan onay bekliyor' : `İzin gerekli: ${toolLabel(input)}`, summary: short(subject(args), 300) });
      break;
  }
  return out;

  function beforeTool() {
    const events = agent ? knownAgent() : stopThinking(notes);
    if (tool === 'AskUserQuestion') {
      const first = args.questions?.[0];
      notes.put('decision', { key: callKey(tool, null) });
      events.push({ type: 'decision_required', title: first?.question ?? 'Yanıt bekleniyor', summary: (first?.options ?? []).map((o) => o.label).join(' / ') });
      return events;
    }
    if (SPAWNERS.has(tool)) {
      notes.put(`task-${input.tool_use_id}`, { type: args.subagent_type || DEFAULT_AGENT, title: short(args.description, 120), from: agent ?? 'manager' });
      if (!agent) events.push({ type: 'manager_state', state: 'delegating', label: short(args.description, 90) || 'Görev dağıtılıyor' });
      return events;
    }
    if (SHELLS.has(tool)) {
      notes.put(`shell-${input.tool_use_id}`, { id: input.tool_use_id, agent: agent ?? null });
      events.push({ type: 'tool_bash', id: input.tool_use_id, command: short(args.command, 200) || tool, status: 'running' });
    } else if (tool.startsWith('mcp__')) {
      const server = input.mcp_server?.name || tool.split('__')[1];
      events.push({ type: 'tool_system', id: `mcp-${server}`, label: server, action: 'pulse' });
    }
    const label = short(args.description && SHELLS.has(tool) ? args.description : `${toolLabel(input)} ${subject(args)}`, 90);
    events.push(agent ? { type: 'agent_state', id: agent, state: 'working', label } : { type: 'manager_state', state: 'planning', label });
    return events;
  }

  function afterTool() {
    const events = [];
    const failed = input.hook_event_name !== 'PostToolUse';
    if (SHELLS.has(tool) && notes.take(`shell-${input.tool_use_id}`)) {
      events.push({ type: 'tool_bash', id: input.tool_use_id, command: short(args.command, 200), status: failed ? 'error' : 'done' });
    }
    if (SPAWNERS.has(tool) && failed) notes.take(`task-${input.tool_use_id}`);
    if (tool === 'Write' && !failed && /\.(md|mdx|txt|rst|adoc)$/i.test(args.file_path ?? '')) {
      events.push({ type: 'knowledge_archive', id: agent ?? `arsiv-${input.tool_use_id}`, title: basename(args.file_path) });
    }
    // Karar, onu bekleten çağrı sonuçlanınca kapanır; paralel başka bir araç kapatmaz.
    const key = notes.get('decision')?.key;
    if (key && (key === callKey(tool, args) || key === callKey(tool, null)) && notes.take('decision')) {
      events.push({ type: 'manager_state', state: 'planning', label: failed ? 'Reddedildi, devam' : 'Yanıt alındı, devam' });
    }
    return events;
  }

  /** Bağlayıcı oturum ortasında kurulduysa başlangıcı görülmemiş ajanı da tanıt. */
  function knownAgent() {
    return notes.get(`agent-${agent}`) ? [] : startAgent(input, notes);
  }
}

/** Ajanı, onu başlatan Agent çağrısının açıklamasıyla eşler. */
function startAgent(input, notes) {
  const id = input.agent_id;
  if (!id) return [];
  const type = input.agent_type || DEFAULT_AGENT;
  let info = notes.get(`agent-${id}`); // Sürdürülen ajan eski adıyla döner.
  if (!info) {
    for (const name of notes.list('task-')) {
      if (notes.get(name)?.type === type && (info = notes.take(name))) break;
    }
    info ??= { type, title: '', from: 'manager' };
    notes.put(`agent-${id}`, info);
  }
  const events = [{ type: 'agent_spawn', id, name: short(info.title, 26) || type, role: type, department: department(type, info.title) }];
  if (info.title) events.push({ type: 'task_delegate', fromId: info.from, toId: id, title: info.title });
  return events;
}

function stopThinking(notes) {
  return notes.take('thinking') ? [{ type: 'thinking', targetId: 'manager', active: false }] : [];
}

/** İzni reddedilen komut için bitiş hook'u gelmez; tur biterken açık kalanları kapat. */
function closeShells(notes, agent) {
  return notes.list('shell-').flatMap((name) => {
    if (notes.get(name)?.agent !== agent) return [];
    const note = notes.take(name);
    return note ? [{ type: 'tool_bash', id: note.id, command: 'Yarıda kaldı', status: 'error' }] : [];
  });
}

export function department(type, title = '') {
  const guess = (text) => {
    const t = text.toLocaleLowerCase('tr');
    if (/review|test|audit|verif|debug|security|denet|kontrol|doğrula|incele|\bqa\b/.test(t)) return 'qa';
    if (/design|\bui\b|\bux\b|docs?\b|writ|tasar|arayüz|içerik|belge|metin/.test(t)) return 'design';
    if (/explore|plan|research|search|guide|fetch|find|analy|araştır|bul|tara/.test(t)) return 'research';
    return null;
  };
  // Genel amaçlı ajanlarda tür bir şey söylemez, görevin adı söyler.
  return guess(type) ?? guess(title) ?? 'dev';
}

function toolLabel(input) {
  const names = { Read: 'Okuyor:', Write: 'Yazıyor:', Edit: 'Düzenliyor:', Grep: 'Arıyor:', Glob: 'Dosya arıyor:', WebFetch: 'Sayfa okuyor:', WebSearch: 'Web araması:', Skill: 'Beceri:' };
  const tool = input.tool_name ?? 'Araç';
  if (input.hook_event_name === 'PermissionRequest') return tool.replace(/^mcp__/, '').replace('__', ' / ');
  return names[tool] ?? tool.replace(/^mcp__/, '').replace('__', ' / ');
}

function subject(args) {
  if (args.file_path || args.notebook_path) return basename(args.file_path ?? args.notebook_path);
  return String(args.command ?? args.pattern ?? args.query ?? args.url ?? args.skill ?? args.description ?? '');
}

const basename = (file) => String(file).split(/[\\/]/).pop();
const callKey = (tool, args) => tool + (args ? JSON.stringify(args) : '');

function short(text, max) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

/** Her araç çağrısında çalıştığı için yüklenmesi yavaş olan node:http yerine yalın soket. */
export function send(events, port, url) {
  return new Promise((resolve) => {
    const body = JSON.stringify(events);
    const socket = net.connect(port, '127.0.0.1');
    socket.setTimeout(800, () => socket.destroy());
    socket.on('error', () => {});
    socket.on('close', resolve);
    socket.resume();
    socket.write(`POST ${url} HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n${body}`);
  });
}
