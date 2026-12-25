import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import type { HostMessage } from '../shared/events.ts';
import type { EventHub } from './hub.ts';

const HOST = '127.0.0.1';
const MAX_BODY = 256 * 1024;

/** Arayüzü de sunan bağımsız sunucunun (Claude Code eklentisi) ek yetenekleri. */
export interface SiteOptions {
  web: string;
  version: string;
  latest: () => string;
  quit: () => void;
}

/** Yalnızca bu dosyalar sunulur; istekten dosya yolu türetilmez. */
const FILES: Record<string, [file: string, type: string]> = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/webview.js': ['webview.js', 'text/javascript; charset=utf-8'],
  '/webview.css': ['webview.css', 'text/css; charset=utf-8'],
};

/**
 * 127.0.0.1 üzerinde HTTP + WebSocket olay dinleyicisi.
 *
 * Yalnızca yerel adrese bağlanmak yetmez: kullanıcının açtığı herhangi bir web sayfası da
 * 127.0.0.1'e istek atabilir. Bu yüzden Host ve (varsa) Origin başlıkları denetlenir.
 */
export class EventBridge {
  private hubFor: (room: string) => EventHub;
  private site: SiteOptions | undefined;
  private server: http.Server | null = null;
  private sockets: WebSocketServer | null = null;

  /** Tek ofis için bir hub, proje başına ofis için `?proje=` değerini hub'a çeviren işlev verin. */
  constructor(hub: EventHub | ((room: string) => EventHub), site?: SiteOptions) {
    this.hubFor = typeof hub === 'function' ? hub : () => hub;
    this.site = site;
  }

  get clients(): number { return this.sockets?.clients.size ?? 0; }

  async start(port: number): Promise<number> {
    await this.stop();
    const server = http.createServer((req, res) => this.handle(req, res));
    const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_BODY });

    server.on('upgrade', (req, socket, head) => {
      if (!isLocal(req)) {
        socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
        return;
      }
      sockets.handleUpgrade(req, socket, head, (ws) => this.accept(ws, this.hubFor(roomIn(req))));
    });

    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, HOST, () => { server.off('error', reject); resolve(); });
    });

    this.server = server;
    this.sockets = sockets;
    return (server.address() as AddressInfo).port;
  }

  async stop(): Promise<void> {
    for (const client of this.sockets?.clients ?? []) client.terminate();
    this.sockets?.close();
    this.sockets = null;
    const server = this.server;
    this.server = null;
    if (server) {
      await new Promise<void>((resolve) => { server.close(() => resolve()); server.closeAllConnections(); });
    }
  }

  private accept(ws: WebSocket, hub: EventHub): void {
    const send = (data: unknown) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(data)); };
    ws.on('close', hub.onEvent((event) => send({ kind: 'event', event } satisfies HostMessage)));
    ws.on('error', () => ws.terminate());
    ws.on('message', (data) => {
      const parsed = parseBody(data.toString());
      if (!parsed.ok) return send({ kind: 'error', error: parsed.error });
      for (const item of parsed.items) {
        if (isSnapshotRequest(item)) {
          send({ kind: 'snapshot', events: hub.current() } satisfies HostMessage);
          continue;
        }
        const result = hub.submit(item);
        if (!result.ok) send({ kind: 'error', error: result.error });
      }
    });
  }

  private serve(site: SiteOptions, req: http.IncomingMessage, res: http.ServerResponse, [file, type]: [string, string]): void {
    // Çıplak adres, en son hareket gören projenin ofisine gider.
    if (file === 'index.html' && !new URL(req.url!, 'http://x').searchParams.has('proje')) {
      res.writeHead(302, { location: `/?proje=${encodeURIComponent(site.latest())}` });
      res.end();
      return;
    }
    fs.readFile(path.join(site.web, file), (error, body) => {
      if (error) { res.writeHead(500); res.end(); return; }
      res.writeHead(200, {
        'content-type': type,
        'cache-control': 'no-cache',
        'x-content-type-options': 'nosniff',
        'content-security-policy': `default-src 'none'; script-src 'self'; style-src 'self'; img-src data: blob:; connect-src ws://${req.headers.host}; base-uri 'none'; form-action 'none'`,
      });
      res.end(body);
    });
  }

  private handle(req: http.IncomingMessage, res: http.ServerResponse): void {
    const reply = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(body) + '\n');
    };
    if (!isLocal(req)) return reply(403, { ok: false, error: 'Yalnızca yerel istemciler kabul edilir.' });

    if (req.headers.origin) {
      res.setHeader('access-control-allow-origin', req.headers.origin);
      res.setHeader('access-control-allow-headers', 'content-type');
      res.setHeader('vary', 'origin');
    }
    const route = (req.url ?? '/').split('?')[0]!;
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
    if (this.site && req.method === 'GET' && FILES[route]) return this.serve(this.site, req, res, FILES[route]);
    if (this.site && req.method === 'POST' && route === '/kapat' && !req.headers.origin) { reply(200, { ok: true }); this.site.quit(); return; }
    if (req.method === 'GET' && (route === '/' || route === '/health')) return reply(200, { ok: true, app: 'ai-ofis', version: this.site?.version });
    if (route !== '/events') return reply(404, { ok: false, error: 'POST /events kullanın.' });
    if (req.method !== 'POST') return reply(405, { ok: false, error: 'POST /events kullanın.' });

    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size <= MAX_BODY) chunks.push(chunk);
    });
    req.on('end', () => {
      if (size > MAX_BODY) return reply(413, { ok: false, error: 'İstek gövdesi 256 KB sınırını aşıyor.' });
      const parsed = parseBody(Buffer.concat(chunks).toString('utf8'));
      if (!parsed.ok) return reply(400, { ok: false, error: parsed.error });
      const hub = this.hubFor(roomIn(req));
      let accepted = 0;
      const errors: string[] = [];
      for (const item of parsed.items) {
        const result = hub.submit(item);
        if (result.ok) accepted++;
        else errors.push(result.error);
      }
      reply(errors.length ? 400 : 200, { ok: errors.length === 0, accepted, ...(errors.length && { errors }) });
    });
  }
}

type Body = { ok: true; items: unknown[] } | { ok: false; error: string };

/** Tek nesne, nesne dizisi ya da satır satır JSON (JSONL) kabul eder. */
export function parseBody(text: string): Body {
  const trimmed = text.replace(/^\uFEFF/, '').trim();
  if (!trimmed) return { ok: false, error: 'Boş gövde.' };
  try {
    const value: unknown = JSON.parse(trimmed);
    return { ok: true, items: Array.isArray(value) ? value : [value] };
  } catch {
    try {
      return { ok: true, items: trimmed.split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l) as unknown) };
    } catch {
      return { ok: false, error: 'Geçersiz JSON.' };
    }
  }
}

function roomIn(req: http.IncomingMessage): string {
  return new URL(req.url ?? '/', 'http://x').searchParams.get('proje') ?? '';
}

function isSnapshotRequest(item: unknown): boolean {
  return typeof item === 'object' && item !== null && (item as { kind?: unknown }).kind === 'snapshot_request';
}

const LOCAL_NAMES = new Set(['127.0.0.1', 'localhost']);

function isLocal(req: http.IncomingMessage): boolean {
  const host = (req.headers.host ?? '').replace(/:\d+$/, '');
  if (!LOCAL_NAMES.has(host)) return false;
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const url = new URL(origin);
    return url.protocol === 'http:' && LOCAL_NAMES.has(url.hostname);
  } catch {
    return false;
  }
}
