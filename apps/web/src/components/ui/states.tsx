import type { ReactNode } from "react";

export const EmptyState = ({
  action,
  description,
  title,
}: {
  readonly action?: ReactNode;
  readonly description: string;
  readonly title: string;
}) => (
  <section className="state-card" aria-labelledby="empty-state-title">
    <span aria-hidden="true" className="state-icon">
      ○
    </span>
    <h2 id="empty-state-title">{title}</h2>
    <p>{description}</p>
    {action}
  </section>
);

export const LoadingState = ({ label = "Yükleniyor" }: { readonly label?: string }) => (
  <div aria-live="polite" className="state-card" role="status">
    <span aria-hidden="true" className="spinner" />
    <p>{label}…</p>
  </div>
);

export const ErrorState = ({ message }: { readonly message: string }) => (
  <div className="state-card state-error" role="alert">
    <strong>İşlem tamamlanamadı</strong>
    <p>{message}</p>
  </div>
);

export const StatusBadge = ({
  children,
  tone = "neutral",
}: {
  readonly children: ReactNode;
  readonly tone?: string;
}) => <span className={`status-badge status-${tone}`}>{children}</span>;
