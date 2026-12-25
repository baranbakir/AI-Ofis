import type { OfficeEvent } from '../../shared/events.ts';
import type { ActorState } from '../simulation/actor.ts';
import { DEPARTMENT_NAMES } from '../scene/layout.ts';
import type { IconName } from './icons.ts';

export const STATE_NAMES: Record<ActorState, string> = {
  SPAWNING: 'Geliyor',
  WALKING_TO_DESK: 'Masasına yürüyor',
  WORKING: 'Çalışıyor',
  THINKING: 'Düşünüyor',
  WALKING_TO_QA: 'Denetime gidiyor',
  QA_REVIEW: 'Denetimde',
  WALKING_TO_COFFEE: 'Kahveye gidiyor',
  COFFEE_BREAK: 'Kahve molasında',
  WALKING_TO_LIBRARY: 'Kütüphaneye gidiyor',
  ARCHIVING: 'Arşivliyor',
  WALKING: 'Yürüyor',
  IDLE: 'Boşta',
  DESPAWNING: 'Ayrılıyor',
};

export type Tone = '' | 'warn' | 'error' | 'ok';

/** Olay akışındaki tek satır. */
export function describe(e: OfficeEvent, nameOf: (id: string) => string): { icon: IconName; text: string; tone: Tone } {
  const row = (icon: IconName, text: string, tone: Tone = '') => ({ icon, text, tone });
  switch (e.type) {
    case 'session_start': return row('flag', `Oturum başladı: ${e.title ?? 'adsız'}`);
    case 'session_title': return row('flag', `Oturum adı: ${e.title}`);
    case 'session_end': return row('flag', e.summary ?? 'Oturum bitti');
    case 'manager_state': {
      const names = { planning: 'planlıyor', delegating: 'görev dağıtıyor', waiting_decision: 'karar bekliyor', idle: 'boşta' };
      return row('agent', `Müdür ${names[e.state]}`, e.state === 'waiting_decision' ? 'warn' : '');
    }
    case 'agent_spawn': return row('agent', `${e.name} katıldı (${DEPARTMENT_NAMES[e.department]})`);
    case 'agent_state': {
      const icons = { working: 'desk', thinking: 'bulb', qa_review: 'check', coffee_break: 'cup', library: 'book', idle: 'agent' } as const;
      const names = { working: 'çalışıyor', thinking: 'düşünüyor', qa_review: 'denetimde', coffee_break: 'kahve molasında', library: 'kütüphaneye gidiyor', idle: 'işini bitirdi' };
      return row(icons[e.state], `${nameOf(e.id)}: ${e.label ?? names[e.state]}`);
    }
    case 'task_delegate': return row('arrow', `${nameOf(e.toId)} görevi aldı: ${e.title}`);
    case 'decision_required': return row('alert', `Karar gerekli: ${e.title}`, 'warn');
    case 'tool_bash':
      if (e.status === 'running') return row('terminal', e.command);
      return row('terminal', `${e.command || e.id} ${e.status === 'done' ? 'tamamlandı' : 'hata verdi'}`, e.status === 'done' ? 'ok' : 'error');
    case 'tool_system': {
      const names = { add_server: 'rafa eklendi', pulse: 'tetiklendi', remove_server: 'raftan çıkarıldı' };
      return row('server', `${e.label} ${names[e.action]}`);
    }
    case 'thinking': return row('bulb', e.active ? `${nameOf(e.targetId)}: ${e.summary ?? 'düşünüyor'}` : `${nameOf(e.targetId)} düşünmeyi bitirdi`);
    case 'knowledge_archive': return row('book', `Arşive: ${e.title}`);
  }
}
