# Sunucu seçimi ve güvenli hazırlık

## Önerilen başlangıç kapasitesi

Portföy ve sınırlı beta yükü için başlangıç profili:

- Ubuntu 24.04 LTS
- 2 vCPU
- 4 GB RAM
- en az 60 GB SSD
- sağlayıcı snapshot desteği
- ayrı bir bölgede S3 uyumlu şifreli yedek hedefi

Bu profil ölçülmüş üretim kapasitesi değildir. Gerçek kullanıcı sayısı,
workflow süresi ve belge hacmine göre CPU/RAM/disk alarmları izlenerek
yükseltilmelidir. Supabase bu Compose yığınında barındırılmaz; yönetilen
Supabase projesi ayrı hata ve yedekleme alanıdır.

## İlk kurulum

1. Root ile ilk girişten sonra `akademikzihin` adlı sudo kullanıcısı oluşturun.
2. Yalnız anahtar tabanlı SSH kullanın; parola ve root SSH girişini kapatın.
3. SSH host anahtarını CI `known_hosts` secret'ına bant dışı doğrulayarak
   kaydedin.
4. Docker Engine ve Compose eklentisini resmi depodan kurun.
5. Otomatik güvenlik güncellemelerini ve saat senkronizasyonunu etkinleştirin.
6. `fail2ban` ile SSH denemelerini sınırlayın.

Örnek UFW politikası:

```bash
ufw default deny incoming
ufw default allow outgoing
ufw allow from ADMIN_PUBLIC_IP to any port 22 proto tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw enable
```

`3000`, `5678`, `9090`, `9093` ve `3001` internete açılmaz. Grafana yalnız
`127.0.0.1:3001` üzerinde dinler ve SSH tüneli/VPN ile erişilir.

## DNS ve alan adları

- `app.example.com`: web uygulaması
- `hooks.example.com`: yalnız n8n production webhook yolları
- `automation.example.com`: n8n editörü; VPN/özel IP zorunlu

Caddy, gerçek DNS ve erişilebilir 80/443 portları olduğunda sertifika ve
HTTP→HTTPS yönlendirmesini yönetir. İlk açılıştan önce üç DNS kaydının da VPS
IP'sine çözümlendiğini doğrulayın.

## Periyodik bakım

- Aylık işletim sistemi ve Docker güncellemesi
- Haftalık disk, başarısız SSH ve container restart incelemesi
- Üç ayda bir tam geri yükleme tatbikatı
- Kritik imaj güncellemelerinde önce staging/yerel prova
- Kapasite alarmlarından sonra dikey büyütme veya servis ayrıştırma
