# Dağıtım

> Güncel üretim sözleşmesi:
> [`infrastructure/production/README.md`](../infrastructure/production/README.md),
> [`operations/deployment-runbook.md`](operations/deployment-runbook.md),
> [`operations/server-hardening.md`](operations/server-hardening.md),
> [`operations/backup-restore.md`](operations/backup-restore.md) ve
> [`operations/monitoring.md`](operations/monitoring.md).
>
> Gerçek VPS dağıtımı yapılmamıştır; aşağıdaki eski notlar yerel geliştirme
> geçmişi olarak korunur.

## Mevcut durum

FAZ 1'de dağıtım yapılmaz. Yalnızca `docker-compose.yml` içindeki n8n servisi yerel geliştirme amacıyla `127.0.0.1:5678` üzerinde çalışır. Web ve bot için üretim imajı yoktur.

## Planlanan aşamalar

- **FAZ 1:** Yerel geliştirme için temel Docker Compose ve n8n servisi.
- **İlgili ara fazlar:** Supabase, web, mobil ve entegrasyonların ortam sözleşmeleri.
- **FAZ 19:** Üretim Docker Compose, alan adı, HTTPS, reverse proxy, firewall, yedekleme, health check, log rotasyonu ve monitoring.

## Dağıtım ilkeleri

- Ortama özgü secretlar image veya depoya gömülmez.
- Üretim ve geliştirme ayarları ayrılır.
- Migration'lar kontrollü ve gözlemlenebilir biçimde uygulanır.
- HTTPS zorunludur; n8n yönetim paneli herkese açık bırakılmaz.
- Yedekleme yalnızca yapılandırılmaz, geri yükleme testiyle doğrulanır.
- Health check ve otomatik yeniden başlatma başarısızlıkları görünür kılınır.

Kurulum komutları FAZ 1'de kullanılan araçlar kesinleştikten sonra bu belgeye eklenecektir.
