# Güvenlik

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
