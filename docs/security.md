# Güvenlik

## FAZ 8 planlama güvenliği

- AI çıktısı güvenilir veri değildir; server validator ve atomik persist RPC sahiplik/zaman/çakışma kurallarını yeniden uygular.
- Plan onaysız active olamaz ve Calendar outbox yalnız `approve_own_study_plan` içinde üretilir.
- Composite FK başka kullanıcının course/assignment/exam kaynağını plan görevine bağlamayı reddeder.
- FreeBusy yalnız başlangıç/bitiş aralığıdır; planlayıcı takvim event ayrıntısı almaz.

## FAZ 7 bildirim güvenliği

- FCM tokenı SHA-256 hash + AES-256-GCM zarfı olarak private şemada tutulur; authenticated rol token RPC'lerini çalıştıramaz.
- Flutter oturumu Android Keystore/iOS Keychain destekli secure storage içinde tutulur; mobil bearer token yalnız push cihaz kayıt gateway'ine gönderilir ve loglanmaz.
- E-posta/Firebase private key ve Notification Gateway JWT secret browser'a veya workflow JSON'una girmez.
- Kanal idempotency, atomik claim, bounded retry ve invalid-token revoke uygulanır.
- HTML bildirim içeriği escapedir; provider logları token, adres veya kişisel body içermez.

## FAZ 6B Google OAuth, sync ve uygunluk güvenliği

- Authorization Code + PKCE S256 kullanılır; state 256-bit, tek kullanımlık, süreli ve veritabanında yalnız hash olarak aranır.
- Yalnız `calendar.app.created` scope'u istenir. OAuth client secret ve token exchange tarayıcıya taşınmaz.
- Access/refresh tokenları AES-256-GCM ile random IV, authentication tag, key version ve user/connection/token associated data kullanılarak `private` şemada saklanır.
- Supabase service role yalnız server-only admin client'tadır. Browser bundle'a `GOOGLE_*` secret, service role veya gateway JWT secret aktarılmaz.
- n8n Google tokenı görmez; internal gateway kısa ömürlü HS256 JWT'nin algorithm, issuer, audience, expiry, subject, JTI ve workflow claim'lerini doğrular.
- Google hata gövdeleri, Authorization header'ı ve tokenlar loglanmaz. Kullanıcı yalnız allowlist hata kodu ve güvenli Türkçe mesaj görür.
- ETag `If-Match` haricî değişikliğin sessizce ezilmesini engeller. 412 conflict otomatik overwrite edilmez.
- Development/production OAuth istemcileri, encryption key'leri ve gateway secret'ları ayrıdır. Encryption key backup'tan ayrı saklanır.
- `nextSyncToken` ayrı associated data ile AES-256-GCM şifrelenir; public tabloda yalnız token mevcut bayrağı bulunur.
- Uygunluk izni incremental ve kullanıcı eylemlidir; yalnız `calendar.freebusy` + `calendar.calendarlist.readonly` eklenir. Reddetme `calendar.app.created` outbound akışını bozmaz.
- Watch raw channel tokenı hiç saklanmaz; yalnız SHA-256 hash'i vardır. Push channel ID + token hash + resource ID doğrular, message number'ı yalnız replay/idempotency sinyali olarak kullanır ve ham header loglamaz.
- Kişisel takvim event body'leri okunmaz. CalendarList yalnız ad/access role; FreeBusy yalnız UTC busy aralığı verir. Cache şemasında kişisel event içerik kolonu yoktur.
- Inbound yalnız dedicated calendar ve doğrulanmış extended property mapping'lerinde güvenli alanları işler. Remote delete yerel silme yapmaz; recurring instance/program değişikliği açık çakışmadır.
- Çakışma tablosu browser'a doğrudan update vermez. Server action user ID'yi oturumdan türetir ve Google ETag'i çözümden hemen önce yeniden doğrular.

## FAZ 5 Telegram ve AI güvenliği

- Webhook `X-Telegram-Bot-Api-Secret-Token` credential ile doğrulanır.
- Link ve callback tokenları kriptografik rastgele üretilir; PostgreSQL yalnız SHA-256 hash saklar.
- Bağlantı private `/start` ile `pending`, web oturum sahibinin açık onayıyla `active` olur. Grup chat reddedilir.
- `update_id` primary key ve pending action source unique constraint çift AI/entity üretimini engeller. Callback çözümü `FOR UPDATE` ve kısa transaction kullanır.
- Browser bağlantı tablolarını yazamaz; update, pending action ve AI metadata tablolarını okuyamaz. Service RPC execute izinleri authenticated/anon rollerinden kaldırılmıştır.
- Model yalnız strict akademik görev JSON'u üretir; araç, Supabase credential'ı veya DB erişimi yoktur. Belirsiz/refusal/geçersiz çıktı entity oluşturmaz.
- Kullanıcı başına saatlik AI sınırı 20'dir. Raw Telegram mesajı ve raw AI prompt/response DB'de tutulmaz; yalnız hash ve güvenli metadata saklanır.
- Bot/webhook/OpenAI/service-role secretları, authorization/cookie, link/callback tokenları ve ham içerik loglanmaz; n8n execution save kapalıdır ve WF-12 maskeleme yapar.

## Amaç

Bu belge proje boyunca korunacak asgari güvenlik kurallarını kaydeder. Ayrıntılı tehdit modeli FAZ 17'de geliştirilecektir.

## Secret yönetimi

- Anahtar, token, parola, OAuth client secret, private key ve gerçek webhook adresleri Git'e eklenmez.
- Depoda yalnızca boş veya güvenli örnek değerlerden oluşan `.env.example` tutulur.
- `.env` ve türevleri `.gitignore` ile dışlanır; `.env.example` özellikle sürümlenebilir bırakılır.
- Supabase service role anahtarı, n8n encryption key ve uygulama encryption key istemci koduna aktarılmaz.
- Loglara veya hata mesajlarına secret ve gereksiz kişisel veri yazılmaz.

## Yetkilendirme

- Supabase RLS tüm kullanıcı tablolarında zorunludur.
- Kullanıcı kimliği istemciden gelen serbest bir `user_id` değerine güvenilerek belirlenmez.
- Storage yolları ve politikaları kullanıcı izolasyonunu korur.
- Google OAuth kapsamları minimum yetkiyle seçilir.

## FAZ 2 Supabase kontrolleri

- `profiles`, `courses`, `course_schedules`, `assignments`, `exams` ve `notification_preferences` tablolarında RLS hem etkin hem `FORCE ROW LEVEL SECURITY` durumundadır.
- `anon` rolünün kişisel tablolarda hiçbir tablo yetkisi yoktur. `authenticated` yalnızca ürün akışının gerektirdiği işlemleri alır; profil ve bildirim tercihi ekleme/silme istemciye kapalıdır.
- RLS politikaları `auth.uid()` ile sahipliği doğrular; update politikalarında hem `USING` hem `WITH CHECK` bulunur.
- Ders ilişkilerindeki composite foreign key, BOLA/IDOR riskini yalnızca RLS'ye bırakmaz.
- Auth provisioning fonksiyonları exposed `public` yerine `private` şemadadır, sabit boş `search_path` kullanır ve `PUBLIC`, `anon`, `authenticated` execute yetkileri kaldırılmıştır.
- Auth trigger'ında `SECURITY DEFINER` yalnızca `auth.users` olayından public kaydı oluşturmak için kullanılır. Diğer trigger'lar `SECURITY INVOKER` çalışır.
- `raw_user_meta_data` yetkilendirme için kullanılmaz. Yalnızca görüntülenecek `full_name` alanı, kırpılmış ve 100 karakterle sınırlandırılmış biçimde profile kopyalanır.
- Service role RLS'yi aşar; sadece güvenilir sunucu/otomasyon ortamında bulunabilir ve hiçbir browser bundle'ına eklenmez.
- Yeni Supabase Data API davranışı nedeniyle erişim migration içinde explicit `GRANT` ile tanımlanır; varsayılan auto-exposure'a güvenilmez.

Bilinen risk: Auth trigger'ı aynı transaction'da çalıştığı için şema uyumsuzluğu kayıt olmayı engelleyebilir. Bu nedenle pgTAP profil zincirini gerçek `auth.users` insert'iyle test eder ve her migration sonrası `db reset` zorunludur.

Yerel Supabase CLI servisleri Docker Desktop üzerinde varsayılan olarak `0.0.0.0` portlarına yayınlanır. Varsayılan yerel anahtarlar üretim güvenliği sağlamaz; geliştirme yığını güvenilmeyen ağda çalıştırılmamalı, işletim sistemi firewall'u etkin tutulmalı ve iş bitince `pnpm db:stop` kullanılmalıdır.

## Girdi ve entegrasyon güvenliği

- Form, API, Telegram, webhook, dosya ve AI çıktıları güven sınırlarında doğrulanır.
- Dosya türü ve boyutu hem istemci hem sunucu tarafında kontrol edilir; virüs taraması için entegrasyon noktası ayrılır.
- n8n webhook'ları doğrulama, zaman damgası/replay koruması, rate limit ve idempotency olmadan açılmaz.
- Kritik veya belirsiz AI çıktısı kullanıcı onayı olmadan kalıcı işlem başlatmaz.

## FAZ 0 kontrolü

- [x] Gerçek `.env` oluşturulmadı.
- [x] `.env.example` yalnızca değişken sözleşmesi içeriyor.
- [x] Secret dosya desenleri Git ignore listesinde.
- [x] RLS ve webhook doğrulama ilkeleri ADR ve belgelerde kayıtlı.
- [x] FAZ 1 sonunda yaygın secret desenleriyle yerel depo taraması yapıldı.
- [x] FAZ 2 pgTAP testleri iki kullanıcı ve anon rolüyle RLS izolasyonunu doğruluyor.
- [ ] Otomatik secret taraması — güvenlik sertleştirme fazında CI'a eklenecek.

## FAZ 3 web kontrolleri

- Browser'a yalnızca Supabase anon/publishable anahtarı gider; service role üretim kodu veya browser bundle'ında kullanılmaz. Test service role değeri yerel CLI'dan yalnızca Node test sürecine alınır.
- Her server action FormData'yı Zod ile doğrular, oturum kullanıcısını `getUser()` ile alır ve `user_id` form alanını kabul etmez.
- Ders ilişkileri servis katmanında sahiplik sorgusuyla, veritabanında RLS ve composite foreign key ile korunur.
- Login yönlendirmesi sabit allowlist'ten geçirilir; şema dışı ve protokollü değerler reddedilir.
- Supabase/PostgreSQL hata kodları Türkçe güvenli mesajlara eşlenir; SQL, tablo ve politika ayrıntısı arayüze taşınmaz.
- Server-only sorgu modülleri `server-only` işaretlidir. HTML içerik için `dangerouslySetInnerHTML` kullanılmaz.
- Server action/cookie modeli aynı site cookie ve Next.js origin kontrolüne dayanır; dış mutation endpoint'i eklenmemiştir.
- Tüm route'larda `nosniff`, frame engeli, sıkı referrer ve kamera/mikrofon/konum izin politikası başlıkları uygulanır.

## FAZ 4 n8n güvenlik kontrolleri

- n8n editor yalnız `127.0.0.1:5678` üzerinde yayınlanır; encryption key zorunludur, telemetry/personalization ve community packages kapalıdır.
- Code node ve expression'ların ortam değişkenlerine erişimi `N8N_BLOCK_ENV_ACCESS_IN_NODE=true` ile engellenir. Execute Command, Local File Trigger ve Read/Write Files node'ları yüklenmez.
- Webhook credential passphrase + yalnız HS256 kullanır. Token `iss`, `aud`, `sub`, `jti`, `iat`, `nbf`, `exp`, `workflow`, `schema_version` claim'lerini taşır; varsayılan TTL 60, üst sınır 120 saniyedir.
- `issuedAt` en fazla 120 saniye geçmiş ve 30 saniye gelecek farkıyla kabul edilir. Her HTTP denemesi UUID nonce taşır; bütün nonce geçmişi private tabloda unique tutulur.
- Canonical payload; sıralı object anahtarları, korunmuş array sırası ve `undefined` alanların çıkarılmasıyla JSON'a çevrilir. Hash girdisi operation + schema version + user ID + payload, algoritma SHA-256'dır.
- Supabase server key yalnız n8n şifreli credential store'a çalışma anında import edilir. Credential JSON `.runtime` altında `0600` oluşturulur, importtan sonra silinir ve Git tarafından ignore edilir.
- WF-12 nested object/array alanlarında authorization, cookie, token, API key, secret, password, service role, private key ve JWT isimlerini büyük/küçük harften bağımsız maskeler; uzun stringleri 500 karakterde sınırlar.
- n8n success/error execution body'leri kalıcı saklanmaz; Postgres tanılama logu güvenli ve sınırlı alanları tutar.
- CI gerçek veya uzak secret kullanmaz; her koşuda geçici encryption/JWT/owner değerleri üretir ve test volume'unu siler.
