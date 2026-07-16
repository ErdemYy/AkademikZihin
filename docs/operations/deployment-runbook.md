# Üretim dağıtım runbook'u

## Ön koşullar

- Sunucu güvenlik kontrol listesi tamamlanmış
- DNS kayıtları doğrulanmış
- Git dışındaki `env.production` dosyası `0600`
- Yedek parolası ve off-site hedefi hazır
- GHCR/SSH GitHub environment secret'ları ve manuel production onayı tanımlı

## Manuel onaylı CI akışı

`.github/workflows/deploy-production.yml` yalnız `workflow_dispatch` ve
`DEPLOY` onayıyla şunları yapar:

1. format, lint, typecheck, test ve üretim yapılandırması doğrulama
2. commit SHA etiketli immutable web imajı ve GHCR push
3. `production` environment onayı
4. doğrulanmış host anahtarıyla SSH
5. dağıtım öncesi şifreli yedek
6. uzak migration listesi kontrolü; otomatik migration push yok
7. Compose pull/up, health ve smoke
8. hata durumunda önceki imaja rollback

## İlk sunucu kurulumu

```bash
git clone REPOSITORY_URL /opt/akademikzihin
cd /opt/akademikzihin
cp infrastructure/production/env.production.example \
  infrastructure/production/env.production
chmod 600 infrastructure/production/env.production
```

`WEB_IMAGE` sabit commit SHA etiketi olmalıdır; `latest` kullanmayın.

## Elle dağıtım ve rollback

```bash
export PRODUCTION_ENV_FILE=/opt/akademikzihin/infrastructure/production/env.production
./infrastructure/production/scripts/validate.sh "$PRODUCTION_ENV_FILE"
./infrastructure/production/scripts/deploy.sh COMMIT_SHA
./infrastructure/production/scripts/rollback.sh
```

Gerçek VPS yeniden başlatma testi dağıtımdan sonra ayrıca yapılmalıdır.
Migration'lar expand/contract yaklaşımıyla geriye uyumlu tutulmalıdır.
