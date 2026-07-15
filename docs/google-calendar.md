# Google Calendar İki Yönlü Senkronizasyonu (FAZ 6A + 6B)

Bu belge, AkademikZihin'in oluşturduğu ayrı Google takvimindeki ders, ödev ve sınavların güvenli iki yönlü senkronizasyonunu; isteğe bağlı uygunluk hesabını ve kullanıcı kontrollü çakışma çözümünü açıklar. Kişisel Google takvimlerinin etkinlik ayrıntıları içe aktarılmaz.

## FAZ 6B mimarisi

```text
Google push ─> /api/webhooks/google-calendar ─> channel doğrulama ─> sync isteği
polling/manual ─> WF-10B ─> kısa ömürlü JWT ─> inbound gateway
inbound gateway ─> sync-state kilidi ─> events.list ─> güvenli alan karşılaştırma
WF-10C ─> watch gateway ─> yeni kanal ─> eski kanalı durdur
WF-10D ─> FreeBusy gateway ─> yalnız UTC busy blok cache'i
```

Google ve şifreli sync tokenları yalnız server katmanındadır. n8n token almaz; sadece bağlantı kimliği seçer ve workflow claim'li kısa ömürlü JWT ile gateway'i çağırır. Push bildirimi event payload'ı taşımaz ve yalnız sync tetikler. Push bildirimleri kaybolabileceğinden polling her zaman fallback olarak kalır.

### Scope modeli ve artımlı izin

- Temel outbound ve AkademikZihin takvimi inbound okuması yalnız `calendar.app.created` kullanır.
- Uygunluk özelliği kullanıcı **Uygunluk iznini ekle** eylemini seçtiğinde `calendar.freebusy` ve `calendar.calendarlist.readonly` scope'larını incremental authorization ile ister.
- Geniş `calendar` scope'u hiçbir akışta istenmez.
- Uygunluk izni reddedilirse mevcut refresh token, ayrı uygulama takvimi ve outbound senkronizasyon çalışmaya devam eder; yalnız kaynak seçimi/FreeBusy devre dışı kalır.

### Tam ve artımlı senkronizasyon

İlk çalışmada yalnız bağlantının `calendar_id` değeriyle `events.list` çağrılır. `showDeleted=true` ve `singleEvents=false` bütün sayfalarda sabittir. Bütün `nextPageToken` sayfaları başarıyla işlenmeden `nextSyncToken` kabul edilmez. Son sayfadaki token AES-256-GCM ile, state/user/connection associated data'sıyla `private.calendar_sync_state_secrets` içinde saklanır; loglara ve tarayıcıya girmez.

Artımlı çalışmada aynı sorgu parametreleri ve şifreli token kullanılır. Token bütün sayfalarda değişmeden taşınır. HTTP 410 durumunda token silinir ve state `full_sync_required` olur; mevcut yerel entity veya `calendar_events` eşlemesi silinmez. Kısmi sayfa hatasında yeni token yazılmaz. `claim_calendar_sync_state` atomik lock, `FOR UPDATE SKIP LOCKED` ve beş dakikalık stale-lock recovery uygular.

### Güvenli inbound eşleme

- Ödev: `summary` içindeki `Teslim:` öneki kaldırılarak `title`; `start.dateTime` yalnız `due_at` olur.
- Sınav: `summary` içindeki `Sınav:` öneki kaldırılarak `title`; başlangıç `exam_at`; `location` yalnız sınav konumudur.
- Tür, ağırlık, not, öncelik, açıklama, attendee ve diğer kişisel alanlar çıkarılmaz veya tahmin edilmez.
- Ders recurring master değişikliği doğrudan haftalık programa uygulanmaz; çakışma oluşturur. `recurringEventId`/`originalStartTime` taşıyan instance değişiklikleri `recurring_instance_modified` çakışmasıdır.
- Mapping yoksa recovery yalnız doğru AkademikZihin private extended property'leri, kullanıcı hash'i, entity ve özel uygulama takvimi birlikte doğrulandığında yapılır. Kişisel etkinlikler entity'ye dönüştürülmez.
- Google silmesi yerel kaydı asla otomatik silmez; `remote_deleted` çakışması üretir. Yerel silme Google'a idempotent delete olarak gönderilir.

`base_hash`, `last_local_hash`, `last_remote_hash`, `last_sync_origin` ve `sync_suppressed_until` üç yönlü karşılaştırma ve inbound→outbound döngü engellemesi sağlar. Uzak uygulama sonrası oluşabilecek outbox işi aynı güvenli hash'i taşıyorsa Google API çağrısı yapmadan tamamlanır ve `CALENDAR_LOOP_PREVENTED` semantiği uygulanır.

### Çakışma ve ETag çözümü

Çakışmalar yalnız güvenli başlık/tarih/konum snapshot'ı, hash, ETag ve neden kodu saklar. Ham Google event body saklanmaz. Türler: `both_modified`, `remote_deleted`, `local_deleted_remote_modified`, `recurring_series_modified`, `recurring_instance_modified`, `etag_mismatch`, `scope_or_access_changed`. Durumlar `open`, `resolved`, `ignored`, `expired` değerleriyle sınırlıdır.

`/settings/integrations/google-calendar/conflicts` sayfası şu açık onaylı seçenekleri sunar: AkademikZihin sürümünü kullan, Google sürümünü kullan, ikisini de koru, bağlantıyı ayır, şimdilik yoksay. Server action kullanıcıyı oturumdan türetir. Stale remote ETag yeniden kontrol edilir. Yerel sürüm seçiminde en güncel ETag ile `If-Match`; Google seçiminde yalnız güvenli alanlar; ikisini korumada yeni provider ID; ayırmada kalıcı `detached_at` kullanılır. HTTP 412 önce güncel event'i GET eder ve otomatik ezmek yerine `etag_mismatch` oluşturur.

### Push channel ve polling

Public HTTPS `GOOGLE_CALENDAR_WEBHOOK_URL` yoksa gerçek watch channel oluşturulmaz ve kart **Polling** gösterir. URL varsa WF-10C süresi yaklaşan kanalı yeniler: önce rastgele channel ID/token ile yeni kanal açılır, yalnız token SHA-256 hash'i saklanır, yeni kanal başarılı olduktan sonra eski kanal durdurulur. Webhook channel ID, token hash, resource ID ve message number'ı doğrular; tekrar veya sıra dışı numaralar ikinci kez iş üretmez. Raw header/token loglanmaz. Bildirime hızlı 204 verilir.

### Uygunluk gizliliği

CalendarList yalnız kullanıcının kaynak seçimi için takvim adı ve access role metadata'sını getirir. FreeBusy sadece seçilen en fazla 50 kaynak için çağrılır. `calendar_busy_blocks` yalnız UTC `starts_at`, `ends_at`, kısa `cache_expires_at` ve `source_hash` içerir; title, summary, description, location veya attendee kolonları yoktur. Kişisel event ayrıntısı ne loglanır ne veritabanına yazılır.

### Saklama ve hata kodları

Resolved çakışmalar 90 gün, ignored çakışmalar 30 gün, durmuş/expired watch kanalları 30 gün tutulur; busy blokları cache süresinden kısa süre sonra temizlenir. `cleanup_calendar_sync_metadata` yalnız service role tarafından çalıştırılır.

Güvenli hata kodları: `CALENDAR_SYNC_TOKEN_EXPIRED`, `CALENDAR_SYNC_PARTIAL_FAILURE`, `CALENDAR_SYNC_CONFLICT`, `CALENDAR_REMOTE_DELETED`, `CALENDAR_ETAG_MISMATCH`, `CALENDAR_WATCH_AUTH_FAILED`, `CALENDAR_WATCH_EXPIRED`, `CALENDAR_WATCH_RENEW_FAILED`, `CALENDAR_FREEBUSY_SCOPE_REQUIRED`, `CALENDAR_FREEBUSY_FAILED`, `CALENDAR_RECURRING_CONFLICT`, `CALENDAR_LOOP_PREVENTED`.

## Mimari sınır

Tarayıcı Google access/refresh tokenına, Google client secret'a, service-role anahtarına veya n8n gateway JWT secret'ına erişmez. OAuth callback ve Calendar API çağrıları yalnızca Next.js server katmanında çalışır. Tokenlar AES-256-GCM ile, kullanıcı/bağlantı/token türünü bağlayan associated data kullanılarak şifrelenir ve yalnızca `private.calendar_connection_secrets` içinde tutulur.

```text
Browser -> Next.js OAuth start/callback -> Google OAuth
CRUD -> PostgreSQL trigger -> calendar_sync_jobs (outbox)
n8n WF-10A -> kısa ömürlü JWT -> Next.js internal gateway
gateway -> token vault + Google Calendar API -> calendar_events/job sonucu
```

n8n hiçbir Google tokenı almaz. WF-10A yalnızca hazır iş kimliklerini seçer ve 60 saniyelik, issuer/audience/workflow claim'leri doğrulanan HS256 JWT ile internal gateway'i çağırır. İşin atomik claim edilmesi gateway içindeki PostgreSQL RPC'sinde yapılır; birden fazla dispatcher aynı işi seçse bile tek worker sahiplenir.

## Google Cloud kurulumu

1. Google Cloud Console'da yalnız bu uygulamanın kullanacağı bir development projesi seçin veya oluşturun.
2. **APIs & Services > Library** altında Google Calendar API'yi etkinleştirin.
3. OAuth consent screen'i yapılandırın. Uygulama development/test durumundaysa test kullanıcılarını açıkça ekleyin.
4. Yalnız `https://www.googleapis.com/auth/calendar.app.created` scope'unu ekleyin. Geniş `calendar`, `calendar.events` veya salt-okuma scope'larını eklemeyin.
5. **Credentials > Create credentials > OAuth client ID > Web application** ile web istemcisi oluşturun.
6. Yerel authorized redirect URI olarak tam olarak `http://localhost:3000/api/integrations/google-calendar/callback` değerini girin. Production için yalnız uygulamanın gerçek HTTPS origin'inde aynı callback yolunu ayrıca ekleyin.
7. Client ID ve client secret değerlerini Git'e veya `.env.example` içine yazmayın. Bunları deployment secret store'a; yerelde gerekiyorsa yalnız geçici process environment'a koyun.
8. Token şifreleme anahtarını 32 rastgele byte'tan base64url biçiminde üretin. Örnek PowerShell ifadesi değeri yalnız ekrana verir ve dosya oluşturmaz:

   ```powershell
   $bytes = New-Object byte[] 32
   [System.Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
   [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+','-').Replace('/','_')
   ```

9. Development ve production için farklı OAuth istemcileri, gateway secret'ları ve token şifreleme anahtarları kullanın. Production anahtar rotasyonu yapılırken eski key version ile yazılmış tokenları kontrollü biçimde yeniden şifrelemeden eski anahtarı kaldırmayın.

Gerçek `.env` bu depo tarafından oluşturulmaz. Alan adları ve güvenli örnekler yalnız [`.env.example`](../.env.example) içindedir.

## Bağlantı yaşam döngüsü

- `/api/integrations/google-calendar/start`, oturumu doğrular; 256-bit state ve PKCE S256 verifier üretir. Verifier şifreli, state yalnız SHA-256 hash olarak ve süreli saklanır.
- Callback state'i tek kullanımlık tüketir, code'u server-side değiştirir ve verilen scope'u kontrol eder.
- İlk bağlantıda uygulama tarafından yönetilen ayrı bir takvim oluşturulur. Yeniden yetkilendirmede mevcut takvim varsa tekrar kullanılır; silinmişse yenisi oluşturulur.
- `access_type=offline` refresh token alınmasını sağlar. `prompt=consent` ilk bağlantıda ve yeniden yetkilendirme gerektiğinde kullanılır.
- `invalid_grant` bağlantıyı `reauthorization_required` durumuna taşır. Kullanıcı yeniden bağlanana kadar işler retry döngüsünde tutulmaz.
- Bağlantıyı kaldırırken kullanıcı isterse önce uygulama takvimini Google'dan silebilir. Yerel token ciphertext'i ve bağlantı metadata'sı her durumda revoke edilir; Google silme hatası güvenli bir hata olarak gösterilir.

OAuth state kayıtları kısa ömürlüdür. Tüketilmiş veya süresi geçmiş state kayıtlarının periyodik fiziksel temizliği henüz schedule edilmemiştir; kayıtların kendisi yeniden kullanılamaz.

## Olay eşleme kuralları

- Ders programı: dönem tarihleri arasında haftalık RRULE; başlangıç/bitiş saati ve `Europe/Istanbul` timezone.
- Ödev: `due_at` çevresinde yapılandırılmış kısa zaman bloğu. `due_at` kaldırılırsa veya ödev iptal edilirse Google etkinliği silinir.
- Sınav: başlangıç zamanı ile yapılandırılmış varsayılan süre.
- Provider event ID, entity kimliğinden deterministik SHA-256 tabanlı üretilir. Insert cevabı kaybolduğunda gateway aynı ID ile GET yapıp kaydı recover eder.
- Update/delete, son bilinen ETag'i `If-Match` ile gönderir. HTTP 412 kullanıcıya conflict durumu verir; FAZ 6A Google'daki haricî değişikliği ezmez.
- 429 ve 5xx hataları sınırlı exponential backoff + jitter ile tekrar denenir. 401/`invalid_grant`, 403 ve 412 kalıcı/eylem gerektiren durumlara ayrılır.

## Outbox ve tekrar deneme

`course_schedules`, `assignments` ve `exams` mutation trigger'ları uygulama transaction'ıyla aynı transaction içinde `calendar_sync_jobs` kaydı kuyruğa alır. Kullanıcı bağlantısı yoksa akademik CRUD normal çalışır ve iş üretilmez. Unique aktif iş kısıtı aynı entity için gereksiz yığılmayı engeller; retry RPC'leri kullanıcı sahipliğini yeniden doğrular.

WF-10A her dakika hazır işleri okur. Gateway bir işi `FOR UPDATE SKIP LOCKED` kullanan RPC ile claim eder, sonucu `calendar_events` metadata'sına ve iş durumuna atomik olarak yazar. Workflow execution body saklamaz; merkezi WF-12 yalnız sanitize metadata loglar.

## Yerel mock testi

Canlı Google credential'ı olmadan iki terminal kullanın. İlk terminal:

```powershell
$env:MOCK_GOOGLE_PORT='4020'
pnpm --filter @akademikzihin/web mock:google-calendar
```

İkinci terminalde `.env.example` alanlarını yalnız process environment'a, OAuth/API base URL'lerini `http://127.0.0.1:4020` mock adreslerine ayarlayın. Ardından:

```powershell
pnpm db:start
pnpm db:reset
pnpm --filter @akademikzihin/web test:integration
$env:E2E_GOOGLE_CALENDAR_MODE='mock'
pnpm --filter @akademikzihin/web test:e2e
pnpm n8n:test:calendar-outbound
```

Mock; OAuth/PKCE, refresh rotation, `invalid_grant`, deterministik insert recovery, ETag conflict, 429, 503 ve timeout senaryolarını destekler. Request günlüğü Authorization veya token değeri saklamaz.

## Production kontrol listesi

- HTTPS origin ve callback URI birebir eşleşiyor.
- OAuth consent screen, privacy policy ve gerekli Google doğrulama durumu tamam.
- Yalnız `calendar.app.created` scope'u isteniyor.
- OAuth client secret, AES key, Supabase service role ve gateway JWT secret ayrı secret store'larda.
- n8n gateway base URL'si yalnız güvenilir ağdan erişilebilir; JWT TTL en fazla 120 saniye.
- Log/observability sistemlerinde Authorization, access token, refresh token ve client secret redaction açık.
- Backup'ların token ciphertext'ini içerdiği ve encryption key'in backup'tan ayrı saklandığı doğrulanmış.
- Alert'ler retry exhaustion, reauthorization, quota ve conflict durumlarını metadata ile izliyor; payload/token loglamıyor.

## Bilinen sınırlar

- Yerel ortamda public HTTPS webhook olmadığından canlı watch channel kurulumu yapılmaz; mock push ve polling fallback doğrulanır.
- Push teslimi Google tarafından yüzde yüz garanti edilmediği için polling devre dışı bırakılmaz.
- Recurring instance ve “this and following” değişiklikleri otomatik uygulanmaz.
- Çakışmalar otomatik çözülmez ve Google silmesi yerel kaydı otomatik silmez.
- Kullanıcının Google tarafında sildiği takvimin otomatik yeniden oluşturulması yeniden bağlantı sırasında yapılır.
- Canlı Google testi gerçek credential gerektirdiğinden CI ve varsayılan yerel testlerde çalıştırılmaz; mock doğrulaması zorunludur.
- FAZ 7 bu belgede veya uygulamada başlatılmamıştır.
