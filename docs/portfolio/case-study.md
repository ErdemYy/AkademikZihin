# AkademikZihin vaka çalışması

## Problem

Bir üniversite öğrencisinin programı, ödevleri, sınavları, e-posta duyuruları,
mesajları ve ders notları farklı sistemlerde kalır. Genel amaçlı AI araçları
bağlamı kalıcı ve güvenli biçimde taşımaz; kaynak göstermeden cevap verebilir
ve doğrudan takvim/veri değişikliği yapması risklidir.

## Ürün hipotezi

Öğrencinin verisini kullanıcı sahipli tek modelde toplar, doğal dil
girdilerini yapılandırılmış taslaklara çevirir ve dış sistem değişikliklerini
açık onaydan geçirirsek planlama yükünü azaltırken güveni koruyabiliriz.

## Çözüm

AkademikZihin üç yüzeyi ortak backend'e bağlar:

- Next.js web: tam yönetim, analitik, belge ve güvenlik işlemleri
- Flutter mobil: günlük akademik akışlar ve çevrimdışı okuma
- Telegram: hızlı komut ve onay akışı

Supabase kullanıcı/akademik veri sınırını, n8n uzun entegrasyon akışlarını,
server-side gateway'ler provider secretlarını yönetir. AI çıktıları Zod/JSON
şemasıyla doğrulanır; takvim, ödev veya sınav kaydı kullanıcı onayı olmadan
kesinleşmez.

## Önemli tasarım kararları

1. Multi-tenant güvenlik yalnız UI filtresine bırakılmadı; RLS ve composite
   foreign key ile veritabanına taşındı.
2. n8n tarayıcıya açılmadı; imzalı, kısa ömürlü ve replay korumalı server-side
   çağrı kullanıldı.
3. Google Calendar için uygulamaya ait ayrı takvim ve minimum scope seçildi.
4. RAG cevapları belge/chunk citation olmadan başarılı sayılmadı.
5. E-posta ve doğal dil girdileri doğrudan kayıt değil, onay bekleyen taslak
   üretir.
6. Production altyapısı secret olmadan yerel prova edilebilecek şekilde
   tasarlandı.

## Sonuç

Proje 17 migration, 79 uygulama tablosu, 26 workflow, 44 web sayfası, 21 API
route'u ve 18 mobil ekranlık uçtan uca bir portföy ürününe dönüştü. Kritik
akışlar pgTAP, Vitest, entegrasyon, Playwright, Axe, k6 ve Flutter testleriyle
doğrulandı.

Canlı kullanıcı etkisi ölçülmedi; proje production'a dağıtılmadı. Bu nedenle
“öğrenci başarısını artırdı” gibi doğrulanmamış ürün iddiası yapılmaz. Mevcut
sonuçlar mühendislik kapsamı, güvenlik kontrolleri ve yerel performans
ölçümleridir.

## Ekranlar

![Dashboard](screenshots/dashboard.png)

![Çalışma planı](screenshots/study-plan.png)

![Kaynaklı çalışma](screenshots/rag.png)
