# Supabase staging denetimi

Tarih: 2026-07-17  
Project ref: `tnwjjqjncgdljffklfmu`  
Proje adı/bölge: `AkademikZihin` / `eu-central-1`  
Organizasyon: bağlı kullanıcının `ErdemYy's Org` organizasyonu  
Durum: `ACTIVE_HEALTHY`

## Kullanım öncesi güvenlik kanıtı

- Public tablo: `0`
- Migration: `0`
- Auth kullanıcı: `0`
- Storage bucket/object: `0/0`
- Başlangıç security/performance advisor: uyarı yok
- Aynı hesaptaki diğer projeler değiştirilmedi.

Proje adı, sahip organizasyon, oluşturulma zamanı, boş şema, boş migration geçmişi ve sıfır kullanıcı/object birlikte değerlendirildi; staging için güvenli aday kabul edildi. Production kullanıcısı/verisi bulunmadı.

## Migration uygulaması

Supabase CLI `2.109.1` kurulu olmakla birlikte `SUPABASE_ACCESS_TOKEN` bulunmadığından şu komut erişim hatası verdi ve remote link oluşturulmadı:

```text
pnpm exec supabase projects list
LegacyPlatformAuthRequiredError: Access token not provided
```

Bağlı Supabase uygulamasının `apply_migration` işlemi kullanıldı. Her dosya yerelde önce temiz `supabase db reset`, lint ve pgTAP ile doğrulandı; ardından aşağıdaki sırada uygulandı:

```text
20260714103209_create_academic_core
20260715061320_add_automation_foundation
20260715082343_add_secure_telegram_ai_workflows
20260715100001_add_google_calendar_outbound_sync
20260715112918_add_calendar_bidirectional_sync
20260715133113_add_notification_delivery_infrastructure
20260715141740_add_smart_study_planning
20260715151202_add_mobile_client_foundation
20260715160719_add_focus_sessions
20260715160721_add_grades_attendance
20260715160723_add_document_processing
20260715160725_add_ai_learning
20260716052506_add_permission_aware_rag
20260716065329_add_weekly_reports_analytics
20260716083014_add_secure_academic_email_analysis
20260716094016_harden_security_privacy_and_data_lifecycle
20260716143000_fix_service_role_claim_compatibility
20260717055641_restrict_internal_service_rpcs
```

MCP’nin oluşturduğu sunucu timestamp’leri, gelecekte CLI migration drift’i oluşmaması için aynı işlem sırasında özgün yerel 14 haneli version değerleriyle eşleştirildi. Son remote liste yerel 18 sürümle aynı sıradadır.

## Son doğrulama

- Public tablo: `71`
- RLS kapalı public tablo: `0`
- FORCE RLS kapalı public tablo: `0`
- Storage bucket/object/policy: `2/0/2`
- Auth kullanıcı: `0`
- pgTAP: `567` test, tamamı başarılı
- Local DB lint/advisor: issue yok
- Remote generated TypeScript types: üretildi; MCP tüm yönetilen şemaları dahil ettiği için repository’deki yalnız `public` şema çıktısıyla byte-eşit karşılaştırılmadı.
- Repository `public` tipleri: `pnpm db:types:check` ile migrationlardan yeniden üretilebilir durumda.

## Advisor sonucu

Remote Security Advisor:

- `43 WARN`: istemcinin bilerek çağırdığı `SECURITY DEFINER` RPC’ler. Fonksiyonlar explicit `auth.uid()` veya private ownership helper kontrolü kullanır; otomatik revoke ürün akışlarını kıracağı için tek tek incelendi ve kabul edilen uyarı olarak bırakıldı.
- `12 INFO`: çoğu internal/queue tablo için RLS açık ancak doğrudan policy yok; erişim service-only RPC üzerinden yapılır.
- Remediation: [RLS enabled no policy](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy), [authenticated SECURITY DEFINER](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable).

Beş gerçek service-only RPC’nin yanlış `authenticated` EXECUTE izni yeni migration ile kaldırıldı ve remote privilege sorgusunda beşi de `false` doğrulandı.

Remote Performance Advisor:

- `176 INFO`: boş/yeni staging veritabanında `84` unindexed foreign key ve `92` unused index sinyali.
- WARN/ERROR yok. “Unused” sinyalleri veri ve trafik olmadığı için silme gerekçesi değildir.
- Foreign key indeksleri trafik/query planı gözlemiyle P0/P1 olarak ayrıca değerlendirilecektir; körlemesine 84 index eklenmemiştir.

## Erişim bekleyen Supabase işlemleri

- CLI `supabase link --project-ref tnwjjqjncgdljffklfmu`
- Dashboard backup/PITR planı ve son recovery point kontrolü
- Auth Site URL ve redirect allow-list’in gerçek staging domainine ayarlanması
- Kurmaca staging test kullanıcısının Auth Admin API üzerinden oluşturulması
- Gerçek staging smoke sonrası test kullanıcısı/verisi temizliği

Bu işlemler için access token, DB password, gerçek domain ve/veya dashboard Auth yetkisi gerekir.
