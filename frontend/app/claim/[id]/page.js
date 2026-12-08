"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, fieldErrors } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { todayISO } from "@/lib/format";
import { Alert, Field, Spinner } from "@/components/ui";

export default function ClaimForm() {
  const { id } = useParams();
  const router = useRouter();
  const { user, loading } = useAuth();
  const [item, setItem] = useState(null);
  const [loadErr, setLoadErr] = useState("");
  const [f, setF] = useState({
    proof_description: "", proof_serial: "", proof_lost_date: "", proof_lost_location: "", proof_extra: "", consent_given: false,
  });
  const [photo, setPhoto] = useState(null);
  const [errs, setErrs] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=${encodeURIComponent(`/claim/${id}`)}`);
  }, [loading, user, id, router]);

  useEffect(() => {
    api(`/catalog/${id}/`, { auth: false }).then(setItem).catch((e) => setLoadErr(e.message));
  }, [id]);

  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setErrs({});
    try {
      const fd = new FormData();
      fd.append("item", id);
      Object.entries(f).forEach(([k, v]) => fd.append(k, typeof v === "boolean" ? (v ? "true" : "false") : v));
      if (photo) fd.append("proof_photo", photo);
      const claim = await api("/claims/", { method: "POST", body: fd });
      router.push(`/my-claims/${claim.id}?submitted=1`);
    } catch (err) {
      setErrs(fieldErrors(err));
      setError(err.status === 400 ? "Please check the highlighted fields." : err.message);
    }
    setBusy(false);
  }

  if (loadErr) return <Alert>{loadErr}</Alert>;
  if (!item || loading || !user) return <Spinner />;
  if (user.is_osas) return <Alert tone="amber">OSAS personnel manage items from the Staff console and cannot file claims.</Alert>;
  if (!item.claimable) return <Alert tone="amber">This item is not open for claims right now. <Link href="/catalog">Back to catalog</Link></Alert>;

  return (
    <div style={{ maxWidth: 760, margin: "0 auto" }}>
      <p>
        <Link href={`/catalog/${id}`}>← Back to item</Link>
      </p>
      <h1>Claim: {item.title}</h1>
      <p className="muted">
        Step 1 of 2 — describe the item so OSAS can verify it is yours. Staff compare your answers with details that are not
        shown publicly. Be specific; vague answers are rejected.
      </p>
      <Alert>{error}</Alert>
      <form onSubmit={submit} noValidate>
        <fieldset>
          <legend>Proof of ownership</legend>
          <div className="form-grid">
            <div className="full">
              <Field
                label="Describe the item in detail"
                required
                error={errs.proof_description}
                hint="Marks, stickers, scratches, engravings, wallpaper, what is inside, condition… (min. 20 characters)"
              >
                <textarea value={f.proof_description} onChange={set("proof_description")} required />
              </Field>
            </div>
            <Field
              label="Serial no. / IMEI / ID no."
              error={errs.proof_serial}
              hint={item.has_serial_number ? "This item has one on record — enter it if you know it." : "Optional"}
            >
              <input type="text" value={f.proof_serial} onChange={set("proof_serial")} />
            </Field>
            <Field label="Where did you lose it?" required error={errs.proof_lost_location}>
              <input type="text" value={f.proof_lost_location} onChange={set("proof_lost_location")} required />
            </Field>
            <Field label="Date you lost it" required error={errs.proof_lost_date}>
              <input type="date" value={f.proof_lost_date} max={todayISO()} onChange={set("proof_lost_date")} required />
            </Field>
            <Field label="Photo of you with the item / receipt (optional)" error={errs.proof_photo} hint="Old photo, receipt, box, screenshot of device settings">
              <input type="file" accept="image/*" onChange={(e) => setPhoto(e.target.files?.[0] || null)} />
            </Field>
            <div className="full">
              <Field label="Anything else only the owner would know" error={errs.proof_extra}>
                <textarea value={f.proof_extra} onChange={set("proof_extra")} style={{ minHeight: 70 }} />
              </Field>
            </div>
          </div>
        </fieldset>

        <div className="privacy-box" style={{ marginBottom: 14 }}>
          <label className="check">
            <input type="checkbox" checked={f.consent_given} onChange={set("consent_given")} />
            <span>
              I confirm this item is mine and I consent to OSAS processing the details above to verify my claim, in line with the
              Data Privacy Act of 2012. Making a false claim is a disciplinary offense.
            </span>
          </label>
          {errs.consent_given && <span className="field-error">{errs.consent_given}</span>}
        </div>

        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Submitting…" : "Submit claim for verification"}
        </button>
        <p className="muted small" style={{ marginTop: 10 }}>
          Next: OSAS verifies your proof. When approved you will get a QR claim pass, choose a pickup time and show your school ID at the office.
        </p>
      </form>
    </div>
  );
}
