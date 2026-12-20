import type { Metadata } from "next";
import { StoreRequestForm } from "@/features/store-requests/components/request-form";
import { Card } from "@/components/ui/misc";

export const metadata: Metadata = {
  title: "Open a KRAVEN store",
  description: "Apply to run a KRAVEN retail, wholesale or convenience store.",
};

const STEPS = [
  ["Send your request", "Tell us about your business and where you want to open."],
  ["We review it", "The KRAVEN team checks the details and may call you."],
  ["Get your branch", "If approved, we set up your branch and email you an Owner invitation."],
  ["Start selling", "Accept the invitation, set your password and invite your cashiers and stock team."],
];

export default function OpenAStorePage() {
  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 lg:grid-cols-[1fr_1.4fr]">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-accent-600">Partner with KRAVEN</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-brand-800 sm:text-3xl">Open a KRAVEN store</h1>
        <p className="mt-3 text-sm text-ink-muted">
          Run your shop on KRAVEN: billing counters, stock control and staff access in one place. Send a request and our team will get back to you.
        </p>
        <ol className="mt-6 space-y-4">
          {STEPS.map(([title, body], i) => (
            <li key={title} className="flex gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-700 text-xs font-semibold text-white">{i + 1}</span>
              <div>
                <p className="text-sm font-medium text-ink">{title}</p>
                <p className="text-sm text-ink-muted">{body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <Card>
        <div className="p-4 sm:p-6">
          <StoreRequestForm />
        </div>
      </Card>
    </div>
  );
}
