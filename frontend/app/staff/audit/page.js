"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, downloadFile, qs } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmtDateTime } from "@/lib/format";
import { Alert, Empty, Field, PageHead, Pager, Spinner } from "@/components/ui";

const PAGE_SIZE = 25;
const ACTIONS = ["", "auth", "item", "claim", "scan", "user", "evaluation", "timestudy", "pilotlog", "retention"];

export default function Audit() {
  const { user } = useAuth();
  const [f, setF] = useState({ q: "", action: "", date_from: "", date_to: "" });
  const [applied, setApplied] = useState(f);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const seq = useRef(0);

  const load = useCallback(async () => {
    const my = ++seq.current;
    try {
      const d = await api(`/staff/audit/${qs({ ...applied, page, page_size: PAGE_SIZE })}`);
      if (my === seq.current) setData(d);
    } catch (e) {
      setError(e.message);
      setData({ results: [], count: 0 });
    }
  }, [applied, page]);
  useEffect(() => {
    if (user?.can_review) load();
  }, [load, user]);

  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  if (user && !user.can_review) return <Alert tone="amber">The audit trail is available to OSAS staff and administrators.</Alert>;

  return (
    <>
      <PageHead
        title="Audit trail"
        sub="Who did what, when. Entries cannot be edited or deleted."
        actions={
          <button className="btn btn-ghost" onClick={() => downloadFile(`/staff/audit/export.csv${qs(applied)}`, "findmate_audit_log.csv").catch((e) => setError(e.message))}>
            Export CSV
          </button>
        }
      />
      <form
        className="card card-pad"
        style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12, alignItems: "end", marginBottom: 18 }}
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setApplied({ ...f });
        }}
      >
        <Field label="User or target">
          <input type="search" value={f.q} onChange={set("q")} />
        </Field>
        <Field label="Area">
          <select value={f.action} onChange={set("action")}>
            {ACTIONS.map((a) => (
              <option key={a} value={a}>{a || "All"}</option>
            ))}
          </select>
        </Field>
        <Field label="From"><input type="date" value={f.date_from} onChange={set("date_from")} /></Field>
        <Field label="To"><input type="date" value={f.date_to} onChange={set("date_to")} /></Field>
        <button className="btn btn-primary">Filter</button>
      </form>
      <Alert>{error}</Alert>
      {!data ? (
        <Spinner />
      ) : data.results.length === 0 ? (
        <Empty title="No log entries" />
      ) : (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>When</th><th>User</th><th>Action</th><th>Target</th><th>Details</th></tr>
              </thead>
              <tbody>
                {data.results.map((r) => (
                  <tr key={r.id}>
                    <td className="muted small" style={{ whiteSpace: "nowrap" }}>{fmtDateTime(r.created_at)}</td>
                    <td>{r.user_label}</td>
                    <td className="mono small">{r.action}</td>
                    <td>{r.target_repr}</td>
                    <td className="muted small">{Object.entries(r.details || {}).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : v}`).join(" · ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={page} count={data.count} pageSize={PAGE_SIZE} onPage={setPage} />
        </>
      )}
    </>
  );
}
