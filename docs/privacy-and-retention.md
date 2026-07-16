# AkademikZihin Gizlilik ve Veri Saklama Politikası

## İlkeler

Veri minimizasyonu, kullanıcı izolasyonu, amaca bağlı saklama ve geri döndürülemez
secret temizliği varsayılandır. Ham token, parola, IP, user-agent, ham e-posta HTML'i ve
gereksiz AI prompt/response loglanmaz. IP ve user-agent gerektiğinde SHA-256 özet olarak
saklanır.

| Veri türü | Varsayılan saklama | Temizleme / gerekçe |
|---|---:|---|
| n8n başarılı/hatalı execution payload | Saklanmaz | `saveData*Execution=none`; secretsiz özet `workflow_logs` içinde en çok 90 gün |
| Telegram update metadata | 30 gün | `WF-17A`; duplicate/idempotency incelemesi sonrası silinir |
| E-posta metadata | Kullanıcı bağlantısı boyunca; inaktif taslaklar en çok 180 gün hedefi | Kullanıcı revoke/silmede cascade; ham HTML kalıcı tutulmaz |
| Sanitize e-posta gövdesi | Satırdaki `expires_at` süresine kadar | `WF-17A` süresi dolunca batch siler |
| OAuth state | Son kullanma + 24 saat | Replay inceleme penceresinden sonra private şemadan silinir |
| Idempotency / rate-limit kayıtları | İlgili pencerenin en çok 2 katı | `WF-17A` expired bucket temizliği |
| AI interaction metadata | 90 gün | Ham prompt/response yerine model, durum ve minimum metadata; batch silinir |
| RAG konuşmaları ve mesajları | Kullanıcı silene veya kendisi kaldırana kadar | Akademik çalışma geçmişinin ürün verisi olması nedeniyle otomatik kısa retention yok |
| Belgeler ve sayfalar | Kullanıcı silene kadar | Kullanıcı document silme akışı Storage + DB temizler |
| Embeddingler | Kaynak belge/profil ömrü | FK cascade; eski embedding profilleri ayrı bakım işiyle kaldırılır |
| Notification delivery | 90 gün | Teslim/audit ihtiyacı sonrası batch silinir |
| Security events | 365 gün | Token/IP içermeyen olay özeti; sonra anonim/batch silme |
| Calendar busy blocks | `cache_expires_at` | Süre dolunca `WF-17A` siler |
| Calendar conflict kayıtları | Çözülene ve denetim ihtiyacı bitene kadar | Aktif çözülmemiş conflict otomatik silinmez |
| Veri dışa aktarma dosyası | 24 saat | Private `user-exports` bucket; signed URL 5 dakika; expired job worker tarafından silinir |
| Hesap silme talebi | 24 saat grace period ve işlem süresi | Auth kullanıcısı silinince kullanıcıya bağlı kayıtlar cascade olur |

## Veri dışa aktarma

İstek idempotent bir asenkron job oluşturur. Worker yalnız doğrulanmış `user_id` ile claim
eder ve allowlist'teki kullanıcı tablolarını JSON'a yazar. Şifreli token, private secret,
ham e-posta gövdesi, embedding vektörü, internal security hash'i ve service metadata
pakete girmez. Dosya private bucket'tadır; kullanıcı sahipliği tekrar doğrulandıktan sonra
5 dakikalık signed URL üretilir.

## Hesap silme

1. Kullanıcı talep oluşturur.
2. Mevcut şifresiyle yeniden kimlik doğrular.
3. 10 dakikadan genç JWT ile talep onaylanır.
4. Global session revoke uygulanır ve 24 saatlik grace period başlar.
5. Worker entegrasyon/provider cleanup işlemlerini best-effort yürütür.
6. Storage ve veritabanı kullanıcı verileri silinir.
7. Auth kullanıcısı son adımda silinir.

Uzak sağlayıcı erişilemezse durum secretsiz bir hata koduyla raporlanır. Yerel token ve
veri temizliği geciktirilmez; sağlayıcı tarafındaki tokenın ayrıca kullanıcı tarafından
Google/Telegram hesap ayarlarından revoke edilmesi önerilir.

## Operasyon

`WF-17A — Data Retention Cleanup` her 24 saatte bir en çok 500 satırlık batch çağırır.
RPC idempotenttir. `dry-run` yalnız service role tarafından çağrılabilir ve production
yetki bypass'ı sağlamaz. Cleanup sonucu yalnız sayaç döndürür; silinen payload dönmez.
