import { DEFAULT_PORT, type ClientMessage, type HostMessage } from '../shared/events.ts';
import { t } from '../shared/i18n.ts';

export type LinkState = 'off' | 'connecting' | 'on';

/** `text` verilirse HUD'daki bağlantı yazısı olur. */
export type LinkListener = (state: LinkState, text?: string) => void;

/** Ofisin olay kaynağı. Claude Code eklentisi WebSocket, OpenChamber eklentisi kendi köprüsünü verir. */
export interface OfficeSource {
  toggle(): void;
  requestSnapshot(): void;
}
export type SourceFactory = (onMessage: (m: HostMessage) => void, onLink: LinkListener) => OfficeSource;

/** Olayların geldiği WebSocket bağlantısı; koparsa yeniden bağlanır. */
export class EventSourceLink implements OfficeSource {
  readonly port: number;
  private onMessage: (m: HostMessage) => void;
  private onLink: LinkListener;
  private socket: WebSocket | null = null;
  private wanted = false;
  /** Claude Code eklentisinin sunucusundan açıldıysa gösterilecek proje. */
  private room: string | null;
  private retry = 0;
  private timer = 0;

  constructor(onMessage: (m: HostMessage) => void, onLink: LinkListener) {
    this.onMessage = onMessage;
    this.onLink = onLink;
    const params = new URLSearchParams(location.search);
    this.room = params.get('proje');
    this.port = (this.room !== null && Number(location.port)) || Number(params.get('port')) || DEFAULT_PORT;
    onLink('off');
    if (this.room !== null || params.has('canli') || params.has('port')) this.toggle();
  }

  toggle(): void {
    this.wanted = !this.wanted;
    clearTimeout(this.timer);
    if (this.wanted) { this.retry = 0; this.connect(); return; }
    this.socket?.close();
    this.socket = null;
    this.onLink('off');
  }

  requestSnapshot(): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify({ kind: 'snapshot_request' } satisfies ClientMessage));
  }

  private connect(): void {
    this.onLink('connecting');
    const socket = new WebSocket(this.room === null ? `ws://127.0.0.1:${this.port}` : `ws://${location.host}/?proje=${encodeURIComponent(this.room)}`);
    this.socket = socket;
    socket.onopen = () => { this.retry = 0; this.onLink('on', t('Canlı: {0}', `127.0.0.1:${this.port}`)); this.requestSnapshot(); };
    socket.onmessage = (e: MessageEvent<string>) => this.onMessage(JSON.parse(e.data) as HostMessage);
    socket.onclose = () => {
      if (this.socket !== socket || !this.wanted) return;
      this.onLink('connecting');
      this.timer = window.setTimeout(() => this.connect(), Math.min(10000, 1000 * 2 ** this.retry++));
    };
  }
}
