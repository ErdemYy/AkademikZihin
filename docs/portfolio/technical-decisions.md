# Teknik kararlar

| Karar | Seçim | Neden | Bedel |
|---|---|---|---|
| Repo yapısı | pnpm monorepo | Ortak tip, validation ve API client paylaşımı | CI kapsamı büyür |
| Web | Next.js App Router | Server-side auth/veri erişimi ve route handler'lar | Server/client sınırı dikkat ister |
| Veri/Auth | Supabase | PostgreSQL, RLS, Auth ve Storage tek platform | Provider sözleşmesine bağımlılık |
| Otomasyon | n8n | Görsel workflow, retry ve entegrasyon gözlemlenebilirliği | Editör ve credential yüzeyi korunmalı |
| Mobil | Flutter | Tek Android/iOS kod tabanı | Ayrı Dart model katmanı gerekir |
| AI | Provider abstraction + schema | Mock test ve model değiştirilebilirliği | Ek mapping/validation kodu |
| Calendar | Ayrı app takvimi | Minimum scope ve güvenli silme sınırı | Kullanıcının ana takvimi doğrudan yönetilmez |
| Multi-tenant | RLS + composite FK | UI hatasından bağımsız sahiplik | Migration/test yükü artar |
| Üretim | Compose + Caddy | Tek VPS için anlaşılır, taşınabilir başlangıç | Yüksek ölçekte orkestratör gerekir |
| Lisans | Proprietary | Portföy sahibinin açık onayı olmadan yeniden kullanım yok | Topluluk katkısı sınırlı |

ADR kayıtları [`docs/decisions`](../decisions/README.md) altında tutulur.
