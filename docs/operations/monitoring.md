# İzleme ve alarm runbook'u

## Toplanan sinyaller

- Web ve n8n iç sağlık uç noktaları
- Dış HTTPS erişimi ve TLS sertifika bitiş zamanı
- n8n Prometheus metrikleri
- Host CPU, bellek ve disk
- Container yaşam/kapasite metrikleri
- Veritabanı sağlık textfile metriği
- Son başarılı yedek zamanı

`public_https` hedeflerindeki `example.com` değerleri gerçek alan adlarıyla
değiştirilmeden izleme yığını üretimde açılmamalıdır.

## Alarm kuralları

Prometheus sekiz kural yükler: servis/public endpoint down, TLS süresi, yüksek
CPU/bellek, düşük disk, veritabanı sağlık hatası ve eski yedek.

Alertmanager'ın örnek alıcısı güvenli bir boş hedef kullanır. Üretimde gerçek
alıcı eklenirken webhook secret'ı depoya commit edilmez.

## Başlatma

```bash
docker compose \
  --env-file infrastructure/production/env.production \
  -f infrastructure/production/compose.yml \
  -f infrastructure/production/compose.monitoring.yml \
  up -d
```

Grafana'ya `ssh -L 3001:127.0.0.1:3001 akademikzihin@SERVER` tüneliyle
erişilir. Dağıtılmış yığında `scripts/test-alert.sh`, izole yerel ortamda
`scripts/rehearse-alert.ps1` kullanılır.
