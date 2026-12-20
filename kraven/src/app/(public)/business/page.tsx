import type { Metadata } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Business accounts" };

export default function BusinessPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-semibold tracking-tight text-brand-800">Business accounts</h1>
      <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-ink-muted">
        <li>GST invoices carrying your business name and GSTIN</li>
        <li>Wholesale pricing by bunch, box or carton</li>
        <li>Credit accounts for approved businesses, with an individual limit and due period</li>
        <li>Delivery for eligible orders</li>
      </ul>
      <div className="mt-6">
        <Alert tone="info" title="Apply in store">
          Online enquiries open in a later release. For now, please ask at any <Link className="underline" href="/stores">KRAVEN store</Link>.
        </Alert>
      </div>
    </div>
  );
}
