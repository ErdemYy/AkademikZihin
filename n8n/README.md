# Yerel n8n

## FAZ 6B Calendar workflow'ları

Production manifest WF-10A'nın yanında WF-10B Inbound Synchronizer, WF-10C Watch Channel Manager ve WF-10D FreeBusy Refresh'i içerir. Hepsi `AkademikZihin Calendar Gateway JWT` credential'ıyla issuer/audience/sub/jti/exp/workflow claim'li kısa ömürlü HS256 JWT üretir. Workflow JSON'larında Google access/refresh/sync/channel tokenı veya Google credential'ı yoktur.

- WF-10B push/manual isteklerini ve beş dakikalık polling fallback'i tam/artımlı inbound gateway'e taşır; atomik lock gateway RPC'sindedir.
- WF-10C bağlantıları saatlik kontrol eder; gateway yalnız eksik veya yenileme eşiğindeki kanalı açar, yeni kanal başarılı olmadan eskisini durdurmaz. Public HTTPS URL yoksa polling döner.
- WF-10D yalnız uygunluk scope'ları verilmiş bağlantıları çağırır; gateway CalendarList metadata'sını ve seçili kaynakların FreeBusy aralıklarını işler.
- Üç workflow da WF-12'ye bağlıdır ve başarılı/hatalı execution body saklamaz.

Doğrulama komutları: `pnpm n8n:test:calendar-inbound`, `pnpm n8n:test:calendar-conflicts`, `pnpm n8n:test:calendar-watch`, `pnpm n8n:test:calendar-freebusy`.

## FAZ 5 Telegram workflow işletimi

Production manifest WF-00, WF-05–WF-08 ve WF-12'yi içerir. Yeni credential'lar `AkademikZihin Telegram Webhook Secret` (`httpHeaderAuth`), `AkademikZihin Telegram Bot` (`telegramApi`) ve `AkademikZihin OpenAI Parser` (`openAiApi`) adlarını kullanır. Değerler geçici 0600 JSON ile import edilir ve `finally` ile silinir.

Telegram webhook generic Webhook node üzerinde secret header ile alınır; canlı `setWebhook` ayrı typed bot komutudur. OpenAI çağrısı Responses API strict JSON Schema kullanır. Mock testte yalnız credential base URL değişir; production workflow içinde test branch yoktur.

```powershell
pnpm n8n:validate
pnpm n8n:import
pnpm n8n:activate
pnpm n8n:readiness
pnpm n8n:test
pnpm n8n:test:telegram
pnpm n8n:test:error
pnpm n8n:check-drift
```

FAZ 1, resmî `docker.n8n.io/n8nio/n8n:2.29.10` imajını yalnızca yerel geliştirme için çalıştırır. Supabase, OpenAI, Google veya Telegram credential'ı bu fazda oluşturulmaz.

## Başlatma

Gerçek secret'ı dosyaya veya komut geçmişine yazmayın. Başlatma scripti encryption key'i maskeli istemle alır ve yalnızca geçerli işlem ortamına aktarır. Key en az 32 karakter olmalıdır.

```powershell
./infrastructure/scripts/start-n8n.ps1
```

POSIX ortamında:

```sh
sh infrastructure/scripts/start-n8n.sh
```

Doğrudan kullanım: `docker compose up -d n8n`. Editör `http://localhost:5678` adresindedir.

## İlk giriş ve kimlik doğrulama

n8n v2, eski `N8N_BASIC_AUTH_*` değişkenleri yerine yerleşik kullanıcı yönetimini kullanır. İlk açılışta tarayıcıdaki owner hesabı formunu tamamlayın. Güçlü ve benzersiz parola kullanın. Owner hesabı oluşturulduktan sonra editör anonim kullanıma açık değildir.

`.env.example` içindeki eski basic auth alanları yalnızca istenen ortam sözleşmesini ve yükseltme geçmişini belgelemek için tutulur; compose bunları container'a aktarmaz.

## Durum ve durdurma

```powershell
docker compose ps
Invoke-RestMethod http://localhost:5678/healthz
./infrastructure/scripts/stop-n8n.ps1
```

Durdurma scripti kalıcı `akademikzihin_n8n_data` volume'unu silmez. Volume'u silmek tüm yerel n8n verisini yok eder ve normal durdurma işleminin parçası değildir.

## Credential ve workflow yönetimi

Credential'lar n8n'in şifreli yerel veritabanında ve Docker volume'unda tutulur; Git'e export edilmez. Credential JSON'u, API anahtarı veya gerçek webhook URL'si commit etmeyin.

Workflow'ları temiz bir durumda JSON olarak indirin veya aşağıdaki komutla ayrı dosyalara export edin:

```powershell
docker compose exec n8n n8n export:workflow --all --separate --output=/files/workflows
```

Dosyaları `n8n/workflows/WF-XX-kebab-case-name.json` standardına göre adlandırın, secret taramasından geçirin ve ardından Git'e ekleyin. Gerçek uygulama webhook'ları FAZ 4'ten önce oluşturulmaz.

## FAZ 4 güvenli workflow işletimi

Katalog `workflows/manifest.json`; production kaynakları WF-00 ve WF-12'dir. n8n 2.29.10 kullanılır. Editor yalnız `http://localhost:5678`, health endpoint `GET /healthz`'dir. Owner hesabı mevcutsa korunur; temiz CI volume'unda bootstrap scripti yalnız işlem belleğinde rastgele parola üretir.

Gerekli credential'lar:

- `AkademikZihin Webhook JWT`: JWT Auth, Passphrase, HS256, web server ile aynı geçici secret.
- `AkademikZihin Local Supabase`: Supabase API, host `N8N_SUPABASE_URL`, yalnız yerel `SECRET_KEY` veya legacy `SERVICE_ROLE_KEY`.

Credential değerleri Git, workflow JSON, ekran görüntüsü veya export içine girmez. `N8N_ENCRYPTION_KEY`, `N8N_WEBHOOK_JWT_SECRET`, `SUPABASE_URL` ve `SUPABASE_SERVICE_ROLE_KEY` yalnız process environment olmalıdır. Script gerçek `.env` oluşturmaz.

```powershell
pnpm db:start
pnpm db:reset
docker compose up -d n8n
pnpm n8n:import
pnpm n8n:activate
pnpm n8n:readiness
pnpm n8n:test
pnpm n8n:test:error
pnpm n8n:activate
pnpm n8n:check-drift
```

Import deterministic workflow/credential ID'lerini update eder; duplicate oluşturmaz. Publish açık adımdır. WF-12, gerçek 2.29.10 runtime'ın inactive Error Workflow'u çalıştırmaması nedeniyle WF-00'dan önce publish edilir. WF-TEST yalnız hata testinde publish edilir ve `finally` bloğunda unpublish edilir.

`n8n:test` aktif production WF-00 webhook'una gider. `n8n:test:error` Error Trigger'ı manuel çalıştırmaz; JWT korumalı WF-TEST production webhook'u gerçek `Stop And Error` üretir, WF-12 execution ve sanitize DB logu doğrulanır. `n8n:readiness`, health'e ek olarak WF-00/WF-12 active state, production path, JWT/Supabase referansları ve error workflow bağlantısını kontrol eder.

`n8n:export` current instance workflow'larını normalize ederek source JSON'a yazar. `n8n:check-drift` normalize runtime export ile Git kaynağını byte-equivalent karşılaştırır. Runtime URL placeholder'ı import sırasında `N8N_SUPABASE_URL` ile değiştirilir.

Compose; env access'i, community/unverified packages'ı ve file/command node'larını kapatır. Başarı ve hata execution body'leri n8n DB'de tutulmaz; rolling prune 90 gündür. Ürün log retention'ı ayrıca successful 30 gün, failed 90 gün, request/nonce 7–30 gün olarak belgelenir. Otomatik schedule cleanup sonraki fazdadır.
