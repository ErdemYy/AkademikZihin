# AkademikZihin staging smoke raporu

Tarih: 2026-07-17  
Hedef: `tnwjjqjncgdljffklfmu` Supabase staging + hazırlanan VPS staging topolojisi  
Production deployment: ÇALIŞTIRILMADI

Gerçek VPS/domain ve provider credentialları bulunmadığı için tam zincir çalıştırılmamıştır. Aşağıdaki her kayıtta istenen beş alan bulunur.

## Akış adımları

### Kayıt

- Başarılı: ÇALIŞTIRILMADI
- Başarısız: ÇALIŞTIRILMADI
- Çalıştırılmadı: ERİŞİM/CREDENTIAL BEKLİYOR
- Engel: Staging Auth URL ve test kullanıcı credentialı yok.
- Kanıt: Supabase `auth.users=0`; gerçek kullanıcı oluşturulmadı.

### Profil

- Başarılı: ÇALIŞTIRILMADI
- Başarısız: ÇALIŞTIRILMADI
- Çalıştırılmadı: ERİŞİM/CREDENTIAL BEKLİYOR
- Engel: Staging oturumu yok.
- Kanıt: Yerel web unit testleri 107/107 geçti.

### Ders oluşturma

- Başarılı: ÇALIŞTIRILMADI
- Başarısız: ÇALIŞTIRILMADI
- Çalıştırılmadı: ERİŞİM/CREDENTIAL BEKLİYOR
- Engel: Kurmaca staging test kullanıcısı yok.
- Kanıt: 563 pgTAP regresyonu önceki fazda; bu görevde temiz migration reset/lint geçti.

### Telegram bağlantısı

- Başarılı: ÇALIŞTIRILMADI
- Başarısız: ÇALIŞTIRILMADI
- Çalıştırılmadı: ERİŞİM/CREDENTIAL BEKLİYOR
- Engel: Ayrı staging bot credentialı ve public HTTPS webhook yok.
- Kanıt: Mock workflow kaynakları doğrulandı; 26 workflow + 1 fixture geçti.

### Telegram doğal dil ödevi ve onay

- Başarılı: ÇALIŞTIRILMADI
- Başarısız: ÇALIŞTIRILMADI
- Çalıştırılmadı: ERİŞİM/CREDENTIAL BEKLİYOR
- Engel: Gerçek staging botu yok.
- Kanıt: Mock/idempotency testleri CI akışında korunuyor.

### Supabase assignment kaydı

- Başarılı: ÇALIŞTIRILMADI
- Başarısız: ÇALIŞTIRILMADI
- Çalıştırılmadı: ERİŞİM/CREDENTIAL BEKLİYOR
- Engel: Gerçek Telegram akışı ve test kullanıcısı yok.
- Kanıt: 17/17 migration uzak staging projesine uygulandı; 71/71 public tabloda RLS ve FORCE RLS açık.

### Google Calendar event

- Başarılı: ÇALIŞTIRILMADI
- Başarısız: ÇALIŞTIRILMADI
- Çalıştırılmadı: ERİŞİM/CREDENTIAL BEKLİYOR
- Engel: Google staging OAuth client ve test hesabı yok.
- Kanıt: Calendar mock E2E/çatışma/FreeBusy işleri CI tanımında mevcut.

### E-posta ve push notification

- Başarılı: ÇALIŞTIRILMADI
- Başarısız: ÇALIŞTIRILMADI
- Çalıştırılmadı: ERİŞİM/CREDENTIAL BEKLİYOR
- Engel: Email/FCM staging credentialları ve test cihazı yok.
- Kanıt: Mock provider ve 429/5xx fault akışları kaynakta korunuyor.

### Çalışma planı ve Pomodoro

- Başarılı: TAMAMLANDI
- Başarısız: ÇALIŞTIRILMADI
- Çalıştırılmadı: ÇALIŞTIRILMADI
- Engel: Yok; yalnız yerel uygulama katmanı doğrulandı.
- Kanıt: Flutter smoke 20/20 ve web unit 107/107 geçti.

### Belge yükleme, özet, quiz, flashcard ve RAG

- Başarılı: ÇALIŞTIRILMADI
- Başarısız: ÇALIŞTIRILMADI
- Çalıştırılmadı: ERİŞİM/CREDENTIAL BEKLİYOR
- Engel: Staging Storage/Auth oturumu ve gerçek AI/embedding anahtarı yok.
- Kanıt: Uzak staging’de iki private bucket, iki storage policy ve sıfır object doğrulandı.

### Haftalık analitik

- Başarılı: ÇALIŞTIRILMADI
- Başarısız: ÇALIŞTIRILMADI
- Çalıştırılmadı: ERİŞİM/CREDENTIAL BEKLİYOR
- Engel: Uçtan uca staging veri zinciri yok.
- Kanıt: Analitik unit/widget senaryoları yerel smoke setinde geçti.

## Çapraz kontroller

| Kontrol | Durum | Engel | Kanıt |
| --- | --- | --- | --- |
| Duplicate entity | ÇALIŞTIRILMADI | Gerçek provider zinciri yok | Mock idempotency testleri mevcut |
| Workflow log doğruluğu | ÇALIŞTIRILMADI | Gerçek n8n staging yok | CI sanitize log adımı hazır |
| Secret loglanmaması | TAMAMLANDI | Yok, yerel kapsam | `pnpm security:scan` temiz |
| Calendar mapping | ÇALIŞTIRILMADI | Google credential yok | Mock testleri mevcut |
| Notification delivery | ÇALIŞTIRILMADI | Email/FCM credential yok | Mock delivery testleri mevcut |
| Mobile deep link | ÇALIŞTIRILMADI | Cihaz/adb yok | Widget/controller smoke geçti |
| RLS kullanıcı izolasyonu | TAMAMLANDI | Uzak gerçek kullanıcı akışı yok | Tüm public tablolar RLS + FORCE RLS; pgTAP regresyonu mevcut |
| n8n restart dayanıklılığı | TAMAMLANDI | Gerçek kuyruklu job yok; servis readiness kapsamı | Ephemeral local staging container restart sonrası yeniden healthy |
| Backup/restore | TAMAMLANDI | Off-site hedef credentialı yok | Şifreli app-schema+n8n backup, SHA-256, metric ve ayrı DB/volume restore geçti |
| Healthcheck | TAMAMLANDI | Public DNS/TLS kapsam dışı | Hardened staging Compose ile web+n8n health geçti |
