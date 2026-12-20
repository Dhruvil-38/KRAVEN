"use client";

import { useActionState, useRef, useState } from "react";
import { createBranch } from "../actions";
import { HandoverPanel } from "./handover-panel";
import { BranchProfileFields } from "./profile-fields";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert, Card } from "@/components/ui/misc";
import { cn } from "@/lib/cn";

const STEPS = ["Identity & address", "Tax & invoices", "Counters", "Review"] as const;

type Counter = { code: string; name: string };

/**
 * Create-branch wizard. Each step is validated in the browser before moving
 * on; the server validates everything again (Zod), and so does the database
 * (constraints plus the create_branch RPC).
 */
export type BranchPrefill = {
  requestId: string;
  name: string; city: string; state_code: string; phone: string; email: string; gstin: string | null;
};

export function CreateBranchWizard({ prefill }: { prefill?: BranchPrefill } = {}) {
  const [state, action] = useActionState(createBranch, null);
  const [step, setStep] = useState(0);
  const [counters, setCounters] = useState<Counter[]>([{ code: "C1", name: "Counter 1" }]);
  const [summary, setSummary] = useState<Record<string, string>>({});
  const formRef = useRef<HTMLFormElement>(null);
  const stepRefs = useRef<(HTMLFieldSetElement | null)[]>([]);
  const fe = state && !state.ok ? state.fieldErrors : undefined;

  function next() {
    const fs = stepRefs.current[step];
    if (fs) {
      const controls = Array.from(fs.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input, select"));
      for (const c of controls) {
        if (!c.checkValidity()) {
          c.reportValidity();
          return;
        }
      }
    }
    if (step === 2) {
      const codes = counters.map((c) => c.code.trim().toUpperCase());
      if (counters.length === 0) return;
      if (new Set(codes).size !== codes.length) {
        alert("Counter codes must be unique.");
        return;
      }
    }
    if (formRef.current) {
      const fd = new FormData(formRef.current);
      setSummary(Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)])));
    }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }

  if (state?.ok) return <HandoverPanel h={state.data} />;

  return (
    <Card>
      <ol className="flex flex-wrap gap-x-4 gap-y-1 border-b border-line px-4 py-3 text-sm sm:px-5" aria-label="Progress">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === step ? "step" : undefined}
            className={cn("flex items-center gap-1.5", i === step ? "font-medium text-brand-700" : i < step ? "text-ink" : "text-ink-faint")}>
            <span className={cn("flex size-5 items-center justify-center rounded-full border text-[11px]",
              i <= step ? "border-brand-700 bg-brand-700 text-white" : "border-line-strong")}>{i + 1}</span>
            {s}
          </li>
        ))}
      </ol>
      <form ref={formRef} action={action} className="space-y-5 p-4 sm:p-5">
        <fieldset ref={(el) => { stepRefs.current[0] = el; }} hidden={step !== 0} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Branch code" name="code" required pattern="[A-Za-z0-9]{2,10}" maxLength={10} error={fe?.code}
              hint="2–10 letters/digits, e.g. AHM01. Cannot be changed later." style={{ textTransform: "uppercase" }} />
          </div>
          <BranchProfileFields fe={fe} v={prefill ? { name: prefill.name, city: prefill.city, state_code: prefill.state_code, phone: prefill.phone, email: prefill.email } : undefined} />
        </fieldset>

        <fieldset ref={(el) => { stepRefs.current[1] = el; }} hidden={step !== 1} className="grid gap-4 sm:grid-cols-2">
          <TextField label="Invoice prefix" name="invoice_prefix" required pattern="[A-Za-z0-9]{1,6}" maxLength={6} error={fe?.invoice_prefix}
            hint="Short code at the start of every invoice number." style={{ textTransform: "uppercase" }} />
          <SelectField label="Default invoice format" name="invoice_format" defaultValue="A4">
            <option value="A4">A4 (bill book)</option>
            <option value="THERMAL">Thermal receipt</option>
          </SelectField>
          <SelectField label="GST registration" name="gst_registered" defaultValue={prefill?.gstin ? "yes" : "no"} hint="Choose what is actually true for this branch.">
            <option value="no">Not registered</option>
            <option value="yes">Registered</option>
          </SelectField>
          <TextField label="GSTIN" name="gstin" maxLength={15} defaultValue={prefill?.gstin ?? ""} error={fe?.gstin} hint="Required only if registered. KRAVEN never fills this in for you."
            style={{ textTransform: "uppercase" }} />
          <SelectField label="Selling prices are entered" name="prices_include_tax" defaultValue="yes">
            <option value="yes">Including tax</option>
            <option value="no">Excluding tax</option>
          </SelectField>
        </fieldset>

        <fieldset ref={(el) => { stepRefs.current[2] = el; }} hidden={step !== 2} className="space-y-3">
          <legend className="text-sm text-ink-muted">Every branch needs at least one billing counter. Godown, Shelf and Quarantine stock locations are created automatically.</legend>
          {counters.map((c, i) => (
            <div key={i} className="grid items-end gap-3 sm:grid-cols-[8rem_1fr_auto]">
              <TextField label="Code" name={`counter-code-${i}`} value={c.code} required pattern="[A-Za-z0-9-]{1,10}" maxLength={10}
                onChange={(e) => setCounters((cs) => cs.map((x, j) => (j === i ? { ...x, code: e.target.value.toUpperCase() } : x)))} />
              <TextField label="Name" name={`counter-name-${i}`} value={c.name} required maxLength={60}
                onChange={(e) => setCounters((cs) => cs.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
              <Button variant="ghost" disabled={counters.length === 1} onClick={() => setCounters((cs) => cs.filter((_, j) => j !== i))}
                aria-label={`Remove counter ${c.code}`}>Remove</Button>
            </div>
          ))}
          <Button variant="secondary" size="sm" disabled={counters.length >= 50}
            onClick={() => setCounters((cs) => [...cs, { code: `C${cs.length + 1}`, name: `Counter ${cs.length + 1}` }])}>
            Add counter
          </Button>
        </fieldset>
        <input type="hidden" name="counters" value={JSON.stringify(counters)} />
        {prefill && <input type="hidden" name="requestId" value={prefill.requestId} />}

        {step === 3 && (
          <div className="space-y-3 text-sm">
            <p className="text-ink-muted">Check the details. The branch is created as a <strong>Draft</strong>: nobody can use it until you invite its Owner and activate it.</p>
            {prefill && <p className="text-ink-muted">Because this approves a store request, KRAVEN will also <strong>activate</strong> the branch and create the applicant&apos;s <strong>Owner invitation</strong>.</p>}
            <dl className="grid gap-x-6 gap-y-2 rounded-md border border-line bg-canvas p-4 sm:grid-cols-2">
              {[
                ["Code", summary.code?.toUpperCase()], ["Name", summary.name], ["City", summary.city], ["PIN", summary.pincode],
                ["Timezone", summary.timezone], ["Invoice prefix", summary.invoice_prefix?.toUpperCase()],
                ["GST", summary.gst_registered === "yes" ? `Registered: ${summary.gstin?.toUpperCase()}` : "Not registered"],
                ["Counters", counters.map((c) => c.code).join(", ")],
              ].map(([k, v]) => (
                <div key={k}><dt className="text-xs text-ink-muted">{k}</dt><dd className="font-medium">{v || "—"}</dd></div>
              ))}
            </dl>
          </div>
        )}

        {state && !state.ok && <Alert>{state.error}</Alert>}

        <div className="flex justify-between gap-2 border-t border-line pt-4">
          <Button variant="secondary" disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))}>Back</Button>
          {step < STEPS.length - 1 ? (
            <Button onClick={next}>Continue</Button>
          ) : (
            <SubmitButton pendingLabel="Creating branch…">{prefill ? "Approve and create branch" : "Create branch"}</SubmitButton>
          )}
        </div>
      </form>
    </Card>
  );
}
