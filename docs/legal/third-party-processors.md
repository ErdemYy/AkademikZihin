# Üçüncü Taraf Sağlayıcılar — Hukuki Taslak

> Mimari envanter taslağıdır; sözleşme, alt işleyici, veri bölgesi ve uluslararası aktarım bilgileri hukuk uzmanı tarafından doğrulanmamıştır.

| Sağlayıcı | Kullanım | Olası veri | Durum |
| --- | --- | --- | --- |
| Supabase | Postgres, Auth, Storage, API | Hesap, akademik kayıt, private belge/object, audit metadata | Staging projesi mevcut |
| Telegram | Bot ve webhook | Chat/user ID, komut/girdi, teslim metadata’sı | Ayrı staging bot credentialı bekleniyor |
| Google Calendar | OAuth ve takvim sync | Calendar/event ID, başlık/zaman, FreeBusy, ETag | Staging OAuth client bekleniyor |
| Google Gmail veya IMAP sağlayıcısı | Akademik e-posta okuma | Message ID, sender/subject/body’den gereken alanlar | Ayrı test hesabı bekleniyor |
| Resend veya SMTP sağlayıcısı | Transactional e-posta | Test recipient, konu/içerik, delivery sonucu | Sağlayıcı seçimi/credential bekleniyor |
| Firebase Cloud Messaging | Mobil push | Project/app ID, device token, bildirim payload/deep link | Ayrı staging projesi bekleniyor |
| AI/embedding sağlayıcısı | Parse, özet, quiz, flashcard, RAG | Prompt, seçilmiş belge parçası, çıktı/embedding | Sağlayıcı/model/credential bekleniyor |
| VPS/DNS/Cloudflare (seçilirse) | Hosting, TLS, proxy | IP, access log, hostname, request metadata | Sağlayıcı bekleniyor |
| S3-compatible backup hedefi | Off-site şifreli backup | Şifreli archive ve checksum | Hedef credential bekleniyor |

## İnceleme alanları

Her aktif sağlayıcı için veri işleme eki, alt işleyiciler, veri merkezi/bölge, retention, güvenlik sertifikaları, ihlal bildirimi, silme/export desteği, model training ayarı, yurt dışı aktarım mekanizması ve sözleşme sona erdirme süreci kaydedilmelidir.

Provider listesi değiştiğinde gizlilik politikası, Data Safety envanteri ve kullanıcı bilgilendirmesi birlikte güncellenir. Mimaride reklam amacıyla veri satışı veya reklam SDK’sı tanımlı değildir; nihai beyan gerçek dependency/SDK taramasıyla doğrulanır.
