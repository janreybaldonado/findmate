"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, downloadFile, fieldErrors } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { Alert, Badge, Field, PageHead, Spinner } from "@/components/ui";

function Results() {
  const [r, setR] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api("/staff/evaluation/results/").then(setR).catch((e) => setError(e.message));
  }, []);
  if (error) return <Alert>{error}</Alert>;
  if (!r) return <Spinner />;
  const pct = (m) => (m ? ((m - 1) / 4) * 100 : 0);
  return (
    <div className="stack">
      <div className="grid grid-4">
        <div className="card stat"><div className="n">{r.respondents}<span className="muted" style={{ fontSize: "1rem" }}> / {r.target_respondents}</span></div><div className="l">Respondents (target)</div></div>
        <div className={`card stat ${r.meets_target ? "good" : ""}`}><div className="n">{r.overall_mean ?? "—"}</div><div className="l">Overall mean (target ≥ {r.target_mean.toFixed(2)})</div></div>
        <div className="card stat"><div className="n" style={{ fontSize: "1.4rem" }}>{r.overall_interpretation || "—"}</div><div className="l">Interpretation</div></div>
        <div className="card stat"><div className="n" style={{ fontSize: "1.4rem" }}>{r.meets_target ? "Target met" : "Not yet"}</div><div className="l">n = {r.target_respondents} and mean ≥ {r.target_mean.toFixed(2)}</div></div>
      </div>
      <div className="card card-pad">
        <h3>Mean by ISO/IEC 25010 characteristic</h3>
        <div className="bars">
          {r.characteristics.map((c) => (
            <div className="bar-row" key={c.key} style={{ gridTemplateColumns: "190px 1fr 110px" }}>
              <span>{c.name}</span>
              <div className="bar">
                <span className={c.mean !== null && c.mean < r.target_mean ? "amber" : ""} style={{ width: `${pct(c.mean)}%` }} />
                <i className="target" style={{ left: `${pct(r.target_mean)}%` }} />
              </div>
              <span>{c.mean ?? "—"} <span className="muted small">{c.interpretation || ""}</span></span>
            </div>
          ))}
        </div>
        <p className="muted small" style={{ marginBottom: 0, marginTop: 10 }}>Scale 1–5; the dark line marks the {r.target_mean.toFixed(2)} target.</p>
      </div>
      {r.by_respondent_type.length > 0 && (
        <div className="card card-pad">
          <h3>By respondent type</h3>
          <table><tbody>{r.by_respondent_type.map((t) => <tr key={t.type}><td>{t.type}</td><td>n = {t.n}</td><td>{t.mean}</td></tr>)}</tbody></table>
        </div>
      )}
      {r.comments.length > 0 && (
        <div className="card card-pad">
          <h3>Comments</h3>
          <ul>{r.comments.map((c, i) => <li key={i}>{c}</li>)}</ul>
        </div>
      )}
      <div className="row">
        <button className="btn btn-ghost" onClick={() => downloadFile("/staff/evaluation/responses.csv", "findmate_iso25010_responses.csv")}>Download raw responses (CSV)</button>
        <Link href="/evaluation" className="muted small">Open the respondent form</Link>
      </div>
    </div>
  );
}

function TimeStudy() {
  const [d, setD] = useState(null);
  const [f, setF] = useState({ method: "manual", task: "claim", minutes: "", notes: "" });
  const [error, setError] = useState("");
  const load = useCallback(() => api("/staff/timestudy/").then(setD).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);
  async function add(e) {
    e.preventDefault();
    setError("");
    try {
      await api("/staff/timestudy/", { method: "POST", body: f });
      setF({ ...f, minutes: "", notes: "" });
      load();
    } catch (err) {
      setError(Object.values(fieldErrors(err)).join(" ") || err.message);
    }
  }
  if (!d) return <Spinner />;
  return (
    <div className="stack">
      <div className="card card-pad">
        <h3>Manual vs. FindMate processing time</h3>
        <div className="table-wrap" style={{ boxShadow: "none" }}>
          <table>
            <thead><tr><th>Task</th><th>Manual (avg min)</th><th>FindMate (avg min)</th><th>Reduction</th></tr></thead>
            <tbody>
              {d.summary.map((s) => (
                <tr key={s.task}>
                  <td>{s.label}</td>
                  <td>{s.manual_mean ?? "—"} <span className="muted small">n={s.manual_n}</span></td>
                  <td>{s.system_mean ?? "—"} <span className="muted small">n={s.system_n}</span></td>
                  <td>{s.reduction_pct !== null ? <Badge tone={s.reduction_pct >= 0 ? "green" : "red"}>{s.reduction_pct}%</Badge> : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <form className="card card-pad" onSubmit={add}>
        <h3>Record a timed sample</h3>
        <Alert>{error}</Alert>
        <div className="form-grid">
          <Field label="Method"><select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}><option value="manual">Manual (logbook)</option><option value="system">FindMate</option></select></Field>
          <Field label="Task"><select value={f.task} onChange={(e) => setF({ ...f, task: e.target.value })}><option value="inquiry">Item inquiry</option><option value="claim">Claim processing</option><option value="logging">Item logging / intake</option></select></Field>
          <Field label="Minutes taken" required><input type="number" step="0.1" min="0.1" value={f.minutes} onChange={(e) => setF({ ...f, minutes: e.target.value })} required /></Field>
          <Field label="Notes"><input type="text" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        </div>
        <button className="btn btn-primary" style={{ marginTop: 12 }}>Add sample</button>
      </form>
    </div>
  );
}

function PilotLog() {
  const { user } = useAuth();
  const [d, setD] = useState(null);
  const [f, setF] = useState({ kind: "observation", severity: "low", description: "" });
  const [error, setError] = useState("");
  const load = useCallback(() => api("/staff/pilotlog/?page_size=100").then(setD).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);
  async function add(e) {
    e.preventDefault();
    setError("");
    try {
      await api("/staff/pilotlog/", { method: "POST", body: f });
      setF({ ...f, description: "" });
      load();
    } catch (err) {
      setError(err.message);
    }
  }
  if (!d) return <Spinner />;
  return (
    <div className="stack">
      <form className="card card-pad" onSubmit={add}>
        <h3>Pilot-phase feedback log</h3>
        <Alert>{error}</Alert>
        <div className="form-grid">
          <Field label="Type"><select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="observation">Observation</option><option value="error">Error / bug</option><option value="suggestion">Suggestion</option></select></Field>
          <Field label="Severity"><select value={f.severity} onChange={(e) => setF({ ...f, severity: e.target.value })}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></Field>
          <div className="full"><Field label="What happened?" required><textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} required style={{ minHeight: 70 }} /></Field></div>
        </div>
        <button className="btn btn-primary" style={{ marginTop: 12 }} disabled={!f.description.trim()}>Add entry</button>
      </form>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Date</th><th>Type</th><th>Severity</th><th>Description</th><th>By</th><th>Status</th></tr></thead>
          <tbody>
            {d.results.map((e) => (
              <tr key={e.id}>
                <td className="muted small">{fmtDate(e.date)}</td>
                <td>{e.kind_label}</td>
                <td><Badge tone={e.severity === "high" ? "red" : e.severity === "medium" ? "amber" : "gray"}>{e.severity}</Badge></td>
                <td>{e.description}</td>
                <td className="muted small">{e.logged_by_name}</td>
                <td>
                  {user?.can_review ? (
                    <button className="btn btn-ghost btn-sm" onClick={() => api(`/staff/pilotlog/${e.id}/`, { method: "PATCH", body: { status: e.status === "open" ? "resolved" : "open" } }).then(load)}>
                      {e.status === "open" ? "Mark resolved" : "Reopen"}
                    </button>
                  ) : e.status}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function EvaluationAdmin() {
  const { user } = useAuth();
  const [tab, setTab] = useState("results");
  if (user && !user.can_review) return <Alert tone="amber">Evaluation results are available to OSAS staff and administrators.</Alert>;
  return (
    <>
      <PageHead title="Evaluation & pilot" sub="ISO/IEC 25010 software-quality results, processing-time study and pilot feedback log." />
      <div className="tabs">
        {[["results", "ISO 25010 results"], ["time", "Time study"], ["pilot", "Pilot log"]].map(([v, l]) => (
          <button key={v} className={`tab ${tab === v ? "on" : ""}`} onClick={() => setTab(v)}>{l}</button>
        ))}
      </div>
      {tab === "results" && <Results />}
      {tab === "time" && <TimeStudy />}
      {tab === "pilot" && <PilotLog />}
    </>
  );
}
