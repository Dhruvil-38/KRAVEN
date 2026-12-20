"use client";

import Link from "next/link";
import { useState } from "react";
import type { Handover } from "../actions";
import { Alert, Card } from "@/components/ui/misc";
import { buttonClass } from "@/components/ui/button";

function whatsappNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length === 10 ? `91${digits}` : digits;
}

/** After approving a store request: everything needed to give the applicant access. */
export function HandoverPanel({ h }: { h: Handover }) {
  const [copied, setCopied] = useState(false);
  const isLocal = !!h.link && /\/\/(localhost|127\.0\.0\.1)/.test(h.link);
  const text = h.link
    ? `Hello ${h.applicantName}, your KRAVEN store "${h.branchName}" is approved. Open this link to create your Owner login: ${h.link}\nThe link works once and expires in 72 hours. Use this email: ${h.email}`
    : "";

  return (
    <Card>
      <div className="space-y-4 p-4 sm:p-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-ok-700">Store approved</p>
          <h2 className="mt-1 text-lg font-semibold">{h.branchName} is ready for {h.applicantName}</h2>
        </div>
        <ol className="space-y-1 text-sm">
          <li>✓ Branch created</li>
          <li>{h.activated ? "✓ Branch activated" : "✗ Branch not activated"}</li>
          <li>{h.link ? `✓ Owner invitation created for ${h.email}` : "✗ Owner invitation not created"}</li>
          <li>{h.emailed ? "✓ Invitation emailed" : "• Email not sent: send the link below yourself"}</li>
        </ol>
        {h.problems.map((p) => <Alert key={p}>{p}</Alert>)}

        {h.link && (
          <div className="space-y-2 rounded-md border border-line bg-canvas p-3">
            <p className="text-sm font-medium">Send this link to {h.applicantName}</p>
            <div className="flex gap-2">
              <input readOnly value={h.link} aria-label="Owner invitation link" onFocus={(e) => e.currentTarget.select()}
                className="block w-full min-w-0 rounded border border-line bg-surface px-2 py-1 font-mono text-xs" />
              <button type="button" className={buttonClass("secondary", "sm", "shrink-0")}
                onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true))}>
                {copied ? "Copied" : "Copy message"}
              </button>
            </div>
            <a href={`https://wa.me/${whatsappNumber(h.phone)}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"
              className={buttonClass("primary", "md", "w-full sm:w-auto")}>
              Send on WhatsApp to {h.phone}
            </a>
            <p className="text-xs text-ink-muted">
              They open the link, set a password and land in their Owner dashboard (first time: two-step verification). The link is shown only now; use “New link” on the branch’s Users tab if it is lost.
            </p>
            {isLocal && (
              <Alert tone="warn" title="This link only works on this computer">
                The site is running locally (localhost), so the link will not open on the applicant&apos;s phone. Test it here in a private window. Once KRAVEN is deployed online, links work anywhere.
              </Alert>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-2 border-t border-line pt-4">
          <Link href={`/platform/branches/${h.branchId}?tab=users`} className={buttonClass("secondary")}>Open branch</Link>
          <Link href="/platform/requests" className={buttonClass("ghost")}>Back to store requests</Link>
        </div>
      </div>
    </Card>
  );
}
