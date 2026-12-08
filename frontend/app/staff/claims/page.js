"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, qs } from "@/lib/api";
import { fmtDateTime } from "@/lib/format";
import { Alert, ClaimStatusBadge, Empty, PageHead, Pager, Spinner } from "@/components/ui";

const PAGE_SIZE = 20;
const TABS = [
  ["pending", "To verify"],
  ["approved", "Awaiting pickup"],
  ["released", "Released"],
  ["rejected", "Rejected"],
  ["", "All"],
];

export default function StaffClaims() {
  const [status, setStatus] = useState(null);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const seq = useRef(0);

  useEffect(() => {
    setStatus(new URLSearchParams(window.location.search).get("status") ?? "pending");
  }, []);

  const load = useCallback(async () => {
    if (status === null) return;
    const my = ++seq.current;
    setData(null);
    try {
      const d = await api(`/staff/claims/${qs({ status, search: q, page, page_size: PAGE_SIZE })}`);
      if (my === seq.current) setData(d);
    } catch (e) {
      setError(e.message);
      setData({ results: [], count: 0 });
    }
  }, [status, q, page]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <>
      <PageHead title="Claims" sub="Step 2 of the two-step verification: compare each claimant's proof with the private item record." />
      <div className="tabs">
        {TABS.map(([v, label]) => (
          <button
            key={label}
            className={`tab ${status === v ? "on" : ""}`}
            onClick={() => {
              setStatus(v);
              setPage(1);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <form
        className="row"
        style={{ marginBottom: 16 }}
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setQ(search);
        }}
      >
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Claimant, item code, claim code…" style={{ maxWidth: 360 }} />
        <button className="btn btn-ghost">Search</button>
      </form>
      <Alert>{error}</Alert>
      {!data ? (
        <Spinner />
      ) : data.results.length === 0 ? (
        <Empty title="No claims here" />
      ) : (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Submitted</th>
                  <th>Claimant</th>
                  <th>Item</th>
                  <th>Match</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.results.map((c) => (
                  <tr key={c.id}>
                    <td className="muted small">{fmtDateTime(c.created_at)}</td>
                    <td>
                      <Link href={`/staff/claims/${c.id}`}>
                        <strong>{c.claimant.name}</strong>
                      </Link>
                      <div className="muted small">{c.claimant.id_number}</div>
                    </td>
                    <td>
                      {c.item.title}
                      <div className="mono small muted">{c.item.tracking_code}</div>
                    </td>
                    <td>{c.match_score !== null && c.match_score !== undefined ? <span className="meter">{c.match_score}%</span> : <span className="muted">—</span>}</td>
                    <td>
                      <ClaimStatusBadge status={c.status} />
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
