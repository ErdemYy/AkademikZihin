# ADR-0002: Veri, kimlik ve dosya katmanı için Supabase kullan

- Durum: Kabul edildi
- Tarih: 2026-07-14
- Karar verenler: Proje sahibi ve proje planı
- İlgili faz: FAZ 0; uygulama FAZ 2 ve FAZ 12

## Bağlam

Proje kalıcı ilişkisel veri, kullanıcı kimliği, dosya saklama, kullanıcılar arası veri izolasyonu ve gelecekte gerçek zamanlı güncellemeler gerektirir. İlk sürüm tek kullanıcı olsa da yapı çok kullanıcılı ürüne dönüşebilmelidir.

## Karar sürücüleri

- PostgreSQL ve SQL migration desteği
- Auth, Storage ve RLS'nin aynı platformda bulunması
- İlk sürüm için düşük operasyon yükü
- İleride çok kullanıcılı yapıya güvenli geçiş

## Değerlendirilen seçenekler

1. Ayrı PostgreSQL, kimlik sağlayıcısı ve nesne depolama servisleri
2. Supabase PostgreSQL, Auth ve Storage

## Karar

Supabase; ana PostgreSQL veritabanı, kimlik doğrulama ve dosya depolama katmanı olarak kullanılacaktır.

- Kullanıcıya ait her tabloda `user_id` bulunacaktır.
- RLS varsayılan güvenlik sınırı olacaktır.
- Şema yalnızca sürümlü SQL migration'larla değiştirilecektir.
- Service role yalnızca güvenilir sunucu ve n8n işlemlerinde tutulacaktır.
- Tarih-saatler UTC saklanacak, istemcilerde yerelleştirilecektir.

## Sonuçlar

### Olumlu

- Auth kimliği ile veritabanı politikaları yakın ve denetlenebilir olur.
- İlk geliştirme ve işletim yükü azalır.
- PostgreSQL ekosistemi ve gerekirse `pgvector` kullanılabilir.

### Olumsuz / ödünleşimler

- Platforma özgü Auth, Storage ve RLS davranışlarına bağımlılık oluşur.
- Service role veya yanlış RLS politikası geniş veri erişimi riski taşır.
- Yerel ve barındırılan ortamlar arasında yapılandırma farkları yönetilmelidir.

## Güvenlik ve gizlilik etkisi

RLS kapalı kullanıcı tablosu kabul edilmez. Politika testleri farklı kullanıcılarla negatif erişim senaryolarını kapsar. Tokenlar düz metin tutulmaz; istemci yalnızca anon key görür. Storage politikaları dosya sahipliğini uygular.

## Geçiş ve geri dönüş

Standart PostgreSQL şeması ve sürümlü migration'lar taşınabilirliği korur. Supabase'e özgü Auth/Storage entegrasyonundan ayrılma ek uyarlama gerektirir.

## Doğrulama

FAZ 2'de migration sıfırdan uygulanmalı; profile otomatik oluşmalı ve iki kullanıcı arasında tüm CRUD erişimleri RLS testleriyle ayrılmalıdır.
