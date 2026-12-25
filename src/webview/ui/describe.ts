import type { OfficeEvent } from '../../shared/events.ts';
import type { ActorState } from '../simulation/actor.ts';
import { DEPARTMENT_NAMES } from '../scene/layout.ts';
import type { IconName } from './icons.ts';
import { t, type Text } from '../../shared/i18n.ts';

export const STATE_NAMES: Record<ActorState, Text> = {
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
    case 'session_start': return row('flag', t('Oturum başladı: {0}', e.title ?? t('adsız')));
    case 'session_title': return row('flag', t('Oturum adı: {0}', e.title));
    case 'session_end': return row('flag', e.summary ?? t('Oturum bitti'));
    case 'manager_state': {
      const names = { planning: 'Müdür planlıyor', delegating: 'Müdür görev dağıtıyor', waiting_decision: 'Müdür karar bekliyor', idle: 'Müdür boşta' } as const;
      return row('agent', t(names[e.state]), e.state === 'waiting_decision' ? 'warn' : '');
    }
    case 'agent_spawn': return row('agent', t('{0} katıldı ({1})', e.name, t(DEPARTMENT_NAMES[e.department])));
    case 'agent_state': {
      const icons = { working: 'desk', thinking: 'bulb', qa_review: 'check', coffee_break: 'cup', library: 'book', idle: 'agent' } as const;
      const names = { working: 'çalışıyor', thinking: 'düşünüyor', qa_review: 'denetimde', coffee_break: 'kahve molasında', library: 'kütüphaneye gidiyor', idle: 'işini bitirdi' } as const;
      return row(icons[e.state], `${nameOf(e.id)}: ${e.label ?? t(names[e.state])}`);
    }
    case 'task_delegate': return row('arrow', t('{0} görevi aldı: {1}', nameOf(e.toId), e.title));
    case 'decision_required': return row('alert', t('Karar gerekli: {0}', e.title), 'warn');
    case 'tool_bash':
      if (e.status === 'running') return row('terminal', e.command);
      return row('terminal', t(e.status === 'done' ? '{0} tamamlandı' : '{0} hata verdi', e.command || e.id), e.status === 'done' ? 'ok' : 'error');
    case 'tool_system': {
      const names = { add_server: '{0} rafa eklendi', pulse: '{0} tetiklendi', remove_server: '{0} raftan çıkarıldı' } as const;
      return row('server', t(names[e.action], e.label));
    }
    case 'thinking': return row('bulb', e.active ? `${nameOf(e.targetId)}: ${e.summary ?? t('düşünüyor')}` : t('{0} düşünmeyi bitirdi', nameOf(e.targetId)));
    case 'knowledge_archive': return row('book', t('Arşive: {0}', e.title));
  }
}
