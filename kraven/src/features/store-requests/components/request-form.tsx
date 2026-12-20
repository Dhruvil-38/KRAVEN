"use client";

import { useActionState } from "react";
import { submitStoreRequest } from "../actions";
import { BUSINESS_TYPES, BUSINESS_TYPE_LABEL } from "../schemas";
import { INDIAN_STATES } from "@/features/branches/schemas";
import { CheckboxField, SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/misc";

/** Public "open a KRAVEN store" request. Replaced by a confirmation once the server accepts it. */
export function StoreRequestForm() {
  const [state, action] = useActionState(submitStoreRequest, null);
  if (state?.ok) {
    return <Alert tone="ok" title="Request received">{state.message}</Alert>;
  }
  const fe = state && !state.ok ? state.fieldErrors : undefined;
  return (
    <form action={action} className="space-y-4" noValidate={false}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Business / shop name" name="business_name" required minLength={2} maxLength={120} error={fe?.business_name} autoComplete="organization" />
        <SelectField label="Type of business" name="business_type" required defaultValue="" error={fe?.business_type}>
          <option value="" disabled>Choose…</option>
          {BUSINESS_TYPES.map((t) => <option key={t} value={t}>{BUSINESS_TYPE_LABEL[t]}</option>)}
        </SelectField>
        <TextField label="Your name" name="contact_name" required minLength={2} maxLength={120} error={fe?.contact_name} autoComplete="name" />
        <TextField label="Email" name="email" type="email" required maxLength={254} error={fe?.email} autoComplete="email"
          hint="If approved, your Owner invitation is sent here." />
        <TextField label="Mobile number" name="phone" type="tel" required pattern="\+?[0-9]{10,13}" maxLength={14} error={fe?.phone} autoComplete="tel" />
        <TextField label="City" name="city" required minLength={2} maxLength={80} error={fe?.city} autoComplete="address-level2" />
        <SelectField label="State / UT" name="state_code" required defaultValue="" error={fe?.state_code}>
          <option value="" disabled>Choose…</option>
          {INDIAN_STATES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
        </SelectField>
        <TextField label="GSTIN (optional)" name="gstin" maxLength={15} error={fe?.gstin} style={{ textTransform: "uppercase" }}
          hint="Only if your business is GST-registered." />
      </div>
      <TextAreaField label="Tell us about your store (optional)" name="message" rows={4} maxLength={2000} error={fe?.message}
        hint="Location, shop size, what you sell, when you want to start." />
      {/* Honeypot for bots: hidden from people and screen readers. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 overflow-hidden">
        <label>Website<input type="text" name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <CheckboxField label="I agree that KRAVEN may contact me about this request." name="consent" required />
      {fe?.consent && <p className="text-xs text-danger-700">{fe.consent}</p>}
      {state && !state.ok && <Alert>{state.error}</Alert>}
      <SubmitButton pendingLabel="Sending…">Send request</SubmitButton>
    </form>
  );
}
