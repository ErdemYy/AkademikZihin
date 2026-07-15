# Yerel Geliştirme

## FAZ 6B anahtarsız Google Calendar testi

`docs/google-calendar.md` içindeki mock sunucu OAuth, pagination/nextSyncToken, cancelled, 410, remote modify/delete, ETag 412, recurring master/instance, watch/stop/push ve FreeBusy davranışlarını canlı credential olmadan sağlar. Gerçek `.env` oluşturmayın; 32-byte base64url encryption key ile OAuth/client/gateway alanlarını yalnız process environment'a verin. `GOOGLE_CALENDAR_WEBHOOK_URL` boş bırakılırsa beklenen yerel mod polling'dir; canlı channel kurulmaz.

Temel komutlar: `pnpm db:reset`, `pnpm db:test`, `pnpm --filter @akademikzihin/web test`, `test:integration`, `E2E_GOOGLE_CALENDAR_MODE=mock test:e2e`, `pnpm n8n:test:calendar-{outbound,inbound,conflicts,watch,freebusy}` ve `pnpm n8n:check-drift`.

## FAZ 5 anahtarsız entegrasyon testi

İlk terminalde `MOCK_INTEGRATION_PORT=4010` ile `pnpm --filter @akademikzihin/telegram-bot mock:start` çalıştırın. İkinci terminalde geçici process secretları ve `TELEGRAM_API_BASE_URL=http://host.docker.internal:4010`, `OPENAI_API_BASE_URL=http://host.docker.internal:4010/v1` tanımlayın. Gerçek `.env` oluşturmayın.

Sonra `pnpm n8n:import`, `pnpm n8n:activate`, `pnpm n8n:readiness`, `pnpm n8n:test:telegram` ve `pnpm n8n:check-drift` çalıştırılır. Canlı webhook için public HTTPS ve ayrı development botu gerekir.

## Amaç

Bu belge FAZ 1 monoreposunu Windows PowerShell ve POSIX shell üzerinde kurma, çalıştırma ve doğrulama adımlarını açıklar.

## Sürüm sözleşmesi

| Araç | Proje sürümü | Yerel doğrulanan sürüm |
| --- | --- | --- |
| Node.js | 24.18.0 LTS | 24.14.0 |
| pnpm | 11.13.0 | 11.13.0 |
| Flutter | 3.41.1 stable | 3.41.1 stable |
| Dart | 3.11.0 | 3.11.0 |
| Docker | Uyumlu güncel sürüm | 29.5.3 |
| Docker Compose | Compose v2+ | 5.1.4 |
| n8n | 2.29.10 | Docker imajı |
| Supabase CLI | 2.109.1 | 2.109.1 |
| PostgreSQL | 17 | 17.6 (Supabase image 17.6.1.143) |

Node 24 LTS seçilmiştir. `.nvmrc` ve `.node-version` aynı hedefi gösterir; `packageManager` alanı pnpm sürümünü sabitler.

## İlk kurulum

```powershell
corepack enable
corepack prepare pnpm@11.13.0 --activate
pnpm install
Set-Location apps/mobile
flutter pub get
Set-Location ../..
```

POSIX:

```sh
corepack enable
corepack prepare pnpm@11.13.0 --activate
pnpm install
(cd apps/mobile && flutter pub get)
```

## Ortam doğrulaması

Node uygulamalarının güvenli yerel komutları APP değişkenlerini işlem ortamına ekler. Doğrudan kontrol:

```powershell
pnpm check:env
```

n8n kontrolü secret değerini hiçbir zaman yazdırmaz:

```powershell
./infrastructure/scripts/check-environment.ps1 -Target n8n
```

Eksik veya kısa encryption key durumunda yalnızca alan adı raporlanır.

## Web ve bot

```powershell
pnpm dev:web  # http://localhost:3000
pnpm dev:bot  # yalnızca güvenli başlangıç mesajı
```

Her iki komut önce ortak paketleri derler. Bot bu fazda Telegram tokenı okumaz.

## Flutter

```powershell
Set-Location apps/mobile
flutter devices
flutter run
```

Android için çalışan emülatör/cihaz ve Android SDK gerekir. iOS yalnızca macOS üzerinde Xcode ve Simulator/cihaz ile çalıştırılabilir.

## n8n

```powershell
./infrastructure/scripts/start-n8n.ps1
docker compose ps n8n
Invoke-RestMethod http://localhost:5678/healthz
./infrastructure/scripts/stop-n8n.ps1
```

POSIX karşılıkları `start-n8n.sh`, `check-environment.sh` ve `stop-n8n.sh` dosyalarıdır. Ayrıntılı export/credential kuralları [`../n8n/README.md`](../n8n/README.md) içindedir.

## Supabase

Docker Desktop çalışırken kökten:

```powershell
pnpm db:start
pnpm db:status
pnpm db:reset
pnpm db:lint
pnpm db:test
pnpm db:types
pnpm db:stop
```

`db:reset`, migration'ları boş veritabanına yeniden uygular ve veri kaybına yol açar; yalnızca yerel geliştirme için kullanın. Yerel Studio `http://127.0.0.1:54323`, API `http://127.0.0.1:54321`, PostgreSQL `127.0.0.1:54322` ve Mailpit `http://127.0.0.1:54324` adresindedir.

`supabase status` yerel geliştirme anahtarlarını gösterir. Bunları yalnızca process environment veya Git tarafından ignore edilen kişisel `.env.local` içinde kullanın; bu proje otomatik `.env` oluşturmaz. Uzak proje ref'i veya access token bu fazda depoya yazılmaz.

Supabase CLI portları Docker tarafından tüm host arayüzlerine yayınlanabilir. Yığını yalnızca güvenilir yerel ağda çalıştırın, firewall'u kapatmayın ve kullanmadığınızda `pnpm db:stop` ile durdurun.

## Test ve build

```powershell
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm db:verify
docker compose config
```

`docker compose config` için `N8N_ENCRYPTION_KEY` işlem ortamında bulunmalıdır. Testlerde geçici ve yalnızca o işlemde yaşayan bir değer kullanılabilir; dosyaya yazmayın.

## Sorun giderme

- Engine hatasında Node ve pnpm sürümlerini bu belgedeki değerlerle eşleştirin.
- Docker komutu var fakat bağlantı hatası veriyorsa Docker Desktop daemon'ını başlatın.
- Port 3000 veya 5678 doluysa ilgili işlemi durdurun; n8n portu işlem ortamındaki `N8N_PORT` ile değiştirilebilir.
- 54320–54324 portları doluysa Supabase başlamaz; `pnpm db:status` ve `docker ps` ile çakışan yerel yığını bulun.
- iOS build/test işlemlerini Windows üzerinde çalıştırmayı beklemeyin; Flutter widget testleri platform bağımsızdır.

## FAZ 3 web çalışma ortamı

`pnpm dev:web`, yerel Supabase durumunu okuyup URL ve anon anahtarını yalnızca Next.js alt sürecine aktarır. Gerçek `.env` veya `.env.local` oluşturmaz. Auth akışları için Auth, PostgREST, gateway ve Mailpit servisleri açık olmalıdır.

```powershell
pnpm db:start
pnpm db:reset
pnpm dev:web
pnpm --filter @akademikzihin/web test:integration
pnpm --filter @akademikzihin/web test:e2e
```

Şifre sıfırlama e-postasını `http://127.0.0.1:54324` üzerinden açın. Testlerden sonra kullanıcı cleanup otomatik yapılır; Supabase servisleri bilinçli olarak geliştirici için açık kalır ve `pnpm db:stop` ile kapatılır.

## FAZ 4 n8n entegrasyonunu çalıştırma

Gerçek `.env` oluşturmayın. `N8N_ENCRYPTION_KEY` ve `N8N_WEBHOOK_JWT_SECRET` değerlerini yalnız process environment'a, en az 32 karakterle verin. `N8N_SUPABASE_URL` container'dan host Supabase'e erişen `http://host.docker.internal:54321` değeridir. Yerel Supabase server secret'ı `supabase status -o env` içindeki yeni `SECRET_KEY` veya eski `SERVICE_ROLE_KEY` alanından yalnız işlem belleğine alınır.

```text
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

`n8n:import` önce source JSON'u tarar, geçici credential dosyası oluşturur, import eder ve dosyayı siler. Aynı deterministic workflow/credential ID'leri yeniden kullanıldığı için tekrar import duplicate oluşturmaz. `activate`, n8n 2.29.10 `publish:workflow` komutuyla WF-12 ve WF-00'ı publish eder, container'ı restart eder ve production webhook'un güvenli auth cevabını bekler.
