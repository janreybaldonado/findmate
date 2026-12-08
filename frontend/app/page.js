"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import ItemCard from "@/components/ItemCard";
import { Spinner } from "@/components/ui";

export default function Home() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [recent, setRecent] = useState(null);

  useEffect(() => {
    api("/catalog/?page_size=6", { auth: false })
      .then((d) => setRecent(d))
      .catch(() => setRecent({ results: [], count: 0, offline: true }));
  }, []);

  return (
    <>
      <section className="hero">
        <h1>Lost something on campus? Search before you walk to OSAS.</h1>
        <p>
          FindMate is the digital lost-and-found of the Office of Student Affairs and Services. Browse items that were turned in,
          prove ownership online, and pick yours up with a QR claim pass — no more logbooks and long queues.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            router.push(`/catalog${q ? `?q=${encodeURIComponent(q)}` : ""}`);
          }}
          role="search"
        >
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Try: tumbler, earbuds, calculator, wallet…" aria-label="Search lost items" />
          <button className="btn btn-accent">Search catalog</button>
        </form>
      </section>

      <section className="steps">
        <div className="card step">
          <h3>Search the catalog</h3>
          <p className="muted">Filter by category, place found and date. Serial numbers and unique marks are hidden to protect owners.</p>
        </div>
        <div className="card step">
          <h3>Submit proof of ownership</h3>
          <p className="muted">Describe what only the owner would know. OSAS staff verify your answers against their private record.</p>
        </div>
        <div className="card step">
          <h3>Pick up with your claim pass</h3>
          <p className="muted">Schedule a time, show the QR pass and your school ID, and the officer releases the item.</p>
        </div>
      </section>

      <div className="page-head">
        <div>
          <h2>Recently turned in</h2>
          <p className="muted">Newest items held at the Student Affairs Office</p>
        </div>
        <Link href="/catalog" className="btn btn-ghost">
          View all items →
        </Link>
      </div>
      {!recent ? (
        <Spinner />
      ) : recent.offline ? (
        <div className="alert alert-amber">The catalog is not reachable right now. Please try again in a moment.</div>
      ) : recent.results.length === 0 ? (
        <div className="empty">
          <strong>Nothing listed yet</strong>
          <p>Items will appear here as soon as OSAS logs them.</p>
        </div>
      ) : (
        <div className="grid items-grid">
          {recent.results.map((it) => (
            <ItemCard key={it.id} item={it} />
          ))}
        </div>
      )}

      <section className="card card-pad" style={{ marginTop: 34 }}>
        <h3>Found something?</h3>
        <p className="muted" style={{ marginBottom: 0 }}>
          Hand it to the Office of Student Affairs and Services or any campus security post. Staff will log it, tag it with a QR
          label and list it here so the owner can find it.
        </p>
      </section>
    </>
  );
}
