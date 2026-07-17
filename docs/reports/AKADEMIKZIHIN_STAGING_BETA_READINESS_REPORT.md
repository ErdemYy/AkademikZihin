# AkademikZihin Staging ve Beta Hazırlık Raporu

Rapor tarihi: 17 Temmuz 2026  
Kapsam: FAZ 0–20 sonrası staging, release candidate ve kapalı beta hazırlığı  
Production değişikliği: Yapılmadı

## 1. GitHub Yayını

Durum: ERİŞİM/CREDENTIAL BEKLİYOR

- Yerel ana dal `main` olarak hazırlandı: TAMAMLANDI
- Yerel `staging` dalı aynı doğrulanmış commit'ten hazırlandı: TAMAMLANDI
- Uzak depo tanımlama ve push: ERİŞİM/CREDENTIAL BEKLİYOR
- GitHub depo ayarları, branch protection ve environment secret tanımları: ERİŞİM/CREDENTIAL BEKLİYOR
- Engel: Makinede `gh` kurulu değil, GitHub oturumu yok ve depoda `origin` tanımlı değil.

## 2. GitHub Actions Sonuçları

Durum: ÇALIŞTIRILMADI

- Hosted GitHub Actions: ÇALIŞTIRILMADI
- Workflow sözdizimi ve `actionlint` doğrulaması: TAMAMLANDI
- Zorunlu işler: `quality`, `database`, `web`, `mobile`, `automation`, `security`, `e2e`, `portfolio`
- Test ve hata kanıtı artifact'leri, release APK artifact'i ve portföy artifact'i tanımlandı.
- Engel: Hosted çalıştırma için GitHub uzak deposu ve yetkili oturum gerekiyor.

## 3. Release Candidate

Durum: ERİŞİM/CREDENTIAL BEKLİYOR

- Yerel annotated `v1.0.0-rc.1` etiketi: TAMAMLANDI
- RC notları: TAMAMLANDI
- APK SHA-256: `cec1d7a19743dc83a19c036b050b3607215eb089cca35d14cda6f544f842f999`
- GitHub pre-release ve artifact yükleme: ERİŞİM/CREDENTIAL BEKLİYOR
- Production yayını: ÇALIŞTIRILMADI

## 4. Staging Supabase

Durum: TAMAMLANDI

- Kullanılan proje: `AkademikZihin` (`tnwjjqjncgdljffklfmu`, `eu-central-1`)
- Proje sağlık durumu: `ACTIVE_HEALTHY`
- Toplam migration: 18
- Public tablo: 71
- RLS kapalı public tablo: 0
- Force RLS kapalı public tablo: 0
- Auth kullanıcı: 0
- Storage bucket: 2
- Storage object: 0
- Servis içi beş RPC'nin `authenticated`/`anon` çalıştırma yetkisi kaldırıldı: TAMAMLANDI
- Yerel pgTAP: 567/567 TAMAMLANDI
- Yerel ve uzak migration geçmişi eşleşmesi: TAMAMLANDI
- Auth URL, test kullanıcısı ve platform backup/PITR panel ayarları: ERİŞİM/CREDENTIAL BEKLİYOR
- Security Advisor: 43 kasıtlı kullanıcı RPC'si için WARN ve 12 iç tablo için INFO kaydı dokümante edildi.
- Performance Advisor: 84 indekslenmemiş foreign key ve 92 kullanılmayan indeks INFO kaydı dokümante edildi; boş staging verisinde otomatik indeks silme/ekleme yapılmadı.

## 5. VPS ve Domain Durumu

Durum: ERİŞİM/CREDENTIAL BEKLİYOR

- VPS bağlantısı ve güvenlik duvarı: ERİŞİM/CREDENTIAL BEKLİYOR
- Staging DNS kayıtları ve TLS doğrulaması: ERİŞİM/CREDENTIAL BEKLİYOR
- Production domain veya production sunucusu üzerinde değişiklik: ÇALIŞTIRILMADI

## 6. Staging Deployment

Durum: ERİŞİM/CREDENTIAL BEKLİYOR

- Yerel production-benzeri web+n8n kurulumu: TAMAMLANDI
- n8n yeniden başlatma sonrası sağlık kontrolü: TAMAMLANDI
- Caddy yapılandırma doğrulaması: TAMAMLANDI
- Compose taban ve monitoring birleşik doğrulaması: TAMAMLANDI
- Gerçek VPS deployment: ERİŞİM/CREDENTIAL BEKLİYOR
- Gerçek DNS/ACME TLS akışı: ERİŞİM/CREDENTIAL BEKLİYOR
- Production deployment: ÇALIŞTIRILMADI

## 7. Telegram Gerçek Smoke Testi

Durum: ERİŞİM/CREDENTIAL BEKLİYOR

- Mock testleri: TAMAMLANDI
- Gerçek bot mesajı, webhook ve izinli chat doğrulaması: ERİŞİM/CREDENTIAL BEKLİYOR
- Gerekenler: staging bot token, bot kullanıcı adı, webhook secret ve izinli test chat ID.

## 8. Google Calendar Gerçek Smoke Testi

Durum: ERİŞİM/CREDENTIAL BEKLİYOR

- Mock ve provider-mode hazırlığı: TAMAMLANDI
- Gerçek OAuth, etkinlik oluşturma/güncelleme/silme ve tekrar senkronizasyonu: ERİŞİM/CREDENTIAL BEKLİYOR
- Gerekenler: staging OAuth client bilgileri, redirect URI, test hesabı ve calendar ID.

## 9. E-posta Gerçek Smoke Testi

Durum: ERİŞİM/CREDENTIAL BEKLİYOR

- Birim ve güvenlik testleri: TAMAMLANDI
- Gerçek gönderim ve akademik e-posta IMAP/SMTP analizi: ERİŞİM/CREDENTIAL BEKLİYOR
- Gerekenler: staging SMTP bilgileri ile akademik test hesabının IMAP/SMTP bilgileri.

## 10. Firebase Push Gerçek Smoke Testi

Durum: ERİŞİM/CREDENTIAL BEKLİYOR

- Entegrasyon ve hata yolu test hazırlığı: TAMAMLANDI
- Gerçek Android cihaza FCM push: ERİŞİM/CREDENTIAL BEKLİYOR
- Gerekenler: staging Firebase projesi, Android `google-services.json`, servis hesabı ve FCM test cihaz tokenı.

## 11. AI ve Embedding Gerçek Smoke Testi

Durum: ERİŞİM/CREDENTIAL BEKLİYOR

- Mock AI/embedding akışları: TAMAMLANDI
- Gerçek model yanıtı, embedding üretimi, boyut ve maliyet doğrulaması: ERİŞİM/CREDENTIAL BEKLİYOR
- Gerekenler: staging AI sağlayıcı anahtarı ile chat ve embedding model adları.

## 12. Uçtan Uca Staging Akışı

Durum: ERİŞİM/CREDENTIAL BEKLİYOR

- Playwright: 17 TAMAMLANDI, 6 provider-mode senaryosu ÇALIŞTIRILMADI
- Güvenlik regression: 20/20 TAMAMLANDI
- Portföy yakalama: 1/1 TAMAMLANDI
- Gerçek Telegram/Calendar/e-posta/FCM/AI zinciri: ERİŞİM/CREDENTIAL BEKLİYOR

## 13. Backup ve Restore

Durum: TAMAMLANDI

- Uygulama şemaları için taşınabilir PostgreSQL backup: TAMAMLANDI
- n8n veri backup'ı: TAMAMLANDI
- AES/scrypt şifreleme ve SHA-256 doğrulama: TAMAMLANDI
- İzole PostgreSQL ve n8n restore provası: TAMAMLANDI
- Backup yaş metriği: TAMAMLANDI
- S3 uyumlu off-site yükleme: ERİŞİM/CREDENTIAL BEKLİYOR
- Supabase managed auth/storage/realtime/vault için platform backup/PITR doğrulaması: ERİŞİM/CREDENTIAL BEKLİYOR

## 14. Monitoring

Durum: TAMAMLANDI

- Prometheus yapılandırması ve sekiz alarm kuralı: TAMAMLANDI
- Alertmanager mock alarm oluşturma ve sorgulama provası: TAMAMLANDI
- Blackbox, node-exporter, cAdvisor ve Grafana tanımları: TAMAMLANDI
- Gerçek VPS metrikleri ve alarm teslimatı: ERİŞİM/CREDENTIAL BEKLİYOR

## 15. Android Gerçek Cihaz Testi

Durum: ERİŞİM/CREDENTIAL BEKLİYOR

- Flutter analyze: TAMAMLANDI
- Flutter testleri: 20/20 TAMAMLANDI
- Bağlı Android cihaz: ERİŞİM/CREDENTIAL BEKLİYOR
- Gerçek cihaz kurulum, giriş, bildirim ve çevrimdışı akış testi: ÇALIŞTIRILMADI

## 16. AAB ve Play Store Hazırlığı

Durum: ERİŞİM/CREDENTIAL BEKLİYOR

- Release APK ve SHA-256 doğrulaması: TAMAMLANDI
- AAB üretimi: ERİŞİM/CREDENTIAL BEKLİYOR
- Engel: Release keystore ve `key.properties` değerleri yok; gerçek secret içermeyen örnek dosya hazırlandı.
- Internal testing rehberi, listing taslağı ve Data Safety envanteri: TAMAMLANDI
- Play Console yüklemesi: ÇALIŞTIRILMADI

## 17. Hukuki Taslaklar

Durum: TAMAMLANDI

- Gizlilik politikası taslağı: TAMAMLANDI
- Kullanım şartları taslağı: TAMAMLANDI
- KVKK aydınlatma taslağı: TAMAMLANDI
- Hesap silme politikası: TAMAMLANDI
- AI içerik açıklaması: TAMAMLANDI
- Üçüncü taraf veri işleyenler listesi: TAMAMLANDI
- Hukuk uzmanı incelemesi: ERİŞİM/CREDENTIAL BEKLİYOR
- Tüm belgeler taslak ve yer tutucu alanları açıkça işaretlenmiş durumdadır.

## 18. Kapalı Beta Planı

Durum: TAMAMLANDI

- Katılımcı seçimi, onboarding, geri bildirim, olay yönetimi ve çıkış kriterleri: TAMAMLANDI
- Beta geri bildirim formu: TAMAMLANDI
- GitHub bug/feature şablonlarında staging kapalı beta alanları: TAMAMLANDI
- Gerçek beta davetleri: ÇALIŞTIRILMADI

## 19. Güvenlik ve Secret Taramaları

Durum: TAMAMLANDI

- Repository secret taraması: TAMAMLANDI
- Gerçek `.env` oluşturulmaması: TAMAMLANDI
- Staging placeholder ve izin denetimi: TAMAMLANDI
- Security regression: 20/20 TAMAMLANDI
- Supabase servis RPC privilege sertleştirmesi: TAMAMLANDI
- Production secret kullanımı: ÇALIŞTIRILMADI

## 20. Bilinen Engeller

Durum: ERİŞİM/CREDENTIAL BEKLİYOR

- GitHub CLI/oturum/origin: ERİŞİM/CREDENTIAL BEKLİYOR
- VPS, SSH ve DNS: ERİŞİM/CREDENTIAL BEKLİYOR
- Telegram, Google, SMTP/IMAP, Firebase ve AI staging bilgileri: ERİŞİM/CREDENTIAL BEKLİYOR
- S3 uyumlu off-site backup ve alarm receiver bilgileri: ERİŞİM/CREDENTIAL BEKLİYOR
- Android release signing ve fiziksel cihaz: ERİŞİM/CREDENTIAL BEKLİYOR
- Hukuki iletişim/veri sorumlusu bilgileri ve uzman incelemesi: ERİŞİM/CREDENTIAL BEKLİYOR

## 21. Kullanıcıdan Gereken Tek Seferlik Bilgiler

Durum: ERİŞİM/CREDENTIAL BEKLİYOR

1. GitHub sahibi/depo hedefi, yetkili GitHub oturumu ve istenen private/public görünürlük.
2. VPS IP/hostname, SSH kullanıcısı ve güvenli SSH erişimi.
3. Staging web, n8n editor ve webhook domainleri ile DNS yönetim erişimi.
4. Telegram staging bot token, bot kullanıcı adı, webhook secret ve izinli chat ID.
5. Google OAuth client bilgileri, redirect URI, test hesabı ve calendar ID.
6. Staging SMTP ve akademik test hesabı IMAP/SMTP bilgileri.
7. Firebase staging proje yapılandırması, servis hesabı ve Android test cihazı.
8. AI sağlayıcı anahtarı, chat modeli ve embedding modeli.
9. S3 uyumlu endpoint/bucket/access bilgileri ve Alertmanager receiver webhook'u.
10. Android release keystore, alias/parolalar ve Play Console erişimi.
11. Hukuki unvan, iletişim, veri sorumlusu, saklama süreleri ve hukuk uzmanı onayı.

Gizli değerler rapora veya kaynak koda yazılmamalı; GitHub environment secrets, VPS üzerindeki izinleri kısıtlı staging env dosyası veya ilgili sağlayıcının secret kasası kullanılmalıdır.

## 22. Oluşturulan Commitler

Durum: TAMAMLANDI

- `750bb36` — `ci: prepare hosted staging validation`
- `39505ad` — `security(db): restrict internal service RPC execution`
- `b64383f` — `ops(staging): add hardened deployment and recovery rehearsals`
- `4ad9646` — `test(staging): record provider and acceptance evidence`
- `e076da5` — `docs(release): prepare Android closed beta and legal drafts`
- Bu raporu ekleyen commit — `docs(staging): add final readiness report`

## 23. Production Öncesi Kalan P0 Maddeleri

Durum: ERİŞİM/CREDENTIAL BEKLİYOR

1. GitHub uzak deposuna `main`, `staging` ve `v1.0.0-rc.1` gönderilmeli; hosted Actions zorunlu işlerinin tamamı TAMAMLANDI olmalı.
2. Branch protection, staging environment ve secret kapsamı GitHub üzerinde doğrulanmalı.
3. VPS/DNS/TLS staging deployment ile gerçek sağlık, restart, rollback, monitoring ve alarm teslimatı TAMAMLANDI olmalı.
4. Telegram, Google Calendar, e-posta, FCM ve AI gerçek smoke testlerinin tamamı TAMAMLANDI olmalı.
5. Gerçek credential kullanan uçtan uca staging senaryosu TAMAMLANDI olmalı.
6. Off-site backup ve ayrı ortam restore provası gerçek staging verisiyle TAMAMLANDI olmalı.
7. Android gerçek cihaz matrisi, release signing ve AAB doğrulaması TAMAMLANDI olmalı.
8. Kapalı beta bulgularındaki P0/P1 sorunlar kapatılmalı.
9. Hukuki taslaklar gerçek kuruluş bilgileriyle uzman tarafından onaylanmalı.
10. Production secret rotasyonu, erişim ilkesi ve geri dönüş kararı ayrıca onaylanmalı.

Production'a geçiş için açık kullanıcı onayı gerekir; bu çalışma production üzerinde hiçbir değişiklik yapmamıştır.
