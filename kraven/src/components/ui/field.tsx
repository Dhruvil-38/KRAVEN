import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

const control =
  "block w-full rounded-md border border-line-strong bg-surface px-3 text-sm text-ink placeholder:text-ink-faint " +
  "focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100 disabled:bg-canvas aria-[invalid=true]:border-danger-600";

type FieldShellProps = { label: string; name: string; hint?: string; error?: string; required?: boolean; children: ReactNode };

export function FieldShell({ label, name, hint, error, required, children }: FieldShellProps) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={name} className="block text-sm font-medium text-ink">
        {label}
        {required && <span className="ml-0.5 text-danger-600" aria-hidden>*</span>}
      </label>
      {children}
      {error ? (
        <p id={`${name}-error`} className="text-xs text-danger-700">{error}</p>
      ) : hint ? (
        <p id={`${name}-hint`} className="text-xs text-ink-muted">{hint}</p>
      ) : null}
    </div>
  );
}

type Common = { label: string; name: string; hint?: string; error?: string };

export function TextField({ label, name, hint, error, required, className, ...props }: Common & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <FieldShell label={label} name={name} hint={hint} error={error} required={required}>
      <input
        id={name}
        name={name}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${name}-error` : hint ? `${name}-hint` : undefined}
        className={cn(control, "h-10", className)}
        {...props}
      />
    </FieldShell>
  );
}

export function SelectField({
  label, name, hint, error, required, className, children, ...props
}: Common & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <FieldShell label={label} name={name} hint={hint} error={error} required={required}>
      <select
        id={name}
        name={name}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${name}-error` : hint ? `${name}-hint` : undefined}
        className={cn(control, "h-10 pr-8", className)}
        {...props}
      >
        {children}
      </select>
    </FieldShell>
  );
}

export function TextAreaField({ label, name, hint, error, required, className, ...props }: Common & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <FieldShell label={label} name={name} hint={hint} error={error} required={required}>
      <textarea
        id={name}
        name={name}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${name}-error` : hint ? `${name}-hint` : undefined}
        className={cn(control, "min-h-20 py-2", className)}
        {...props}
      />
    </FieldShell>
  );
}

export function CheckboxField({ label, name, hint, ...props }: Omit<Common, "error"> & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="flex items-start gap-2.5">
      <input id={name} name={name} type="checkbox" className="mt-0.5 size-4 rounded border-line-strong accent-brand-700" {...props} />
      <div>
        <label htmlFor={name} className="text-sm font-medium text-ink">{label}</label>
        {hint && <p className="text-xs text-ink-muted">{hint}</p>}
      </div>
    </div>
  );
}
