import { SelectField, TextField } from "@/components/ui/field";
import { INDIAN_STATES } from "../schemas";

type Profile = {
  name?: string; legal_name?: string | null; address_line1?: string; address_line2?: string | null; city?: string;
  state_code?: string | null; pincode?: string; phone?: string | null; email?: string | null; timezone?: string;
};

export const TIMEZONES = ["Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "Europe/London", "America/New_York", "UTC"];

/** Address, contact and timezone fields, shared by the wizard and the edit form. */
export function BranchProfileFields({ v = {}, fe }: { v?: Profile; fe?: Record<string, string> }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField label="Branch name" name="name" defaultValue={v.name} required minLength={2} maxLength={120} error={fe?.name} />
      <TextField label="Legal name (on invoices)" name="legal_name" defaultValue={v.legal_name ?? ""} maxLength={160} error={fe?.legal_name}
        hint="Registered business name, if different." />
      <div className="sm:col-span-2">
        <TextField label="Address line 1" name="address_line1" defaultValue={v.address_line1} required maxLength={200} error={fe?.address_line1} />
      </div>
      <div className="sm:col-span-2">
        <TextField label="Address line 2" name="address_line2" defaultValue={v.address_line2 ?? ""} maxLength={200} />
      </div>
      <TextField label="City" name="city" defaultValue={v.city} required maxLength={80} error={fe?.city} />
      <SelectField label="State / UT" name="state_code" defaultValue={v.state_code ?? ""} required error={fe?.state_code}>
        <option value="" disabled>Choose…</option>
        {INDIAN_STATES.map(([code, name]) => <option key={code} value={code}>{name} ({code})</option>)}
      </SelectField>
      <TextField label="PIN code" name="pincode" defaultValue={v.pincode} required inputMode="numeric" pattern="[1-9][0-9]{5}" maxLength={6} error={fe?.pincode} />
      <SelectField label="Timezone" name="timezone" defaultValue={v.timezone ?? "Asia/Kolkata"} required
        hint="Used for the business day, daily closing and invoice dates.">
        {TIMEZONES.map((t) => <option key={t} value={t}>{t}</option>)}
      </SelectField>
      <TextField label="Phone" name="phone" type="tel" defaultValue={v.phone ?? ""} pattern="\+?[0-9]{10,13}" maxLength={14} error={fe?.phone} />
      <TextField label="Email" name="email" type="email" defaultValue={v.email ?? ""} maxLength={254} error={fe?.email} />
    </div>
  );
}
