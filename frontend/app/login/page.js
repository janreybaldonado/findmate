"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { Alert, Field } from "@/components/ui";

export default function Login() {
  const { login } = useAuth();
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const u = await login(identifier, password);
      const next = new URLSearchParams(window.location.search).get("next");
      router.push(next && next.startsWith("/") ? next : u.is_osas ? "/staff" : "/catalog");
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  return (
    <div style={{ maxWidth: 440, margin: "20px auto" }}>
      <div className="card card-pad">
        <h1>Log in</h1>
        <p className="muted">Students and faculty use the account they registered. OSAS personnel use the account issued by the administrator.</p>
        <Alert>{error}</Alert>
        <form onSubmit={submit} className="stack">
          <Field label="Email or username">
            <input type="text" value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoComplete="username" required autoFocus />
          </Field>
          <Field label="Password">
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
          </Field>
          <button className="btn btn-primary btn-block" disabled={busy}>
            {busy ? "Signing in…" : "Log in"}
          </button>
        </form>
        <p className="muted small" style={{ marginTop: 16 }}>
          No account yet? <Link href="/register">Create one</Link>
        </p>
      </div>
    </div>
  );
}
