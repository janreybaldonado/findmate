"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Alert, Field, Spinner } from "@/components/ui";

export default function Evaluation() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [inst, setInst] = useState(null);
  const [done, setDone] = useState(false);
  const [rtype, setRtype] = useState("");
  const [answers, setAnswers] = useState({});
  const [comments, setComments] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace("/login?next=/evaluation");
  }, [loading, user, router]);

  useEffect(() => {
    api("/evaluation/instrument/", { auth: false }).then(setInst).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!user) return;
    api("/evaluation/status/").then((s) => setDone(s.submitted)).catch(() => {});
    const map = { student: "student", faculty: "faculty", staff: "osas", security: "security", admin: "it_expert" };
    setRtype(map[user.role] || "");
  }, [user]);

  if (!inst || loading || !user) return error ? <Alert>{error}</Alert> : <Spinner />;

  const codes = inst.characteristics.flatMap((c) => c.items.map((i) => i.code));
  const left = codes.filter((c) => !answers[c]).length;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/evaluation/submit/", { method: "POST", body: { respondent_type: rtype, answers, comments } });
      setDone(true);
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  if (done)
    return (
      <div style={{ maxWidth: 640, margin: "20px auto" }}>
        <Alert tone="green">Thank you! Your evaluation has been recorded. It helps OSAS and the project team improve FindMate.</Alert>
        <Link href="/catalog" className="btn btn-ghost">
          Back to catalog
        </Link>
      </div>
    );

  return (
    <div style={{ maxWidth: 940, margin: "0 auto" }}>
      <h1>System evaluation (ISO/IEC 25010)</h1>
      <p className="muted">
        Please rate FindMate after using it. Rate each statement from <strong>5 – Strongly Agree</strong> to{" "}
        <strong>1 – Strongly Disagree</strong>. Your answers are used for the project&apos;s software-quality evaluation; one response per person.
      </p>
      <Alert>{error}</Alert>
      <form onSubmit={submit}>
        <div className="card card-pad" style={{ marginBottom: 18, maxWidth: 380 }}>
          <Field label="I am answering as" required>
            <select value={rtype} required disabled>
              {inst.respondent_types.filter((t) => t.value === rtype).map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </Field>
        </div>

        {inst.characteristics.map((ch) => (
          <div key={ch.key} className="table-wrap" style={{ marginBottom: 16 }}>
            <table className="likert">
              <thead>
                <tr>
                  <th style={{ width: "52%" }}>{ch.name}</th>
                  {inst.scale.map((s) => (
                    <th key={s.value} title={s.label}>
                      {s.value}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ch.items.map((it) => (
                  <tr key={it.code}>
                    <td>{it.text}</td>
                    {inst.scale.map((s) => (
                      <td key={s.value}>
                        <input
                          type="radio"
                          name={it.code}
                          value={s.value}
                          checked={answers[it.code] === s.value}
                          onChange={() => setAnswers((a) => ({ ...a, [it.code]: s.value }))}
                          aria-label={`${it.text} — ${s.label}`}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

        <Field label="Comments or suggestions (optional)">
          <textarea value={comments} onChange={(e) => setComments(e.target.value)} />
        </Field>
        <div className="row" style={{ marginTop: 16 }}>
          <button className="btn btn-primary" disabled={busy || left > 0 || !rtype}>
            {busy ? "Submitting…" : "Submit evaluation"}
          </button>
          {left > 0 && <span className="muted small">{left} statement(s) left to answer</span>}
        </div>
      </form>
    </div>
  );
}
