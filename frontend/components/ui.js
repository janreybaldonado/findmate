"use client";
import { CLAIM_STATUS, ITEM_STATUS, RETENTION } from "@/lib/format";

export function Badge({ tone = "gray", children }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function ItemStatusBadge({ status }) {
  const s = ITEM_STATUS[status] || { label: status, tone: "gray" };
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

export function ClaimStatusBadge({ status }) {
  const s = CLAIM_STATUS[status] || { label: status, tone: "gray" };
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

export function RetentionBadge({ status, days }) {
  const s = RETENTION[status] || { label: status, tone: "gray" };
  let extra = "";
  if (status === "overdue" && days !== undefined) extra = ` (${-days}d)`;
  if (status === "due_soon" && days !== undefined) extra = ` (${days}d left)`;
  return <Badge tone={s.tone}>{s.label + extra}</Badge>;
}

export function Spinner({ label = "Loading…" }) {
  return (
    <div className="spinner-wrap" role="status">
      <span className="spinner" />
      <span>{label}</span>
    </div>
  );
}

export function Alert({ tone = "red", children, onClose }) {
  if (!children) return null;
  return (
    <div className={`alert alert-${tone}`} role={tone === "red" ? "alert" : "status"}>
      <div>{children}</div>
      {onClose && (
        <button className="alert-x" onClick={onClose} aria-label="Dismiss">
          ×
        </button>
      )}
    </div>
  );
}

export function Field({ label, hint, error, children, required }) {
  return (
    <label className="field">
      <span className="field-label">
        {label}
        {required && <span className="req"> *</span>}
      </span>
      {children}
      {hint && !error && <span className="field-hint">{hint}</span>}
      {error && <span className="field-error">{error}</span>}
    </label>
  );
}

export function Pager({ page, count, pageSize, onPage }) {
  const pages = Math.max(1, Math.ceil(count / pageSize));
  if (pages <= 1) return null;
  return (
    <div className="pager">
      <button className="btn btn-ghost" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        ← Previous
      </button>
      <span>
        Page {page} of {pages} · {count} results
      </span>
      <button className="btn btn-ghost" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Next →
      </button>
    </div>
  );
}

export function Empty({ title, children }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {children && <p>{children}</p>}
    </div>
  );
}

export function PageHead({ title, sub, actions }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {sub && <p className="muted">{sub}</p>}
      </div>
      {actions && <div className="page-head-actions">{actions}</div>}
    </div>
  );
}
