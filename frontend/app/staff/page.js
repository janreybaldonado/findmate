"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { fmtDateTime, hoursLabel } from "@/lib/format";
import { Alert, PageHead, Spinner } from "@/components/ui";

function Stat({ n, l, tone, href }) {
  const body = (
    <div className={`card stat ${tone || ""}`}>
      <div className="n">{n}</div>
      <div className="l">{l}</div>
    </div>
  );
  return href ? (
    <Link href={href} style={{ color: "inherit" }}>
      {body}
    </Link>
  ) : (
    body
  );
}

export default function Dashboard() {
  const [d, setD] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/staff/dashboard/").then(setD).catch((e) => setError(e.message));
  }, []);

  if (error) return <Alert>{error}</Alert>;
  if (!d) return <Spinner />;
  const maxCat = Math.max(1, ...d.by_category.map((c) => c.total));
  const maxWeek = Math.max(1, ...d.weekly.flatMap((w) => [w.found, w.returned]));

  return (
    <>
      <PageHead
        title="Dashboard"
        sub="Lost-and-found operations at a glance"
        actions={
          <>
            <Link href="/staff/items/new" className="btn btn-primary">
              + Log found item
            </Link>
            <Link href="/staff/scan" className="btn btn-ghost">
              Scan QR
            </Link>
          </>
        }
      />

      {(d.claims.pending > 0 || d.retention.overdue > 0) && (
        <div className="stack" style={{ marginBottom: 16 }}>
          {d.claims.pending > 0 && (
            <Alert tone="amber">
              <strong>{d.claims.pending}</strong> claim{d.claims.pending > 1 ? "s" : ""} waiting for verification. <Link href="/staff/claims?status=pending">Review now →</Link>
            </Alert>
          )}
          {d.retention.overdue > 0 && (
            <Alert tone="red">
              <strong>{d.retention.overdue}</strong> item{d.retention.overdue > 1 ? "s have" : " has"} passed the retention limit and can be disposed.{" "}
              <Link href="/staff/retention">Open disposal tracker →</Link>
            </Alert>
          )}
        </div>
      )}

      <div className="grid grid-4" style={{ marginBottom: 16 }}>
        <Stat n={d.totals.in_custody} l="Items in custody" href="/staff/items?status=stored" />
        <Stat n={d.claims.pending} l="Claims to verify" tone={d.claims.pending ? "warn" : ""} href="/staff/claims?status=pending" />
        <Stat n={d.claims.awaiting_pickup} l="Awaiting pickup" href="/staff/claims?status=approved" />
        <Stat n={`${d.totals.recovery_rate}%`} l={`Recovery rate (${d.totals.returned} of ${d.totals.logged} returned)`} tone="good" />
      </div>
      <div className="grid grid-4" style={{ marginBottom: 22 }}>
        <Stat n={hoursLabel(d.claims.avg_review_hours)} l="Avg. time to verify a claim" />
        <Stat n={hoursLabel(d.claims.avg_release_hours)} l="Avg. time claim → release" />
        <Stat n={d.retention.due_soon} l="Due for disposal soon" tone={d.retention.due_soon ? "warn" : ""} href="/staff/retention" />
        <Stat n={d.retention.overdue} l="Past retention limit" tone={d.retention.overdue ? "warn" : ""} href="/staff/retention" />
      </div>

      <div className="grid grid-2">
        <div className="card card-pad">
          <h3>Found vs. returned (last 8 weeks)</h3>
          <div className="legend" style={{ marginBottom: 10 }}>
            <span>
              <i /> Found
            </span>
            <span>
              <i className="r" /> Returned
            </span>
          </div>
          <div className="weekly" role="img" aria-label="Weekly found and returned items">
            {d.weekly.map((w) => (
              <div className="col" key={w.label} title={`${w.label}: ${w.found} found, ${w.returned} returned`}>
                <div className="pair">
                  <span style={{ height: `${(w.found / maxWeek) * 100}%` }} />
                  <span className="r" style={{ height: `${(w.returned / maxWeek) * 100}%` }} />
                </div>
                {w.label.replace(" ", " ")}
              </div>
            ))}
          </div>
        </div>
        <div className="card card-pad">
          <h3>Items by category</h3>
          <div className="bars">
            {d.by_category.length === 0 && <p className="muted">No items yet.</p>}
            {d.by_category.map((c) => (
              <div className="bar-row" key={c.name}>
                <span>{c.name}</span>
                <div className="bar">
                  <span style={{ width: `${(c.total / maxCat) * 100}%` }} />
                </div>
                <span className="muted">
                  {c.returned}/{c.total}
                </span>
              </div>
            ))}
          </div>
          <p className="muted small" style={{ marginTop: 10, marginBottom: 0 }}>
            returned / total logged
          </p>
        </div>
      </div>

      <div className="card card-pad" style={{ marginTop: 16 }}>
        <h3>Recent activity</h3>
        {d.recent_activity.length === 0 ? (
          <p className="muted">Nothing yet.</p>
        ) : (
          <table>
            <tbody>
              {d.recent_activity.map((a) => (
                <tr key={a.id}>
                  <td className="muted small" style={{ whiteSpace: "nowrap" }}>
                    {fmtDateTime(a.created_at)}
                  </td>
                  <td>{a.user}</td>
                  <td className="mono small">{a.action}</td>
                  <td>{a.target}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
