const apiHost = process.env.NEXT_PUBLIC_API_HOST;
const defaultApiUrl = apiHost ? `https://${apiHost}/api` : "http://localhost:8000/api";
export const API_URL = (process.env.NEXT_PUBLIC_API_URL || defaultApiUrl).replace(/\/$/, "");
export const TOKEN_KEY = "findmate_token";

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable */
  }
}

function flatten(data) {
  if (!data) return "";
  if (typeof data === "string") return data;
  if (Array.isArray(data)) return data.map(flatten).join(" ");
  if (data.detail) return flatten(data.detail);
  return Object.entries(data)
    .map(([k, v]) => {
      const msg = flatten(v);
      return k === "non_field_errors" ? msg : `${k.replace(/_/g, " ")}: ${msg}`;
    })
    .join(" • ");
}

export class ApiError extends Error {
  constructor(status, data) {
    super(flatten(data) || `Request failed (${status})`);
    this.status = status;
    this.data = data;
  }
}

/** Field-level errors from a DRF response: { field: "message" } */
export function fieldErrors(err) {
  const out = {};
  const d = err && err.data;
  if (d && typeof d === "object" && !Array.isArray(d)) {
    for (const [k, v] of Object.entries(d)) out[k] = flatten(v);
  }
  return out;
}

export async function api(path, { method = "GET", body, auth = true } = {}) {
  const headers = {};
  const token = auth ? getToken() : null;
  if (token) headers.Authorization = `Token ${token}`;
  let payload;
  if (typeof FormData !== "undefined" && body instanceof FormData) {
    payload = body;
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(API_URL + path, { method, headers, body: payload });
  } catch {
    throw new ApiError(0, { detail: `Cannot reach the FindMate server at ${API_URL}. Is the backend running?` });
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && token) setToken(null); // stale token
    throw new ApiError(res.status, data);
  }
  return data;
}

export function qs(params) {
  const p = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") p.set(k, v);
  });
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** Download an authenticated file (CSV reports) */
export async function downloadFile(path, filename) {
  const token = getToken();
  const res = await fetch(API_URL + path, { headers: token ? { Authorization: `Token ${token}` } : {} });
  if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => null));
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
