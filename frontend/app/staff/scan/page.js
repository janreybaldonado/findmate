"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { fmtDate, fmtDateTime } from "@/lib/format";
import Scanner from "@/components/Scanner";
import { Alert, ClaimStatusBadge, Field, ItemStatusBadge, PageHead, RetentionBadge } from "@/components/ui";

export default function ScanPage() {
  const [code, setCode] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef(null);

  useEffect(() => {
    input.current?.focus();
  }, [result]);

  async function lookup(raw) {
    const value = (raw ?? code).trim();
    if (!value) return;
    setBusy(true);
    setError("");
    setResult(null);
    try {
      setResult(await api("/staff/scan/", { method: "POST", body: { code: value } }));
      setCode("");
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  }

  return (
    <>
      <PageHead title="Scan QR / barcode" sub="Scan an item label (FM-ITEM) or a claimant's pass (FM-CLAIM) with the camera, or a USB scanner into the box." />
      <div className="grid grid-2">
        <div className="card card-pad">
          <h3>Camera</h3>
          <Scanner onScan={(t) => lookup(t)} />
        </div>
        <div className="card card-pad stack">
          <h3>Scanner / manual entry</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              lookup();
            }}
            className="stack"
          >
            <Field label="Code" hint="USB barcode scanners type the code and press Enter automatically.">
              <input ref={input} type="text" value={code} onChange={(e) => setCode(e.target.value)} placeholder="FM-CLAIM:9F3A12BC or FM-2027-0001" autoComplete="off" />
            </Field>
            <button className="btn btn-primary" disabled={busy || !code.trim()}>
              {busy ? "Looking up…" : "Look up"}
            </button>
          </form>
          <Alert>{error}</Alert>
        </div>
      </div>

      {result?.type === "claim" && (
        <div className="card card-pad" style={{ marginTop: 16 }}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <h2 style={{ margin: 0 }}>Claim pass</h2>
            <ClaimStatusBadge status={result.claim.status} />
          </div>
          {result.claim.status === "approved" ? (
            <Alert tone="green">Valid pass — ready for hand-off. Check the school ID, then confirm release.</Alert>
          ) : (
            <Alert tone="red">This pass is NOT valid for release (status: {result.claim.status_label}).</Alert>
          )}
          <dl className="kv">
            <dt>Claimant</dt>
            <dd>
              <strong>{result.claim.claimant.name}</strong> · {result.claim.claimant.id_number || "no ID no."}
            </dd>
            <dt>Item</dt>
            <dd>
              {result.claim.item.title} <span className="mono muted">({result.claim.item.tracking_code})</span>
            </dd>
            <dt>Scheduled pickup</dt>
            <dd>{fmtDateTime(result.claim.pickup_schedule)}</dd>
            <dt>Deadline</dt>
            <dd>{fmtDate(result.claim.pickup_deadline)}</dd>
          </dl>
          <p style={{ marginTop: 14, marginBottom: 0 }}>
            <Link className="btn btn-primary" href={`/staff/claims/${result.claim.id}`}>
              {result.claim.status === "approved" ? "Open & release item →" : "Open claim →"}
            </Link>
          </p>
        </div>
      )}

      {result?.type === "item" && (
        <div className="card card-pad" style={{ marginTop: 16 }}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <h2 style={{ margin: 0 }}>{result.item.title}</h2>
            <div className="row">
              <ItemStatusBadge status={result.item.status} />
              <RetentionBadge status={result.item.retention_status} days={result.item.days_until_due} />
            </div>
          </div>
          <dl className="kv" style={{ marginTop: 10 }}>
            <dt>Tracking code</dt>
            <dd className="mono">{result.item.tracking_code}</dd>
            <dt>Found</dt>
            <dd>
              {result.item.location_name} · {fmtDate(result.item.date_found)}
            </dd>
            <dt>Stored at</dt>
            <dd>{result.item.storage_location || "—"}</dd>
          </dl>
          <p style={{ marginTop: 14, marginBottom: 0 }}>
            <Link className="btn btn-primary" href={`/staff/items/${result.item.id}`}>
              Open item →
            </Link>
          </p>
        </div>
      )}
    </>
  );
}
