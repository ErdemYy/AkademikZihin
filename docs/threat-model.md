# AkademikZihin Tehdit Modeli

## Kapsam ve güven sınırları

Bu model web, Flutter, Supabase, Storage, n8n ve üçüncü taraf sağlayıcılar arasındaki
kimlik, veri ve otomasyon sınırlarını kapsar. Browser ve mobil istemci güvenilir kabul
edilmez. `service_role`, OAuth/IMAP tokenları, şifreleme anahtarları ve internal JWT
secret'ları yalnız sunucu/n8n çalışma ortamında bulunur.

| Varlık / yüzey | Tehdit | Etki | Olasılık | Mevcut kontrol | Eksik kontrol | Kalan risk |
|---|---|---:|---:|---|---|---|
| Supabase Auth ve session | Çalınmış refresh token, brute force | Yüksek | Orta | `getUser()`, HttpOnly cookie, global sign-out, hassas işlemlerde yeniden doğrulama, merkezi rate limit | Auth sağlayıcı dashboard limitleri ortam bazında ayrıca ayarlanmalı | Kullanıcı cihazındaki malware oturumu ele geçirebilir |
| RLS ve RPC | IDOR, service RPC'ye tarayıcı erişimi | Kritik | Orta | Bütün public tablolarda RLS; hassas tablolarda FORCE RLS; explicit grant; `PUBLIC EXECUTE` revoke; user filtreli claim RPC'leri | Geçmiş Data API RPC'leri public şemada `SECURITY DEFINER` kalıyor | Yanlış yeni policy/RPC regresyonu CI denetimine bağımlı |
| Storage | Path traversal, başka kullanıcı objesi | Yüksek | Orta | Kullanıcı klasörü policy'si, private bucket, dosya adı/MIME/magic kontrolü, export için yalnız service erişimi | Zararlı içerik AV taraması yok | Geçerli görünen kötü amaçlı PDF/Office içeriği |
| n8n webhook | Forged/replay JWT, payload log sızıntısı | Kritik | Orta | Kısa ömürlü JWT, issuer/audience/workflow/jti doğrulama, Telegram header secret, execution payload retention `none`, WF-12 redaction | Merkezi dağıtık replay deposu her webhook ailesinde aynı düzeyde değil | Geçerlilik penceresi içinde ele geçirilen token |
| Telegram bot | Sahte update, link token ele geçirme | Yüksek | Orta | Webhook secret, tek kullanımlık hash token, TTL, idempotency, user ownership | Telegram hesabı ele geçirilmesi engellenemez | Bağlı Telegram hesabındaki sosyal mühendislik |
| Google Calendar OAuth | State replay, token sızıntısı, open redirect | Kritik | Orta | PKCE, hash state, tek kullanım/TTL, allowlist redirect, AES-256-GCM vault, minimum scope | Provider revoke ağ hatası yaşayabilir | Revoke başarısız olduğunda sağlayıcı tokenı süresi bitene kadar geçerli olabilir |
| E-posta OAuth/IMAP | Posta kutusu tokenı sızıntısı, HTML tracking | Kritik | Orta | Readonly scope, AES-256-GCM, private schema, PKCE/state, sanitize text, remote image/script/form kaldırma | IMAP canlı adapter credential olmadan yalnız sözleşme düzeyinde | Sağlayıcı hesabı ele geçirilmesi |
| OpenAI / embedding | Prompt injection, kişisel veri fazlası | Yüksek | Yüksek | Kaynak talimatlarını veri kabul etme, structured output + Zod, course allowlist, kaynak yetersiz fallback, metadata-only audit | Harici DLP sınıflandırıcısı yok | Kaynak metinde kalan kişisel verinin modele gitmesi |
| Firebase/FCM | Push token sızıntısı, sahte deep link | Yüksek | Orta | Token sunucu vault'u, revoke, deep-link scheme/host/type allowlist | App/Universal Link domain doğrulaması deployment sırasında tamamlanmalı | Root edilmiş cihazda token okunabilir |
| Web server actions | CSRF, doğrulanmamış input, aşırı kullanım | Yüksek | Orta | SameSite/Origin tabanlı Next.js koruması, `getUser()`, Zod, server-only admin client, rate limit | Ayrı anti-CSRF tokenı yalnız cross-site özel istemci açılırsa gerekir | XSS oluşursa kullanıcı bağlamında action çağrısı |
| Mobil token storage | Backup/log yoluyla token sızıntısı | Yüksek | Orta | Secure storage, Android backup kapalı, response body/token loglama yok, logout temizliği | Jailbreak/root güvenlik garantisi değil | Ele geçirilmiş işletim sistemi |
| Dosya yükleme | MIME spoof, zip bomb, parser DoS | Yüksek | Yüksek | Boyut/sayfa/magic/MIME, archive expansion ve uncompressed limit, güvenli isim, private Storage | Gerçek parser/OCR subprocess timeout'u deployment adapterında uygulanmalı | Yeni parser CVE'leri |
| RAG | Document prompt injection, citation uydurma | Yüksek | Yüksek | İzinli chunk retrieval, citation doğrulama, insufficient-source sonucu, output schema | İleri seviye adversarial corpus sürekli güncellenmeli | Dolaylı ve bağlama özgü injection |
| Notification | Duplicate/spam, token sızıntısı | Orta | Orta | Idempotency, encrypted device token, batch claim, rate limited test notification | Provider teslim raporları değişebilir | Sağlayıcı gecikmesi/duplicate teslim |
| Internal JWT gateway | Secret reuse, yanlış audience | Kritik | Orta | Ayrı Calendar/Notification/Email secret, HS256 algorithm pin, kısa TTL, required claims | Anahtar rotasyon prosedürü operasyonel olarak uygulanmalı | Rotasyon sırasında kısa hizmet kesintisi |

## `SECURITY DEFINER` kararı

Supabase Data API yalnız exposed şemalardaki fonksiyonları RPC olarak çağırır. Bu nedenle
mevcut kullanıcı RPC'lerini `private` şemaya taşımak geriye dönük uyumluluğu bozar.
Public şemada kalması gereken RPC'ler sabit boş `search_path`, `auth.uid()` ownership
kontrolü, açık rol grant'i ve `PUBLIC EXECUTE` revoke ile sınırlandırılır. Yeni internal
tablo/secret nesneleri `private` şemadadır. Bu istisna her migration ve pgTAP denetiminde
yeniden değerlendirilir.

## Session ve hesap silme yaklaşımı

- Şifre değişimi güvenlik olayı üretir; kullanıcı isterse global sign-out uygular.
- “Bütün cihazlardan çıkış” Supabase `scope: global` kullanır. Güvenli session list API'si
  olmadığı için cihaz listesi uydurulmaz.
- Hesap silme talebi yeniden şifre doğrulaması ve 10 dakikadan genç JWT gerektirir.
- Onay sonrası global sign-out uygulanır ve 24 saatlik grace period başlar.
- Worker sırası: entegrasyonları yerelde revoke et, provider cleanup dene, Storage
  objelerini sil, kullanıcı satırlarını temizle, son olarak Auth kullanıcısını sil.
- Provider revoke başarısızlığı auth/veri temizliğini sonsuza kadar bloklamaz; hata
  kodu ve sağlayıcı sonucu secretsiz kaydedilir.

## CSRF ve open redirect değerlendirmesi

Cookie tabanlı server action'lar Next.js Origin/SameSite koruması ve kullanıcı doğrulaması
altındadır. OAuth dönüş yolları uygulama içi allowlist ile sınırlandırılmıştır; mutlak,
protokol-relative ve bilinmeyen yollar reddedilir. Yeni cross-origin istemci eklenirse
ayrıca tek kullanımlık CSRF tokenı zorunlu hale getirilmelidir.
