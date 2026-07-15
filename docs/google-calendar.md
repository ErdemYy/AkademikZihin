# Google Calendar Giden Senkronizasyonu (FAZ 6A)

Bu belge, AkademikZihin'deki ders programı, ödev ve sınav kayıtlarının kullanıcıya özel bir Google Calendar takvimine tek yönlü aktarımını açıklar. Google Calendar'dan AkademikZihin'e veri alma, iki yönlü birleştirme ve conflict çözme FAZ 6B kapsamındadır.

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

- FAZ 6A yalnız AkademikZihin'den Google'a giden senkronizasyondur.
- Google'dan gelen değişiklikleri içe alma, webhook/watch channel yönetimi ve otomatik conflict çözümü FAZ 6B'ye bırakılmıştır.
- Kullanıcının Google tarafında sildiği takvimin otomatik yeniden oluşturulması yeniden bağlantı sırasında yapılır.
- Canlı Google testi gerçek credential gerektirdiğinden CI ve varsayılan yerel testlerde çalıştırılmaz; mock doğrulaması zorunludur.
