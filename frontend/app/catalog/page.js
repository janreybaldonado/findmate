"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, qs } from "@/lib/api";
import ItemCard from "@/components/ItemCard";
import { Alert, Empty, Field, Pager, PageHead, Spinner } from "@/components/ui";

const PAGE_SIZE = 12;
const BLANK = { q: "", category: "", date_from: "", date_to: "" };

export default function Catalog() {
  const [cats, setCats] = useState([]);
  const [filters, setFilters] = useState(BLANK);
  const [applied, setApplied] = useState(null);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const seq = useRef(0);

  useEffect(() => {
    api("/categories/", { auth: false }).then(setCats).catch(() => {});
    const p = new URLSearchParams(window.location.search);
    const init = { ...BLANK };
    Object.keys(BLANK).forEach((k) => p.get(k) && (init[k] = p.get(k)));
    setFilters(init);
    setApplied(init);
  }, []);

  const load = useCallback(async () => {
    if (!applied) return;
    const my = ++seq.current;
    setError("");
    try {
      const d = await api(`/catalog/${qs({ ...applied, page, page_size: PAGE_SIZE })}`, { auth: false });
      if (my === seq.current) setData(d);
    } catch (e) {
      if (my === seq.current) {
        setData({ results: [], count: 0 });
        setError(e.message);
      }
    }
  }, [applied, page]);

  useEffect(() => {
    load();
  }, [load]);

  const set = (k) => (e) => setFilters((f) => ({ ...f, [k]: e.target.value }));

  return (
    <>
      <PageHead title="Lost & Found catalog" sub="Items currently held by the Office of Student Affairs and Services. Private details are hidden until you prove ownership." />
      <form
        className="card filters"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setApplied({ ...filters });
        }}
        role="search"
      >
        <Field label="Search">
          <input type="search" value={filters.q} onChange={set("q")} placeholder="Search item details…" />
        </Field>
        <Field label="Category">
          <select value={filters.category} onChange={set("category")}>
            <option value="">All categories</option>
            {cats.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Found from">
          <input type="date" value={filters.date_from} onChange={set("date_from")} />
        </Field>
        <Field label="Found until">
          <input type="date" value={filters.date_to} onChange={set("date_to")} />
        </Field>
        <div className="row">
          <button className="btn btn-primary">Search</button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setFilters(BLANK);
              setApplied(BLANK);
              setPage(1);
            }}
          >
            Reset
          </button>
        </div>
      </form>

      <Alert>{error}</Alert>
      {!data ? (
        <Spinner />
      ) : data.results.length === 0 ? (
        <Empty title="No matching items">
          Try fewer filters. If your item is not listed yet, check again later or visit the OSAS office.
        </Empty>
      ) : (
        <>
          <div className="grid items-grid">
            {data.results.map((it) => (
              <ItemCard key={it.id} item={it} />
            ))}
          </div>
          <Pager page={page} count={data.count} pageSize={PAGE_SIZE} onPage={setPage} />
        </>
      )}
    </>
  );
}
