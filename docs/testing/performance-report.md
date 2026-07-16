# Performans Raporu

Ölçüm tarihi: 16 Temmuz 2026  
Ortam: Windows 11, Node.js 24.14.0, Next.js 16.2.10 production build, yerel Supabase

## Bütçeler

| Gösterge | Hedef | Ölçülen | Sonuç |
| --- | --- | --- | --- |
| HTTP hata oranı | `< %1` | `%0` | Geçti |
| Temel rota p95 | `< 500 ms` | `47,19 ms` | Geçti |
| Server rota p95 | `< 2 sn` | `47,19 ms` | Geçti |
| En yavaş k6 isteği | `< 2 sn` | `145,79 ms` | Geçti |
| Dashboard kullanılabilir yönlendirme | `< 3 sn` | `370 ms` | Geçti |
| Webhook erken yanıt | `< 2 sn` | n8n integration testine otomatik bütçe eklendi | CI automation kapısı |

## k6 sonucu

- 3 eşzamanlı sanal kullanıcı
- 20 saniye
- 58 iterasyon
- 174 HTTP isteği
- 348/348 check başarılı
- Ortalama: 18,55 ms
- p90: 36,98 ms
- p95: 47,19 ms
- Maksimum: 145,79 ms
- Hata oranı: %0

Komut:

```powershell
docker run --rm `
  -e BASE_URL=http://host.docker.internal:3000 `
  -e TEST_DURATION=20s `
  -e TEST_VUS=3 `
  -v "${PWD}:/repo" `
  grafana/k6:0.57.0 `
  run /repo/infrastructure/testing/k6/performance-smoke.js
```

Linux CI, aynı imajı `--network host` ve `http://127.0.0.1:3000` ile çalıştırır.

## Playwright production smoke

- `/`, `/auth/login`, `/auth/register`: 15 production navigation örneği, tümü HTTP 200.
- `/dashboard`: oturumsuz güvenli login yönlendirmesi ve görünür başlık 370 ms.
- İki test de production build üzerinde geçti.

## Yorum ve sınırlar

- Sonuçlar yerel tek makine ölçümüdür; internet, TLS, VPS disk/CPU ve uzak Supabase gecikmesini
  temsil etmez.
- Authenticated ağır dashboard veri yükü için staging verisi ve gerçek ağ profiliyle ayrıca ölçüm
  gerekir.
- n8n erken yanıt bütçesi `pnpm n8n:test` içine eklendi; process secret ve n8n olmadan bu turda
  yeniden çalıştırılmadı.
- Büyük belge testi bellekte deterministik chunk doğrulamasıdır; gerçek OCR/parser throughput
  ölçümü değildir.
