import { parseEvent, type OfficeEvent, type ParseResult } from '../shared/events.ts';
import { SessionSnapshot } from '../shared/snapshot.ts';

type Listener = (event: OfficeEvent) => void;

/** Tüm kaynaklardan (HTTP, WebSocket, JSONL) gelen olayların doğrulanıp dağıtıldığı tek nokta. */
export class EventHub {
  private snapshot = new SessionSnapshot();
  private listeners = new Set<Listener>();

  submit(raw: unknown): ParseResult {
    const result = parseEvent(raw);
    if (result.ok) {
      this.snapshot.apply(result.event);
      for (const listener of this.listeners) listener(result.event);
    }
    return result;
  }

  onEvent(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  current(): OfficeEvent[] {
    return this.snapshot.events();
  }
}
