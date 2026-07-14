# Architecture Decision Records

Bu dizin, AkademikZihin'in önemli mimari kararlarını kalıcı ve izlenebilir biçimde saklar.

## Süreç

- Yeni karar için [`0000-adr-template.md`](0000-adr-template.md) temel alınır.
- Dosya adı `NNNN-kisa-karar-adi.md` biçimindedir.
- Karar geçmişi silinmez. Değişen karar, yeni ADR ile geçersiz kılınır.
- Durum değerleri: `Önerildi`, `Kabul edildi`, `Reddedildi`, `Kullanımdan kaldırıldı`, `Geçersiz kılındı`.

## Kayıtlar

| ADR | Karar | Durum |
| --- | --- | --- |
| [0001](0001-monorepo.md) | Monorepo yaklaşımı | Kabul edildi |
| [0002](0002-supabase.md) | Supabase veri ve kimlik katmanı | Kabul edildi |
| [0003](0003-n8n.md) | n8n otomasyon motoru | Kabul edildi |
| [0004](0004-ai-provider-abstraction.md) | AI sağlayıcı soyutlaması | Kabul edildi |
