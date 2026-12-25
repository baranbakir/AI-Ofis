import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EventBridge } from './bridge.ts';
import { EventHub } from './hub.ts';

/**
 * Claude Code eklentisinin ofis sunucusu: node server.mjs <veri klasörü>
 * Bütün oturumlar tek sunucuyu paylaşır; her proje klasörünün ayrı ofisi (EventHub) vardır.
 */
const PORT = Number(process.env.AI_OFIS_PORT) || 43124;
const IDLE_MS = 2 * 60 * 60 * 1000;

const data = process.argv[2]!;
const here = path.dirname(fileURLToPath(import.meta.url));
const { version } = JSON.parse(fs.readFileSync(path.join(here, '..', '.claude-plugin', 'plugin.json'), 'utf8')) as { version: string };
const record = path.join(data, 'sunucu.json');

const rooms = new Map<string, EventHub>();
let latest = '';
let active = Date.now();
const bridge = new EventBridge((room) => {
  let hub = rooms.get(room);
  if (!hub) {
    rooms.set(room, hub = new EventHub());
    hub.onEvent(() => { latest = room; active = Date.now(); });
  }
  return hub;
}, { web: path.join(here, '..', 'web'), version, latest: () => latest, quit });

function quit(): void {
  // Yerine geçen sunucunun kaydını silme.
  try { if ((JSON.parse(fs.readFileSync(record, 'utf8')) as { pid: number }).pid === process.pid) fs.rmSync(record); } catch { /* kayıt yok */ }
  void bridge.stop().finally(() => process.exit());
}

async function listen(): Promise<number> {
  // Kapanmakta olan eski sürümün portu bırakması için kısa süre dene.
  for (let i = 0; i < 6; i++) {
    try { return await bridge.start(PORT); } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw e;
    }
    const other = await fetch(`http://127.0.0.1:${PORT}/health`, { signal: AbortSignal.timeout(500) }).then((r) => r.json() as Promise<{ version?: string; data?: string }>).catch(() => null);
    // Aynı anda başlayan iki oturumdan geç kalanın sunucusu çekilir.
    if (other?.version === version && fs.existsSync(record)) process.exit();
    await new Promise((r) => setTimeout(r, 100));
  }
  return bridge.start(0);
}

const port = await listen();
fs.writeFileSync(`${record}.${process.pid}`, JSON.stringify({ pid: process.pid, port, version }));
fs.renameSync(`${record}.${process.pid}`, record);

setInterval(() => { if (!bridge.clients && Date.now() - active > IDLE_MS) quit(); }, 60_000);
