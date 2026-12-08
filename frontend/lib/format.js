const TZ = "Asia/Manila";

export function fmtDate(value) {
  if (!value) return "—";
  const d = new Date(value.length === 10 ? value + "T00:00:00" : value);
  return d.toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric", timeZone: value.length === 10 ? undefined : TZ });
}

export function fmtDateTime(value) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-PH", {
    year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: TZ,
  });
}

export function hoursLabel(h) {
  if (h === null || h === undefined) return "—";
  if (h < 1) return `${Math.round(h * 60)} min`;
  if (h < 48) return `${h.toFixed(1)} h`;
  return `${(h / 24).toFixed(1)} days`;
}

export function todayISO() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const ITEM_STATUS = {
  stored: { label: "In custody", tone: "green" },
  reserved: { label: "Claim in progress", tone: "amber" },
  released: { label: "Returned", tone: "blue" },
  disposed: { label: "Disposed", tone: "gray" },
};

export const CLAIM_STATUS = {
  pending: { label: "Awaiting verification", tone: "amber" },
  approved: { label: "Verified – ready for pickup", tone: "green" },
  rejected: { label: "Not verified", tone: "red" },
  released: { label: "Item released", tone: "blue" },
  cancelled: { label: "Cancelled", tone: "gray" },
  expired: { label: "Pickup expired", tone: "gray" },
};

export const RETENTION = {
  ok: { label: "Within retention", tone: "green" },
  due_soon: { label: "Due soon", tone: "amber" },
  overdue: { label: "Overdue – for disposal", tone: "red" },
  on_hold: { label: "On hold (claim)", tone: "blue" },
  closed: { label: "Closed", tone: "gray" },
};
