# Supabase Yerel Geliştirme

## Kurulum ve portlar

Supabase CLI `supabase@2.109.1` olarak workspace dev dependency'dir; ayrı global kurulum gerekmez. Docker Desktop çalışmalıdır.

| Servis | Adres |
| --- | --- |
| API / Auth gateway | `http://127.0.0.1:54321` |
| PostgreSQL | `postgresql://postgres:postgres@127.0.0.1:54322/postgres` |
| Studio | `http://127.0.0.1:54323` |
| Mailpit | `http://127.0.0.1:54324` |

Yerel parola ve anahtarlar yalnızca geliştirme içindir. `supabase status` çıktısını Git'e veya rapora kopyalamayın.

CLI bu portları Docker üzerinde tüm host arayüzlerine yayınlayabilir. Güvenilmeyen ağda çalıştırmayın; firewall'u etkin tutun ve işiniz bittiğinde `pnpm db:stop` kullanın.

## Komutlar

```powershell
pnpm db:start
pnpm db:status
pnpm db:reset
pnpm db:lint
pnpm db:test
pnpm db:types
pnpm db:types:check
pnpm db:stop
```

`db:reset` yerel veritabanını silip migration ve seed'i sıfırdan uygular. `db:test`, `supabase/tests` altındaki pgTAP dosyalarını transaction içinde çalıştırır.

## Migration

Yeni dosyayı CLI ile oluşturun:

```powershell
pnpm exec supabase migration new descriptive_name
```

SQL'i oluşturulan timestamp'li dosyada geliştirin; ardından `db:reset`, `db:lint`, `db:test` ve `db:types` çalıştırın. Uygulanmış migration'ı değiştirmek yerine ileri yönlü telafi migration'ı ekleyin.

## Auth

Yerelde e-posta/parola signup açıktır, minimum parola sekiz karakter ve harf+rakam gerektirir. E-posta confirmation yerel test rahatlığı için kapalıdır; üretimde SMTP ve confirmation etkinleştirilmelidir. Google OAuth gelecekte eklenebilir ancak FAZ 2'de yapılandırılmamıştır.

SSR callback adresleri:

- OAuth PKCE: `http://localhost:3000/auth/callback`
- E-posta token doğrulama: `http://localhost:3000/auth/confirm`

## Uzak proje ve secret güvenliği

FAZ 2 migration'ları otomatik olarak uzak projeye göndermez ve `supabase link` çalıştırmaz. Uzak bağlantı gerektiğinde `SUPABASE_PROJECT_REF`, `SUPABASE_ACCESS_TOKEN` ve `SUPABASE_DB_PASSWORD` yalnızca kişisel, Git-ignore edilmiş ortamda tutulmalıdır.

Gerçek `.env`, service-role/secret key veya proje token'ı oluşturmayın/commit etmeyin. Browser yalnızca publishable/anon anahtarı kullanır; service role RLS'yi aştığı için yalnızca güvenilir server/automation ortamına aittir.

Şema ayrıntıları için [`../docs/database.md`](../docs/database.md), tehdit kontrolleri için [`../docs/security.md`](../docs/security.md) dosyasına bakın.
