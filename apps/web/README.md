# AkademikZihin Web

Next.js App Router, strict TypeScript ve Tailwind CSS tabanlı FAZ 1 web iskeletidir.

## Girdi ve ortam

`APP_ENV`, `APP_URL` ve `APP_TIMEZONE` zorunludur. Kök `pnpm dev:web` komutu güvenli yerel varsayılanları işlem ortamına verir. Gerçek secret gerekmez.

## Komutlar

```powershell
pnpm dev:web
pnpm --filter @akademikzihin/web test
pnpm --filter @akademikzihin/web typecheck
```

Web uygulaması varsayılan olarak `http://localhost:3000` adresinde açılır. Bu fazda Auth, Supabase veya akademik üretim özellikleri bulunmaz.
