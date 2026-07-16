# Lisans kararı

## Karar

Kullanıcı tarafından açık kaynak lisansı seçilmediği için depo **All Rights
Reserved / proprietary** olarak işaretlendi. `LICENSE` dosyası portföy
incelemesine izin verir, kopyalama/değiştirme/dağıtma izni vermez.

## Değerlendirilen seçenekler

| Seçenek | Avantaj | Risk / uygunluk |
|---|---|---|
| MIT | Basit ve geniş yeniden kullanım | Patent hükmü yok; portföy kodunun kontrolsüz ticari kullanımına izin verir |
| Apache-2.0 | Açık patent grant ve notice | Daha uzun; yine geniş ticari kullanım izni verir |
| Proprietary | Hak sahibi kontrolü ve açık onay gereği | Topluluk katkısı/yeniden kullanım sınırlı |

## Dependency incelemesi

`pnpm licenses list --json` çıktısında yaygın olarak MIT, Apache-2.0, BSD,
ISC, CC0, BlueOak ve Python-2.0 lisansları görülmüştür. `sharp` platform
paketlerinden biri `Apache-2.0 AND LGPL-3.0-or-later` bildirir. Flutter, Docker
imajları ve runtime bağımlılıkları ayrı dağıtım öncesi tekrar taranmalıdır.

Bu not hukuk görüşü değildir. Kaynak kodu açık yayımlamadan veya ticari
dağıtımdan önce:

1. doğrudan ve transit bağımlılıkların notice/source yükümlülüklerini çıkarın,
2. container image SBOM üretin,
3. Flutter/Android lisans notice paketini doğrulayın,
4. telif sahibi adı ve kurum haklarını netleştirin,
5. seçilen lisansla `LICENSE` ve README'yi güncelleyin.
