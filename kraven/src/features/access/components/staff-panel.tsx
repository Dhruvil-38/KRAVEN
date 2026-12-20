"use client";

import { ActionForm } from "@/components/ui/action-form";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { SelectField, TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Card, CardHeader, Chip, EmptyState, StatusChip, TableWrap, td, th } from "@/components/ui/misc";
import { ASSIGNABLE_PERMISSIONS, PERMISSION_LABEL, ROLE_LABEL, type AssignablePermission, type Role } from "@/lib/authz/constants";
import { formatDate, formatDateTime } from "@/lib/format";
import {
  grantPermission, inviteStaff, reissueInvitation, revokeInvitation, revokePermission, setMemberRole, setMembershipStatus,
  type InviteResult,
} from "../actions";

type Member = { id: string; user_id: string; role: Role; status: string; status_reason: string | null; full_name: string; email: string | null; created_at: string };
type Invitation = { id: string; email: string; role: Role; expires_at: string; created_at: string; accepted_at: string | null; revoked_at: string | null };
type Assignment = { id: string; user_id: string; permission_code: string; expires_at: string | null; granted_at: string; reason: string | null };

type Props = {
  branchId: string;
  viewerUserId: string;
  members: Member[];
  invitations: Invitation[];
  assignments: Assignment[];
  /** Roles this viewer may invite: the platform may invite Owners; branch Owners may not (D9). */
  invitableRoles: Role[];
  /** Platform viewers may also manage OWNER_ADMIN memberships. */
  canManageOwners: boolean;
  /** Pre-fill for the invite form, e.g. the applicant of an approved store request. */
  inviteDefaults?: { email: string; fullName: string; role: Role };
};

function invitationState(i: Invitation) {
  if (i.accepted_at) return "ACCEPTED";
  if (i.revoked_at) return "REVOKED";
  if (new Date(i.expires_at) <= new Date()) return "EXPIRED";
  return "PENDING";
}

export function StaffPanel({ branchId, viewerUserId, members, invitations, assignments, invitableRoles, canManageOwners, inviteDefaults }: Props) {
  const nameOf = (uid: string) => {
    const m = members.find((x) => x.user_id === uid);
    return m ? m.full_name || m.email || "Member" : "Member";
  };
  const activeNonOwners = members.filter((m) => m.status === "ACTIVE" && m.role !== "OWNER_ADMIN" && m.user_id !== viewerUserId);
  const pending = invitations.filter((i) => ["PENDING", "EXPIRED"].includes(invitationState(i)));

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader title="Members" description="Exactly three roles exist: Owner/Admin, Cashier and Inventory Captain." />
        {members.length === 0 ? (
          <EmptyState title="No members yet">Invite the branch Owner first. Nobody can use the branch until an invitation is accepted and the branch is active.</EmptyState>
        ) : (
          <TableWrap label="Branch members">
            <thead>
              <tr><th className={th}>Name</th><th className={th}>Role</th><th className={th}>Status</th><th className={th}>Since</th><th className={th}><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody>
              {members.map((m) => {
                const manageable = m.user_id !== viewerUserId && (m.role !== "OWNER_ADMIN" || canManageOwners) && m.status !== "REVOKED";
                return (
                  <tr key={m.id}>
                    <td className={td}>
                      <div className="font-medium">{m.full_name || "—"}</div>
                      <div className="text-xs text-ink-muted">{m.email}</div>
                    </td>
                    <td className={td}>
                      {manageable && m.role !== "OWNER_ADMIN" && m.status === "ACTIVE" ? (
                        <ActionForm action={setMemberRole} className="flex items-center gap-2">
                          <input type="hidden" name="membershipId" value={m.id} />
                          <input type="hidden" name="branchId" value={branchId} />
                          <label className="sr-only" htmlFor={`role-${m.id}`}>Role</label>
                          <select id={`role-${m.id}`} name="role" defaultValue={m.role} className="h-8 rounded-md border border-line-strong bg-surface px-2 text-sm">
                            <option value="CASHIER">{ROLE_LABEL.CASHIER}</option>
                            <option value="INVENTORY_CAPTAIN">{ROLE_LABEL.INVENTORY_CAPTAIN}</option>
                          </select>
                          <SubmitButton size="sm" variant="secondary" pendingLabel="…">Change</SubmitButton>
                        </ActionForm>
                      ) : (
                        <Chip tone={m.role === "OWNER_ADMIN" ? "brand" : "neutral"}>{ROLE_LABEL[m.role]}</Chip>
                      )}
                    </td>
                    <td className={td}>
                      <StatusChip status={m.status} />
                      {m.status_reason && <div className="mt-0.5 text-xs text-ink-muted">{m.status_reason}</div>}
                    </td>
                    <td className={`${td} whitespace-nowrap text-xs text-ink-muted`}>{formatDate(m.created_at)}</td>
                    <td className={`${td} text-right`}>
                      {manageable ? (
                        <div className="flex justify-end gap-2">
                          {m.status === "ACTIVE" ? (
                            <ConfirmDialog
                              triggerLabel="Suspend"
                              title={`Suspend ${m.full_name || m.email}?`}
                              description="They lose access to this branch immediately and are signed out on every device. Their history is kept, and you can restore access later."
                              confirmLabel="Suspend access"
                              confirmVariant="danger"
                              reason="required"
                              action={setMembershipStatus}
                              hidden={{ membershipId: m.id, branchId, status: "SUSPENDED" }}
                            />
                          ) : (
                            <ConfirmDialog
                              triggerLabel="Restore"
                              title={`Restore access for ${m.full_name || m.email}?`}
                              description="They will regain their previous role in this branch."
                              confirmLabel="Restore access"
                              action={setMembershipStatus}
                              hidden={{ membershipId: m.id, branchId, status: "ACTIVE" }}
                            />
                          )}
                          <ConfirmDialog
                            triggerLabel="Revoke"
                            triggerVariant="ghost"
                            title={`Permanently revoke ${m.full_name || m.email}?`}
                            description="This ends their membership and removes their extra permissions. Their history is kept. To bring them back later, send a new invitation."
                            confirmLabel="Revoke membership"
                            confirmVariant="danger"
                            reason="required"
                            action={setMembershipStatus}
                            hidden={{ membershipId: m.id, branchId, status: "REVOKED" }}
                          />
                        </div>
                      ) : (
                        <span className="text-xs text-ink-faint">{m.user_id === viewerUserId ? "You" : ""}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </TableWrap>
        )}
      </Card>

      <Card>
        <CardHeader title="Invite someone" description="Invitations are single-use, expire after 72 hours and only work for the invited email address." />
        <ActionForm<InviteResult>
          action={inviteStaff}
          resetOnSuccess
          className="p-4 sm:p-5"
          successExtra={(s) =>
            s.ok && s.data.link ? <LinkBox link={s.data.link} /> : null
          }
        >
          <input type="hidden" name="branchId" value={branchId} />
          <div className="grid items-end gap-3 md:grid-cols-[1fr_1fr_12rem_auto]">
            <TextField label="Email" name="email" type="email" required autoComplete="off" defaultValue={inviteDefaults?.email} />
            <TextField label="Full name" name="fullName" maxLength={120} autoComplete="off" defaultValue={inviteDefaults?.fullName} />
            <SelectField label="Role" name="role" defaultValue={inviteDefaults?.role ?? invitableRoles[invitableRoles.length - 1]}>
              {invitableRoles.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
            </SelectField>
            <SubmitButton pendingLabel="Inviting…">Send invitation</SubmitButton>
          </div>
        </ActionForm>
        {pending.length > 0 && (
          <TableWrap label="Pending invitations">
            <thead><tr><th className={th}>Email</th><th className={th}>Role</th><th className={th}>Expires</th><th className={th}><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {pending.map((i) => (
                <tr key={i.id}>
                  <td className={td}>{i.email}</td>
                  <td className={td}>{ROLE_LABEL[i.role]}</td>
                  <td className={`${td} text-xs text-ink-muted`}>
                    {invitationState(i) === "EXPIRED" ? <StatusChip status="EXPIRED" /> : formatDateTime(i.expires_at)}
                  </td>
                  <td className={`${td} text-right`}>
                    {(i.role !== "OWNER_ADMIN" || canManageOwners) && (
                      <div className="flex flex-col items-end gap-2">
                      <ActionForm<InviteResult>
                        action={reissueInvitation}
                        className="w-full max-w-md text-left"
                        successExtra={(st) => (st.ok && st.data.link ? <LinkBox link={st.data.link} /> : null)}
                      >
                        <input type="hidden" name="invitationId" value={i.id} />
                        <input type="hidden" name="branchId" value={branchId} />
                        <div className="text-right"><SubmitButton variant="secondary" size="sm" pendingLabel="Creating…">New link</SubmitButton></div>
                      </ActionForm>
                      {invitationState(i) === "PENDING" && (
                      <ConfirmDialog
                        triggerLabel="Revoke"
                        title={`Revoke the invitation for ${i.email}?`}
                        description="The link stops working immediately."
                        confirmLabel="Revoke invitation"
                        confirmVariant="danger"
                        action={revokeInvitation}
                        hidden={{ invitationId: i.id, branchId }}
                      />
                      )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>

      <Card>
        <CardHeader
          title="Extra permissions"
          description="Narrow, per-person duties. None of them gives access to costs, profit, approvals or a higher role."
        />
        {assignments.length === 0 ? (
          <EmptyState title="No extra permissions granted" />
        ) : (
          <TableWrap label="Granted permissions">
            <thead><tr><th className={th}>Person</th><th className={th}>Permission</th><th className={th}>Expires</th><th className={th}>Reason</th><th className={th}><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {assignments.map((a) => (
                <tr key={a.id}>
                  <td className={td}>{nameOf(a.user_id)}</td>
                  <td className={td}>{PERMISSION_LABEL[a.permission_code as AssignablePermission] ?? a.permission_code}</td>
                  <td className={`${td} text-xs text-ink-muted`}>{a.expires_at ? formatDateTime(a.expires_at) : "No expiry"}</td>
                  <td className={`${td} text-xs text-ink-muted`}>{a.reason ?? "—"}</td>
                  <td className={`${td} text-right`}>
                    <ConfirmDialog
                      triggerLabel="Revoke"
                      title="Revoke this permission?"
                      description={`${nameOf(a.user_id)} loses "${PERMISSION_LABEL[a.permission_code as AssignablePermission] ?? a.permission_code}" on their next action.`}
                      confirmLabel="Revoke"
                      confirmVariant="danger"
                      reason="optional"
                      action={revokePermission}
                      hidden={{ assignmentId: a.id, branchId }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
        {activeNonOwners.length > 0 ? (
          <ActionForm action={grantPermission} resetOnSuccess className="border-t border-line p-4 sm:p-5">
            <input type="hidden" name="branchId" value={branchId} />
            <div className="grid items-end gap-3 md:grid-cols-[1fr_1fr_10rem_1fr_auto]">
              <SelectField label="Person" name="userId" required defaultValue="">
                <option value="" disabled>Choose…</option>
                {activeNonOwners.map((m) => <option key={m.user_id} value={m.user_id}>{m.full_name || m.email} ({ROLE_LABEL[m.role]})</option>)}
              </SelectField>
              <SelectField label="Permission" name="permission" required defaultValue="">
                <option value="" disabled>Choose…</option>
                {ASSIGNABLE_PERMISSIONS.map((p) => <option key={p} value={p}>{PERMISSION_LABEL[p]}</option>)}
              </SelectField>
              <TextField label="Expires (optional)" name="expiresAt" type="date" />
              <TextField label="Reason" name="reason" maxLength={300} />
              <SubmitButton pendingLabel="Granting…">Grant</SubmitButton>
            </div>
          </ActionForm>
        ) : (
          <p className="border-t border-line px-4 py-3 text-xs text-ink-muted sm:px-5">Permissions can be granted once Cashiers or Captains have joined.</p>
        )}
      </Card>
    </div>
  );
}

/** Shows a one-time invitation link with a working Copy button. */
function LinkBox({ link }: { link: string }) {
  return (
    <div className="mt-2">
      <span className="text-xs font-medium">Invitation link (shown only now)</span>
      <div className="mt-1 flex gap-2">
        <input readOnly value={link} aria-label="Invitation link" onFocus={(e) => e.currentTarget.select()}
          className="block w-full min-w-0 rounded border border-line bg-surface px-2 py-1 font-mono text-xs text-ink" />
        <button type="button" className="shrink-0 rounded border border-line bg-surface px-2 text-xs font-medium hover:bg-canvas"
          onClick={(e) => { const b = e.currentTarget; void navigator.clipboard.writeText(link).then(() => { b.textContent = "Copied"; }); }}>
          Copy
        </button>
      </div>
    </div>
  );
}
