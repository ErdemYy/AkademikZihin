# AkademikZihin'e Katkı Rehberi

Bu rehber, [`PROJECT_PLAN.md`](PROJECT_PLAN.md) ile birlikte uygulanır. Plan dosyası kapsam, güvenlik veya faz sırası konusunda daha sıkı bir kural koyuyorsa plan geçerlidir.

## Çalışma akışı ve faz disiplini

1. Depo ve ilgili belgeler incelenir.
2. Yalnızca aktif fazın hedefleri, dosyaları ve riskleri yazılır.
3. Değişiklik küçük, gözden geçirilebilir parçalarda uygulanır.
4. Lint, test, güvenlik ve dokümantasyon kontrolleri çalıştırılır.
5. Faz sonu raporu, ana plandaki şablonla hazırlanır.
6. Proje sahibinin açık onayı olmadan sonraki faza geçilmez.

## Branch standardı

Korunan ana branch üzerinde doğrudan geliştirme yapılmaz. Branch adları küçük harfli, kısa ve tire ayrımlı olmalıdır:

```text
feat/<kisa-aciklama>
fix/<kisa-aciklama>
docs/<kisa-aciklama>
refactor/<kisa-aciklama>
test/<kisa-aciklama>
chore/<kisa-aciklama>
security/<kisa-aciklama>
```

Codex tarafından oluşturulan branch'lerde depo standardına ek olarak `codex/` öneki kullanılır: `codex/docs/faz-0-baslangic`.

## Commit standardı

Conventional Commits kullanılır:

```text
<type>(<scope>): <emir-kipiyle-kisa-aciklama>
```

İzin verilen temel türler: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `build`, `ci`, `perf`, `security`.

Örnekler:

```text
docs(adr): record Supabase data-layer decision
security(rls): restrict assignment access by user_id
fix(calendar): prevent duplicate Google events
```

Bir commit tek mantıksal değişiklik taşımalı; gizli değer, üretilmiş çıktı veya ilgisiz biçimlendirme içermemelidir.

## Kod stili

Genel kurallar:

- `.editorconfig` ayarlarına uyun; UTF-8 ve LF kullanın.
- Fonksiyonları tek sorumlulukla ve küçük tutun.
- İş kurallarını kullanıcı arayüzü bileşenlerine gömmeyin.
- Kullanıcı girdilerini güven sınırında doğrulayın.
- Kullanıcı mesajları anlaşılır, geliştirici logları teşhis edilebilir olmalıdır.
- Loglara anahtar, token, parola veya gereksiz kişisel veri yazmayın.
- Tarih-saatleri veritabanında UTC saklayın; arayüzde `Europe/Istanbul` varsayımıyla yerelleştirin.

TypeScript:

- `strict` modu zorunludur.
- `any` ancak kaçınılmazsa, dar kapsamda ve gerekçeli yorumla kullanılabilir.
- Dış girdiler runtime şemasıyla doğrulanmalıdır.
- Paylaşılan sözleşmeler `packages/` altındaki uygun pakete taşınmalıdır.

Flutter/Dart:

- Null safety korunmalıdır.
- Analyzer ve formatter uyarıları çözülmelidir.
- Tokenlar platformun güvenli saklama mekanizmasıyla tutulmalıdır.

SQL ve n8n:

- Şema değişiklikleri sürümlü migration ile yapılmalıdır.
- Kullanıcı tablolarında `user_id`, uygun indeks ve RLS bulunmalıdır.
- Workflow dosyalarına credential veya sabit secret gömülmemelidir.
- Webhook'larda doğrulama, idempotency, sınırlı retry ve hata akışı bulunmalıdır.

## ADR süreci

Geri dönüşü maliyetli, birden fazla bileşeni etkileyen veya güvenlik sınırını değiştiren kararlar `docs/decisions/` altında ADR olarak kaydedilir.

1. `0000-adr-template.md` kopyalanır.
2. Sıradaki dört haneli numara ve kısa dosya adı seçilir.
3. Durum `Önerildi` ile başlar; kabul edilince `Kabul edildi` olur.
4. Eski karar silinmez; yeni ADR tarafından `Geçersiz kılındı` olarak işaretlenir.
5. Güvenlik, veri geçişi ve operasyon sonuçları açıkça yazılır.

## Test ve doğrulama

Her değişiklik, riskine uygun en küçük test setiyle doğrulanır. İlgili komut ve sonucu pull request açıklamasına ve faz raporuna yazılır. Test eklenemiyorsa gerekçesi ve manuel doğrulama yöntemi belirtilir.

Test stratejisi için [`docs/testing.md`](docs/testing.md) belgesine bakın.

## Pull request beklentileri

- Kapsam tek faz ve tek amaçla sınırlıdır.
- İlgili issue ve ADR bağlantıları eklenmiştir.
- Kullanıcı görünür değişiklikleri ve güvenlik etkileri açıklanmıştır.
- Test, lint ve gerekli migration kontrolleri çalıştırılmıştır.
- Dokümantasyon ve `CHANGELOG.md` güncellenmiştir.
- `.env`, credential export'u veya kişisel veri diff içinde yoktur.
- Başarısız veya ertelenmiş kontroller açıkça belirtilmiştir.
