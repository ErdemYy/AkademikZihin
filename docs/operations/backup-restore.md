# Yedekleme ve geri yükleme runbook'u

## Kapsam

`backup.sh`/`backup.ps1` iki kaynağı tek arşivde toplar:

- Supabase/PostgreSQL için custom-format `pg_dump`
- n8n kalıcı Docker volume'u

Arşiv scrypt ile türetilen anahtar ve AES-256-GCM ile şifrelenir. Yanında
SHA-256 checksum dosyası ve Prometheus textfile metriği oluşturulur.

Taşınabilir dump varsayılan olarak uygulamanın sahip olduğu `public`, `private`
ve `supabase_migrations` şemalarını kapsar. Supabase tarafından yönetilen
`auth`, `storage`, `realtime` ve `vault` şemaları çıplak PostgreSQL hedefine
taşınabilir kabul edilmez; bunlar için Supabase platform backup/PITR durumu ve
Storage object export prosedürü ayrıca doğrulanmalıdır. Gerekirse
`BACKUP_DATABASE_SCHEMAS` yalnız incelenmiş hedef şema listesiyle değiştirilebilir.

## Önerilen politika

- Günlük yedek
- 7 günlük, 4 haftalık, 6 aylık saklama
- VPS dışında, farklı hesap/bölgede şifreli kopya
- Her yedekten sonra `verify-backup` çalıştırma
- Üç ayda bir izole geri yükleme tatbikatı

Cron yalnız dosyayı üretmemeli; başarılı checksum doğrulamasından sonra
off-site hedefe yüklemeli ve hata durumunda alarm üretmelidir.

## Yedek

```bash
export DATABASE_URL='runtime-secret'
export N8N_VOLUME='akademikzihin-production_n8n_data'
export BACKUP_PASSPHRASE_FILE='/secure/backup-passphrase'
./infrastructure/production/backup/backup.sh
./infrastructure/production/backup/verify-backup.sh /path/to/backup.azbk
```

`ALLOW_PARTIAL_BACKUP=true` yalnız yerel test veya belgelenmiş acil durum
içindir; normal üretim yedeği veritabanı olmadan başarılı sayılmaz.

## Geri yükleme

1. Trafiği bakım sayfasına alın.
2. Yeni bir pre-restore yedeği oluşturun.
3. Hedef proje/veritabanı ve n8n volume adını iki kişiyle doğrulayın.
4. `ALLOW_RESTORE=YES` ve gerekli hedefleri yalnız komut süresince ayarlayın.
5. Geri yüklemeyi çalıştırın.
6. Migration listesi, `/api/health`, giriş, webhook ve kritik kullanıcı
   akışlarını doğrulayın.
7. Kontroller geçmeden trafiği açmayın.

```bash
export ALLOW_RESTORE=YES
export RESTORE_DATABASE_URL='runtime-secret'
export N8N_VOLUME='akademikzihin-production_n8n_data'
export BACKUP_PASSPHRASE_FILE='/secure/backup-passphrase'
./infrastructure/production/restore/restore.sh /path/to/backup.azbk
```

`RESTORE_SKIP_SERVICE_STOP=true` üretim için değildir; yalnız izole ve aktif
servis içermeyen otomatik prova volume'unda kullanılır.

## Doğrulanmış yerel prova

`rehearse-backup.ps1` geçici kaynak volume'a benzersiz içerik yazmış, şifreli
yedek/checksum üretmiş, yedeği doğrulamış ve içeriği ayrı hedef volume'a geri
yüklemiştir. Gerçek Supabase production restore'u credential verilmediği ve
uzak veri değiştirme yetkisi olmadığı için çalıştırılmamıştır.
