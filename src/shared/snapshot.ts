import type { OfficeEvent } from './events.ts';

/**
 * Oturumun şu anki halini yeniden kurmaya yetecek en küçük olay listesini tutar.
 * Panel sonradan açıldığında geçmiş olduğu gibi değil, bu özet oynatılır.
 */
export class SessionSnapshot {
  private entries = new Map<string, OfficeEvent>();

  apply(event: OfficeEvent): void {
    switch (event.type) {
      case 'session_start':
        this.entries.clear();
        this.put('session', event);
        break;
      case 'session_title': {
        // Yerinde güncellenir: oturum başlangıcı listenin başında kalmalı.
        const start = this.entries.get('session');
        if (start?.type === 'session_start') this.entries.set('session', { ...start, title: event.title });
        break;
      }
      case 'session_end': // Sunucular oturumdan sonra da rafta kalır.
        for (const key of [...this.entries.keys()]) if (!key.startsWith('server:')) this.entries.delete(key);
        break;
      case 'manager_state':
        if (event.state !== 'waiting_decision') this.entries.delete('decision');
        this.put('manager', event);
        break;
      case 'decision_required': this.put('decision', event); break;
      case 'agent_spawn': this.put(`spawn:${event.id}`, event); break;
      case 'task_delegate': this.put(`task:${event.toId}`, event); break;
      case 'agent_state':
        if (event.state === 'idle') {
          for (const k of ['spawn', 'task', 'state', 'think']) this.entries.delete(`${k}:${event.id}`);
        } else this.put(`state:${event.id}`, event);
        break;
      case 'tool_bash':
        if (event.status === 'running') this.put(`bash:${event.id}`, event);
        else this.entries.delete(`bash:${event.id}`);
        break;
      case 'tool_system':
        if (event.action === 'add_server') this.put(`server:${event.id}`, event);
        else if (event.action === 'pulse') {
          // Bilinmeyen sunucuyu tetiklemek ofiste onu rafa ekler; özet de aynı sonucu vermeli.
          if (!this.entries.has(`server:${event.id}`)) this.put(`server:${event.id}`, { ...event, action: 'add_server' });
        } else if (event.action === 'remove_server') this.entries.delete(`server:${event.id}`);
        break;
      case 'thinking':
        if (event.active) this.put(`think:${event.targetId}`, event);
        else this.entries.delete(`think:${event.targetId}`);
        break;
      case 'knowledge_archive': break; // Anlık bir hareket; geriye durum bırakmaz.
    }
  }

  events(): OfficeEvent[] {
    return [...this.entries.values()];
  }

  /** Silip eklemek girdiyi sona taşır: karar, kendisinden önceki müdür durumundan sonra kalır. */
  private put(key: string, event: OfficeEvent): void {
    this.entries.delete(key);
    this.entries.set(key, event);
  }
}
