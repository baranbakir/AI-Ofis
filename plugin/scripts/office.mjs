/** Ofis sunucusunu bulma ve başlatma; hook ile açma komutu ortak kullanır. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

/** Her proje klasörünün kendi ofisi olur: okunur ad + yolun kısa özeti. */
export function roomOf(dir) {
  const full = path.resolve(dir || '.');
  const key = process.platform === 'win32' ? full.toLowerCase() : full;
  let hash = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 0x01000193) >>> 0;
  const name = path.basename(key).normalize('NFKD').replace(/[^\w-]+/g, '-').slice(0, 32);
  return `${name || 'proje'}-${hash.toString(36)}`;
}

export function version() {
  return JSON.parse(fs.readFileSync(path.join(here, '..', '.claude-plugin', 'plugin.json'), 'utf8')).version;
}

/** Çalışan sunucunun kaydı; süreç ölmüşse null. */
export function readServer(data) {
  try {
    const server = JSON.parse(fs.readFileSync(path.join(data, 'sunucu.json'), 'utf8'));
    process.kill(server.pid, 0);
    return server;
  } catch { return null; }
}

async function healthy(server) {
  if (!server) return null;
  try {
    const res = await fetch(`http://127.0.0.1:${server.port}/health`, { signal: AbortSignal.timeout(700) });
    const body = await res.json();
    return body.app === 'ai-ofis' && body.version ? body : null;
  } catch { return null; }
}

export async function ensureServer(data) {
  const current = readServer(data);
  const health = await healthy(current);
  if (health?.version === version()) return { port: current.port, started: false };
  // Eklenti güncellenmiş: eski sürümün sunucusu yerini bıraksın.
  if (health) await fetch(`http://127.0.0.1:${current.port}/kapat`, { method: 'POST' }).catch(() => {});

  fs.mkdirSync(data, { recursive: true });
  spawn(process.execPath, [path.join(here, 'server.mjs'), data], { detached: true, stdio: 'ignore', windowsHide: true, cwd: data }).unref();
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 50));
    const next = readServer(data);
    if (next && next.version === version() && await healthy(next)) return { port: next.port, started: true };
  }
  throw new Error('The office server could not be started.');
}
