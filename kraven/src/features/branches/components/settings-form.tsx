"use client";

import { ActionForm } from "@/components/ui/action-form";
import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { updateBranchSettings } from "../actions";

type Settings = {
  invoice_prefix: string; gst_registered: boolean; gstin: string | null; prices_include_tax: boolean;
  invoice_format: string; rounding_mode: string; invoice_footer_note: string | null;
  return_max_amount: string | number; return_max_qty: string | number; return_window_days: number;
  whatsapp_mode: string; fiscal_year_start_month: number;
};

export function BranchSettingsForm({ branchId, settings, readOnly }: { branchId: string; settings: Settings; readOnly?: boolean }) {
  return (
    <ActionForm action={updateBranchSettings} className="space-y-6 p-4 sm:p-5">
      {(fe) => (
        <>
          <input type="hidden" name="branchId" value={branchId} />
          <fieldset disabled={readOnly} className="grid gap-4 sm:grid-cols-2">
            <legend className="col-span-full mb-1 text-sm font-semibold text-ink">Invoices & tax</legend>
            <TextField label="Invoice prefix" name="invoice_prefix" defaultValue={settings.invoice_prefix} required maxLength={6}
              hint="Appears in every invoice number. Max 6 letters/digits." error={fe?.invoice_prefix} />
            <SelectField label="Default invoice format" name="invoice_format" defaultValue={settings.invoice_format}>
              <option value="A4">A4 (bill book)</option>
              <option value="THERMAL">Thermal receipt</option>
            </SelectField>
            <SelectField label="GST registration" name="gst_registered" defaultValue={settings.gst_registered ? "yes" : "no"}
              hint="Set this to match the branch's real registration. KRAVEN never assumes it.">
              <option value="no">Not registered</option>
              <option value="yes">Registered</option>
            </SelectField>
            <TextField label="GSTIN" name="gstin" defaultValue={settings.gstin ?? ""} maxLength={15}
              hint="Required when registered. Enter exactly as on the certificate." error={fe?.gstin} />
            <SelectField label="Prices are entered" name="prices_include_tax" defaultValue={settings.prices_include_tax ? "yes" : "no"}>
              <option value="yes">Including tax</option>
              <option value="no">Excluding tax</option>
            </SelectField>
            <SelectField label="Bill rounding" name="rounding_mode" defaultValue={settings.rounding_mode}>
              <option value="NEAREST_RUPEE">Round to nearest rupee</option>
              <option value="NONE">No rounding</option>
            </SelectField>
            <div className="col-span-full">
              <TextAreaField label="Invoice footer note" name="invoice_footer_note" defaultValue={settings.invoice_footer_note ?? ""} maxLength={300} />
            </div>
            <p className="col-span-full text-xs text-ink-muted">
              Financial year starts in month {settings.fiscal_year_start_month} (April = 4). Only the platform owner can change this.
            </p>
          </fieldset>
          <fieldset disabled={readOnly} className="grid gap-4 sm:grid-cols-3">
            <legend className="col-span-full mb-1 text-sm font-semibold text-ink">Cashier return limits</legend>
            <TextField label="Max refund amount (₹)" name="return_max_amount" type="number" min={0} step="0.01" defaultValue={String(settings.return_max_amount)} />
            <TextField label="Max quantity per return" name="return_max_qty" type="number" min={0} step="0.001" defaultValue={String(settings.return_max_qty)} />
            <TextField label="Return window (days)" name="return_window_days" type="number" min={0} max={365} defaultValue={String(settings.return_window_days)} />
            <p className="col-span-full text-xs text-ink-muted">Any return beyond these limits will need Owner approval (approval flow arrives in Phase 7).</p>
          </fieldset>
          <fieldset disabled={readOnly} className="grid gap-4 sm:grid-cols-2">
            <legend className="col-span-full mb-1 text-sm font-semibold text-ink">WhatsApp invoices</legend>
            <SelectField label="Mode" name="whatsapp_mode" defaultValue={settings.whatsapp_mode}
              hint="Click-to-chat opens WhatsApp with a secure, expiring invoice link. It never claims the message was sent.">
              <option value="CLICK_TO_CHAT">Click-to-chat link</option>
              <option value="DISABLED">Disabled</option>
            </SelectField>
          </fieldset>
          {!readOnly && <SubmitButton pendingLabel="Saving…">Save settings</SubmitButton>}
        </>
      )}
    </ActionForm>
  );
}

