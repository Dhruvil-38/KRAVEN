import type { Metadata } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Contact" };

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-semibold tracking-tight text-brand-800">Contact</h1>
      <p className="mt-3 text-sm text-ink-muted">
        Phone numbers and addresses for every open branch are listed on the <Link className="text-brand-700 underline" href="/stores">stores page</Link>.
      </p>
      <div className="mt-6">
        <Alert tone="info" title="Placeholder content">
          Head-office contact details will be added when the owner supplies them (decision D7). No details have been invented.
        </Alert>
      </div>
    </div>
  );
}
