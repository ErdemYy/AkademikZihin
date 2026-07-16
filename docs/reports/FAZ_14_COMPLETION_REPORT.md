# FAZ 14 Tamamlama Raporu

## Yapılanlar

- Kullanıcının kendi hazır belgeleri üzerinde semantic, keyword ve varsayılan hybrid arama yapan izin duyarlı RAG altyapısı oluşturuldu.
- Belge/chunk embedding kuyruğu, deterministik yerel embedding sağlayıcısı, kaynak yeterlilik kontrolü, yapılandırılmış yanıt doğrulaması ve citation kaydı eklendi.
- Web ve Flutter istemcilerinde belge seçimi, soru sorma, kaynak kartları, sayfa/chunk bağlantısı, yetersiz kaynak durumu ve konuşma geçmişi sağlandı.
- WF-14A ve WF-14B yerel n8n yaşam döngüsüne, WF-12 hata akışına ve veri saklamama sözleşmesine bağlandı.

## Oluşturulan veya Değiştirilen Dosyalar

- `supabase/migrations/20260716052506_add_permission_aware_rag.sql`
- `supabase/tests/rag.test.sql`
- `apps/web/src/lib/rag/`
- `apps/web/src/features/rag/`
- `apps/web/src/app/(app)/documents/ask/`
- `apps/web/src/app/(app)/documents/[documentId]/ask/`
- `apps/web/src/app/(app)/rag/conversations/[conversationId]/`
- `apps/web/src/app/api/rag/ask/`
- `apps/web/tests/e2e/rag.spec.ts`
- `apps/mobile/lib/` ve `apps/mobile/test/` içindeki RAG istemci/ekran/test değişiklikleri
- `n8n/workflows/WF-14A-document-embedding-generator.json`
- `n8n/workflows/WF-14B-source-grounded-question-answering.json`
- `n8n/workflows/manifest.json`
- `infrastructure/scripts/n8n.mjs`
- `packages/shared-types/src/database.types.ts`

## Veritabanı Değişiklikleri

- Güvenli `extensions` şemasında `vector` extension etkinleştirildi.
- Aktif profil `mock / deterministic-hash-1024 / 1024 / cosine` olarak tanımlandı; mock üretim ortamında kapalıdır.
- `embedding_profiles`, `document_chunk_embeddings`, `embedding_jobs`, `rag_conversations`, `rag_messages`, `rag_message_citations` ve `rag_retrieval_logs` tabloları eklendi.
- `document_chunks.search_vector` için yerel veritabanında `turkish` full-text config doğrulandı.
- GIN `document_chunks_search_vector_idx` ve cosine ile uyumlu HNSW `document_chunk_embeddings_hnsw_idx` indeksleri eklendi.
- Embedding claim/complete/fail, idempotent istek, hybrid retrieval ve doğrulanmış RAG exchange RPC'leri eklendi.
- Kullanıcı tablolarında RLS ve FORCE RLS etkin; embedding vektörü browser rolüne kapalı; service-role yollarında doğrulanmış `user_id` zorunlu.

## n8n Workflow Değişiklikleri

- `WF-14A — Document Embedding Generator`: küçük batch, hash/idempotency, 1024 boyut doğrulama ve atomik tamamlama sözleşmesi.
- `WF-14B — Source-Grounded Question Answering`: JWT korumalı istek, soru/context sınırları, kaynaklı yanıt gateway'i ve ham prompt/cevap saklamama ayarları.
- Her iki workflow WF-12'ye bağlıdır; yerel import, activate, readiness, export ve drift kontrolleri tamamlandı.

## Web ve Mobil Ekranlar

- Web: `/documents/ask`, `/documents/[documentId]/ask`, `/rag/conversations/[conversationId]`, `/api/rag/ask`.
- Flutter: ders/belge seçimi, soru gönderme, kaynak/sayfa gösterimi, geçmiş konuşmalar ve “kaynaklarda bulunamadı” durumu.
- Citation bağlantısı belge detayındaki ilgili `#chunk-<id>` konumuna gider.

## Çalıştırılan Testler

- `pnpm db:verify`: 13 pgTAP dosyası, 431 test başarılı; şema lint ve generated type kontrolü başarılı.
- `pnpm test`: 118 Node/Vitest testi ve 16 Flutter testi başarılı.
- `pnpm --filter @akademikzihin/web test:e2e`: 6 test başarılı, ortam koşullu 6 test skip; RAG citation, Axe ve browser console kontrolü başarılı.
- `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build`: başarılı; Next.js 36 statik sayfa üretim adımını tamamladı.
- `pnpm audit --audit-level high`: bilinen açık bulunmadı.
- Supabase advisors: sorun bulunmadı.
- `pnpm n8n:validate`: 22 workflow ve 1 fixture başarılı; import/activate/readiness/export/check-drift başarılı.
- `flutter build apk --debug`: başarılı.
- Kaynak, browser bundle, unpack edilmiş mobil artefakt ve ham prompt/cevap retention taramaları: gerçek secret veya kalıcı ham AI alanı bulunmadı.

## Mock/Canlı AI Durumu

- Gerçek embedding/LLM credential kullanılmadı.
- Aynı girdiye aynı normalize 1024 boyutlu vektörü veren deterministik mock kullanıldı.
- Production ortamında mock provider çağrısı açıkça reddedilir.

## Kabul Kriterleri

- [x] pgvector ve 1024 boyutlu cosine profil çalışıyor.
- [x] Embedding işi idempotent ve hatalı boyut reddediliyor.
- [x] Semantic, keyword ve hybrid retrieval çalışıyor.
- [x] Retrieval ve citation kullanıcıya/RLS'e göre sınırlandırılıyor.
- [x] Belge ve sayfa citation'ları gösteriliyor; uydurma citation reddediliyor.
- [x] Yetersiz kaynakta bilgi uydurulmuyor.
- [x] Prompt ve belge içi instruction injection testleri geçiyor.
- [x] Web ve Flutter soru-cevap akışları çalışıyor.

## Bilinen Eksikler

- Canlı embedding ve LLM sağlayıcısı için credential/prod yapılandırması bu fazın güvenlik kuralı gereği eklenmedi.
- Mobil debug APK içinde Apache Tika MIME imza kataloğunda yalnız PEM başlık metni bulunur; private key gövdesi, Supabase service-role anahtarı veya provider anahtarı bulunmaz.
- E2E entegrasyon testlerinin altısı harici mock/online ortam bayrakları verilmediği için beklenen biçimde skip edildi.

## Güvenlik Notları

- AI doğrudan veritabanına yazmaz; yalnız doğrulanmış servis katmanı RPC'leri kayıt yapar.
- Modele yalnız retrieval ile seçilen kullanıcının kendi kaynak parçaları gönderilir.
- Ham system prompt, ham model cevabı ve chain-of-thought için veritabanı kolonu veya source write yolu yoktur.
- Excerpt 1200 karakterle, sonuç sayısı ve context boyutu yapılandırılmış üst sınırlarla kısıtlandı.

## Commit

- Önerilen mesaj: `feat(rag): add permission-aware source-grounded question answering`
- Kesin commit hash'i görev sonu ana raporunda verilecektir.

## Bir Sonraki Faz İçin Hazırlık

- FAZ 14 ayrı commit ile kapatıldıktan sonra yalnız FAZ 15 haftalık rapor ve istatistik işleri başlatılacaktır.
