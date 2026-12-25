import type { OfficeEvent } from './events.ts';

export type Lang = 'tr' | 'en';

/**
 * Metinlerin aslı Türkçedir ve sözlüğün anahtarıdır; İngilizcesi karşısında durur.
 * `t('...')` ile yazılan bir metnin burada karşılığı yoksa derleme hata verir.
 */
const EN = {
  // Arayüz
  'Genel Bakış': 'Overview', 'Müdür': 'Manager', 'Departmanlar': 'Departments', 'Teknik Oda': 'Tech Room', 'Kütüphane': 'Library', 'Kahve Köşesi': 'Coffee Corner',
  'Açık oturum yok': 'No open session',
  'Henüz olay yok. Oturumda bir şey olduğunda burada görünür.': 'No events yet. Activity in your session will appear here.',
  'Demoyu durdur': 'Stop demo', 'Hız {0}x': 'Speed {0}x', 'İsim etiketleri': 'Name labels', 'sunucu': 'servers', 'aktif ajan': 'active agents',
  'Kontroller': 'Controls', 'Kamera kısayolları': 'Camera shortcuts', 'Olay akışını aç ya da kapat': 'Show or hide the event feed', 'Olay akışı': 'Event feed',
  'Büyük karar bekleniyor': 'Big decision pending', 'Kartı kapat': 'Dismiss card', 'Seçimi kapat': 'Close selection',
  'Gece mesaisi': 'Night shift', 'Gündüz': 'Day', '{0} temasına geç': 'Switch to {0} theme',
  'İzometrik': 'Isometric', 'Perspektif': 'Perspective', '{0} kamera. Değiştirmek için tıklayın.': '{0} camera. Click to change.',
  'Canlı': 'Live', 'Canlı: {0}': 'Live: {0}', 'Köprü aranıyor…': 'Looking for the bridge…', 'Canlı köprüye bağlan': 'Connect to live bridge',
  'AI Ofis açılamadı': 'AI Ofis could not open',
  // OpenChamber paneli
  'Duraklatıldı': 'Paused', 'OpenCode bekleniyor…': 'Waiting for OpenCode…',
  'Servis HTTP {0} döndü': 'The service returned HTTP {0}', 'Settings → Extensions içinden izin verin': 'Allow it in Settings → Extensions',
  'Servise ulaşılamıyor, yeniden deneniyor': 'Cannot reach the service, retrying',
  // Bölgeler
  'MÜDÜR': 'MANAGER', 'ARAŞTIRMA & PLANLAMA': 'RESEARCH & PLANNING', 'GELİŞTİRME': 'DEVELOPMENT', 'TASARIM & İÇERİK': 'DESIGN & CONTENT', 'QA & DENETİM': 'QA & REVIEW',
  'TEKNİK DEPARTMAN': 'TECH DEPARTMENT', 'KAHVE MOLASI': 'COFFEE BREAK', 'KÜTÜPHANE & ARŞİV': 'LIBRARY & ARCHIVE', 'AI OFİS': 'AI OFIS',
  'Araştırma': 'Research', 'Geliştirme': 'Development', 'Tasarım': 'Design', 'QA': 'QA',
  // Ekranlar
  'BOŞTA': 'IDLE', 'PLANLIYOR': 'PLANNING', 'GÖREV DAĞITIYOR': 'DELEGATING', 'KARAR BEKLİYOR': 'DECISION NEEDED', 'ANALİZ SÜRÜYOR': 'ANALYZING', 'ANALİZ PANOSU': 'ANALYSIS BOARD',
  'çözümleniyor…': 'resolving…', 'okunuyor: src/': 'reading: src/', 'yazılıyor: dist/': 'writing: dist/', 'bağlantı kuruldu': 'connected', 'önbellek güncel': 'cache up to date',
  'paketler denetleniyor': 'auditing packages', '128 modül işlendi': '128 modules transformed', 'denetim sürüyor…': 'checks running…', '✓ tamamlandı': '✓ done', '✗ hata ile çıktı': '✗ exited with an error',
  // Durumlar
  'Geliyor': 'Arriving', 'Masasına yürüyor': 'Walking to desk', 'Çalışıyor': 'Working', 'Düşünüyor': 'Thinking', 'Denetime gidiyor': 'Going to review', 'Denetimde': 'In review',
  'Kahveye gidiyor': 'Going for coffee', 'Kahve molasında': 'On a coffee break', 'Kütüphaneye gidiyor': 'Going to the library', 'Arşivliyor': 'Archiving', 'Yürüyor': 'Walking', 'Boşta': 'Idle', 'Ayrılıyor': 'Leaving',
  'Planlıyor': 'Planning', 'Görev dağıtıyor': 'Delegating', 'Büyük karar bekliyor': 'Waiting for a big decision',
  // Olay akışı
  'adsız': 'untitled', 'Oturum başladı: {0}': 'Session started: {0}', 'Oturum adı: {0}': 'Session name: {0}', 'Oturum bitti': 'Session ended',
  'Müdür planlıyor': 'Manager is planning', 'Müdür görev dağıtıyor': 'Manager is delegating', 'Müdür karar bekliyor': 'Manager is waiting for a decision', 'Müdür boşta': 'Manager is idle',
  '{0} katıldı ({1})': '{0} joined ({1})', 'çalışıyor': 'working', 'düşünüyor': 'thinking', 'denetimde': 'in review', 'kahve molasında': 'on a coffee break', 'kütüphaneye gidiyor': 'going to the library', 'işini bitirdi': 'finished',
  '{0} görevi aldı: {1}': '{0} took the task: {1}', 'Karar gerekli: {0}': 'Decision needed: {0}', '{0} tamamlandı': '{0} finished', '{0} hata verdi': '{0} failed',
  '{0} rafa eklendi': '{0} added to the rack', '{0} tetiklendi': '{0} triggered', '{0} raftan çıkarıldı': '{0} removed from the rack',
  '{0} düşünmeyi bitirdi': '{0} finished thinking', 'Arşive: {0}': 'To the archive: {0}',
  // Kartlar ve karakterler
  'Aktif görev': 'Current task', 'Atanmış görev yok': 'No task assigned', 'Son olay': 'Last event', 'Henüz olay yok': 'No events yet', 'Son komut': 'Last command', 'Raf yükü': 'Rack load',
  'Raf {0}, yuva {1}': 'Rack {0}, slot {1}', '%{0}': '{0}%', 'Yoğun': 'Busy', 'Boş': 'Empty', 'Müdür masası': 'Manager’s desk', 'Terminal masası': 'Terminal desk', 'Analiz istasyonu': 'Analysis station', 'Masa {0}': 'Desk {0}',
  'Oturum yöneticisi': 'Session manager', 'Yeni oturum': 'New session', 'Oturum başladı': 'Session started', 'Görev alındı: {0}': 'Task received: {0}',
  'Bash teknisyeni': 'Bash technician', 'Analiz uzmanı': 'Analysis specialist', 'Arşiv görevlisi': 'Archive clerk', 'Teknisyen': 'Technician', 'Analist': 'Analyst', 'Arşivci': 'Archivist',
  'Sunucu kurulumu: {0}': 'Server setup: {0}', 'Sisteme eklendi: {0}': 'Added to the system: {0}', 'Akıl yürütme': 'Reasoning', 'Arşivlendi: {0}': 'Archived: {0}', 'Arşivleme: {0}': 'Archiving: {0}',
  'Yeniden yapılandırıldı': 'Reconfigured', 'Kapasite dolu: yük paylaştırıldı': 'At capacity: load shared', 'Rafa takıldı': 'Mounted in the rack', 'Boşalan yuvaya takıldı': 'Mounted in a freed slot',
  // Çevirmenlerin olaylara yazdığı sabit metinler (Claude Code hook'ları ve OpenCode)
  'Oturum kapandı': 'Session closed', 'Oturum silindi': 'Session deleted', 'Yeni istek': 'New request', 'İstek değerlendiriliyor': 'Considering the request',
  'Yanıt hazır': 'Reply ready', 'API hatası': 'API error', 'Durduruldu': 'Stopped', 'Hata ile durdu': 'Stopped with an error', 'Bitti': 'Finished', 'Yarıda kaldı': 'Interrupted',
  'Bağlam sıkıştırılıyor': 'Compacting context', 'Görev bitti, mola': 'Task done, taking a break', 'Görev dağıtılıyor': 'Handing out tasks', 'Plan onay bekliyor': 'Plan awaiting approval',
  'Yanıt bekleniyor': 'Waiting for an answer', 'Reddedildi, devam': 'Denied, continuing', 'Yanıt alındı, devam': 'Answered, continuing', 'Soru kapatıldı, devam': 'Question closed, continuing', 'araç': 'tool', 'Araç': 'Tool',
  // Örnek senaryo
  'Plan çıkarılıyor': 'Drawing up a plan', 'İş parçalara ayrılıyor': 'Breaking the work down', 'Ekip kuruluyor': 'Building the team', 'Araştırma tamam, mola': 'Research done, taking a break', 'Karar verildi, devam': 'Decision made, continuing',
  'Değişiklik denetime gönderildi': 'Change sent for review', 'Ekran teslim edildi, mola': 'Screen delivered, taking a break', 'Denetimden geçti, mola': 'Passed review, taking a break',
  'Test raporu arşive': 'Test report to the archive', 'Notlar arşive': 'Notes to the archive', 'Tüm görevler tamam': 'All tasks complete', 'Oturum tamamlandı': 'Session complete',
  'Araştırmacı': 'Researcher', 'Geliştirici': 'Developer', 'Tasarımcı': 'Designer', 'Denetçi': 'Reviewer', 'Planlayıcı': 'Planner',
  'Ödeme akışını yenile': 'Rework the payment flow', 'Mevcut ödeme akışını haritala': 'Map the current payment flow', 'Uç noktalar taranıyor': 'Scanning endpoints', 'Hangi akış önce taşınmalı?': 'Which flow should move first?',
  'Yeni ödeme servisini yaz': 'Write the new payment service', 'checkout.ts düzenleniyor': 'Editing checkout.ts', 'Tekrar denemede çift çekim nasıl önlenir?': 'How do we avoid double charges on retry?',
  'Ödeme ekranını sadeleştir': 'Simplify the payment screen', 'Form düzeni hazırlanıyor': 'Laying out the form', 'İki adım tek ekrana sığar mı?': 'Do two steps fit on one screen?',
  'Kabul testlerini hazırla': 'Prepare the acceptance tests', 'Senaryolar yazılıyor': 'Writing scenarios', 'Kısmi iade durumu kapsandı mı?': 'Are partial refunds covered?',
  'Bağımlılık grafiği inceleniyor': 'Studying the dependency graph', 'Eski ödeme API’si kapatılsın mı?': 'Shut down the old payment API?',
  'Yeni servis hazır. Eski uç noktayı hâlâ iki istemci kullanıyor; kapatmak onları etkiler.': 'The new service is ready. Two clients still use the old endpoint; shutting it down affects them.',
  'Ödeme mimarisi notları': 'Payment architecture notes', 'Test raporu': 'Test report',
  'Arama deneyimini hızlandır': 'Speed up search', 'Yavaş sorguları listele': 'List the slow queries', 'Günlükler okunuyor': 'Reading logs', 'Gecikme ağdan mı, dizinden mi?': 'Is the delay the network or the index?',
  'Arama dizinini yeniden kur': 'Rebuild the search index', 'indexer.ts yazılıyor': 'Writing indexer.ts', 'Artımlı dizin yeterli mi?': 'Is an incremental index enough?',
  'Önbellek katmanını ekle': 'Add a cache layer', 'cache.ts yazılıyor': 'Writing cache.ts', 'Önbellek ne zaman geçersiz olmalı?': 'When should the cache expire?',
  'Yanıt sürelerini ölç': 'Measure response times', 'Ölçüm betiği hazırlanıyor': 'Preparing the benchmark script', 'Soğuk başlangıç ayrı ölçülmeli mi?': 'Should cold starts be measured separately?',
  'Sorgu planları karşılaştırılıyor': 'Comparing query plans', 'Dizin gece mi yeniden kurulsun?': 'Rebuild the index overnight?',
  'Yeniden kurulum 20 dakika sürüyor ve bu sırada arama sonuçları eksik görünebilir.': 'The rebuild takes 20 minutes, and search results may be incomplete meanwhile.',
  'Dizin tasarımı kararı': 'Index design decision', 'Performans ölçümleri': 'Performance measurements',
} as const;

/** Çevirmenlerin bir ayrıntının önüne koyduğu ekler: "Okuyor: app.ts". */
const PREFIXES: Record<string, string> = {
  'İzin gerekli:': 'Permission needed:', 'Okuyor:': 'Reading:', 'Yazıyor:': 'Writing:', 'Düzenliyor:': 'Editing:', 'Arıyor:': 'Searching:', 'Dosya arıyor:': 'Finding files:',
  'Sayfa okuyor:': 'Reading page:', 'Web araması:': 'Web search:', 'Beceri:': 'Skill:', 'Betik çalıştırıyor:': 'Running script:',
};

export type Text = keyof typeof EN;

let lang: Lang = 'tr';

/** Arayüz kurulmadan önce çağrılmalıdır; çizilmiş yazılar kendiliğinden değişmez. */
export function setLang(next: Lang): void { lang = next; }
export function getLang(): Lang { return lang; }

/** `tr`, `tr-TR` Türkçedir; diğer bütün diller İngilizce görür. */
export function langOf(tag: string | null | undefined): Lang { return /^tr\b/i.test(tag ?? '') ? 'tr' : 'en'; }

export function t(text: Text, ...values: (string | number)[]): string {
  const pattern: string = lang === 'en' ? EN[text] : text;
  return pattern.replace(/\{(\d)\}/g, (_, i: string) => String(values[Number(i)]));
}

/** Olayla gelen metin: bizim yazdığımız sabit bir söz ise çevrilir, kullanıcının metni olduğu gibi kalır. */
export function known(text: string): string {
  if (lang === 'tr') return text;
  if (Object.hasOwn(EN, text)) return EN[text as Text];
  const prefix = Object.keys(PREFIXES).find((p) => text === p || text.startsWith(`${p} `));
  return prefix ? PREFIXES[prefix] + text.slice(prefix.length) : text;
}

/** Olayın ekranda görünen alanlarını seçili dile çevirir. Kimlikler ve durumlar değişmez. */
export function localize(e: OfficeEvent): OfficeEvent {
  if (lang === 'tr') return e;
  const out: Record<string, unknown> = { ...e };
  for (const field of ['title', 'summary', 'label', 'role', 'command']) if (typeof out[field] === 'string') out[field] = known(out[field]);
  return out as unknown as OfficeEvent;
}
