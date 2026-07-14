# Yerel n8n

FAZ 1, resmî `docker.n8n.io/n8nio/n8n:2.29.10` imajını yalnızca yerel geliştirme için çalıştırır. Supabase, OpenAI, Google veya Telegram credential'ı bu fazda oluşturulmaz.

## Başlatma

Gerçek secret'ı dosyaya veya komut geçmişine yazmayın. Başlatma scripti encryption key'i maskeli istemle alır ve yalnızca geçerli işlem ortamına aktarır. Key en az 32 karakter olmalıdır.

```powershell
./infrastructure/scripts/start-n8n.ps1
```

POSIX ortamında:

```sh
sh infrastructure/scripts/start-n8n.sh
```

Doğrudan kullanım: `docker compose up -d n8n`. Editör `http://localhost:5678` adresindedir.

## İlk giriş ve kimlik doğrulama

n8n v2, eski `N8N_BASIC_AUTH_*` değişkenleri yerine yerleşik kullanıcı yönetimini kullanır. İlk açılışta tarayıcıdaki owner hesabı formunu tamamlayın. Güçlü ve benzersiz parola kullanın. Owner hesabı oluşturulduktan sonra editör anonim kullanıma açık değildir.

`.env.example` içindeki eski basic auth alanları yalnızca istenen ortam sözleşmesini ve yükseltme geçmişini belgelemek için tutulur; compose bunları container'a aktarmaz.

## Durum ve durdurma

```powershell
docker compose ps
Invoke-RestMethod http://localhost:5678/healthz
./infrastructure/scripts/stop-n8n.ps1
```

Durdurma scripti kalıcı `akademikzihin_n8n_data` volume'unu silmez. Volume'u silmek tüm yerel n8n verisini yok eder ve normal durdurma işleminin parçası değildir.

## Credential ve workflow yönetimi

Credential'lar n8n'in şifreli yerel veritabanında ve Docker volume'unda tutulur; Git'e export edilmez. Credential JSON'u, API anahtarı veya gerçek webhook URL'si commit etmeyin.

Workflow'ları temiz bir durumda JSON olarak indirin veya aşağıdaki komutla ayrı dosyalara export edin:

```powershell
docker compose exec n8n n8n export:workflow --all --separate --output=/files/workflows
```

Dosyaları `n8n/workflows/WF-XX-kebab-case-name.json` standardına göre adlandırın, secret taramasından geçirin ve ardından Git'e ekleyin. Gerçek uygulama webhook'ları FAZ 4'ten önce oluşturulmaz.
