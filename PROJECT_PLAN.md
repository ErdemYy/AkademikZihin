# AkademikZihin — Ana Proje Planı ve Codex Uygulama Talimatı

> **Proje türü:** Yapay zekâ destekli kişisel üniversite öğrenci asistanı  
> **İlk kullanıcı:** Tek kullanıcı  
> **Gelecek hedefi:** Çok kullanıcılı, ölçeklenebilir ürüne dönüşebilme  
> **Ana otomasyon motoru:** n8n  
> **Veritabanı ve kimlik doğrulama:** Supabase  
> **Web:** Next.js + TypeScript  
> **Mobil:** Flutter  
> **Takvim:** Google Calendar  
> **Bildirim:** E-posta + Firebase Cloud Messaging  
> **Ek arayüz:** Telegram Bot  
> **Yapay zekâ:** OpenAI API veya sonradan değiştirilebilir sağlayıcı katmanı  
> **Dağıtım:** Başlangıçta yerel, daha sonra internete açık sunucu ve Docker

---

# 1. Codex İçin Zorunlu Çalışma Talimatları

Bu dosya projenin ana kaynak belgesidir. Codex bu projede aşağıdaki kurallara göre ilerlemelidir.

## 1.1 Faz sırasını bozma

- Fazlar sırasıyla uygulanmalıdır.
- Bir faz tamamlanmadan sonraki faza geçilmemelidir.
- Her faz sonunda:
  - Yapılan değişiklikler özetlenmelidir.
  - Oluşturulan dosyalar listelenmelidir.
  - Çalıştırılan testler belirtilmelidir.
  - Eksik veya başarısız noktalar açıkça yazılmalıdır.
  - Fazın kabul kriterleri tek tek kontrol edilmelidir.
- Kullanıcı açıkça istemeden bir sonraki faza otomatik geçilmemelidir.

## 1.2 Önce plan, sonra kod

Her fazın başında Codex:

1. Mevcut depo yapısını incelemeli.
2. Fazın hedeflerini tekrar etmeli.
3. Değişecek veya eklenecek dosyaları belirtmeli.
4. Teknik riskleri yazmalı.
5. Ardından uygulamaya başlamalıdır.

## 1.3 Güvenlik kuralları

- API anahtarları kaynak koda yazılmamalıdır.
- Tüm gizli değerler `.env` dosyalarında tutulmalıdır.
- `.env` dosyaları Git deposuna eklenmemelidir.
- Sadece `.env.example` paylaşılmalıdır.
- Supabase Row Level Security etkin olmalıdır.
- n8n webhook adresleri korumasız bırakılmamalıdır.
- Her webhook için doğrulama uygulanmalıdır.
- Kullanıcıdan gelen metinler, dosyalar ve parametreler doğrulanmalıdır.
- Dosya yüklemelerinde tür ve boyut kontrolü yapılmalıdır.
- Loglara erişim anahtarları veya özel veriler yazılmamalıdır.
- Google OAuth kapsamları minimum yetki prensibiyle seçilmelidir.

## 1.4 Kod kalitesi kuralları

- TypeScript tarafında `strict` mod kullanılmalıdır.
- `any` yalnızca zorunlu durumlarda ve açıklamayla kullanılmalıdır.
- Flutter tarafında null safety korunmalıdır.
- Fonksiyonlar tek sorumluluk ilkesine uygun olmalıdır.
- Tekrarlanan kodlar yardımcı modüllere taşınmalıdır.
- İş kuralları kullanıcı arayüzü bileşenlerine gömülmemelidir.
- Hata mesajları kullanıcı dostu, loglar geliştirici dostu olmalıdır.
- Tarih ve saat işlemleri `Europe/Istanbul` saat dilimini dikkate almalıdır.
- Veritabanındaki tarih-saat değerleri UTC olarak saklanmalı, arayüzde yerel saate çevrilmelidir.
- Üretim kodunda sahte veri kullanılmamalıdır.
- Test verileri yalnızca `tests`, `fixtures` veya yerel geliştirme ortamında tutulmalıdır.

## 1.5 Dokümantasyon kuralları

Her önemli modül için:

- Amaç
- Girdi
- Çıktı
- Hata durumları
- Çevresel değişkenler
- Çalıştırma yöntemi

belgelenmelidir.

Kök dizinde sürekli güncel tutulacak dosyalar:

- `README.md`
- `docs/architecture.md`
- `docs/database.md`
- `docs/workflows.md`
- `docs/security.md`
- `docs/deployment.md`
- `docs/testing.md`
- `CHANGELOG.md`

---

# 2. Proje Vizyonu

AkademikZihin, üniversite öğrencisinin akademik hayatını tek merkezden yöneten kişisel bir yapay zekâ asistanıdır.

Sistem:

- Ders programını yönetir.
- Ödevleri ve projeleri takip eder.
- Sınav tarihlerini kaydeder.
- Görevleri doğal dilden anlar.
- Google Calendar ile senkronize olur.
- Günlük ve haftalık çalışma planları üretir.
- PDF, DOCX, PPTX ve görsellerden ders içeriği çıkarır.
- Özet, quiz ve flashcard oluşturur.
- Not hesaplama yapar.
- Devamsızlığı takip eder.
- E-posta ve mobil bildirim gönderir.
- Web, mobil ve Telegram üzerinden kullanılabilir.
- Kullanıcının çalışma alışkanlıklarını analiz eder.
- İlk aşamada tek kullanıcıya hizmet eder.
- Daha sonra çok kullanıcılı ürüne dönüştürülebilir.

---

# 3. Ürün İlkeleri

## 3.1 Yapay zekâ yardımcıdır, karar verici değildir

Yapay zekâ:

- Taslak üretir.
- Bilgiyi sınıflandırır.
- Plan önerir.
- İçerik özetler.
- Quiz oluşturur.

Ancak kritik işlemler kullanıcı onayı olmadan yapılmamalıdır.

Kullanıcı onayı gerektiren işlemler:

- Takvimde mevcut etkinliği silme
- Takvimde büyük çaplı plan değişikliği
- Bir görevin son teslim tarihini değiştirme
- Yapay zekânın belirsiz bir tarihi yorumlaması
- Çalışma planını tamamen yeniden düzenleme
- Otomatik e-posta veya duyuru içeriğinden görev oluşturma
- Kaynak belgeden emin olunamayan bilgiyle içerik oluşturma

## 3.2 Kaynak gösterme

Belge tabanlı soru-cevapta:

- Cevabın hangi belgeye dayandığı belirtilmelidir.
- Mümkünse sayfa veya bölüm numarası gösterilmelidir.
- Kaynakta bulunmayan bilgi kaynakta varmış gibi sunulmamalıdır.
- Modelin çıkarımı ile kaynak bilgisi birbirinden ayrılmalıdır.

## 3.3 Hata toleransı

- Bir entegrasyon başarısız olduğunda tüm sistem durmamalıdır.
- Başarısız işler tekrar denenmelidir.
- Tekrar deneme sınırı olmalıdır.
- Kalıcı hata durumunda kullanıcı bilgilendirilmelidir.
- Kritik işlemler idempotent olmalıdır.
- Aynı webhook isteği iki kez geldiğinde çift kayıt oluşmamalıdır.

---

# 4. Kullanıcı Profili ve İlk Sürüm Kapsamı

## 4.1 İlk kullanıcı

- Sistem başlangıçta yalnızca proje sahibinin kullanımı içindir.
- Veritabanı yine de çok kullanıcılı yapıya uygun tasarlanmalıdır.
- Kullanıcıya ait tüm tablolarda `user_id` bulunmalıdır.
- Tüm sorgular kullanıcı kimliğiyle sınırlandırılmalıdır.

## 4.2 Gelecekte ürünleşme

Mimari aşağıdaki özelliklere sonradan izin vermelidir:

- Çoklu kullanıcı
- Üniversite bazlı ayarlar
- Farklı not sistemleri
- Abonelik modeli
- Kullanım kotası
- Takım veya çalışma grubu
- Yönetim paneli
- Kurumsal üniversite entegrasyonları
- Farklı yapay zekâ sağlayıcıları

---

# 5. Teknoloji Yığını

## 5.1 Monorepo

Tercih edilen yapı:

```text
akademikzihin/
├─ apps/
│  ├─ web/
│  ├─ mobile/
│  └─ telegram-bot/
├─ packages/
│  ├─ shared-types/
│  ├─ validation/
│  ├─ api-client/
│  └─ config/
├─ supabase/
│  ├─ migrations/
│  ├─ functions/
│  └─ seed/
├─ n8n/
│  ├─ workflows/
│  ├─ credentials.example/
│  └─ README.md
├─ infrastructure/
│  ├─ docker/
│  ├─ nginx/
│  └─ scripts/
├─ docs/
├─ tests/
├─ .env.example
├─ docker-compose.yml
├─ README.md
└─ CHANGELOG.md
```

## 5.2 Web

- Next.js
- TypeScript
- App Router
- Tailwind CSS
- Erişilebilir bileşen yapısı
- Supabase Auth
- Sunucu tarafı veri doğrulama
- Form doğrulama
- Responsive tasarım
- Açık ve koyu tema

## 5.3 Mobil

- Flutter
- Android ve iOS
- Supabase Auth
- FCM
- Çevrimdışı temel önbellek
- Güvenli token saklama
- Web ile ortak veri modellerine uyum

## 5.4 Otomasyon

- n8n
- Docker ile yerel çalışma
- Workflow JSON dosyalarının Git içinde tutulması
- Her workflow için dokümantasyon
- Webhook doğrulaması
- Retry ve hata akışları
- Supabase bağlantısı
- Google Calendar bağlantısı
- E-posta gönderimi
- Firebase bildirimleri
- Telegram Bot API
- Yapay zekâ sağlayıcı katmanı

## 5.5 Veritabanı

- Supabase PostgreSQL
- Supabase Auth
- Supabase Storage
- Row Level Security
- SQL migration dosyaları
- Geri alınabilir migration yaklaşımı
- Uygun indeksler
- Audit alanları

## 5.6 Yapay zekâ

Başlangıçta OpenAI API kullanılabilir. Ancak kod doğrudan tek sağlayıcıya kilitlenmemelidir.

Önerilen soyutlama:

```text
AIProvider
├─ extractStructuredTask()
├─ generateStudyPlan()
├─ summarizeDocument()
├─ generateQuiz()
├─ generateFlashcards()
├─ answerFromSources()
└─ generateWeeklyReport()
```

Her metot:

- Yapılandırılmış çıktı döndürmelidir.
- JSON şemasıyla doğrulanmalıdır.
- Hata durumunda güvenli geri dönüş sağlamalıdır.
- Kullanılan model ve token miktarını loglamalıdır.
- Kullanıcı verisini minimum düzeyde modele göndermelidir.

---

# 6. Sistem Mimarisi

```text
Web Uygulaması
Flutter Mobil Uygulaması
Telegram Botu
        │
        ▼
Kimlik Doğrulama ve API Katmanı
        │
        ├──────────────► Supabase PostgreSQL
        │
        ├──────────────► Supabase Storage
        │
        ▼
n8n Webhook ve İş Akışları
        │
        ├──────────────► Yapay Zekâ Sağlayıcısı
        ├──────────────► Google Calendar
        ├──────────────► E-posta Servisi
        ├──────────────► Firebase Cloud Messaging
        └──────────────► Telegram Bot API
```

## 6.1 Sorumluluk ayrımı

### Web ve mobil

- Kullanıcı arayüzü
- Kimlik doğrulama
- Formlar
- Görev görüntüleme
- Çalışma oturumu başlatma
- Quiz çözme
- Dosya yükleme
- Bildirim tercihleri

### Supabase

- Kalıcı veri
- Kimlik doğrulama
- Storage
- RLS
- Gerçek zamanlı güncellemeler
- Audit kayıtları

### n8n

- Zamanlanmış görevler
- Entegrasyonlar
- Bildirimler
- Yapay zekâ iş akışları
- Otomatik planlama
- Günlük ve haftalık raporlar
- Telegram mesaj işleme
- Belge işleme zinciri
- Hata ve retry yönetimi

### Yapay zekâ servisi

- Doğal dil ayrıştırma
- Özet
- Plan taslağı
- Soru üretimi
- Flashcard üretimi
- Kaynak tabanlı soru-cevap
- Haftalık değerlendirme

---

# 7. Temel Kullanım Senaryoları

## 7.1 Doğal dille ödev ekleme

Kullanıcı:

```text
Veri tabanı projesini 24 Temmuz saat 23.59'a kadar teslim etmem gerekiyor.
```

Sistem:

1. Mesajı alır.
2. Türü `assignment` olarak belirler.
3. Dersi eşleştirir.
4. Tarihi `Europe/Istanbul` saat diliminde yorumlar.
5. Yapılandırılmış ön izleme oluşturur.
6. Kullanıcıya onay gösterir.
7. Onaydan sonra Supabase'e kaydeder.
8. Google Calendar etkinliği oluşturur.
9. Hatırlatmalar planlar.
10. İşlem logu oluşturur.

## 7.2 Günlük özet

Her sabah:

- Bugünkü dersler
- Yaklaşan görevler
- Bugünkü çalışma planı
- Kritik teslimler
- Ertelenen görevler
- Toplam planlanan süre

e-posta ve mobil bildirim ile gönderilir.

## 7.3 PDF analizi

1. Kullanıcı PDF yükler.
2. Dosya türü ve boyutu doğrulanır.
3. Supabase Storage'a kaydedilir.
4. Metin çıkarılır.
5. Sayfa bazlı parçalara ayrılır.
6. Parçalar veritabanına yazılır.
7. Özet oluşturulur.
8. Kavramlar çıkarılır.
9. Quiz ve flashcard üretilir.
10. Sonuçlar ilgili derse bağlanır.

## 7.4 Akıllı planlama

1. Görevler ve sınavlar alınır.
2. Google Calendar dolulukları okunur.
3. Kullanıcının çalışma tercihleri alınır.
4. Öncelik puanı hesaplanır.
5. Taslak çalışma planı oluşturulur.
6. Çakışmalar kontrol edilir.
7. Kullanıcı onayı alınır.
8. Plan veritabanına ve takvime yazılır.

---

# 8. Veri Modeli

Aşağıdaki tablo isimleri başlangıç taslağıdır. Migration sırasında ayrıntılı SQL tanımları oluşturulmalıdır.

## 8.1 profiles

```text
id
email
full_name
timezone
locale
avatar_url
daily_summary_time
evening_summary_time
week_starts_on
created_at
updated_at
```

## 8.2 courses

```text
id
user_id
name
code
instructor
color
credit
ects
difficulty_level
attendance_limit_type
attendance_limit_value
is_active
created_at
updated_at
```

## 8.3 course_schedules

```text
id
user_id
course_id
day_of_week
start_time
end_time
location
schedule_type
start_date
end_date
google_event_id
created_at
updated_at
```

## 8.4 assignments

```text
id
user_id
course_id
title
description
due_at
priority
estimated_minutes
progress_percent
status
submission_url
source_type
source_reference
calendar_event_id
created_at
updated_at
completed_at
```

Durumlar:

```text
pending
planned
in_progress
completed
overdue
cancelled
```

## 8.5 assignment_steps

```text
id
user_id
assignment_id
title
order_index
estimated_minutes
status
completed_at
created_at
updated_at
```

## 8.6 exams

```text
id
user_id
course_id
exam_type
title
exam_at
location
weight_percent
target_grade
preparation_level
calendar_event_id
created_at
updated_at
```

## 8.7 exam_topics

```text
id
user_id
exam_id
title
importance_level
mastery_level
estimated_minutes
status
created_at
updated_at
```

## 8.8 study_plans

```text
id
user_id
title
period_start
period_end
status
generated_by
approved_at
created_at
updated_at
```

## 8.9 study_tasks

```text
id
user_id
study_plan_id
course_id
assignment_id
exam_id
title
description
scheduled_start
scheduled_end
status
priority_score
calendar_event_id
created_at
updated_at
completed_at
```

## 8.10 study_sessions

```text
id
user_id
course_id
study_task_id
started_at
ended_at
planned_minutes
actual_minutes
focus_score
interruption_count
notes
session_method
created_at
updated_at
```

## 8.11 grade_components

```text
id
user_id
course_id
name
component_type
weight_percent
score
maximum_score
exam_id
assignment_id
created_at
updated_at
```

## 8.12 attendance_records

```text
id
user_id
course_id
session_date
status
minutes_missed
note
created_at
updated_at
```

Durumlar:

```text
present
absent
late
excused
cancelled
```

## 8.13 documents

```text
id
user_id
course_id
title
file_name
file_path
mime_type
file_size
page_count
processing_status
processing_error
created_at
updated_at
```

## 8.14 document_chunks

```text
id
user_id
document_id
page_number
chunk_index
content
embedding
token_count
created_at
```

Embedding desteği kullanılacaksa `pgvector` değerlendirilebilir.

## 8.15 summaries

```text
id
user_id
document_id
summary_type
content
model_name
created_at
updated_at
```

## 8.16 flashcards

```text
id
user_id
course_id
document_id
front
back
difficulty
next_review_at
review_interval_days
ease_factor
created_at
updated_at
```

## 8.17 quizzes

```text
id
user_id
course_id
document_id
title
difficulty
question_count
created_at
updated_at
```

## 8.18 quiz_questions

```text
id
user_id
quiz_id
question_type
question_text
options_json
correct_answer_json
explanation
source_page
difficulty
created_at
updated_at
```

## 8.19 quiz_attempts

```text
id
user_id
quiz_id
started_at
completed_at
score
total_questions
correct_count
answers_json
created_at
```

## 8.20 notification_preferences

```text
id
user_id
email_enabled
push_enabled
telegram_enabled
daily_summary_enabled
evening_summary_enabled
assignment_reminders_enabled
exam_reminders_enabled
quiet_hours_start
quiet_hours_end
created_at
updated_at
```

## 8.21 notifications

```text
id
user_id
channel
notification_type
title
body
scheduled_at
sent_at
status
retry_count
error_message
related_entity_type
related_entity_id
idempotency_key
created_at
updated_at
```

## 8.22 calendar_connections

```text
id
user_id
provider
provider_account_email
access_token_encrypted
refresh_token_encrypted
token_expires_at
calendar_id
sync_enabled
created_at
updated_at
```

Tokenların doğrudan düz metin tutulması önerilmez. Güvenli secret yönetimi değerlendirilmelidir.

## 8.23 calendar_events

```text
id
user_id
provider
provider_event_id
entity_type
entity_id
sync_direction
last_synced_at
sync_status
sync_error
created_at
updated_at
```

## 8.24 ai_interactions

```text
id
user_id
interaction_type
provider
model
input_token_count
output_token_count
estimated_cost
status
error_message
related_entity_type
related_entity_id
created_at
```

Kullanıcının tam özel metni gereksiz yere loglanmamalıdır.

## 8.25 workflow_logs

```text
id
user_id
workflow_name
execution_id
status
started_at
finished_at
error_code
error_message
metadata_json
created_at
```

---

# 9. Row Level Security İlkeleri

Her kullanıcıya ait tablo için:

- `SELECT`: yalnızca `auth.uid() = user_id`
- `INSERT`: yalnızca `auth.uid() = user_id`
- `UPDATE`: yalnızca `auth.uid() = user_id`
- `DELETE`: yalnızca `auth.uid() = user_id`

Service role yalnızca güvenilir sunucu ve n8n işlemlerinde kullanılmalıdır.

Codex:

- Her migration içinde RLS politikalarını oluşturmalıdır.
- RLS kapalı tablo bırakmamalıdır.
- Testlerde başka kullanıcı verisine erişilemediğini doğrulamalıdır.

---

# 10. n8n Workflow Kataloğu

Her workflow JSON olarak `n8n/workflows/` altında saklanmalıdır.

Dosya adlandırma:

```text
WF-01-natural-language-task.json
WF-02-daily-summary.json
WF-03-notification-dispatcher.json
...
```

## WF-01 — Doğal Dilden Görev Ekleme

```text
Webhook / Telegram Trigger
→ İstek doğrulama
→ Kullanıcıyı belirleme
→ Metni normalize etme
→ AI yapılandırılmış veri çıkarımı
→ JSON şema doğrulama
→ Ders eşleştirme
→ Tarih ve saat doğrulama
→ Onay kaydı oluşturma
→ Kullanıcı onayı
→ Supabase kayıt
→ Google Calendar kayıt
→ Bildirim planlama
→ Başarı cevabı
```

Kabul kriterleri:

- Belirsiz tarih otomatik kaydedilmemeli.
- Aynı istek tekrarlandığında çift kayıt oluşmamalı.
- Hatalı AI çıktısı veritabanına yazılmamalı.
- İşlem audit loguna yazılmalı.

## WF-02 — Günlük Özet

```text
Schedule Trigger
→ Kullanıcı tercihlerini getir
→ Bugünkü dersleri getir
→ Bugünkü çalışma görevlerini getir
→ Yaklaşan teslimleri getir
→ Kritik riskleri hesapla
→ Özet metni oluştur
→ E-posta gönder
→ Push bildirimi gönder
→ Gönderim durumunu kaydet
```

## WF-03 — Bildirim Dağıtıcısı

```text
Schedule Trigger
→ Gönderim zamanı gelen kayıtları getir
→ Sessiz saatleri kontrol et
→ Kanal tercihlerini kontrol et
→ E-posta / push / Telegram gönder
→ Başarı veya hata durumunu güncelle
→ Gerekirse retry planla
```

## WF-04 — Akıllı Çalışma Planı

```text
Webhook / Schedule Trigger
→ Açık görevleri getir
→ Sınavları getir
→ Google Calendar doluluklarını getir
→ Kullanıcı çalışma tercihlerini getir
→ Öncelik puanı hesapla
→ AI plan taslağı üret
→ Süre ve çakışma doğrulaması
→ Kullanıcı onayına sun
→ Onaylanan planı kaydet
→ Calendar etkinliklerini oluştur
```

Öncelik puanı önerisi:

```text
Aciliyet              %35
Not etkisi            %20
Ders zorluğu          %15
Eksiklik seviyesi     %15
Tahmini süre          %10
Ertelenme sayısı      %5
```

Bu oranlar ayarlanabilir olmalıdır.

## WF-05 — Belge İşleme

```text
Storage Event / Webhook
→ Dosya doğrulama
→ Virüs taraması için entegrasyon noktası
→ Metin çıkarma
→ Sayfa bazlı parçalama
→ Parçaları kaydetme
→ Özet üretme
→ Kavram çıkarma
→ Quiz üretme
→ Flashcard üretme
→ Processing status güncelleme
```

## WF-06 — Haftalık Rapor

```text
Schedule Trigger
→ Haftalık çalışma oturumlarını getir
→ Tamamlanan görevleri getir
→ Ertelenen görevleri getir
→ Ders bazlı süreleri hesapla
→ Hedef-gerçekleşen karşılaştır
→ AI değerlendirmesi oluştur
→ E-posta gönder
→ Rapor kaydı oluştur
```

## WF-07 — Devamsızlık Risk Uyarısı

```text
Database Event / Webhook
→ Dersin devamsızlık kuralını getir
→ Kullanılan hakkı hesapla
→ Risk seviyesini belirle
→ Kritikse bildirim oluştur
→ Sonucu kaydet
```

## WF-08 — Quiz ve Aralıklı Tekrar

```text
Quiz sonucu al
→ Cevapları değerlendir
→ Zayıf konuları belirle
→ Flashcard tekrar tarihlerini hesapla
→ Yeni tekrar görevleri oluştur
→ Kullanıcıya sonuç gönder
```

## WF-09 — Akşam Değerlendirmesi

```text
Schedule Trigger
→ Günlük planı getir
→ Tamamlanan görevleri getir
→ Ertelenenleri belirle
→ Çalışma süresini hesapla
→ Kısa değerlendirme oluştur
→ E-posta ve push gönder
```

## WF-10 — Google Calendar Senkronizasyonu

```text
Schedule Trigger / Webhook
→ Token yenile
→ Son senkronizasyondan sonraki değişiklikleri getir
→ Çakışmaları belirle
→ Güvenli değişiklikleri uygula
→ Kritik değişiklikleri onaya gönder
→ Senkronizasyon kaydı oluştur
```

## WF-11 — E-posta Duyuru Analizi

Bu özellik sonraki fazda etkinleştirilmelidir.

```text
Yeni e-posta
→ Gönderen ve içerik güven kontrolü
→ Akademik içerik sınıflandırması
→ Tarih, ders ve görev çıkarımı
→ Taslak görev oluşturma
→ Kullanıcı onayına gönderme
→ Onay sonrası kaydetme
```

## WF-12 — Hata İşleme

```text
Error Trigger
→ Hata bilgilerini normalize et
→ Hassas verileri maskele
→ workflow_logs tablosuna yaz
→ Kritikse geliştirici bildirimi oluştur
→ Retry uygunsa tekrar sıraya al
```

---

# 11. Bildirim Kuralları

## 11.1 Varsayılan hatırlatma şablonu

Ödev:

- 7 gün önce
- 3 gün önce
- 1 gün önce
- 3 saat önce

Sınav:

- 14 gün önce
- 7 gün önce
- 3 gün önce
- 1 gün önce
- 2 saat önce

Çalışma oturumu:

- 10 dakika önce

Bu değerler kullanıcı ayarlarından değiştirilebilir olmalıdır.

## 11.2 Sessiz saatler

Varsayılan:

```text
23:00 – 08:00
```

Kritik olmayan bildirimler sessiz saatlerde ertelenmelidir.

## 11.3 Bildirim idempotency

Her bildirim için benzersiz `idempotency_key` oluşturulmalıdır.

Örnek:

```text
assignment:{assignment_id}:reminder:24h:email
```

---

# 12. Google Calendar Entegrasyonu

## 12.1 Takvime yazılacak kayıtlar

- Dersler
- Sınavlar
- Ödev teslim tarihleri
- Çalışma oturumları

## 12.2 Takvimden okunacak kayıtlar

- Kişisel etkinlikler
- Müsait olmayan saatler
- Çakışan planlar

## 12.3 Senkronizasyon ilkeleri

- Dış takvimde kullanıcı tarafından değiştirilen etkinlikler doğrudan silinmemelidir.
- Çift yönlü senkronizasyonda kaynak alanı tutulmalıdır.
- Çakışma durumunda kullanıcı onayı istenmelidir.
- Tekrarlayan ders etkinlikleri ayrı dikkatle yönetilmelidir.
- Refresh token yenileme hataları kullanıcıya bildirilmelidir.

---

# 13. Web Uygulaması Ekranları

## 13.1 Kimlik doğrulama

- Giriş
- Çıkış
- Şifre sıfırlama
- Google ile giriş seçeneği
- Oturum koruması

## 13.2 Dashboard

Gösterilecekler:

- Bugünkü dersler
- Bugünkü çalışma planı
- Yaklaşan ödevler
- Yaklaşan sınavlar
- Haftalık çalışma süresi
- Tamamlanma oranı
- Kritik uyarılar
- Hızlı görev ekleme

## 13.3 Dersler

- Ders listesi
- Ders ekleme
- Ders düzenleme
- Ders detay sayfası
- Haftalık program
- Öğretim elemanı
- Kredi ve AKTS
- Devamsızlık durumu
- Bağlı belgeler
- Bağlı görevler

## 13.4 Görevler

- Liste
- Kanban
- Takvim görünümü
- Filtreleme
- Öncelik
- Alt görevler
- İlerleme yüzdesi
- Tamamlama
- Gecikme durumu

## 13.5 Sınavlar

- Yaklaşan sınavlar
- Konu listesi
- Hazırlık seviyesi
- Hedef not
- Çalışma planı
- Geri sayım

## 13.6 Çalışma planı

- Günlük görünüm
- Haftalık görünüm
- Planı onaylama
- Görevi taşıma
- Çakışma uyarısı
- Planı yeniden oluşturma

## 13.7 Belgeler

- Dosya yükleme
- İşleme durumu
- Özet
- Kavramlar
- Quiz oluşturma
- Flashcard oluşturma
- Kaynak tabanlı soru-cevap

## 13.8 Quiz ve flashcard

- Quiz listesi
- Quiz çözme
- Sonuç analizi
- Yanlış sorular
- Flashcard tekrar ekranı
- Aralıklı tekrar takvimi

## 13.9 Notlar

- Vize, final, quiz ve ödev bileşenleri
- Ağırlık yüzdeleri
- Mevcut ortalama
- Hedef nota ulaşmak için gereken puan
- Dönem ortalaması tahmini

## 13.10 Devamsızlık

- Ders bazında durum
- Kalan hak
- Risk seviyesi
- Takvim görünümü
- Manuel kayıt ekleme

## 13.11 İstatistikler

- Günlük çalışma süresi
- Haftalık çalışma süresi
- Ders bazında dağılım
- Tamamlama oranı
- Erteleme sayısı
- Odak puanı
- Hedef-gerçekleşen karşılaştırması

## 13.12 Ayarlar

- Tema
- Dil
- Saat dilimi
- Günlük özet saati
- Akşam özeti saati
- Bildirim kanalları
- Sessiz saatler
- Google Calendar bağlantısı
- Telegram bağlantısı
- Veri dışa aktarma
- Hesap silme

---

# 14. Mobil Uygulama Ekranları

- Giriş
- Ana ekran
- Bugünün planı
- Ders programı
- Görevler
- Sınavlar
- Çalışma oturumu
- Pomodoro
- Quiz
- Flashcard
- Belge yükleme
- Bildirim merkezi
- Ayarlar

Mobil uygulamada ilk sürümde ağır belge analizini cihazda yapmak yerine dosya sunucuya yüklenmelidir.

---

# 15. Telegram Bot Özellikleri

Komutlar:

```text
/start
/bugun
/yarin
/hafta
/dersler
/odevler
/sinavlar
/plan
/notlar
/devamsizlik
/istatistik
/ayarlar
/yardim
```

Doğal dil örnekleri:

```text
Yarın 19.00'da SQL çalışmayı ekle.
Veri tabanı ödevini cuma gece yarısına kadar teslim etmem gerekiyor.
Bugünkü programımı göster.
Bu hafta kaç saat çalıştım?
İşletim sistemleri dersinde kaç devamsızlığım kaldı?
```

Bot:

- Kimliği güvenli eşleştirmelidir.
- Telegram kullanıcı ID'si profile bağlanmalıdır.
- Kritik işlemlerde inline onay butonu kullanmalıdır.
- Aynı mesajın tekrar işlenmesini engellemelidir.

---

# 16. Tasarım Sistemi

## 16.1 Tema

- Açık tema
- Koyu tema
- Sistem temasını takip etme

## 16.2 Tasarım ilkeleri

- Sade
- Modern
- Akademik
- Bilgi yoğunluğu dengeli
- Erişilebilir
- Mobil öncelikli
- Gereksiz animasyondan kaçınan
- Net durum renkleri kullanan

## 16.3 Erişilebilirlik

- Klavye ile kullanım
- Ekran okuyucu etiketleri
- Yeterli renk kontrastı
- Renk dışında ikon ve metinle durum belirtme
- Form hata açıklamaları
- Büyük metin desteği
- Mobilde minimum dokunma alanları

---

# 17. API Tasarımı

Web ve mobil uygulama mümkün olduğunca ortak API sözleşmelerini kullanmalıdır.

Örnek uç noktalar:

```text
POST   /api/tasks/parse
POST   /api/assignments
GET    /api/assignments
PATCH  /api/assignments/:id
DELETE /api/assignments/:id

POST   /api/exams
GET    /api/exams
PATCH  /api/exams/:id

POST   /api/study-plans/generate
POST   /api/study-plans/:id/approve
GET    /api/study-plans/current

POST   /api/documents/upload
GET    /api/documents/:id
POST   /api/documents/:id/summarize
POST   /api/documents/:id/generate-quiz

POST   /api/calendar/connect
POST   /api/calendar/sync

GET    /api/reports/weekly
```

Her uç noktada:

- Kimlik doğrulama
- Yetkilendirme
- Veri doğrulama
- Rate limit
- Hata standardı
- Audit log

bulunmalıdır.

Standart hata cevabı:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Gönderilen bilgiler geçersiz.",
    "details": {}
  }
}
```

---

# 18. Çevresel Değişkenler

`.env.example` içinde aşağıdaki gruplar bulunmalıdır:

```text
# App
APP_ENV=
APP_URL=
APP_TIMEZONE=Europe/Istanbul

# Supabase
SUPABASE_URL=
SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# n8n
N8N_HOST=
N8N_PORT=
N8N_PROTOCOL=
N8N_ENCRYPTION_KEY=
N8N_WEBHOOK_SECRET=

# OpenAI
OPENAI_API_KEY=
OPENAI_MODEL_TASK_PARSER=
OPENAI_MODEL_SUMMARY=
OPENAI_MODEL_QUIZ=

# Google
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=

# Email
EMAIL_PROVIDER=
EMAIL_FROM=
RESEND_API_KEY=
SMTP_HOST=
SMTP_PORT=
SMTP_USER=
SMTP_PASSWORD=

# Firebase
FIREBASE_PROJECT_ID=
FIREBASE_CLIENT_EMAIL=
FIREBASE_PRIVATE_KEY=

# Telegram
TELEGRAM_BOT_TOKEN=
TELEGRAM_WEBHOOK_SECRET=

# Security
APP_ENCRYPTION_KEY=
CRON_SECRET=
```

Gerçek anahtarlar hiçbir zaman örnek dosyaya yazılmamalıdır.

---

# 19. Test Stratejisi

## 19.1 Web

- Unit test
- Component test
- API integration test
- End-to-end test

## 19.2 Flutter

- Unit test
- Widget test
- Integration test

## 19.3 Supabase

- Migration test
- RLS test
- Policy test
- Constraint test
- Index kontrolü

## 19.4 n8n

Her workflow için:

- Başarılı senaryo
- Eksik veri
- Geçersiz kimlik
- AI JSON hatası
- API timeout
- Tekrar gelen istek
- Yetkisiz webhook
- Entegrasyon hatası
- Retry sınırı

test edilmelidir.

## 19.5 Kritik uçtan uca senaryo

```text
Telegram'dan doğal dil mesajı
→ AI ayrıştırma
→ Kullanıcı onayı
→ Supabase kayıt
→ Google Calendar kayıt
→ E-posta hatırlatma planlama
→ Mobil bildirim
→ Web ve mobilde görünme
```

Bu senaryo ürünün temel kabul testidir.

---

# 20. Loglama ve Gözlemlenebilirlik

- Yapılandırılmış log
- Hata kodları
- Workflow execution ID
- Request correlation ID
- Bildirim gönderim durumu
- AI kullanım maliyeti
- API gecikmesi
- Takvim senkronizasyon hataları
- Belge işleme süresi

Üretimde:

- Hassas veri maskeleme
- Log saklama süresi
- Hata alarmı
- Yedekleme alarmı

uygulanmalıdır.

---

# 21. Yedekleme ve Veri Taşınabilirliği

- Supabase otomatik yedekleme seçenekleri değerlendirilmelidir.
- Haftalık mantıksal veritabanı yedeği alınmalıdır.
- Kullanıcı verileri JSON veya CSV olarak dışa aktarılabilmelidir.
- Belgeler için storage yedekleme planı olmalıdır.
- Geri yükleme prosedürü belgelenmelidir.
- Hesap silme işlemi ilişkili verileri güvenli biçimde kaldırmalıdır.

---

# 22. Fazlar

---

## FAZ 0 — Proje Kuralları ve Karar Kaydı

### Amaç

Proje başlamadan mimari ve çalışma kurallarını sabitlemek.

### Görevler

- Bu dosyayı depo köküne ekle.
- `README.md` oluştur.
- `docs/decisions/` klasörü oluştur.
- Mimari karar kayıtları için ADR şablonu oluştur.
- Kod stili kurallarını ekle.
- Branch ve commit standardını belirle.
- Issue ve pull request şablonları oluştur.
- `.editorconfig` ekle.
- `.gitignore` ekle.
- `.env.example` ekle.

### Teslimatlar

```text
README.md
PROJECT_PLAN.md
docs/decisions/0001-monorepo.md
docs/decisions/0002-supabase.md
docs/decisions/0003-n8n.md
docs/decisions/0004-ai-provider-abstraction.md
CONTRIBUTING.md
CHANGELOG.md
.env.example
.editorconfig
.gitignore
```

### Kabul kriterleri

- Proje amaçları README içinde açık.
- Gizli anahtarlar depoya girmiyor.
- Faz sırası belgelenmiş.
- Mimari karar kayıtları mevcut.
- Kurulum için temel talimatlar yazılmış.

---

## FAZ 1 — Monorepo ve Yerel Geliştirme Altyapısı

### Amaç

Web, mobil, ortak paketler ve n8n için düzenli temel yapı kurmak.

### Görevler

- Monorepo klasör yapısını oluştur.
- Web uygulamasını başlat.
- Flutter uygulamasını başlat.
- Ortak TypeScript paketlerini oluştur.
- Docker Compose temelini oluştur.
- n8n yerel servisini ekle.
- PostgreSQL doğrudan Docker içinde kullanılmayacaksa Supabase bağlantısını yapılandır.
- Ortam değişkeni yönetimini kur.
- Temel lint ve format ayarlarını ekle.
- CI başlangıç iş akışını oluştur.

### Kabul kriterleri

- Web yerelde açılıyor.
- Flutter uygulaması çalışıyor.
- n8n Docker ile açılıyor.
- Ortam değişkenleri doğrulanıyor.
- Lint komutları başarılı.
- Test komutları boş projede başarılı.
- CI temel kontrolleri çalıştırıyor.

---

## FAZ 2 — Supabase Veritabanı, Auth ve RLS

### Amaç

Güvenli veri katmanını kurmak.

### Görevler

- Supabase projesini yapılandır.
- İlk migration dosyalarını oluştur.
- `profiles`, `courses`, `course_schedules`, `assignments`, `exams`, `notification_preferences` tablolarını oluştur.
- Gerekli enum veya check constraint yapılarını ekle.
- İndeksleri oluştur.
- RLS'yi etkinleştir.
- Kullanıcı politikalarını yaz.
- Auth sonrası profile oluşturma mekanizması kur.
- RLS testleri yaz.
- Veritabanı dokümantasyonunu oluştur.

### Kabul kriterleri

- Kullanıcı giriş yapabiliyor.
- Profile otomatik oluşuyor.
- Kullanıcı yalnızca kendi verisini okuyabiliyor.
- Başka kullanıcı verisine erişim testte engelleniyor.
- Migration sıfırdan uygulanabiliyor.
- Migration geri alma yaklaşımı belgelenmiş.

---

## FAZ 3 — Temel Web Uygulaması

### Amaç

Ders, ödev ve sınav yönetimi için kullanılabilir web arayüzü oluşturmak.

### Görevler

- Giriş ekranı
- Dashboard iskeleti
- Ders listeleme ve ekleme
- Haftalık ders programı
- Ödev CRUD
- Sınav CRUD
- Form doğrulama
- Loading, empty ve error durumları
- Açık/koyu tema
- Responsive tasarım
- Erişilebilirlik kontrolleri

### Kabul kriterleri

- Kullanıcı giriş yapabiliyor.
- Ders ekleyip düzenleyebiliyor.
- Ödev ekleyip tamamlayabiliyor.
- Sınav ekleyebiliyor.
- Veriler Supabase'e kaydediliyor.
- Başka kullanıcı verisi görünmüyor.
- Mobil ekran boyutunda arayüz kullanılabilir.

---

## FAZ 4 — n8n Temel Entegrasyon Katmanı

### Amaç

Web uygulaması ve n8n arasında güvenli otomasyon bağlantısı kurmak.

### Görevler

- Güvenli webhook standardı oluştur.
- HMAC veya eşdeğer doğrulama uygula.
- Request ID ve idempotency key desteği ekle.
- n8n Supabase bağlantısını yapılandır.
- `workflow_logs` tablosunu ekle.
- WF-12 hata işleme workflow'unu oluştur.
- İlk örnek workflow ile test et.
- Workflow export ve Git saklama prosedürünü belgele.

### Kabul kriterleri

- Yetkisiz webhook reddediliyor.
- Aynı istek iki kez işlendiğinde çift kayıt oluşmuyor.
- Workflow hataları loglanıyor.
- n8n workflow JSON'u Git içinde bulunuyor.
- Hassas bilgiler workflow dosyasına gömülmüyor.

---

## FAZ 5 — Telegram Bot ve Doğal Dil Görev Ekleme

### Amaç

Telegram üzerinden doğal dil ile ödev, sınav ve çalışma görevi eklemek.

### Görevler

- Telegram bot oluştur.
- Kullanıcı ID eşleştirme akışı kur.
- Telegram webhook güvenliği uygula.
- Doğal dil görev ayrıştırma servisi oluştur.
- Yapılandırılmış JSON şeması tanımla.
- Ders eşleştirme mantığı kur.
- Tarih belirsizliği kontrolü yap.
- Inline onay butonları ekle.
- Onay sonrası Supabase kaydı oluştur.
- İşlem geçmişi kaydet.
- `/bugun`, `/odevler`, `/sinavlar`, `/plan` komutlarını ekle.

### Kabul kriterleri

- Kullanıcı Telegram hesabını güvenli bağlayabiliyor.
- Doğal dilde ödev ekleyebiliyor.
- Belirsiz tarih onay olmadan kaydedilmiyor.
- Onay sonrası kayıt web uygulamasında görünüyor.
- Aynı Telegram güncellemesi iki kez işlenmiyor.

---

## FAZ 6 — Google Calendar Entegrasyonu

### Amaç

Ders, sınav, ödev ve çalışma oturumlarını Google Calendar ile senkronize etmek.

### Görevler

- Google OAuth bağlantısı kur.
- Token yenileme akışı ekle.
- Takvim seçimi ekranı ekle.
- Dersleri tekrarlayan etkinlik olarak oluştur.
- Sınav ve ödevleri takvime yaz.
- Takvim event ID'lerini veritabanında sakla.
- Silme ve güncelleme senaryolarını yönet.
- Çakışma kontrolü ekle.
- WF-10 senkronizasyon workflow'unu oluştur.
- Senkronizasyon logları ekle.

### Kabul kriterleri

- Google hesabı bağlanabiliyor.
- Dersler takvime ekleniyor.
- Ödev teslim tarihi takvimde görünüyor.
- Event güncellemesi çift kayıt oluşturmuyor.
- Token süresi dolduğunda yenileniyor.
- Kritik senkronizasyon hatası kullanıcıya gösteriliyor.

---

## FAZ 7 — E-posta ve Mobil Bildirim Altyapısı

### Amaç

Günlük özet, yaklaşan görev ve çalışma planı bildirimlerini göndermek.

### Görevler

- E-posta sağlayıcısını yapılandır.
- E-posta şablonları oluştur.
- Firebase projesini bağla.
- FCM token kayıt tablosu ekle.
- Mobil cihaz token yönetimi yap.
- `notifications` tablosunu oluştur.
- WF-02 günlük özet workflow'unu oluştur.
- WF-03 bildirim dağıtıcısını oluştur.
- WF-09 akşam değerlendirmesini oluştur.
- Sessiz saatleri uygula.
- Retry ve idempotency ekle.

### Kabul kriterleri

- Günlük özet e-posta olarak geliyor.
- Push bildirim test cihazına ulaşıyor.
- Aynı bildirim iki kez gönderilmiyor.
- Sessiz saatlerde kritik olmayan bildirim erteleniyor.
- Başarısız gönderimler retry alıyor.
- Bildirim tercihleri çalışıyor.

---

## FAZ 8 — Akıllı Çalışma Planı

### Amaç

Görevler, sınavlar ve müsait zamanlara göre çalışma planı üretmek.

### Görevler

- Çalışma tercihleri tablosu oluştur.
- Günlük maksimum çalışma süresi ayarı ekle.
- Çalışma blok uzunluğu ayarı ekle.
- Google Calendar doluluklarını al.
- Öncelik puanı algoritması oluştur.
- AI plan şeması tanımla.
- Plan doğrulayıcı yaz.
- Çakışma kontrolü yap.
- Kullanıcı onay ekranı oluştur.
- Onaylanan planı takvime yaz.
- Tamamlanmayan görev için yeniden planlama önerisi üret.
- WF-04 workflow'unu oluştur.

### Kabul kriterleri

- Plan boş zamanlara yerleşiyor.
- Çakışma üretmiyor.
- Günlük maksimum süreyi aşmıyor.
- Kullanıcı onayı olmadan takvime yazmıyor.
- Plan web ve mobilde görüntülenebiliyor.
- Geciken görev için yeniden plan önerisi geliyor.

---

## FAZ 9 — Flutter Mobil Uygulaması Temel Sürüm

### Amaç

Günlük kullanım için Android ve iOS mobil arayüzü oluşturmak.

### Görevler

- Supabase Auth entegrasyonu
- Güvenli oturum yönetimi
- Ana ekran
- Bugünün planı
- Ders programı
- Ödev listesi
- Sınav listesi
- Görev tamamlama
- FCM entegrasyonu
- Bildirim yönlendirmesi
- Temel çevrimdışı önbellek
- Hata ve boş durum ekranları

### Kabul kriterleri

- Kullanıcı giriş yapabiliyor.
- Bugünkü programı görebiliyor.
- Görevi tamamlayabiliyor.
- Push bildirime tıklayınca ilgili ekrana gidiyor.
- Android cihazda çalışıyor.
- iOS simülatörü veya cihazında çalışıyor.

---

## FAZ 10 — Çalışma Oturumu ve Pomodoro

### Amaç

Çalışma sürelerini ve odak performansını takip etmek.

### Görevler

- `study_sessions` tablosunu oluştur.
- Serbest çalışma modu
- 25/5
- 40/10
- 50/10
- Özel süre
- Duraklatma ve devam ettirme
- Oturum notu
- Odak puanı
- Kesinti sayısı
- Web ve mobil oturum ekranı
- İstatistiklere veri gönderme

### Kabul kriterleri

- Oturum başlatılıp bitirilebiliyor.
- Süre doğru kaydediliyor.
- Uygulama kısa süre arka plana gittiğinde zaman bozulmuyor.
- Oturum derse ve çalışma görevine bağlanabiliyor.
- Haftalık toplam süre hesaplanabiliyor.

---

## FAZ 11 — Not ve Devamsızlık Yönetimi

### Amaç

Akademik başarı ve devamsızlık riskini takip etmek.

### Görevler

- `grade_components` tablosunu oluştur.
- Not ağırlığı sistemi ekle.
- Geçmek için gereken not hesaplama
- Hedef not hesaplama
- Kredi ve AKTS tabanlı dönem ortalaması
- `attendance_records` tablosunu oluştur.
- Devamsızlık kuralı tanımlama
- Kalan hak hesaplama
- Risk seviyesi
- WF-07 devamsızlık uyarısı
- Web ve mobil ekranları

### Kabul kriterleri

- Ağırlık toplamı doğrulanıyor.
- Gerekli final notu doğru hesaplanıyor.
- Devamsızlık riski gösteriliyor.
- Sistem tahmini olduğunu açıkça belirtiyor.
- Kritik riskte bildirim oluşuyor.

---

## FAZ 12 — Belge Yükleme ve İşleme

### Amaç

Ders notlarını sisteme yükleyip analiz etmek.

### Görevler

- Supabase Storage bucket oluştur.
- Güvenli upload policy yaz.
- Dosya türü ve boyut limiti uygula.
- `documents` ve `document_chunks` tablolarını oluştur.
- PDF metin çıkarma
- DOCX metin çıkarma
- PPTX metin çıkarma
- Görsel için OCR entegrasyon noktası
- Sayfa bazlı parçalama
- İşleme durumu
- Hata yönetimi
- WF-05 belge işleme workflow'u
- Web ve mobil belge ekranları

### Kabul kriterleri

- Desteklenen dosya yüklenebiliyor.
- Desteklenmeyen dosya reddediliyor.
- İşleme durumu görüntüleniyor.
- Sayfa bilgisi korunuyor.
- Hata durumunda kullanıcı açıklama görüyor.
- Başka kullanıcı dosyasına erişilemiyor.

---

## FAZ 13 — Özet, Quiz ve Flashcard

### Amaç

Belgelerden kişiselleştirilmiş çalışma materyali üretmek.

### Görevler

- Özet türleri
- Kavram listesi
- Çoktan seçmeli soru
- Doğru/yanlış soru
- Açık uçlu soru
- Kod ve SQL soru tipleri için altyapı
- Flashcard üretimi
- Kaynak sayfa ilişkisi
- Quiz çözme ekranı
- Quiz sonucu kaydetme
- Aralıklı tekrar algoritması
- WF-08 workflow'u

### Kabul kriterleri

- Belgeden özet üretilebiliyor.
- Sorular kaynak sayfasıyla ilişkilendiriliyor.
- Quiz sonucu kaydediliyor.
- Yanlış sorular tekrar planına giriyor.
- Flashcard tekrar tarihi hesaplanıyor.
- AI çıktıları JSON şemasıyla doğrulanıyor.

---

## FAZ 14 — Kaynak Tabanlı Soru-Cevap

### Amaç

Yüklenen ders materyallerine dayalı güvenilir soru-cevap sistemi oluşturmak.

### Görevler

- Embedding sağlayıcı katmanı
- `pgvector` kurulumu
- Chunk embedding üretimi
- Benzerlik araması
- Kaynak seçimi
- RAG cevap üretimi
- Sayfa ve belge referansı
- “Kaynakta bulunamadı” davranışı
- Web ve mobil sohbet ekranı
- Maliyet ve token loglama

### Kabul kriterleri

- Cevaplar ilgili belge parçalarına dayanıyor.
- Kaynaklar gösteriliyor.
- Kaynakta olmayan bilgi uydurulmuyor.
- Yetkisiz kullanıcı başka belgeyi sorgulayamıyor.
- Maliyet loglanıyor.

---

## FAZ 15 — Haftalık Rapor ve İstatistikler

### Amaç

Çalışma alışkanlıklarını ölçmek ve anlamlı geri bildirim üretmek.

### Görevler

- Haftalık çalışma süresi
- Ders bazlı dağılım
- Tamamlama oranı
- Erteleme oranı
- Planlanan-gerçekleşen süre
- Odak puanı
- Zayıf dersler
- AI haftalık değerlendirme
- WF-06 haftalık rapor
- Web grafik ekranları
- E-posta rapor şablonu

### Kabul kriterleri

- Haftalık rapor doğru verilerle oluşuyor.
- Grafikler boş veri durumunu yönetiyor.
- AI değerlendirmesi sayısal verilerle tutarlı.
- Rapor e-posta ile geliyor.
- Rapor geçmişi görüntülenebiliyor.

---

## FAZ 16 — E-posta Duyuru Analizi

### Amaç

Üniversite veya ders e-postalarından güvenli biçimde taslak görev çıkarmak.

### Görevler

- Gmail veya IMAP entegrasyon stratejisi
- Gönderen güven listesi
- Duyuru sınıflandırması
- Ders eşleştirme
- Tarih ve görev çıkarımı
- Taslak kayıt
- Kullanıcı onayı
- E-posta içeriği saklama politikası
- WF-11 workflow'u

### Kabul kriterleri

- E-posta otomatik olarak kesin görev oluşturmuyor.
- Kullanıcı onayı gerekiyor.
- Güvenilmeyen gönderen işaretleniyor.
- Belirsiz tarih açıkça gösteriliyor.
- Gereksiz e-posta içeriği saklanmıyor.

---

## FAZ 17 — Güvenlik Sertleştirme

### Amaç

Projeyi internete açılmaya hazır hale getirmek.

### Görevler

- Tüm RLS politikalarını tekrar denetle.
- Rate limit uygula.
- Webhook secret rotasyonu ekle.
- CSP ve güvenlik başlıkları ekle.
- Dosya upload güvenliğini güçlendir.
- Secret taraması ekle.
- Dependency güvenlik taraması ekle.
- Audit loglarını gözden geçir.
- OAuth kapsamlarını azalt.
- Veri dışa aktarma ve silme mekanizması ekle.
- Tehdit modeli dokümanı oluştur.

### Kabul kriterleri

- Kritik güvenlik açığı bulunmuyor.
- Secret taraması başarılı.
- Yetkisiz erişim testleri başarısız oluyor.
- Rate limit çalışıyor.
- Hesap silme verileri temizliyor.
- Güvenlik dokümantasyonu tamam.

---

## FAZ 18 — Uçtan Uca Test ve Performans

### Amaç

Ürünün temel akışlarını güvenilir hale getirmek.

### Görevler

- E2E test paketi
- Telegram → Supabase → Calendar → Bildirim testi
- Dosya yükleme ve quiz testi
- RLS saldırı testleri
- Idempotency testleri
- Retry testleri
- Performans ölçümü
- Büyük belge testi
- Zayıf bağlantı testi
- Mobil arka plan davranışı
- Erişilebilirlik testi

### Kabul kriterleri

- Kritik kullanıcı akışları otomatik testlerle kapsanıyor.
- Çift kayıt oluşmuyor.
- Workflow timeout durumları yönetiliyor.
- Web temel sayfaları kabul edilebilir sürede açılıyor.
- Mobil temel akışlar kararlı.
- Kritik erişilebilirlik hatası bulunmuyor.

---

## FAZ 19 — Sunucuya Kurulum

### Amaç

n8n ve gerekli servisleri internete açık güvenli sunucuda çalıştırmak.

### Görevler

- VPS seçimi
- Docker Compose üretim yapılandırması
- Alan adı
- HTTPS
- Reverse proxy
- n8n güvenli yapılandırması
- Yedekleme
- Firewall
- Health check
- Log rotasyonu
- Monitoring
- Otomatik yeniden başlatma
- Deployment dokümantasyonu

### Kabul kriterleri

- HTTPS zorunlu.
- n8n paneli güvenli.
- Webhooklar çalışıyor.
- Yedekleme test edilmiş.
- Sunucu yeniden başladığında servisler açılıyor.
- Health check başarısızlığında alarm oluşuyor.

---

## FAZ 20 — Portföy Sunumu ve Ürünleşme Hazırlığı

### Amaç

Projeyi staj ve iş başvurularında güçlü biçimde sunmak.

### Görevler

- Profesyonel README
- Mimari diyagram
- Özellik ekran görüntüleri
- Kısa demo videosu
- Kurulum rehberi
- Güvenlik açıklaması
- Kullanılan teknolojiler
- Karşılaşılan problemler
- Ölçülen sonuçlar
- Gelecek planı
- Ürünleşme backlog'u
- Lisans seçimi

### Kabul kriterleri

- Proje bir geliştirici tarafından kurulabiliyor.
- Demo akışı belgelenmiş.
- Mimari anlaşılır.
- Gerçek problem ve çözüm açıklanmış.
- Portföy için ekran görüntüleri mevcut.
- Gelecekteki ürünleşme adımları yazılmış.

---

# 23. Faz Sonu Rapor Şablonu

Codex her faz sonunda aşağıdaki formatı kullanmalıdır:

```markdown
## Faz X Tamamlama Raporu

### Yapılanlar
- ...

### Oluşturulan veya Değiştirilen Dosyalar
- `...`

### Veritabanı Değişiklikleri
- ...

### n8n Workflow Değişiklikleri
- ...

### Çalıştırılan Testler
- Komut:
- Sonuç:

### Kabul Kriterleri
- [x] ...
- [ ] ...

### Bilinen Eksikler
- ...

### Güvenlik Notları
- ...

### Bir Sonraki Faz İçin Hazırlık
- ...
```

---

# 24. Commit Standardı

Önerilen Conventional Commits:

```text
feat:
fix:
docs:
refactor:
test:
chore:
build:
ci:
perf:
security:
```

Örnek:

```text
feat(auth): add Supabase email authentication
feat(n8n): add secure task creation webhook
fix(calendar): prevent duplicate Google events
security(rls): restrict assignment access by user_id
```

---

# 25. Definition of Done

Bir görev yalnızca aşağıdakiler tamamlandığında bitmiş sayılır:

- Kod yazıldı.
- Lint başarılı.
- Testler başarılı.
- Hata durumları ele alındı.
- Güvenlik kontrolü yapıldı.
- Dokümantasyon güncellendi.
- Gerekli migration eklendi.
- Gerekli n8n workflow JSON'u export edildi.
- Kullanıcı arayüzünde loading, empty ve error durumları var.
- Erişilebilirlik kontrol edildi.
- Kabul kriteri doğrulandı.
- Gizli bilgi kaynak koda eklenmedi.

---

# 26. İlk Codex Görevi

Codex bu dosyayı okuduktan sonra yalnızca **FAZ 0** üzerinde çalışmalıdır.

İlk görev:

```text
AkademikZihin projesi için bu PROJECT_PLAN.md dosyasını ana kaynak kabul et.
Yalnızca FAZ 0'ı uygula.
Önce depo yapısını incele.
Ardından FAZ 0 için kısa bir uygulama planı yaz.
Gerekli dosyaları oluştur.
Gizli anahtar ekleme.
İş bitince Faz 0 Tamamlama Raporu üret.
Kullanıcı onayı olmadan FAZ 1'e geçme.
```

---

# 27. Başlangıç Başarı Hedefi

İlk gerçek ürün akışı şu olmalıdır:

```text
Telegram üzerinden:
"Veri tabanı ödevini cuma 23.59'a ekle"

→ Yapay zekâ bilgileri ayrıştırır
→ Kullanıcıdan onay ister
→ Ödev Supabase'e kaydedilir
→ Web ve mobil uygulamada görünür
→ Google Calendar'a eklenir
→ Hatırlatma e-posta ve push olarak planlanır
→ Workflow ve audit logları kaydedilir
```

Bu uçtan uca akış çalışmadan proje temel MVP seviyesine ulaşmış sayılmamalıdır.

---

# 28. Son Not

AkademikZihin yalnızca bir n8n otomasyonu değildir. Proje:

- Full-stack uygulama
- Mobil uygulama
- Yapay zekâ sistemi
- Workflow otomasyonu
- Veritabanı tasarımı
- Güvenlik
- Takvim entegrasyonu
- Bildirim altyapısı
- Belge işleme
- RAG
- Analitik
- DevOps

alanlarını bir araya getiren uzun vadeli bir portföy ve ürün projesidir.

Her faz küçük, test edilebilir ve çalışır bir sonuç üretmelidir. Büyük özellikler tek seferde değil, kontrollü ve doğrulanabilir adımlarla tamamlanmalıdır.
