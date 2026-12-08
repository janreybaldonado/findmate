"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { Alert, ClaimStatusBadge, Field, Spinner } from "@/components/ui";

function MatchPanel({ claim }) {
  const d = claim.match_details || {};
  const score = claim.match_score;
  const tone = score === null || score === undefined ? "gray" : score >= 75 ? "green" : score >= 40 ? "amber" : "red";
  const rows = [];
  if (d.serial) rows.push(["Serial / ID no.", `${d.serial.result}`, `${d.serial.points}/${d.serial.max}`]);
  if (d.marks) rows.push(["Identifying marks", `${d.marks.matched_terms} of ${d.marks.total_terms} key terms mentioned`, `${d.marks.points}/${d.marks.max}`]);
  if (d.attributes) rows.push(["Color / brand", "mentioned in proof", `${d.attributes.points}/${d.attributes.max}`]);
  return (
    <div className="card card-pad">
      <h3>Match indicator</h3>
      <p>
        <span className={`badge badge-${tone}`} style={{ fontSize: "1rem", padding: "4px 14px" }}>
          {score === null || score === undefined ? "Not enough data" : `${score}% match`}
        </span>
      </p>
      <table>
        <tbody>
          {rows.map(([a, b, c]) => (
            <tr key={a}>
              <td>{a}</td>
              <td className="muted small">{b}</td>
              <td className="mono small">{c}</td>
            </tr>
          ))}
          <tr>
            <td>Lost before it was found?</td>
            <td colSpan={2}>{d.lost_before_found ? "✓ Yes" : "✗ No — dates are inconsistent"}</td>
          </tr>
          <tr>
            <td>Place lost overlaps place found?</td>
            <td colSpan={2}>{d.location_overlap ? "✓ Yes" : "No overlap"}</td>
          </tr>
        </tbody>
      </table>
      <p className="muted small" style={{ marginBottom: 0 }}>
        Assistive only. The reviewer decides — use your judgement and, if in doubt, ask the claimant to come in.
      </p>
    </div>
  );
}

export default function StaffClaimDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const [claim, setClaim] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [remarks, setRemarks] = useState("");
  const [idOk, setIdOk] = useState(false);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api(`/staff/claims/${id}/`).then(setClaim).catch((e) => setError(e.message)), [id]);
  useEffect(() => {
    load();
  }, [load]);

  async function act(action, body, msg) {
    setBusy(true);
    setError("");
    try {
      setClaim(await api(`/staff/claims/${id}/${action}/`, { method: "POST", body }));
      setNotice(msg);
      setRemarks("");
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  }

  if (error && !claim) return <Alert>{error}</Alert>;
  if (!claim) return <Spinner />;
  const it = claim.item;
  const reviewer = user?.can_review;

  return (
    <>
      <p>
        <Link href="/staff/claims">← Claims</Link>
      </p>
      <div className="page-head">
        <div>
          <h1>
            {claim.claimant.name} <span className="muted">→</span> {it.title}
          </h1>
          <p className="row">
            <span className="mono">{claim.claim_code}</span>
            <ClaimStatusBadge status={claim.status} />
            <Link href={`/staff/items/${it.id}`} className="small">
              Open item {it.tracking_code}
            </Link>
          </p>
        </div>
      </div>
      <Alert tone="green" onClose={() => setNotice("")}>{notice}</Alert>
      <Alert onClose={() => setError("")}>{error}</Alert>

      <div className="grid grid-2" style={{ marginBottom: 16 }}>
        <div className="card card-pad">
          <h3>Claimant</h3>
          <dl className="kv">
            <dt>Name</dt>
            <dd>{claim.claimant.name}</dd>
            <dt>{claim.claimant.role}</dt>
            <dd>{claim.claimant.id_number || "—"}</dd>
            <dt>Program / dept.</dt>
            <dd>{claim.claimant.department || "—"}</dd>
            <dt>Contact</dt>
            <dd>{[claim.claimant.contact_number, claim.claimant.email].filter(Boolean).join(" · ")}</dd>
            <dt>Submitted</dt>
            <dd>{fmtDateTime(claim.created_at)}</dd>
            {claim.pickup_schedule && (
              <>
                <dt>Pickup time</dt>
                <dd>
                  <strong>{fmtDateTime(claim.pickup_schedule)}</strong>
                </dd>
              </>
            )}
            {claim.pickup_deadline && (
              <>
                <dt>Pickup deadline</dt>
                <dd>{fmtDate(claim.pickup_deadline)}</dd>
              </>
            )}
          </dl>
        </div>
        {reviewer ? (
          <MatchPanel claim={claim} />
        ) : (
          <div className="card card-pad">
            <h3>Hand-off checklist</h3>
            <p className="muted">Ownership proof is reviewed by OSAS staff. At hand-off, verify the claimant&apos;s school ID matches the name above and the claim is “Verified”.</p>
          </div>
        )}
      </div>

      {reviewer && (
        <div className="cmp" style={{ marginBottom: 16 }}>
          <div className="card card-pad">
            <h3>Claimant&apos;s proof</h3>
            <dl className="kv">
              <dt>Description</dt>
              <dd>{claim.proof_description}</dd>
              <dt>Serial / ID no.</dt>
              <dd className="mono">{claim.proof_serial || "—"}</dd>
              <dt>Lost at</dt>
              <dd>
                {claim.proof_lost_location} · {fmtDate(claim.proof_lost_date)}
              </dd>
              <dt>Other details</dt>
              <dd>{claim.proof_extra || "—"}</dd>
              {claim.proof_photo && (
                <>
                  <dt>Attachment</dt>
                  <dd>
                    <a href={claim.proof_photo} target="_blank" rel="noreferrer">
                      Open photo
                    </a>
                  </dd>
                </>
              )}
            </dl>
          </div>
          <div className="card card-pad">
            <h3>Item record (private)</h3>
            <dl className="kv">
              <dt>Public listing</dt>
              <dd>{it.public_title}</dd>
              <dt>Serial / ID no.</dt>
              <dd className="mono">{it.serial_number || "—"}</dd>
              <dt>Identifying marks</dt>
              <dd>{it.identifying_marks || "—"}</dd>
              <dt>Color / brand</dt>
              <dd>{[it.color, it.brand].filter(Boolean).join(" · ") || "—"}</dd>
              <dt>Found</dt>
              <dd>
                {it.location_name} · {fmtDate(it.date_found)}
              </dd>
              <dt>Stored at</dt>
              <dd>{it.storage_location || "—"}</dd>
            </dl>
          </div>
        </div>
      )}

      {claim.status === "pending" && reviewer && (
        <div className="card card-pad">
          <h3>Decision</h3>
          <Field label="Remarks" hint="Required when rejecting (the claimant sees it). Optional when approving.">
            <textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} style={{ minHeight: 70 }} />
          </Field>
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn btn-primary" disabled={busy} onClick={() => act("approve", { remarks }, "Claim approved. The claimant can now schedule pickup.")}>
              Approve — ownership verified
            </button>
            <button className="btn btn-danger" disabled={busy || remarks.trim().length < 5} onClick={() => act("reject", { remarks }, "Claim rejected and claimant notified.")}>
              Reject
            </button>
          </div>
        </div>
      )}

      {claim.status === "approved" && (
        <div className="card card-pad">
          <h3>Release item</h3>
          <p className="muted">Scan the claimant&apos;s QR pass (or search the claim), check their school ID, then hand over the item.</p>
          <label className="check" style={{ marginBottom: 12 }}>
            <input type="checkbox" checked={idOk} onChange={(e) => setIdOk(e.target.checked)} />
            <span>I checked the claimant&apos;s school ID and it matches <strong>{claim.claimant.name}</strong>.</span>
          </label>
          <Field label="Release notes (optional)">
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          <button className="btn btn-primary" style={{ marginTop: 12 }} disabled={!idOk || busy} onClick={() => act("release", { id_verified: true, notes }, "Item released to the owner.")}>
            Confirm release
          </button>
        </div>
      )}

      {["rejected", "released", "cancelled", "expired"].includes(claim.status) && (
        <div className="card card-pad">
          <h3>Outcome</h3>
          <dl className="kv">
            {claim.reviewed_by_name && (
              <>
                <dt>Reviewed by</dt>
                <dd>
                  {claim.reviewed_by_name} · {fmtDateTime(claim.reviewed_at)}
                </dd>
              </>
            )}
            {claim.review_remarks && (
              <>
                <dt>Remarks</dt>
                <dd>{claim.review_remarks}</dd>
              </>
            )}
            {claim.released_at && (
              <>
                <dt>Released</dt>
                <dd>
                  {fmtDateTime(claim.released_at)} by {claim.released_by_name}
                  {claim.release_notes ? ` — ${claim.release_notes}` : ""}
                </dd>
              </>
            )}
          </dl>
        </div>
      )}
    </>
  );
}
