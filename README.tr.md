# AI Ofis

[English](README.md) | **Türkçe**

Claude Code oturumunuzu, alt ajanlarınızı ve komutlarınızı 3D izometrik bir ofiste canlı gösteren Claude Code eklentisi. Harici model, font veya CDN kullanmaz.

![Gündüz ofis: ajanlar masalarında, bir teknisyen testleri çalıştırıyor](docs/ofis-gunduz.jpg)

![Gece mesaisi: Müdür karar bekliyor](docs/ofis-gece.jpg)

*Görseller, yerleşik örnek senaryodan.*

OpenChamber kullanıyorsanız: [OpenChamber için AI Ofis](https://github.com/baranbakir/ai-ofis-openchamber).

## Kur

Node.js kurulu olmalıdır.

- **Claude masaüstü uygulaması:** Mesaj kutusunun yanındaki **+** → **Plugins** → **Add marketplace** → `baranbakir/AI-Ofis`, sonra **AI Ofis**'i ekleyin.
- **Terminalde Claude Code içinde:**

  ```text
  /plugin marketplace add baranbakir/AI-Ofis
  /plugin install ai-ofis@ai-ofis
  ```

  Claude Code 2.1.275 ve sonrasında tek satır yeter: `/plugin install ai-ofis --marketplace baranbakir/AI-Ofis`

Kullanıcı kapsamında (varsayılan) kurulduğunda bütün klasörlerinizde çalışır.

## Kullan

Yeni bir oturum başlatın ve şunu yazın:

```text
/ai-ofis:ac
```

Ofis, Claude uygulamasının tarayıcı panelinde ya da varsayılan tarayıcınızda açılır. Örnek senaryoyu görmek için `/ai-ofis:ac demo` yazın.

Tarayıcınız Türkçeyse ofis Türkçe, değilse İngilizce açılır. Üstteki **EN** / **TR** düğmesi dili değiştirir ve seçiminizi hatırlar.

| Claude Code'da | Ofiste |
| --- | --- |
| İstek gönderme | Müdür planlar ve düşünür |
| Alt ajan başlatma / bitirme | Ajan gelir, görevi alır / kahve molasına çıkar |
| Bash, PowerShell | Teknisyen çalışır, sonuç terminalde görünür |
| İzin isteği, soru, plan onayı | Büyük karar uyarısı |
| MCP aracı | O sunucunun ünitesi rafa takılır ya da tetiklenir |
| Belge yazma (`.md`, `.txt` ...) | Kütüphaneye arşivlenir |
| Bağlam sıkıştırma | Analiz istasyonu çalışır |

- Her proje klasörünün kendi ofisi vardır. Aynı klasörde aynı anda açık iki oturum tek ofisi paylaşır; son başlayan öncekinin ekibini gönderir.
- İsteklerin başı, komutlar ve dosya adları ofis ekranında görünür. Bu bilgiler yalnızca `127.0.0.1` adresine gider. Ekran paylaşırken dikkat edin.
- Claude Code izin onayını ayrı bir hook ile bildirmez. Uyarı, onaylanan araç bitince ya da sıradaki adımda kalkar.
- 2.1.153 gibi eski sürümlerde `/plugin` ekranı `Interrupt` hook'u için hata gösterir. Eklenti yine çalışır; yalnızca `Esc` ile durdurma ofise yansımaz.

### Nasıl çalışır

Hook'lar olayları `127.0.0.1:43124` adresindeki küçük bir sunucuya yollar; sunucu oturumla başlar, iki saat kullanılmazsa kapanır. Port doluysa boş bir port seçilir; `AI_OFIS_PORT` ile değiştirebilirsiniz. Bir hook hata verse bile Claude Code'u durdurmaz.

## Geliştir

```powershell
npm install
npm run dev
npm run build
npm run typecheck
npm test
```

`npm run dev` arayüzü `http://127.0.0.1:5178` adresinde açar. Eklenti `plugin/` klasöründedir. `plugin/web` ve `plugin/scripts/server.mjs` üretilen dosyalardır: `src` değişince `npm run build` çalıştırıp bunları da commit edin. Yeni sürüm yayımlarken `plugin/.claude-plugin/plugin.json` içindeki `version` değerini artırın, yoksa kurulu kopyalar güncellenmez.

Depoyu yayımlamadan denemek için `claude --plugin-dir ./plugin` kullanın.

## Olay tipleri

| Tip | Alanlar |
| --- | --- |
| `session_start` | `title` |
| `session_title` | `title` (açık oturumun adını değiştirir) |
| `session_end` | `summary` |
| `manager_state` | `state`: `planning`, `delegating`, `waiting_decision`, `idle`; `label` |
| `agent_spawn` | `id`, `name`, `role`, `department`: `research`, `dev`, `design`, `qa` |
| `agent_state` | `id`, `state`: `working`, `thinking`, `qa_review`, `coffee_break`, `library`, `idle`; `label` |
| `task_delegate` | `fromId`, `toId`, `title` |
| `decision_required` | `title`, `summary` |
| `tool_bash` | `id`, `command`, `status`: `running`, `done`, `error` |
| `tool_system` | `id`, `label`, `action`: `add_server`, `pulse`, `remove_server` |
| `thinking` | `targetId`, `active`, `summary` |
| `knowledge_archive` | `id`, `title` |

Davranış notları:

- Müdürün kimliği `manager`'dır. Karakteri olmayan bir `targetId` (örneğin `tech`) analiz istasyonunda düşünür.
- `idle` alan ajan kısa süre masasında kalır ve ayrılır. Yeni bir olay gelirse geri döner.
- Karar uyarısı, `waiting_decision` dışında bir `manager_state` gelince kalkar.
- Aynı anda tek oturum gösterilir. Yeni `session_start` öncekini kapatır.

## Komutlar

| Komut | İş |
| --- | --- |
| `npm run build` | Arayüzü ve sunucuyu `plugin/` altına derler |
| `npm run bridge` | Claude Code olmadan olay denemek için köprü (port 43123) |
| `npm test` | Simülasyon, yol bulma, köprü ve JSONL testleri |
| `npm run typecheck` | TypeScript denetimi |
| `node scripts/e2e.mjs` | Tarayıcıda uçtan uca test (`npm run dev` açıkken, Chrome gerekir) |
| `node scripts/readme-shots.mjs` | `docs/` içindeki görselleri yeniden üretir (aynı koşullarla) |

## Yapı

- `src/shared`: olay şeması, oturum özeti ve çeviriler (`i18n.ts`)
- `plugin`: Claude Code eklentisi (hook'lar, `/ai-ofis:ac`, derlenmiş arayüz)
- `plugin/scripts/translate.mjs`: hook → ofis olayı çevirmeni
- `src/server`: yerel sunucu, HTTP/WebSocket köprüsü, JSONL izleyici
- `src/webview/scene`: yerleşim, mimari, ışık, tema, kamera
- `src/webview/entities`: karakterler, prop'lar, sunucu rafları, efektler
- `src/webview/simulation`: yol bulma, durum makinesi, olay yöneticisi, demo
- `src/webview/ui`: HUD, etiketler, olay akışı

Oda, kapı ya da masa eklemek için `src/webview/scene/layout.ts` yeterlidir. 3D model ve yol bulma aynı veriden üretilir.

## Kendi olaylarını gönder

Ofisi başka bir araçla denemek için `npm run bridge` ile `npm run dev` komutlarını ayrı terminallerde çalıştırın, sayfada **Canlı köprüye bağlan** düğmesine basın ve olay gönderin:

```powershell
Invoke-RestMethod http://127.0.0.1:43123/events -Method Post -InFile examples/oturum.jsonl
```

```bash
curl http://127.0.0.1:43123/events -d '{"type":"agent_spawn","id":"a1","name":"Ada","role":"Geliştirici","department":"dev"}'
```

Gövde tek bir olay, olay dizisi ya da satır satır JSON olabilir. Bir JSONL dosyasını izlemek için: `npm run bridge -- 43123 olaylar.jsonl`

## Lisans

[MIT](LICENSE). Pakete gömülü kütüphaneler [THIRD_PARTY_NOTICES.md](plugin/THIRD_PARTY_NOTICES.md) dosyasındadır.
