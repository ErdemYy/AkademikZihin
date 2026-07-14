# ADR-0001: Monorepo yaklaşımını kullan

- Durum: Kabul edildi
- Tarih: 2026-07-14
- Karar verenler: Proje sahibi ve proje planı
- İlgili faz: FAZ 0; uygulama FAZ 1

## Bağlam

AkademikZihin; Next.js web uygulaması, Flutter mobil uygulaması, Telegram botu, ortak TypeScript paketleri, Supabase kaynakları, n8n workflow'ları ve dağıtım altyapısı içerecektir. Bu parçaların veri sözleşmeleri ve sürüm ilerleyişi birlikte yönetilmelidir.

## Karar sürücüleri

- Ortak tip ve doğrulama sözleşmelerini tek değişiklikte güncelleyebilmek
- Uçtan uca özellikleri ve faz kabul kriterlerini birlikte izleyebilmek
- Workflow, migration ve uygulama değişikliklerini aynı commit/PR bağlamında incelemek
- Tek geliştiriciyle başlayan projede operasyonel yükü düşük tutmak

## Değerlendirilen seçenekler

1. Web, mobil, otomasyon ve altyapı için ayrı depolar
2. Tüm bileşenleri tek monorepoda tutmak

## Karar

Tek monorepo kullanılacaktır. Hedef üst düzey yapı:

```text
apps/{web,mobile,telegram-bot}
packages/{shared-types,validation,api-client,config}
supabase/{migrations,functions,seed}
n8n/{workflows,credentials.example}
infrastructure/{docker,nginx,scripts}
docs/
tests/
```

Paket yöneticisi, task runner ve workspace komutları FAZ 1'de değerlendirilip belgelenecektir; bu ADR belirli bir araca kilitlenmez.

## Sonuçlar

### Olumlu

- Çapraz bileşen değişiklikleri atomik ve gözden geçirilebilir olur.
- Ortak dokümantasyon, test ve sözleşmeler tek yerde tutulur.
- Faz bazlı sürümleme ve CI daha görünür olur.

### Olumsuz / ödünleşimler

- Depo ve CI kapsamı büyüdükçe seçici build/test gerekecektir.
- TypeScript ve Dart araç zincirleri aynı depoda ayrı yönetilecektir.
- Erişim yetkilerini bileşen bazında ayırmak ayrı depolara göre daha zordur.

## Güvenlik ve gizlilik etkisi

Tek depo secret paylaşım alanını büyütebilir. Kök `.gitignore`, ortam sözleşmeleri, secret taraması ve en az yetkili CI değişkenleri tüm bileşenlerde ortak uygulanacaktır.

## Geçiş ve geri dönüş

FAZ 1'de hedef dizinler kurulacaktır. Gerekirse bağımsız dağıtılabilir bileşenler Git geçmişi korunarak ileride ayrı depolara ayrılabilir.

## Doğrulama

FAZ 1 kabul testlerinde her uygulama ve ortak paket kökten belgelenen komutlarla bağımsız doğrulanabilmelidir.
