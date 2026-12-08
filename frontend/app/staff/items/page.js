"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, qs } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { Alert, Empty, Field, ItemStatusBadge, PageHead, Pager, RetentionBadge, Spinner } from "@/components/ui";

const PAGE_SIZE = 20;

export default function StaffItems() {
  const [cats, setCats] = useState([]);
  const [f, setF] = useState({ search: "", status: "", category: "" });
  const [applied, setApplied] = useState(null);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const seq = useRef(0);

  useEffect(() => {
    api("/categories/", { auth: false }).then(setCats).catch(() => {});
    const status = new URLSearchParams(window.location.search).get("status") || "";
    setF((x) => ({ ...x, status }));
    setApplied({ search: "", status, category: "" });
  }, []);

  const load = useCallback(async () => {
    if (!applied) return;
    const my = ++seq.current;
    try {
      const d = await api(`/staff/items/${qs({ ...applied, page, page_size: PAGE_SIZE })}`);
      if (my === seq.current) setData(d);
    } catch (e) {
      setError(e.message);
      setData({ results: [], count: 0 });
    }
  }, [applied, page]);

  useEffect(() => {
    load();
  }, [load]);

  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  return (
    <>
      <PageHead
        title="Items"
        sub="Every surrendered item, with its tracking code"
        actions={
          <Link href="/staff/items/new" className="btn btn-primary">
            + Log found item
          </Link>
        }
      />
      <form
        className="card card-pad"
        style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12, alignItems: "end", marginBottom: 18 }}
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setApplied({ ...f });
        }}
      >
        <Field label="Search">
          <input type="search" value={f.search} onChange={set("search")} placeholder="Code, name, serial, mark…" />
        </Field>
        <Field label="Status">
          <select value={f.status} onChange={set("status")}>
            <option value="">All</option>
            <option value="stored">In custody</option>
            <option value="reserved">Claim approved</option>
            <option value="released">Returned</option>
            <option value="disposed">Disposed</option>
          </select>
        </Field>
        <Field label="Category">
          <select value={f.category} onChange={set("category")}>
            <option value="">All</option>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <button className="btn btn-primary">Filter</button>
      </form>
      <Alert>{error}</Alert>
      {!data ? (
        <Spinner />
      ) : data.results.length === 0 ? (
        <Empty title="No items found" />
      ) : (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Item</th>
                  <th>Category</th>
                  <th>Found</th>
                  <th>Status</th>
                  <th>Retention</th>
                </tr>
              </thead>
              <tbody>
                {data.results.map((i) => (
                  <tr key={i.id}>
                    <td className="mono">
                      <Link href={`/staff/items/${i.id}`}>{i.tracking_code}</Link>
                    </td>
                    <td>
                      {i.title}
                      {i.pending_claims > 0 && <span className="badge badge-amber" style={{ marginLeft: 8 }}>{i.pending_claims} claim{i.pending_claims > 1 ? "s" : ""}</span>}
                    </td>
                    <td>{i.category_name}</td>
                    <td className="muted">{fmtDate(i.date_found)}</td>
                    <td>
                      <ItemStatusBadge status={i.status} />
                    </td>
                    <td>
                      <RetentionBadge status={i.retention_status} days={i.days_until_due} />
                    </td>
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
