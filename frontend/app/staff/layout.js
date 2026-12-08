"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Alert, Spinner } from "@/components/ui";

export default function StaffLayout({ children }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const [pending, setPending] = useState(0);

  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=${encodeURIComponent(path)}`);
  }, [loading, user, router, path]);

  useEffect(() => {
    if (user?.is_osas) api("/staff/claims/?status=pending&page_size=1").then((d) => setPending(d.count)).catch(() => {});
  }, [user, path]);

  if (loading || !user) return <Spinner />;
  if (!user.is_osas)
    return <Alert tone="amber">The staff console is for OSAS personnel only. If you should have access, ask the system administrator to change your role.</Alert>;

  const links = [
    ["/staff", "Dashboard", null, true],
    ["/staff/items", "Items", null, true],
    ["/staff/claims", "Claims", pending || null, true],
    ["/staff/scan", "Scan QR / barcode", null, true],
    ["/staff/retention", "Retention & disposal", null, true],
    ["/staff/audit", "Audit trail", null, user.can_review],
    ["/staff/evaluation", "Evaluation & pilot", null, user.can_review],
    ["/staff/users", "Users", null, user.can_manage_users],
  ].filter((l) => l[3]);

  return (
    <div className="staff">
      <nav className="side no-print" aria-label="Staff navigation">
        {links.map(([href, label, count]) => {
          const active = href === "/staff" ? path === "/staff" : path.startsWith(href);
          return (
            <Link key={href} href={href} className={active ? "active" : ""}>
              <span>{label}</span>
              {count ? <span className="count">{count}</span> : null}
            </Link>
          );
        })}
        <p className="muted small" style={{ padding: "10px 12px 0" }}>
          Signed in as <strong>{user.role === "security" ? "Security officer" : user.role === "admin" ? "Administrator" : "OSAS staff"}</strong>
        </p>
      </nav>
      <section style={{ minWidth: 0 }}>{children}</section>
    </div>
  );
}
