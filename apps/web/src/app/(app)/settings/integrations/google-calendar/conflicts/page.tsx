import type { Metadata } from "next";
import Link from "next/link";

import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { resolveCalendarConflictAction } from "@/features/calendar/conflict-actions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Google Calendar çakışmaları" };

const conflictLabels: Record<string, string> = {
  both_modified: "Her iki tarafta değiştirildi",
  etag_mismatch: "Google sürümü beklenmedik biçimde değişti",
  local_deleted_remote_modified: "Yerel kayıt silindi, Google değiştirildi",
  recurring_instance_modified: "Tekrarlanan etkinlik örneği değiştirildi",
  recurring_series_modified: "Tekrarlanan seri değiştirildi",
  remote_deleted: "Google etkinliği silindi",
  scope_or_access_changed: "İzin veya erişim değişti",
};

export default async function CalendarConflictsPage() {
  const supabase = await createClient();
  const { data: conflicts, error } = await supabase
    .from("calendar_sync_conflicts")
    .select(
      "id,conflict_type,reason_code,local_title,local_start_at,remote_title,remote_start_at,detected_at,status",
    )
    .eq("status", "open")
    .order("detected_at", { ascending: false });
  if (error) throw error;
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Google Calendar</p>
          <h1>Senkronizasyon çakışmaları</h1>
          <p className="muted">
            AkademikZihin hiçbir çakışmayı otomatik olarak ezmez. Kararı açıkça siz verirsiniz.
          </p>
        </div>
        <Link className="button button-ghost" href="/settings/integrations">
          Entegrasyonlara dön
        </Link>
      </header>
      {conflicts?.length ? (
        conflicts.map((conflict) => (
          <article className="panel" key={conflict.id}>
            <div className="section-heading">
              <div>
                <p className="eyebrow">
                  {conflictLabels[conflict.conflict_type] ?? conflict.conflict_type}
                </p>
                <h2>{conflict.local_title ?? conflict.remote_title ?? "Takvim etkinliği"}</h2>
                <p className="muted">Neden: {conflict.reason_code}</p>
              </div>
              <span className="status-badge">Açık</span>
            </div>
            <dl className="inline-stats integration-details">
              <div>
                <dt>Yerel başlık</dt>
                <dd>{conflict.local_title ?? "—"}</dd>
              </div>
              <div>
                <dt>Yerel tarih</dt>
                <dd>
                  {conflict.local_start_at
                    ? new Date(conflict.local_start_at).toLocaleString("tr-TR")
                    : "—"}
                </dd>
              </div>
              <div>
                <dt>Google başlık</dt>
                <dd>{conflict.remote_title ?? "Silinmiş veya okunamıyor"}</dd>
              </div>
              <div>
                <dt>Google tarih</dt>
                <dd>
                  {conflict.remote_start_at
                    ? new Date(conflict.remote_start_at).toLocaleString("tr-TR")
                    : "—"}
                </dd>
              </div>
              <div>
                <dt>Algılanma</dt>
                <dd>{new Date(conflict.detected_at).toLocaleString("tr-TR")}</dd>
              </div>
            </dl>
            <div className="form-actions">
              <ConfirmationDialog
                action={resolveCalendarConflictAction}
                confirmLabel="AkademikZihin sürümünü kullan"
                description="Google etkinliği en güncel ETag yeniden okunarak AkademikZihin verisiyle güncellenecek."
                fields={{ conflictId: conflict.id, resolution: "keep_local" }}
                title="AkademikZihin sürümü kullanılsın mı?"
              />
              <ConfirmationDialog
                action={resolveCalendarConflictAction}
                confirmLabel="Google sürümünü kullan"
                description="Yalnız güvenli başlık, tarih ve sınav konumu yerel kayda uygulanacak."
                fields={{ conflictId: conflict.id, resolution: "keep_google" }}
                title="Google sürümü kullanılsın mı?"
              />
              <ConfirmationDialog
                action={resolveCalendarConflictAction}
                confirmLabel="İkisini de koru"
                description="Mevcut Google etkinliği korunacak ve AkademikZihin için yeni bir etkinlik oluşturulacak."
                fields={{ conflictId: conflict.id, resolution: "keep_both" }}
                title="İki sürüm de korunsun mu?"
              />
              <ConfirmationDialog
                action={resolveCalendarConflictAction}
                confirmLabel="Bağlantıyı ayır"
                description="Bu kaydın Google eşlemesi ayrılacak; sonraki yerel değişiklikler Google'a gönderilmeyecek."
                fields={{ conflictId: conflict.id, resolution: "detach" }}
                title="Etkinlik bağlantısı ayrılsın mı?"
                tone="danger"
              />
              <ConfirmationDialog
                action={resolveCalendarConflictAction}
                confirmLabel="Şimdilik yoksay"
                description="Çakışma 30 gün sonra temizlenmek üzere yoksayılanlara taşınacak."
                fields={{ conflictId: conflict.id, resolution: "ignore" }}
                title="Çakışma şimdilik yoksayılsın mı?"
              />
            </div>
          </article>
        ))
      ) : (
        <section className="panel">
          <h2>Açık çakışma yok</h2>
          <p className="muted">Yerel ve Google Calendar sürümleri uyumlu görünüyor.</p>
        </section>
      )}
    </div>
  );
}
