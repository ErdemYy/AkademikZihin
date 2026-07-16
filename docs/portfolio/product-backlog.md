# Ürünleşme backlog'u

| Öncelik | İş | Kabul ölçütü |
|---|---|---|
| P0 | Staging environment | DNS, TLS, health, backup, restore ve rollback smoke geçer |
| P0 | Production provider credential kurulumu | Google/Telegram/e-posta secretları kasada; loglarda görünmez |
| P0 | Hukuk ve gizlilik incelemesi | Kullanım şartları, aydınlatma, retention ve deletion onaylı |
| P0 | Alarm alıcısı | ServiceDown ve BackupStale gerçek nöbet kanalına ulaşır |
| P1 | AAB/ABI split | İndirme boyutu ölçülür ve mevcut APK'dan anlamlı düşük olur |
| P1 | OpenTelemetry | Webhook→workflow→DB correlation trace görülebilir |
| P1 | Pilot telemetry | Onay oranı, retry, task completion ve retention anonim ölçülür |
| P1 | LMS adaptörü | En az bir LMS'den read-only assignment import |
| P1 | Accessibility regression | Authenticated kritik sayfalarda CI Axe kapsamı genişler |
| P2 | Çok dil | Türkçe/İngilizce içerik ve tarih formatları |
| P2 | Akıllı maliyet yönlendirme | Model başına maliyet/latency ve fallback dashboard'u |
| P2 | İşbirliği | Kullanıcı onaylı çalışma grubu ve paylaşılabilir plan |

P0 tamamlanmadan genel production açılışı yapılmaz.
