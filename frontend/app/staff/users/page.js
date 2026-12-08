"use client";
import { useCallback, useEffect, useState } from "react";
import { api, fieldErrors } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { Alert, Badge, Field, PageHead, Spinner } from "@/components/ui";

const ROLES = [
  ["staff", "OSAS Staff"],
  ["security", "Campus Security Officer"],
  ["admin", "System Administrator"],
  ["faculty", "Faculty / Employee"],
  ["student", "Student"],
];
const BLANK = { first_name: "", last_name: "", email: "", role: "staff", id_number: "", password: "" };

export default function Users() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [f, setF] = useState(BLANK);
  const [errs, setErrs] = useState({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [q, setQ] = useState("");

  const load = useCallback(() => api(`/staff/users/?page_size=100${q ? `&search=${encodeURIComponent(q)}` : ""}`).then(setData).catch((e) => setError(e.message)), [q]);
  useEffect(() => {
    if (user?.can_manage_users) load();
  }, [load, user]);

  async function create(e) {
    e.preventDefault();
    setErrs({});
    setError("");
    try {
      await api("/staff/users/", { method: "POST", body: f });
      setNotice(`Account created for ${f.email}.`);
      setF(BLANK);
      load();
    } catch (err) {
      setErrs(fieldErrors(err));
      setError(err.status === 400 ? "Please fix the highlighted fields." : err.message);
    }
  }

  async function patch(u, body) {
    try {
      await api(`/staff/users/${u.id}/`, { method: "PATCH", body });
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  if (user && !user.can_manage_users) return <Alert tone="amber">Only system administrators can manage accounts.</Alert>;
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  return (
    <>
      <PageHead title="Users" sub="Create OSAS staff and security accounts, change roles, or disable access." />
      <Alert tone="green" onClose={() => setNotice("")}>{notice}</Alert>
      <Alert onClose={() => setError("")}>{error}</Alert>
      <form className="card card-pad" onSubmit={create} noValidate style={{ marginBottom: 20 }}>
        <h3>Add an account</h3>
        <div className="form-grid">
          <Field label="First name" required error={errs.first_name}><input type="text" value={f.first_name} onChange={set("first_name")} /></Field>
          <Field label="Last name" required error={errs.last_name}><input type="text" value={f.last_name} onChange={set("last_name")} /></Field>
          <Field label="Email" required error={errs.email}><input type="email" value={f.email} onChange={set("email")} /></Field>
          <Field label="Role" error={errs.role}>
            <select value={f.role} onChange={set("role")}>
              {ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
          <Field label="Employee / student no." error={errs.id_number}><input type="text" value={f.id_number} onChange={set("id_number")} /></Field>
          <Field label="Temporary password" required error={errs.password || errs.detail} hint="Min. 8 characters. Ask the user to keep it private."><input type="text" value={f.password} onChange={set("password")} /></Field>
        </div>
        <button className="btn btn-primary" style={{ marginTop: 14 }}>Create account</button>
      </form>

      <form className="row" style={{ marginBottom: 12 }} onSubmit={(e) => { e.preventDefault(); load(); }}>
        <input type="search" placeholder="Search name, email, ID…" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 320 }} />
        <button className="btn btn-ghost">Search</button>
      </form>
      {!data ? (
        <Spinner />
      ) : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Joined</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {data.results.map((u) => (
                <tr key={u.id}>
                  <td>{u.full_name}<div className="muted small">{u.id_number}</div></td>
                  <td>{u.email}</td>
                  <td>
                    <select value={u.role} onChange={(e) => patch(u, { role: e.target.value })} disabled={u.id === user.id} aria-label={`Role for ${u.email}`}>
                      {ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </td>
                  <td className="muted small">{fmtDate(u.date_joined)}</td>
                  <td>{u.is_active ? <Badge tone="green">Active</Badge> : <Badge tone="gray">Disabled</Badge>}</td>
                  <td>
                    {u.id !== user.id && (
                      <button className="btn btn-ghost btn-sm" onClick={() => patch(u, { is_active: !u.is_active })}>
                        {u.is_active ? "Disable" : "Enable"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
