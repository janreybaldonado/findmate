import Link from "next/link";
import { fmtDate } from "@/lib/format";
import { ItemStatusBadge } from "./ui";

const TINTS = ["#d9efec", "#fbe9c4", "#e1e7f7", "#f4dfe6", "#e3f0d8", "#ece3f6"];

export function CategoryTile({ name = "?", photo, size = 120 }) {
  if (photo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={photo} alt="" className="tile-img" style={{ height: size }} />;
  }
  const tint = TINTS[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % TINTS.length];
  return (
    <div className="tile" style={{ height: size, background: tint }}>
      <span>{name.trim().charAt(0).toUpperCase()}</span>
    </div>
  );
}

export default function ItemCard({ item }) {
  return (
    <Link href={`/catalog/${item.id}`} className="card item-card">
      <CategoryTile name={item.category.name} photo={item.photo} />
      <div className="item-card-body">
        <div className="item-card-top">
          <span className="chip">{item.category.name}</span>
          <ItemStatusBadge status={item.status} />
        </div>
        <h3>{item.title}</h3>
        <p className="muted small">
          Found on campus · {fmtDate(item.date_found)}
        </p>
        <p className="mono small">{item.tracking_code}</p>
      </div>
    </Link>
  );
}
