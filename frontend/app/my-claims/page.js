"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { Alert, ClaimStatusBadge, Empty, PageHead, Spinner } from "@/components/ui";

export default function MyClaims() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!loading && !user) router.replace("/login?next=/my-claims");
  }, [loading, user, router]);

  useEffect(() => {
    if (user) api("/claims/").then(setData).catch((e) => setError(e.message));
  }, [user]);

  if (loading || !user || (!data && !error)) return <Spinner />;
  return (
    <>
      <PageHead title="My claims" sub="Track your claims from submission to pickup." />
      <Alert>{error}</Alert>
      {data && data.results.length === 0 ? (
        <Empty title="You have not claimed anything yet">
          <Link href="/catalog">Browse the catalog</Link> to look for your lost item.
        </Empty>
      ) : (
        <div className="stack">
          {data?.results.map((c) => (
            <Link key={c.id} href={`/my-claims/${c.id}`} className="card card-pad" style={{ display: "block", color: "inherit" }}>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <div>
                  <h3 style={{ marginBottom: 2 }}>{c.item.title}</h3>
                  <p className="muted small" style={{ margin: 0 }}>
                    <span className="mono">{c.item.tracking_code}</span> · submitted {fmtDate(c.created_at)}
                    {c.pickup_schedule && ` · pickup ${fmtDateTime(c.pickup_schedule)}`}
                  </p>
                </div>
                <ClaimStatusBadge status={c.status} />
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
