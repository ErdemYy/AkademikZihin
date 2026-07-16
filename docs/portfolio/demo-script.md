# 90 saniyelik demo senaryosu

FFmpeg/video editörü ortamda bulunmadığı için ikili video dosyası üretilmedi.
Bu belge, mevcut gerçek ekran görüntüleriyle tekrarlanabilir çekim ve anlatım
planıdır.

| Süre | Ekran | Anlatım |
|---:|---|---|
| 0–10 sn | `dashboard.png` | “AkademikZihin ders, ödev, sınav ve programı tek öğrenci panelinde topluyor.” |
| 10–20 sn | `telegram.png` | “Telegram hesabı tek kullanımlık bağlantıyla eşleşiyor; kayıt öncesi açık onay istiyor.” |
| 20–30 sn | `google-calendar.png` | “Minimum scope'lu ayrı takvim, çift yönlü sync ve conflict yönetimi kullanılıyor.” |
| 30–42 sn | `study-plan.png` | “Planlayıcı teslim, sınav ve meşgul zamanları çakışmasız bloklara dönüştürüyor.” |
| 42–50 sn | `pomodoro.png` | “Odak oturumları server-time olayları ve idempotent geçişlerle kaydediliyor.” |
| 50–64 sn | `documents.png`, `quiz.png`, `flashcards.png` | “Belgeden özet, quiz ve aralıklı tekrar kartları üretilebiliyor.” |
| 64–74 sn | `rag.png` | “RAG yalnız sahip olunan kaynaklarda arıyor ve belge/sayfa citation döndürüyor.” |
| 74–84 sn | `analytics.png` | “Deterministik analitik ve haftalık raporlar çalışma davranışını görünür kılıyor.” |
| 84–90 sn | `security.png`, `mobile.png` | “RLS, veri hakları ve mobil istemciyle ürün güvenli uçtan uca kapanıyor.” |

## Çekim komutu

```powershell
pnpm db:start
pnpm --filter @akademikzihin/web exec playwright test --config playwright.portfolio.config.ts
```

Bu komut geçici sentetik kullanıcıyı kurar, 12 ekranı üretir ve kullanıcıyı
test sonunda siler. Gerçek kişisel veri veya production credential kullanılmaz.
