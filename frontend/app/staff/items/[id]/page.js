"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmtDate, fmtDateTime } from "@/lib/format";
import ItemForm from "@/components/ItemForm";
import { CategoryTile } from "@/components/ItemCard";
import { Alert, ClaimStatusBadge, ItemStatusBadge, RetentionBadge, Spinner } from "@/components/ui";

export default function StaffItemDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const [item, setItem] = useState(null);
  const [claims, setClaims] = useState([]);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      const [it, cl] = await Promise.all([api(`/staff/items/${id}/`), api(`/staff/claims/?item=${id}&page_size=50`)]);
      setItem(it);
      setClaims(cl.results);
    } catch (e) {
      setError(e.message);
    }
  }, [id]);

  useEffect(() => {
    load();
    if (new URLSearchParams(window.location.search).get("created")) setNotice("Item logged. Print the QR label below and attach it to the item.");
  }, [load]);

  if (error && !item) return <Alert>{error}</Alert>;
  if (!item) return <Spinner />;
  const closed = ["released", "disposed"].includes(item.status);

  return (
    <>
      <p className="no-print">
        <Link href="/staff/items">← Items</Link>
      </p>
      <div className="page-head">
        <div>
          <h1>{item.title}</h1>
          <p className="row">
            <span className="mono">{item.tracking_code}</span>
            <ItemStatusBadge status={item.status} />
            <RetentionBadge status={item.retention_status} days={item.days_until_due} />
          </p>
        </div>
        <div className="page-head-actions no-print">
          {!closed && (
            <button className="btn btn-ghost" onClick={() => setEditing((e) => !e)}>
              {editing ? "Cancel editing" : "Edit details"}
            </button>
          )}
          <button className="btn btn-ghost" onClick={() => window.print()}>
            Print QR label
          </button>
        </div>
      </div>
      <Alert tone="green" onClose={() => setNotice("")}>{notice}</Alert>

      {editing ? (
        <ItemForm
          item={item}
          canSeePrivate={user?.can_review}
          onSaved={(it) => {
            setItem(it);
            setEditing(false);
            setNotice("Changes saved.");
            load();
          }}
        />
      ) : (
        <div className="grid grid-2">
          <div className="stack">
            <div className="card card-pad">
              <h3>Record</h3>
              <dl className="kv">
                <dt>Category</dt>
                <dd>{item.category_name}</dd>
                <dt>Found at</dt>
                <dd>
                  {item.location_name} · {fmtDate(item.date_found)}
                </dd>
                <dt>Color / brand</dt>
                <dd>{[item.color, item.brand].filter(Boolean).join(" · ") || "—"}</dd>
                <dt>Description</dt>
                <dd>{item.description || "—"}</dd>
                <dt>Stored at</dt>
                <dd>{item.storage_location || "—"}</dd>
                <dt>Logged by</dt>
                <dd>
                  {item.logged_by_name || "—"} on {fmtDateTime(item.created_at)}
                </dd>
                <dt>Retention</dt>
                <dd>
                  {item.retention_days} days → due {fmtDate(item.retention_due_date)}
                </dd>
                {item.status === "disposed" && (
                  <>
                    <dt>Disposal</dt>
                    <dd>
                      {item.disposal_method} on {fmtDate(item.disposed_on)} — {item.disposal_remarks}
                    </dd>
                  </>
                )}
              </dl>
            </div>
            <div className="card card-pad">
              <h3>Private verification details</h3>
              {user?.can_review ? (
                <dl className="kv">
                  <dt>Serial / ID no.</dt>
                  <dd className="mono">{item.serial_number || "—"}</dd>
                  <dt>Identifying marks</dt>
                  <dd>{item.identifying_marks || "—"}</dd>
                  <dt>Surrendered by</dt>
                  <dd>{[item.surrendered_by_name, item.surrendered_by_contact].filter(Boolean).join(" · ") || "—"}</dd>
                  <dt>Private notes</dt>
                  <dd>{item.private_notes || "—"}</dd>
                </dl>
              ) : (
                <p className="muted">Hidden for security officers. Reviewers compare these with the claimant&apos;s proof.</p>
              )}
            </div>
          </div>

          <div className="stack">
            <div className="card card-pad" style={{ textAlign: "center" }}>
              <h3>QR label</h3>
              <div className="label-print" style={{ margin: "0 auto" }}>
                <QRCodeSVG value={`FM-ITEM:${item.tracking_code}`} size={150} level="M" />
                <div className="c">{item.tracking_code}</div>
                <div className="t">{item.public_title}</div>
                <div className="small">Found {fmtDate(item.date_found)} · CHMSU OSAS</div>
              </div>
            </div>
            <div className="card card-pad no-print">
              <h3>Public listing preview</h3>
              <div className="row" style={{ alignItems: "flex-start" }}>
                <div style={{ width: 90, flex: "none" }}>
                  <CategoryTile name={item.category_name} photo={!item.category_is_sensitive && item.photo_public ? item.photo : null} size={90} />
                </div>
                <div>
                  <strong>{item.public_title}</strong>
                  <p className="muted small" style={{ margin: "4px 0 0" }}>
                    {item.public_description || (item.category_is_sensitive ? "Details withheld (sensitive category)." : "No description.")}
                  </p>
                </div>
              </div>
            </div>
            <div className="card card-pad no-print">
              <h3>Claims on this item</h3>
              {claims.length === 0 ? (
                <p className="muted">No claims yet.</p>
              ) : (
                <table>
                  <tbody>
                    {claims.map((c) => (
                      <tr key={c.id}>
                        <td>
                          <Link href={`/staff/claims/${c.id}`}>{c.claimant.name}</Link>
                          <div className="muted small">{fmtDate(c.created_at)}</div>
                        </td>
                        <td>{c.match_score !== null && c.match_score !== undefined ? `${c.match_score}%` : ""}</td>
                        <td>
                          <ClaimStatusBadge status={c.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
