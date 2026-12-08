"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { Alert, ClaimStatusBadge, Field, Spinner } from "@/components/ui";

function Tracker({ status, scheduled }) {
  const bad = ["rejected", "cancelled", "expired"].includes(status);
  const verified = ["approved", "released"].includes(status);
  const steps = [
    { label: "Submitted", done: true },
    { label: bad ? (status === "rejected" ? "Not verified" : status === "expired" ? "Pickup expired" : "Cancelled") : "Verified by OSAS", done: verified, bad },
    { label: "Pickup scheduled", done: (verified && scheduled) || status === "released" },
    { label: "Released", done: status === "released" },
  ];
  return (
    <div className="tracker" aria-label="Claim progress">
      {steps.map((s) => (
        <div key={s.label} className={`t ${s.bad ? "bad" : s.done ? "done" : ""}`}>
          <i />
          {s.label}
        </div>
      ))}
    </div>
  );
}

export default function ClaimDetail() {
  const { id } = useParams();
  const { user, loading } = useAuth();
  const router = useRouter();
  const [claim, setClaim] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [when, setWhen] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=${encodeURIComponent(`/my-claims/${id}`)}`);
  }, [loading, user, id, router]);

  useEffect(() => {
    if (!user) return;
    api(`/claims/${id}/`).then(setClaim).catch((e) => setError(e.message));
    if (new URLSearchParams(window.location.search).get("submitted")) setNotice("Claim submitted! OSAS will verify your proof. You'll get an email when there is an update.");
  }, [user, id]);

  async function act(path, body, okMsg) {
    setBusy(true);
    setError("");
    try {
      setClaim(await api(`/claims/${id}/${path}/`, { method: "POST", body }));
      setNotice(okMsg);
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  }

  if (error && !claim) return <Alert>{error}</Alert>;
  if (!claim) return <Spinner />;
  const it = claim.item;

  return (
    <div style={{ maxWidth: 780, margin: "0 auto" }}>
      <p>
        <Link href="/my-claims">← My claims</Link>
      </p>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 8 }}>
        <h1 style={{ marginBottom: 0 }}>{it.title}</h1>
        <ClaimStatusBadge status={claim.status} />
      </div>
      <p className="muted small mono">{it.tracking_code}</p>
      <Alert tone="green" onClose={() => setNotice("")}>{notice}</Alert>
      <Alert onClose={() => setError("")}>{error}</Alert>
      <Tracker status={claim.status} scheduled={!!claim.pickup_schedule} />

      {claim.status === "pending" && (
        <Alert tone="blue">OSAS is reviewing your proof of ownership. This usually happens within office hours of the next working day.</Alert>
      )}
      {claim.status === "rejected" && (
        <Alert tone="red">
          <strong>Your claim was not verified.</strong>
          <br />
          Reason: {claim.review_remarks || "—"}
          <br />
          You may visit OSAS in person or file a new claim with more specific details.
        </Alert>
      )}
      {claim.status === "expired" && <Alert tone="amber">You did not pick up the item before the deadline, so it was returned to the catalog.</Alert>}

      {claim.status === "approved" && (
        <div className="grid grid-2" style={{ marginBottom: 18 }}>
          <div className="pass">
            <strong>CLAIM PASS</strong>
            <div style={{ margin: "10px auto", width: 180 }}>
              <QRCodeSVG value={`FM-CLAIM:${claim.claim_code}`} size={180} level="M" style={{ width: "100%", height: "auto" }} />
            </div>
            <div className="code mono">{claim.claim_code}</div>
            <p className="muted small" style={{ margin: "8px 0 0" }}>
              Show this QR with your school ID at OSAS. Do not share it.
            </p>
            <button className="btn btn-ghost btn-sm no-print" style={{ marginTop: 10 }} onClick={() => window.print()}>
              Print / save pass
            </button>
          </div>
          <div className="card card-pad stack no-print">
            <h3>Schedule your pickup</h3>
            <p className="muted small" style={{ margin: 0 }}>
              Pick a time Monday–Friday, 8:00 AM–5:00 PM, on or before <strong>{fmtDate(claim.pickup_deadline)}</strong>. After that
              the item goes back to the public catalog.
            </p>
            {claim.pickup_schedule && (
              <Alert tone="green">
                Scheduled: <strong>{fmtDateTime(claim.pickup_schedule)}</strong>
              </Alert>
            )}
            <Field label={claim.pickup_schedule ? "Change pickup time" : "Pickup date & time"}>
              <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
            </Field>
            <button className="btn btn-primary" disabled={!when || busy} onClick={() => act("schedule", { pickup_schedule: when }, "Pickup scheduled. See you at OSAS!")}>
              Confirm pickup time
            </button>
          </div>
        </div>
      )}

      {claim.status === "released" && (
        <Alert tone="green">
          <strong>Item released</strong> on {fmtDateTime(claim.released_at)}. We're glad you got it back!{" "}
          <Link href="/evaluation">Rate the system →</Link>
        </Alert>
      )}

      <div className="card card-pad">
        <h3>Your submitted proof</h3>
        <dl className="kv">
          <dt>Description</dt>
          <dd>{claim.proof_description}</dd>
          {claim.proof_serial && (
            <>
              <dt>Serial / ID no.</dt>
              <dd>{claim.proof_serial}</dd>
            </>
          )}
          <dt>Lost at</dt>
          <dd>
            {claim.proof_lost_location} on {fmtDate(claim.proof_lost_date)}
          </dd>
          {claim.proof_extra && (
            <>
              <dt>Other details</dt>
              <dd>{claim.proof_extra}</dd>
            </>
          )}
          <dt>Submitted</dt>
          <dd>{fmtDateTime(claim.created_at)}</dd>
          {claim.reviewed_at && (
            <>
              <dt>Reviewed</dt>
              <dd>{fmtDateTime(claim.reviewed_at)}</dd>
            </>
          )}
        </dl>
      </div>

      {(claim.status === "pending" || claim.status === "approved") && (
        <p style={{ marginTop: 16 }} className="no-print">
          <button
            className="btn btn-ghost btn-sm"
            disabled={busy}
            onClick={() => window.confirm("Cancel this claim?") && act("cancel", {}, "Claim cancelled.")}
          >
            Cancel this claim
          </button>
        </p>
      )}
    </div>
  );
}
