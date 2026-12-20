import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

const PILLARS = [
  { title: "Retail", body: "Everyday household needs, sold loose or packed, priced for families." },
  { title: "Wholesale", body: "Bunch, box and carton pricing for shops, offices, caterers and resellers." },
  { title: "Convenience", body: "Quick in-and-out billing across multiple counters." },
];

export default function HomePage() {
  return (
    <>
      <section className="border-b border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-14 md:grid-cols-[1.3fr_1fr] md:py-20">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-accent-600">A DV Finance Initiative</p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-brand-800 sm:text-5xl">
              Retail, wholesale and convenience, under one roof.
            </h1>
            <p className="mt-4 max-w-xl text-base text-ink-muted">
              KRAVEN serves households and businesses with honest prices, reliable stock and fast billing.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/stores" className={buttonClass("primary")}>Find a store</Link>
              <Link href="/open-a-store" className={buttonClass("secondary")}>Open a KRAVEN store</Link>
            </div>
          </div>
          <div className="grid content-center gap-3">
            {PILLARS.map((p) => (
              <div key={p.title} className="rounded-lg border border-line bg-canvas p-4">
                <h2 className="text-sm font-semibold text-brand-700">{p.title}</h2>
                <p className="mt-1 text-sm text-ink-muted">{p.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-4 py-12">
        <h2 className="text-lg font-semibold text-ink">For businesses</h2>
        <p className="mt-2 max-w-2xl text-sm text-ink-muted">
          Approved business customers get GST invoices with their GSTIN, wholesale pricing and, where agreed, a credit account and delivery.
        </p>
      </section>
    </>
  );
}
