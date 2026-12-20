/**
 * Turns database errors into safe, actionable messages. Raw database text is
 * never shown, so internals are not leaked; it is logged on the server only.
 */
const MESSAGES: Record<string, string> = {
  forbidden: "You do not have permission to do that.",
  not_found: "That record was not found.",
  not_authenticated: "Please sign in again.",
  invalid_payload: "Some details are missing or invalid.",
  invalid_timezone: "Choose a valid timezone.",
  counters_required: "Add at least one billing counter (up to 50).",
  branch_code_taken: "That branch code is already in use.",
  branch_archived: "An archived branch cannot be changed.",
  invalid_transition: "That status change is not allowed.",
  reason_required: "Please give a reason (at least 3 characters).",
  branch_not_open: "Invitations cannot be sent for a suspended or archived branch.",
  invalid_email: "Enter a valid email address.",
  already_member: "This person is already an active member of the branch.",
  invitation_closed: "This invitation was already used or revoked.",
  invitation_invalid: "This invitation link is invalid, expired or already used.",
  invitation_email_mismatch: "This invitation was sent to a different email address. Sign in with the invited email.",
  email_not_verified: "Verify your email address first.",
  cannot_change_own_membership: "You cannot change your own access.",
  membership_revoked: "This membership was revoked. Send a new invitation instead.",
  owner_role_via_invitation_only: "The Owner role can only be given through a platform invitation.",
  membership_not_active: "That membership is not active.",
  cannot_grant_self: "You cannot grant permissions to yourself.",
  permission_not_assignable: "That permission cannot be delegated.",
  target_not_member: "That person is not an active member of this branch.",
  invalid_expiry: "The expiry must be in the future.",
  rate_limited: "We are receiving a lot of requests right now. Please try again in an hour.",
  invalid_request: "Some details are invalid. Please check the form and try again.",
  request_not_pending: "This request has already been approved or rejected.",
};

const CONSTRAINT_MESSAGES: Record<string, string> = {
  branch_settings_gstin_required: "A GST-registered branch needs a GSTIN.",
  branches_code_check: "Branch code: 2–10 capital letters or digits.",
  branches_pincode_check: "Enter a valid 6-digit PIN code.",
  branches_phone_check: "Enter a valid phone number (10–13 digits).",
  branches_state_code_check: "GST state code must be 2 digits.",
  branch_settings_gstin_check: "Enter a valid 15-character GSTIN.",
  branch_settings_invoice_prefix_check: "Invoice prefix: 1–6 capital letters or digits.",
  billing_counters_code_check: "Counter code: up to 10 capital letters, digits or hyphens.",
  billing_counters_branch_id_code_key: "That counter code already exists in this branch.",
  locations_branch_id_name_key: "A location with that name already exists.",
};

export type DbError = { code?: string; message?: string; details?: string; hint?: string } | null;

export function friendlyDbError(error: DbError, fallback = "Something went wrong. Please try again."): string {
  if (!error) return fallback;
  const msg = error.message ?? "";
  if (MESSAGES[msg]) return MESSAGES[msg];
  for (const [name, text] of Object.entries(CONSTRAINT_MESSAGES)) {
    if (msg.includes(name) || error.details?.includes(name)) return text;
  }
  if (error.code === "42501") return MESSAGES.forbidden;
  // The function is missing: a database migration has not been applied yet.
  if (error.code === "PGRST202") {
    console.error("[db] RPC missing: apply pending migrations");
    return "This feature is not available yet. Please try again later.";
  }
  if (error.code === "23514") return "Some details are invalid. Please check the form.";
  if (error.code === "23505") return "That already exists.";
  console.error("[db] unmapped error", { code: error.code });
  return fallback;
}
