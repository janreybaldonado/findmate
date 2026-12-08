"use client";
import { useEffect, useState } from "react";
import { api, fieldErrors } from "@/lib/api";
import { todayISO } from "@/lib/format";
import { Alert, Field } from "./ui";

const EMPTY = {
  title: "", category: "", color: "", brand: "", description: "", location_found: "", date_found: todayISO(),
  storage_location: "", serial_number: "", identifying_marks: "", private_notes: "",
  surrendered_by_name: "", surrendered_by_contact: "", photo_public: true,
};

/** Create or edit an item. `item` = existing staff record (edit) or null (create). */
export default function ItemForm({ item, onSaved, canSeePrivate = true }) {
  const [cats, setCats] = useState([]);
  const [locs, setLocs] = useState([]);
  const [f, setF] = useState(() =>
    item
      ? Object.fromEntries(Object.keys(EMPTY).map((k) => [k, item[k] ?? EMPTY[k]]))
      : EMPTY
  );
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [errs, setErrs] = useState({});

  useEffect(() => {
    api("/categories/", { auth: false }).then(setCats).catch(() => {});
    api("/locations/").then(setLocs).catch(() => {});
  }, []);

  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const cat = cats.find((c) => String(c.id) === String(f.category));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setErrs({});
    try {
      const fd = new FormData();
      Object.entries(f).forEach(([k, v]) => {
        if (!canSeePrivate && ["serial_number", "identifying_marks", "private_notes"].includes(k) && item) return;
        fd.append(k, typeof v === "boolean" ? (v ? "true" : "false") : v);
      });
      if (photo) fd.append("photo", photo);
      const saved = await api(item ? `/staff/items/${item.id}/` : "/staff/items/", { method: item ? "PATCH" : "POST", body: fd });
      onSaved(saved);
    } catch (err) {
      setError(err.status === 400 ? "Please fix the highlighted fields." : err.message);
      setErrs(fieldErrors(err));
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} noValidate>
      <Alert>{error}</Alert>

      <fieldset>
        <legend>Public listing details</legend>
        <p className="muted small">
          These appear in the public catalog after privacy masking (student numbers, phone numbers, emails and serial-like
          codes are hidden automatically).
        </p>
        <div className="form-grid">
          <div className="full">
            <Field label="Item name" required error={errs.title} hint="e.g. “Black wireless earbuds with charging case”">
              <input type="text" value={f.title} onChange={set("title")} required maxLength={120} />
            </Field>
          </div>
          <Field label="Category" required error={errs.category}>
            <select value={f.category} onChange={set("category")} required>
              <option value="">Select…</option>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.is_sensitive ? " (sensitive)" : ""}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Location found" required error={errs.location_found}>
            <select value={f.location_found} onChange={set("location_found")} required>
              <option value="">Select…</option>
              {locs.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Date found" required error={errs.date_found}>
            <input type="date" value={f.date_found} max={todayISO()} onChange={set("date_found")} required />
          </Field>
          <Field label="Color" error={errs.color}>
            <input type="text" value={f.color} onChange={set("color")} maxLength={40} />
          </Field>
          <Field label="Brand" error={errs.brand}>
            <input type="text" value={f.brand} onChange={set("brand")} maxLength={60} />
          </Field>
          <div className="full">
            <Field label="General description" error={errs.description} hint="Do not write serial numbers or unique marks here – use the private section below.">
              <textarea value={f.description} onChange={set("description")} />
            </Field>
          </div>
          <div className="full">
            <Field label="Photo" error={errs.photo} hint="On a phone this opens the camera. Photos of IDs/wallets are never shown publicly.">
              <input type="file" accept="image/*" capture="environment" onChange={(e) => setPhoto(e.target.files?.[0] || null)} />
            </Field>
            {item?.photo && !photo && <p className="muted small">A photo is already attached. Choose a file only to replace it.</p>}
          </div>
          <div className="full">
            <label className="check">
              <input type="checkbox" checked={f.photo_public} onChange={set("photo_public")} />
              <span>
                Show the photo in the public catalog
                {cat?.is_sensitive && <strong> — ignored: “{cat.name}” is a sensitive category, the photo stays hidden.</strong>}
              </span>
            </label>
          </div>
        </div>
      </fieldset>

      <fieldset>
        <legend>Private verification details (never public)</legend>
        {canSeePrivate || !item ? (
          <div className="form-grid">
            <Field label="Serial number / IMEI / ID no." error={errs.serial_number}>
              <input type="text" value={f.serial_number} onChange={set("serial_number")} maxLength={120} />
            </Field>
            <Field label="Storage location in OSAS" error={errs.storage_location}>
              <input type="text" value={f.storage_location} onChange={set("storage_location")} placeholder="e.g. Cabinet A, shelf 2" />
            </Field>
            <div className="full">
              <Field label="Identifying marks / contents" error={errs.identifying_marks} hint="Scratches, stickers, engravings, wallpaper, what is inside… The claimant must describe these.">
                <textarea value={f.identifying_marks} onChange={set("identifying_marks")} />
              </Field>
            </div>
            <Field label="Surrendered by (name)" error={errs.surrendered_by_name}>
              <input type="text" value={f.surrendered_by_name} onChange={set("surrendered_by_name")} />
            </Field>
            <Field label="Surrendered by (contact)" error={errs.surrendered_by_contact}>
              <input type="text" value={f.surrendered_by_contact} onChange={set("surrendered_by_contact")} />
            </Field>
            <div className="full">
              <Field label="Private notes" error={errs.private_notes}>
                <textarea value={f.private_notes} onChange={set("private_notes")} style={{ minHeight: 64 }} />
              </Field>
            </div>
          </div>
        ) : (
          <p className="muted">Private details are visible to OSAS staff and administrators only.</p>
        )}
      </fieldset>

      <div className="row">
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Saving…" : item ? "Save changes" : "Log item & generate QR label"}
        </button>
      </div>
    </form>
  );
}
