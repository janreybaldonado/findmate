"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { CategoryTile } from "@/components/ItemCard";
import { Alert, ItemStatusBadge, Spinner } from "@/components/ui";

export default function ItemDetail() {
  const { id } = useParams();
  const { user, loading } = useAuth();
  const [item, setItem] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api(`/catalog/${id}/`, { auth: false }).then(setItem).catch((e) => setError(e.status === 404 ? "This item is no longer listed. It may have been returned to its owner." : e.message));
  }, [id]);

  if (error)
    return (
      <>
        <Alert>{error}</Alert>
        <Link href="/catalog" className="btn btn-ghost">
          ← Back to catalog
        </Link>
      </>
    );
  if (!item) return <Spinner />;

  let cta;
  if (!item.claimable) {
    cta = <Alert tone="amber">A claim for this item is already being processed. If that falls through, it will be available again.</Alert>;
  } else if (loading) {
    cta = null;
  } else if (!user) {
    cta = (
      <Link className="btn btn-primary" href={`/login?next=${encodeURIComponent(`/claim/${item.id}`)}`}>
        Log in to claim this item
      </Link>
    );
  } else if (user.is_osas) {
    cta = <p className="muted small">You are signed in as OSAS personnel. Manage this item from the Staff console.</p>;
  } else {
    cta = (
      <Link className="btn btn-primary" href={`/claim/${item.id}`}>
        This is mine — start a claim
      </Link>
    );
  }

  return (
    <>
      <p>
        <Link href="/catalog">← Back to catalog</Link>
      </p>
      <div className="detail">
        <div className="detail-media">
          <CategoryTile name={item.category.name} photo={item.photo} size={260} />
        </div>
        <div className="card card-pad stack">
          <div className="row">
            <span className="chip">{item.category.name}</span>
            <ItemStatusBadge status={item.status} />
            <span className="mono small muted">{item.tracking_code}</span>
          </div>
          <h1 style={{ marginBottom: 0 }}>{item.title}</h1>
          {item.description && <p>{item.description}</p>}
          <dl className="kv">
            <dt>Found at</dt>
            <dd>{item.location_found}</dd>
            <dt>Date found</dt>
            <dd>
              {fmtDate(item.date_found)} ({item.days_in_custody} day{item.days_in_custody === 1 ? "" : "s"} ago)
            </dd>
            {item.color && (
              <>
                <dt>Color</dt>
                <dd>{item.color}</dd>
              </>
            )}
            {item.brand && (
              <>
                <dt>Brand</dt>
                <dd>{item.brand}</dd>
              </>
            )}
            <dt>Held at</dt>
            <dd>Office of Student Affairs and Services (OSAS)</dd>
          </dl>
          <div className="hidden-note">
            <strong>Hidden to protect the owner:</strong>{" "}
            {[item.has_serial_number && "serial number / ID number", item.has_identifying_marks && "unique marks and contents", "personal details"]
              .filter(Boolean)
              .join(", ")}
            . You will be asked to describe them when you claim.
          </div>
          {cta}
        </div>
      </div>
    </>
  );
}
