# AkademikZihin üretim altyapısı

Bu dizin, tek bir Linux VPS üzerinde web uygulaması, n8n, Caddy ve isteğe bağlı
Prometheus/Grafana izleme yığınını çalıştırmak için sürümlenmiş üretim
sözleşmesidir. Gerçek sunucu veya alan adı bu depodan otomatik olarak
oluşturulmaz.

## Bileşenler

- `compose.yml`: web, n8n ve Caddy çekirdek servisleri
- `compose.monitoring.yml`: Prometheus, Alertmanager, Blackbox Exporter,
  node_exporter, cAdvisor ve yalnız loopback'e açılan Grafana
- `Caddyfile`: HTTPS, ters vekil, güvenlik başlıkları ve n8n editör ağ sınırı
- `env.production.example`: değer içermeyen üretim ortam sözleşmesi
- `backup/` ve `restore/`: şifreli yedekleme, doğrulama ve geri yükleme
- `scripts/`: doğrulama, yerel prova, dağıtım, rollback ve alarm testleri

## Yerel doğrulama

```powershell
./infrastructure/production/scripts/validate.ps1
./infrastructure/production/scripts/rehearse.ps1
./infrastructure/production/scripts/rehearse-backup.ps1
./infrastructure/production/scripts/rehearse-alert.ps1
```

POSIX karşılıkları aynı dizinde `.sh` uzantısıyla bulunur. Prova betikleri
geçici ve rastgele değerler kullanır; gerçek `.env` oluşturmaz ve uzak bir
ortama bağlanmaz.

## Üretim başlangıç sırası

1. [`server-hardening.md`](../../docs/operations/server-hardening.md) ile VPS'i
   hazırlayın.
2. Git dışında `env.production` oluşturup izinlerini `0600` yapın.
3. DNS kayıtlarını sunucuya yönlendirin.
4. [`deployment-runbook.md`](../../docs/operations/deployment-runbook.md)
   adımlarını uygulayın.
5. İlk dağıtımdan önce yedek ve geri yükleme provasını tamamlayın.
6. İzleme yığınını açıp sahte alarmı doğrulayın.

## Güvenlik sınırları

- Dışarıya yalnız Caddy'nin 80/443 portları açılır.
- Web ve n8n doğrudan host portu yayımlamaz.
- `automation` alan adı varsayılan olarak özel ağlar ve Tailscale
  `100.64.0.0/10` aralığıyla sınırlıdır.
- `hooks` alan adı yalnız `/webhook/*` ve `/webhook-waiting/*` yollarını n8n'e
  iletir.
- Secretlar Compose dosyalarında bulunmaz; Git dışındaki ortam dosyasından
  okunur.
- Container'larda kaynak sınırı, log rotasyonu, `no-new-privileges` ve mümkün
  olan servislerde salt-okunur dosya sistemi/capability drop kullanılır.

Üretim dağıtımı yapılmadığı sürece `app.example.com` gibi değerler yalnız
yer tutucudur.
