"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ItemForm from "@/components/ItemForm";
import { PageHead } from "@/components/ui";

export default function NewItem() {
  const router = useRouter();
  return (
    <>
      <p>
        <Link href="/staff/items">← Items</Link>
      </p>
      <PageHead title="Log a found item" sub="Structured intake replaces the paper logbook. A tracking code and printable QR label are generated automatically." />
      <ItemForm item={null} onSaved={(it) => router.push(`/staff/items/${it.id}?created=1`)} />
    </>
  );
}
