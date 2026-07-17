# AkademikZihin staging altyapısı

Bu dizin yalnız staging içindir. Production domaini, production sağlayıcı hesabı veya production verisiyle kullanılmamalıdır.

## Topoloji

- `staging.<DOMAIN>`: web uygulaması.
- `hooks-staging.<DOMAIN>`: yalnız `/webhook/*` ve `/webhook-waiting/*`.
- `automation-staging.<DOMAIN>`: Caddy IP allow-list arkasındaki n8n editorü.
- `backend`: internete doğrudan açılmayan web, n8n ve monitoring ağı.
- `edge`: yalnız Caddy ve dış probe erişimi.

Image sürümleri Compose içinde pinlidir. Servislerde restart policy, healthcheck, log rotation, CPU/bellek limiti ve yetenek azaltma uygulanır. n8n workflow JWT/webhook secret doğrulamaları uygulama katmanında korunmaya devam eder.

## İlk kurulum

1. `env.staging.example` dosyasını sunucuda Git dışındaki `env.staging` dosyasına kopyalayın.
2. Yalnız staging değerlerini doldurun; development veya production secretlarını tekrar kullanmayın.
3. `chmod 600 env.staging` ve `chmod 600 "$BACKUP_PASSPHRASE_FILE"` uygulayın.
4. DNS:
   - `A staging.<domain> -> VPS_IP`
   - `A hooks-staging.<domain> -> VPS_IP`
   - `A automation-staging.<domain> -> VPS_IP`
5. `AUTOMATION_ALLOWED_RANGES` değerini VPN/Tailscale veya yönetim IP aralıklarıyla sınırlandırın.
6. `scripts/verify-secrets.sh` çalıştırın.

## Dağıtım

```sh
STAGING_DEPLOY_CONFIRM=STAGING ./scripts/deploy.sh sha-<commit>
```

Komut immutable sürümü build eder, staging ve monitoring servislerini başlatır, container health ile public smoke kontrollerini çalıştırır. Migration push bu scriptte otomatik değildir; remote migration geçmişi deployment öncesi ayrıca doğrulanmalıdır.

Rollback:

```sh
STAGING_ROLLBACK_CONFIRM=STAGING ./scripts/rollback.sh
```

## Yerel production-benzeri prova

Windows üzerinde local Supabase çalışırken:

```powershell
powershell -ExecutionPolicy Bypass -File infrastructure/staging/scripts/rehearse.ps1
```

Prova geçici process secretları üretir, `web` ve `n8n` servislerini staging Compose ile build/health test eder ve geçici env ile volume’ları sonunda temizler. Caddy ACME, gerçek DNS olmadığı için bu provada başlatılmaz; Caddyfile ayrıca container ile doğrulanır.

Şifreli database + n8n backup/izole restore provası:

```powershell
powershell -ExecutionPolicy Bypass -File infrastructure/staging/scripts/rehearse-backup.ps1
```

## Monitoring

Prometheus web/n8n health, workflow readiness metriği, node CPU/bellek/disk, container durumu, TLS bitişi, hata oranı ve backup age kurallarını kullanır. Grafana yalnız `127.0.0.1` üzerinde bind edilir ve SSH tunnel gerektirir. Alert webhook değeri sağlanmadan gerçek alarm teslimi tamamlanmış sayılmaz.

## Backup ve izole restore

`scripts/backup.sh`, mevcut şifreli backup formatını staging database ve `akademikzihin-staging_n8n_data` volume’u için kullanır; checksum üretir. Off-site yükleme için S3-compatible değişkenler sözleşmede hazırdır ancak hedef credential sağlanmadan off-site backup başarılı sayılmaz.

Restore aktif staging üzerine yapılmaz:

```sh
RESTORE_DATABASE_URL='<disposable-db>' \
RESTORE_TARGET_CONFIRMED_ISOLATED=YES \
./scripts/restore-rehearsal.sh /path/to/backup.azbk
```

Geçici veritabanının ve otomatik oluşturulan n8n volume’unun disposable olduğu ayrıca doğrulanmalıdır.
