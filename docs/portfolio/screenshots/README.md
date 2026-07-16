# Portföy ekran görüntüleri

Bu dizindeki 12 PNG, `apps/web/tests/portfolio/capture.spec.ts` tarafından
çalışan yerel uygulamadan üretilmiştir.

- Sentetik `example.invalid`/`example.test` kullanıcı ve verileri kullanılır.
- Production credential veya kişisel veri kullanılmaz.
- Test sonunda geçici Supabase Auth kullanıcısı silinir; cascade ile akademik
  fixture'lar temizlenir.
- Görseller maket veya AI üretimi değildir.
- `mobile.png`, web ürününün 430×932 responsive görünümüdür. Flutter istemcisi
  ayrı olarak test edilmiş ve release APK ile doğrulanmıştır; emülatör olmadığı
  için Flutter ekran görüntüsü diye etiketlenmez.

Yeniden üretim:

```powershell
pnpm db:start
pnpm --filter @akademikzihin/web exec playwright test --config playwright.portfolio.config.ts
```
