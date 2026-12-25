/** Eklentinin hook'u: node hook.mjs <veri klasörü>. Olayı çevirir, gerekirse sunucuyu başlatır, yollar. */
import path from 'node:path';
import { ensureServer, readServer, roomOf } from './office.mjs';
import { Notes, send, translate } from './translate.mjs';

async function main() {
  const data = process.argv[2];
  const chunks = [];
  for await (const c of process.stdin) chunks.push(c);
  const input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  const notes = new Notes(path.join(data, 'oturumlar', String(input.session_id).replace(/[^\w-]/g, '_')));
  const events = translate(input, notes);
  const name = input.hook_event_name;
  const room = roomOf(process.env.CLAUDE_PROJECT_DIR || input.cwd);

  // Sunucu yalnızca tur başlarken ayağa kaldırılır; araç hook'ları hiç beklemez.
  const starting = name === 'SessionStart' || name === 'UserPromptSubmit';
  if (starting) notes.put('room', { room });
  let server = readServer(data);
  if (starting) {
    const { port, started } = await ensureServer(data);
    server = { port };
    if (started && name === 'UserPromptSubmit') {
      events.unshift({ type: 'session_start', id: input.session_id, title: path.basename(input.cwd ?? '') || 'Claude Code' });
    }
  }
  if (server && events.length) await send(events, server.port, `/events?proje=${room}`);
}

// Hook hiçbir koşulda Claude'u etkilememeli: stdout boş, çıkış kodu hep 0.
main().catch((e) => { if (process.env.AI_OFIS_DEBUG) console.error(e); });
