# Mimari genel bakış

## 1. Sistem bağlamı

```mermaid
flowchart LR
  Student["Öğrenci"] --> Web["Next.js Web"]
  Student --> Mobile["Flutter Mobil"]
  Student --> Telegram["Telegram"]
  Web --> Supabase["Supabase"]
  Mobile --> Supabase
  Telegram --> N8N["n8n"]
  Web --> N8N
  N8N --> Supabase
  N8N --> Calendar["Google Calendar"]
  N8N --> Notify["E-posta / Push"]
```

## 2. Web isteği ve yetki sınırı

```mermaid
sequenceDiagram
  participant B as Browser
  participant W as Next.js
  participant A as Supabase Auth
  participant D as PostgreSQL RLS
  B->>W: Session cookie ile istek
  W->>A: Kullanıcıyı doğrula
  A-->>W: user_id
  W->>D: Kullanıcı JWT'siyle sorgu
  D-->>W: Yalnız sahip olunan satırlar
  W-->>B: Server-rendered sonuç
```

## 3. Onaylı otomasyon akışı

```mermaid
flowchart TD
  Input["Telegram / E-posta / Form"] --> Parse["Şema doğrulamalı ayrıştırma"]
  Parse --> Draft["Onay bekleyen taslak"]
  Draft --> Decision{"Kullanıcı onayı?"}
  Decision -->|Hayır| Reject["İptal / audit"]
  Decision -->|Evet| Idempotency["Idempotency + nonce kontrolü"]
  Idempotency --> Persist["Supabase kaydı"]
  Persist --> Outbox["Takvim / bildirim outbox"]
  Outbox --> Provider["Dış sağlayıcı"]
```

## 4. Veri ve güvenlik katmanları

```mermaid
flowchart TB
  Public["public şeması<br/>kullanıcı verisi + RLS"]
  Private["private şeması<br/>token, nonce, rate limit"]
  Storage["Private Storage<br/>belge ve export"]
  Audit["Security events + workflow logs"]
  Public --> Audit
  Private --> Audit
  Storage --> Audit
  Browser["Browser"] -->|anon/authenticated| Public
  Server["Server-side gateway"] -->|service role| Private
  Server --> Storage
```

## 5. Google Calendar senkronizasyonu

```mermaid
flowchart LR
  Academic["Ödev / sınav / çalışma bloğu"] --> Job["calendar_sync_jobs"]
  Job --> Outbound["Outbound dispatcher"]
  Outbound --> AppCalendar["Uygulamaya ait Google takvimi"]
  AppCalendar --> Push["Watch notification"]
  Push --> Inbound["Inbound synchronizer"]
  Inbound --> Conflict{"Çakışma?"}
  Conflict -->|Evet| Queue["Kullanıcı conflict ekranı"]
  Conflict -->|Hayır| Mapping["Yerel mapping güncelle"]
  FreeBusy["Seçili FreeBusy kaynakları"] --> Planner["Çalışma planlayıcı"]
```

## 6. Belge, öğrenme ve RAG

```mermaid
flowchart TD
  Upload["Güvenli upload"] --> Extract["Metin / sayfa çıkarımı"]
  Extract --> Chunks["İzin sahipli chunk'lar"]
  Chunks --> Summary["Özet + kavram"]
  Chunks --> Quiz["Quiz"]
  Chunks --> Cards["Flashcard"]
  Chunks --> Embedding["Embedding profili"]
  Question["Kullanıcı sorusu"] --> Retrieval["İzin kontrollü retrieval"]
  Embedding --> Retrieval
  Retrieval --> Answer["Kaynaklı cevap"]
  Answer --> Citation["Belge + sayfa + chunk citation"]
```

## 7. Üretim topolojisi

```mermaid
flowchart TB
  Internet["İnternet"] --> Caddy["Caddy :80/:443"]
  VPN["VPN / Tailscale"] --> Caddy
  Caddy --> Web["Next.js standalone"]
  Caddy -->|yalnız webhook yolları| N8N["n8n"]
  Caddy -->|özel ağ| N8NEditor["n8n editör"]
  Web --> CloudSupabase["Yönetilen Supabase"]
  N8N --> CloudSupabase
  Monitor["Prometheus + Alertmanager + Grafana"] --> Web
  Monitor --> N8N
  Monitor --> Host["Host / container metrikleri"]
  Backup["AES-256-GCM backup"] --> Offsite["Off-site saklama"]
```

Ters vekil, HTTPS ve standalone self-hosting ayrıntıları
[`infrastructure/production`](../../infrastructure/production/README.md)
dizinindedir.
