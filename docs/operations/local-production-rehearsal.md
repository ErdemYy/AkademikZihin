# Yerel üretim provası

Bu prova gerçek alan adı, secret veya uzak servis kullanmadan üretim
artefaktlarının birlikte çalışmasını sınar.

```powershell
./infrastructure/production/scripts/validate.ps1
./infrastructure/production/scripts/rehearse.ps1
./infrastructure/production/scripts/rehearse-backup.ps1
./infrastructure/production/scripts/rehearse-alert.ps1
```

Doğrulananlar: Compose/Caddy/Prometheus sözdizimi, 8 alarm kuralı, standalone
production imajı, web+n8n health, yerel HTTPS, n8n editörü 403 sınırı, webhook
404 sınırı, container restart, şifreli yedek/checksum/restore ve Alertmanager
sahte alarmı.

Kapsam dışı: gerçek VPS boot, public DNS/ACME, uzak Supabase restore/migration,
gerçek alarm alıcısı ve production OAuth/webhook credential'ları.
