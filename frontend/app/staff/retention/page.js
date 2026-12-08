"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, downloadFile } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { Alert, Empty, Field, PageHead, RetentionBadge, Spinner } from "@/components/ui";

export default function Retention() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [scope, setScope] = useState("attention");
  const [sel, setSel] = useState({});
  const [method, setMethod] = useState("donated");
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api(`/staff/retention/?scope=${scope}`));
    } catch (e) {
      setError(e.message);
    }
  }, [scope]);
  useEffect(() => {
    load();
  }, [load]);

  const chosen = Object.keys(sel).filter((k) => sel[k]).map(Number);
  const overdueRows = data?.items.filter((i) => i.retention_status === "overdue") || [];

  async function dispose() {
    if (!window.confirm(`Mark ${chosen.length} item(s) as ${method}? This cannot be undone.`)) return;
    setBusy(true);
    setError("");
    try {
      const r = await api("/staff/retention/dispose/", { method: "POST", body: { item_ids: chosen, method, remarks } });
      setNotice(`${r.disposed} item(s) recorded as disposed.`);
      setSel({});
      setRemarks("");
      load();
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  }

  async function report(type) {
    try {
      await downloadFile(`/staff/reports/disposal.csv?type=${type}`, `findmate_disposal_${type}.csv`);
    } catch (e) {
      setError(e.message);
    }
  }

  if (!data) return error ? <Alert>{error}</Alert> : <Spinner />;
  const s = data.summary;
  return (
    <>
      <PageHead
        title="Retention & disposal tracker"
        sub={`Unclaimed items are flagged ${data.warning_days} days before their category's retention limit, then become eligible for disposal.`}
        actions={
          user?.can_review && (
            <>
              <button className="btn btn-ghost" onClick={() => report("pending")}>
                Download pending report (CSV)
              </button>
              <button className="btn btn-ghost" onClick={() => report("disposed")}>
                Disposal history (CSV)
              </button>
            </>
          )
        }
      />
      <Alert tone="green" onClose={() => setNotice("")}>{notice}</Alert>
      <Alert onClose={() => setError("")}>{error}</Alert>

      <div className="grid grid-4" style={{ marginBottom: 18 }}>
        <div className="card stat"><div className="n">{s.in_custody}</div><div className="l">In custody</div></div>
        <div className={`card stat ${s.due_soon ? "warn" : ""}`}><div className="n">{s.due_soon}</div><div className="l">Due soon</div></div>
        <div className={`card stat ${s.overdue ? "warn" : ""}`}><div className="n">{s.overdue}</div><div className="l">Past limit (for disposal)</div></div>
        <div className="card stat"><div className="n">{s.disposed_total}</div><div className="l">Disposed to date</div></div>
      </div>

      <div className="tabs">
        {[["attention", "Needs attention"], ["overdue", "Past limit"], ["due_soon", "Due soon"], ["all", "All in custody"]].map(([v, l]) => (
          <button key={v} className={`tab ${scope === v ? "on" : ""}`} onClick={() => setScope(v)}>
            {l}
          </button>
        ))}
      </div>

      {data.items.length === 0 ? (
        <Empty title="Nothing to show">No items match this view.</Empty>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {user?.can_review && <th></th>}
                <th>Code</th>
                <th>Item</th>
                <th>Category</th>
                <th>Found</th>
                <th>Due</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((i) => (
                <tr key={i.id}>
                  {user?.can_review && (
                    <td>
                      {i.retention_status === "overdue" && (
                        <input type="checkbox" aria-label={`Select ${i.tracking_code}`} checked={!!sel[i.id]} onChange={(e) => setSel((x) => ({ ...x, [i.id]: e.target.checked }))} />
                      )}
                    </td>
                  )}
                  <td className="mono">
                    <Link href={`/staff/items/${i.id}`}>{i.tracking_code}</Link>
                  </td>
                  <td>
                    {i.title}
                    {i.pending_claims > 0 && <span className="badge badge-amber" style={{ marginLeft: 8 }}>pending claim</span>}
                  </td>
                  <td>{i.category_name}</td>
                  <td className="muted">{fmtDate(i.date_found)}</td>
                  <td>{fmtDate(i.retention_due_date)}</td>
                  <td>
                    <RetentionBadge status={i.retention_status} days={i.days_until_due} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {user?.can_review && overdueRows.length > 0 && (
        <div className="card card-pad" style={{ marginTop: 18 }}>
          <h3>Dispose selected items ({chosen.length})</h3>
          <div className="form-grid">
            <Field label="Method">
              <select value={method} onChange={(e) => setMethod(e.target.value)}>
                <option value="donated">Donated</option>
                <option value="disposed">Disposed</option>
                <option value="transferred">Transferred to another office</option>
              </select>
            </Field>
            <Field label="Authorization / remarks" required hint="Memo no., receiving office, approving officer…">
              <input type="text" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
            </Field>
          </div>
          <button className="btn btn-danger" style={{ marginTop: 12 }} disabled={busy || chosen.length === 0 || remarks.trim().length < 5} onClick={dispose}>
            Record disposal
          </button>
          <p className="muted small" style={{ marginBottom: 0, marginTop: 8 }}>Items with a pending claim cannot be disposed until that claim is decided. Every disposal is written to the audit trail.</p>
        </div>
      )}

      <div className="card card-pad" style={{ marginTop: 18 }}>
        <h3>Retention policy by category</h3>
        <table>
          <tbody>
            {data.policy.map((c) => (
              <tr key={c.id}>
                <td>{c.name}{c.is_sensitive && <span className="chip" style={{ marginLeft: 8 }}>sensitive</span>}</td>
                <td>{c.retention_days} days</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted small" style={{ marginBottom: 0 }}>Change these in the Django admin site (/admin → Categories) to match the university&apos;s policy.</p>
      </div>
    </>
  );
}
