# Mobil Smoke Raporu

Son doğrulama: 16 Temmuz 2026  
Flutter: 3.41.1

## Sonuç

20/20 Flutter controller ve widget testi geçti. `flutter analyze` bulgu üretmedi ve Dart format
kontrolü temizdi.

## Kapsam

- Giriş, kayıt görünümü ve dashboard yükleme
- Ders/ödev/sınav/plan temel ekranları
- Ödev oluşturma ve hızlı tamamlama
- Plan onayı
- Çevrimdışı cache ve stale göstergesi
- Çevrimdışı mutation reddi
- FCM mock token kayıt/yenileme/revoke
- Assignment, exam, study task ve e-posta deep link allowlist
- RAG kaynak seçimi ve yetersiz kaynak durumu
- Haftalık rapor/analitik görünümü
- Empty/error durumları
- Açık/koyu/sistem tema
- 1,8x metin ölçeğinde taşmasız temel ekran

## Arka plan ve ağ sınırı

Push token lifecycle ve çevrimdışı davranış otomatik controller testleriyle doğrulandı. Gerçek
Android process kill, Doze, üretici pil optimizasyonu ve iOS background delivery bu yerel widget
turunda çalıştırılmadı; fiziksel cihaz staging smoke testi gerektirir.

## Artifact

Bu faz yeni APK üretmeyi zorunlu kılmadı. Mevcut debug APK secret taramasına dahil edildi; nihai APK
yolu, boyutu ve SHA-256 bilgisi FAZ 20 nihai raporunda yeniden üretilecek.
