"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { fieldErrors } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Alert, Field } from "@/components/ui";

export default function Register() {
  const { register } = useAuth();
  const router = useRouter();
  const [f, setF] = useState({
    first_name: "", last_name: "", email: "", password: "", role: "student", id_number: "", contact_number: "", department: "",
  });
  const [errs, setErrs] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setErrs({});
    try {
      await register(f);
      const next = new URLSearchParams(window.location.search).get("next");
      router.push(next && next.startsWith("/") ? next : "/catalog");
    } catch (err) {
      setErrs(fieldErrors(err));
      setError(err.status === 400 ? "Please fix the highlighted fields." : err.message);
    }
    setBusy(false);
  }

  return (
    <div style={{ maxWidth: 640, margin: "10px auto" }}>
      <div className="card card-pad">
        <h1>Create your account</h1>
        <p className="muted">For CHMSU students, faculty and employees. You need an account to claim an item.</p>
        <Alert>{error}</Alert>
        <form onSubmit={submit} className="form-grid" noValidate>
          <Field label="First name" required error={errs.first_name}>
            <input type="text" value={f.first_name} onChange={set("first_name")} required />
          </Field>
          <Field label="Last name" required error={errs.last_name}>
            <input type="text" value={f.last_name} onChange={set("last_name")} required />
          </Field>
          <Field label="I am a" required error={errs.role}>
            <select value={f.role} onChange={set("role")}>
              <option value="student">Student</option>
              <option value="faculty">Faculty / employee</option>
            </select>
          </Field>
          <Field label="Student / employee no." required error={errs.id_number}>
            <input type="text" value={f.id_number} onChange={set("id_number")} required />
          </Field>
          <div className="full">
            <Field label="Email" required error={errs.email} hint="Use your school email if you have one. Claim updates are sent here.">
              <input type="email" value={f.email} onChange={set("email")} autoComplete="email" required />
            </Field>
          </div>
          <Field label="Mobile number" error={errs.contact_number}>
            <input type="text" value={f.contact_number} onChange={set("contact_number")} inputMode="tel" />
          </Field>
          <Field label="College / department / program" error={errs.department}>
            <input type="text" value={f.department} onChange={set("department")} />
          </Field>
          <div className="full">
            <Field label="Password" required error={errs.password} hint="At least 8 characters, not too common.">
              <input type="password" value={f.password} onChange={set("password")} autoComplete="new-password" required minLength={8} />
            </Field>
          </div>
          <div className="full">
            <div className="privacy-box">
              We collect your name, ID number and contact details only to verify item claims and contact you about them (Data
              Privacy Act of 2012). They are visible to OSAS personnel and are never shown in the public catalog.
            </div>
          </div>
          <div className="full">
            <button className="btn btn-primary" disabled={busy}>
              {busy ? "Creating…" : "Create account"}
            </button>
            <span className="muted small" style={{ marginLeft: 14 }}>
              Already registered? <Link href="/login">Log in</Link>
            </span>
          </div>
        </form>
      </div>
    </div>
  );
}
