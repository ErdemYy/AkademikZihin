# Üretim secret yönetimi ve rotasyon

Gerçek değerler yalnız sunucudaki `env.production`, CI secret kasası ve ilgili
sağlayıcı kasalarında tutulur. Depoya yalnız
`infrastructure/production/env.production.example` girer.

## Dosya izinleri

```bash
install -m 600 /dev/null infrastructure/production/env.production
chmod 600 infrastructure/production/env.production
chmod 600 /secure/path/backup-passphrase
```

Secret değerlerini shell geçmişine, CI loguna, issue'a veya ekran görüntüsüne
yazmayın. SSH anahtarı, known-hosts kaydı ve VPS erişim bilgileri GitHub
`production` environment secret'larında tutulur.

## Rotasyon sırası

| Secret grubu | Hedef sıklık | Güvenli rotasyon |
|---|---:|---|
| n8n encryption key | olay bazlı | Eski credential'lar yeni anahtarla yeniden kaydedilmeden anahtarı değiştirmeyin |
| İç JWT secretları | 90 gün | Kısa bakım penceresinde web+n8n birlikte güncellenir |
| Supabase service role | 90 gün/olay | Yeni anahtarı sunucuya koy, servisleri yenile, eski anahtarı iptal et |
| OAuth client secretları | 180 gün/olay | Provider'da yeni secret, callback testi, eski secret iptali |
| Bildirim/e-posta anahtarları | 90 gün/olay | Provider anahtarını yenile, mock+canlı düşük risk testi |
| Yedek parolası | yıllık/olay | Eski yedekler eski anahtarla erişilebilir kalacak şekilde sürümleyin |
| CI SSH anahtarı | 90 gün/olay | Yeni public key ekle, bağlantıyı doğrula, eskisini kaldır |

Şifreleme anahtarı sürüm alanları (`*_KEY_VERSION`) rotasyonda önce artırılır.
Rotasyon sonrası sağlık, entegrasyon ve rollback kontrolleri yapılır; secret
değeri hiçbir rapora yazılmaz.

## Sızıntı müdahalesi

1. İlgili credential'ı sağlayıcıda iptal edin.
2. Audit loglarda kullanım zamanını ve kapsamı belirleyin.
3. Bağımlı secretları ve aktif oturumları döndürün.
4. Gerekirse webhook/OAuth bağlantılarını yeniden yetkilendirin.
5. `pnpm security:scan` ve Git geçmişi taraması çalıştırın.
6. Olay kaydına yalnız secret kimliği/sürümü yazın, değerini yazmayın.
