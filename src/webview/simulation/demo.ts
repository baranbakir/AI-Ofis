import type { Department, OfficeEvent } from '../../shared/events.ts';

type Cue = [time: number, event: OfficeEvent];
interface CrewMember { name: string; role: string; department: Department; task: string; focus: string; thought: string }
interface Scenario {
  title: string;
  crew: [CrewMember, CrewMember, CrewMember, CrewMember];
  commands: [string, string, string, string];
  servers: string[];
  analysis: string;
  decision: { title: string; summary: string };
  archive: [string, string];
}

const SCENARIOS: Scenario[] = [
  {
    title: 'Ödeme akışını yenile',
    crew: [
      { name: 'Ada', role: 'Araştırmacı', department: 'research', task: 'Mevcut ödeme akışını haritala', focus: 'Uç noktalar taranıyor', thought: 'Hangi akış önce taşınmalı?' },
      { name: 'Kerem', role: 'Geliştirici', department: 'dev', task: 'Yeni ödeme servisini yaz', focus: 'checkout.ts düzenleniyor', thought: 'Tekrar denemede çift çekim nasıl önlenir?' },
      { name: 'Lale', role: 'Tasarımcı', department: 'design', task: 'Ödeme ekranını sadeleştir', focus: 'Form düzeni hazırlanıyor', thought: 'İki adım tek ekrana sığar mı?' },
      { name: 'Deniz', role: 'Denetçi', department: 'qa', task: 'Kabul testlerini hazırla', focus: 'Senaryolar yazılıyor', thought: 'Kısmi iade durumu kapsandı mı?' },
    ],
    commands: ['npm install', 'npm run build', 'npm test -- payments', 'git diff --stat'],
    servers: ['postgres', 'redis', 'api-gateway', 'worker', 'webhook'],
    analysis: 'Bağımlılık grafiği inceleniyor',
    decision: { title: 'Eski ödeme API’si kapatılsın mı?', summary: 'Yeni servis hazır. Eski uç noktayı hâlâ iki istemci kullanıyor; kapatmak onları etkiler.' },
    archive: ['Ödeme mimarisi notları', 'Test raporu'],
  },
  {
    title: 'Arama deneyimini hızlandır',
    crew: [
      { name: 'Mert', role: 'Planlayıcı', department: 'research', task: 'Yavaş sorguları listele', focus: 'Günlükler okunuyor', thought: 'Gecikme ağdan mı, dizinden mi?' },
      { name: 'Selin', role: 'Geliştirici', department: 'dev', task: 'Arama dizinini yeniden kur', focus: 'indexer.ts yazılıyor', thought: 'Artımlı dizin yeterli mi?' },
      { name: 'Can', role: 'Geliştirici', department: 'dev', task: 'Önbellek katmanını ekle', focus: 'cache.ts yazılıyor', thought: 'Önbellek ne zaman geçersiz olmalı?' },
      { name: 'Naz', role: 'Denetçi', department: 'qa', task: 'Yanıt sürelerini ölç', focus: 'Ölçüm betiği hazırlanıyor', thought: 'Soğuk başlangıç ayrı ölçülmeli mi?' },
    ],
    commands: ['docker compose up -d', 'node scripts/reindex.js', 'npm run bench', 'git log --oneline -5'],
    servers: ['search-1', 'search-2', 'cache', 'queue', 'metrics', 'proxy'],
    analysis: 'Sorgu planları karşılaştırılıyor',
    decision: { title: 'Dizin gece mi yeniden kurulsun?', summary: 'Yeniden kurulum 20 dakika sürüyor ve bu sırada arama sonuçları eksik görünebilir.' },
    archive: ['Dizin tasarımı kararı', 'Performans ölçümleri'],
  },
];

export const DEMO_LENGTH = 104;

/** Bir demo turunun olay çizelgesi (saniye, 1x hızda). */
export function demoTimeline(round: number): Cue[] {
  const s = SCENARIOS[round % SCENARIOS.length];
  const id = (i: number) => `demo-${round}-a${i}`;
  const cues: Cue[] = [];
  const at = (t: number, event: OfficeEvent) => { cues.push([t, event]); };
  const bash = (n: number, start: number, length: number, status: 'done' | 'error' = 'done') => {
    const base = { type: 'tool_bash', id: `demo-${round}-b${start}`, command: s.commands[n] } as const;
    at(start, { ...base, status: 'running' });
    at(start + length, { ...base, status });
  };
  const think = (targetId: string, start: number, length: number, summary: string) => {
    at(start, { type: 'thinking', targetId, active: true, summary });
    at(start + length, { type: 'thinking', targetId, active: false });
  };
  const server = (i: number, t: number, action: 'add_server' | 'pulse' | 'remove_server') => {
    at(t, { type: 'tool_system', id: `demo-${round}-s${i}`, label: s.servers[i], action });
  };

  at(0, { type: 'session_start', title: s.title });
  at(0.8, { type: 'manager_state', state: 'planning', label: 'Plan çıkarılıyor' });
  think('manager', 2.5, 5, 'İş parçalara ayrılıyor');

  at(8, { type: 'manager_state', state: 'delegating', label: 'Ekip kuruluyor' });
  s.crew.forEach((m, i) => {
    at(8.5 + i * 1.6, { type: 'agent_spawn', id: id(i), name: m.name, role: m.role, department: m.department });
    at(13.5 + i * 1.5, { type: 'task_delegate', fromId: 'manager', toId: id(i), title: m.task });
    at(20 + i * 1.3, { type: 'agent_state', id: id(i), state: 'working', label: m.focus });
  });

  server(0, 17, 'add_server');
  bash(0, 21, 9);
  server(1, 24, 'add_server');
  think(id(1), 28, 7, s.crew[1].thought);
  server(2, 30, 'add_server');
  bash(1, 32, 9);
  think('tech', 34, 12, s.analysis);
  think(id(0), 37, 6, s.crew[0].thought);
  server(3, 39, 'add_server');
  at(40, { type: 'knowledge_archive', id: `demo-${round}-k0`, title: s.archive[0] });
  bash(2, 43, 6, 'error');
  think(id(2), 44, 6, s.crew[2].thought);
  server(0, 46, 'pulse');

  at(50, { type: 'decision_required', ...s.decision });
  at(51, { type: 'agent_state', id: id(0), state: 'coffee_break', label: 'Araştırma tamam, mola' });
  bash(2, 53, 8);
  server(4, 55, 'add_server');
  think(id(3), 56, 6, s.crew[3].thought);
  at(62, { type: 'manager_state', state: 'delegating', label: 'Karar verildi, devam' });

  at(64, { type: 'agent_state', id: id(1), state: 'qa_review', label: 'Değişiklik denetime gönderildi' });
  at(66, { type: 'agent_state', id: id(2), state: 'coffee_break', label: 'Ekran teslim edildi, mola' });
  bash(3, 68, 6);
  s.servers.forEach((_, i) => { if (i < 4) server(i, 70 + i * 0.6, 'pulse'); });
  if (s.servers[5]) server(5, 72, 'add_server');
  at(76, { type: 'agent_state', id: id(1), state: 'coffee_break', label: 'Denetimden geçti, mola' });
  at(78, { type: 'agent_state', id: id(3), state: 'library', label: 'Test raporu arşive' });
  at(79, { type: 'agent_state', id: id(0), state: 'library', label: 'Notlar arşive' });
  at(81, { type: 'knowledge_archive', id: `demo-${round}-k1`, title: s.archive[1] });
  server(3, 84, 'remove_server');
  at(86, { type: 'manager_state', state: 'idle', label: 'Tüm görevler tamam' });
  at(94, { type: 'session_end', summary: 'Oturum tamamlandı' });

  return cues.sort((a, b) => a[0] - b[0]);
}

/** Çizelgeyi simülasyon zamanıyla oynatır, bitince sıradaki senaryoya geçer. */
export class DemoPlayer {
  running = false;
  private round = 0;
  private time = 0;
  private cues: Cue[] = [];
  private emit: (event: OfficeEvent) => void;

  constructor(emit: (event: OfficeEvent) => void) { this.emit = emit; }

  start(): void {
    this.running = true;
    this.load();
  }

  stop(): void { this.running = false; this.cues = []; }

  update(dt: number): void {
    if (!this.running) return;
    this.time += dt;
    while (this.running && this.cues.length && this.cues[0][0] <= this.time) this.emit(this.cues.shift()![1]);
    if (this.time >= DEMO_LENGTH) { this.round++; this.load(); }
  }

  private load(): void {
    this.time = 0;
    this.cues = demoTimeline(this.round);
  }
}
