import type { Metadata } from "next";
import { Alert } from "@/components/ui/misc";

export const metadata: Metadata = { title: "About" };

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-semibold tracking-tight text-brand-800">About KRAVEN</h1>
      <p className="mt-3 text-sm text-ink-muted">
        KRAVEN is a hybrid retail, wholesale and convenience business, a DV Finance initiative, serving households and business customers.
      </p>
      <div className="mt-6">
        <Alert tone="info" title="Placeholder content">
          The KRAVEN story, values and photographs will be added here once the owner supplies them (decision D7).
        </Alert>
      </div>
    </div>
  );
}
