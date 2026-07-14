# ADR-0004: Yapay zekâ sağlayıcısını bir uygulama sözleşmesi arkasında soyutla

- Durum: Kabul edildi
- Tarih: 2026-07-14
- Karar verenler: Proje sahibi ve proje planı
- İlgili faz: FAZ 0; aşamalı uygulama FAZ 5 ve sonrası

## Bağlam

Proje görev ayrıştırma, çalışma planı, özet, quiz, flashcard, kaynak tabanlı cevap ve haftalık rapor için yapay zekâ kullanacaktır. İlk sağlayıcı OpenAI olabilir; ancak iş kuralları tek bir SDK'ya, modele veya çıktı biçimine bağlı olmamalıdır.

## Karar sürücüleri

- Model ve sağlayıcı değiştirebilme
- Yapılandırılmış çıktıları tek noktada doğrulama
- Maliyet, token ve hata davranışını gözlemleme
- Kullanıcı verisini asgari düzeyde dış servise gönderme
- Testlerde sağlayıcı çağrısını deterministik bir adaptörle değiştirebilme

## Değerlendirilen seçenekler

1. Her özellikte doğrudan sağlayıcı SDK'sı çağırmak
2. Tek bir `AIProvider` sözleşmesi ve sağlayıcı adaptörleri kullanmak

## Karar

Uygulama aşağıdaki yetenekleri temsil eden sağlayıcıdan bağımsız bir sözleşme kullanacaktır:

```text
extractStructuredTask()
generateStudyPlan()
summarizeDocument()
generateQuiz()
generateFlashcards()
answerFromSources()
generateWeeklyReport()
```

Her metot:

- sürümlü girdi/çıktı şemasına sahip olur,
- runtime doğrulaması yapılmadan iş kuralına veri vermez,
- model/sağlayıcı metadatası ile token kullanımını raporlar,
- timeout ve güvenli hata sonucunu tanımlar,
- kritik belirsizlikleri kullanıcı onayına taşır.

OpenAI adaptörü ilk uygulama olabilir; model adları kodda sabitlenmez, ortam yapılandırmasından alınır.

## Sonuçlar

### Olumlu

- Sağlayıcı ve model değişiklikleri iş kurallarından ayrılır.
- Şema doğrulama, loglama ve hata davranışı tutarlı olur.
- Sahte adaptörlerle hızlı ve deterministik test yazılabilir.

### Olumsuz / ödünleşimler

- Farklı sağlayıcı yetenekleri ortak sözleşmeye uyarlanırken ek kod gerekir.
- En düşük ortak payda, bazı sağlayıcı özelliklerinin doğrudan kullanımını sınırlayabilir.
- Şema ve prompt sürümleri ayrıca yönetilmelidir.

## Güvenlik ve gizlilik etkisi

API anahtarları yalnızca sunucu/n8n ortamında tutulur. Modele yalnızca görev için gerekli veri gönderilir. Tam özel kullanıcı metni ve belge içeriği gereksiz loglanmaz. Belge tabanlı cevaplarda kaynak ve model çıkarımı ayrılır.

## Geçiş ve geri dönüş

Adaptör arabirimi sürümlenebilir. Yeni sağlayıcı paralel adaptörle eklenir ve özellik bazında yapılandırma ile seçilir.

## Doğrulama

İlgili fazlarda bozuk JSON'un reddedildiği, timeout'un güvenli sonuca döndüğü, model seçiminin yapılandırılabildiği ve token metadatasının kaydedildiği test edilmelidir.
