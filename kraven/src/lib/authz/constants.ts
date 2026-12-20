/**
 * The single place role and capability names live in the app. They mirror the
 * database enums and the seeded `permissions` table. The database is the
 * enforcement point; the app uses these names to decide what to render and
 * to refuse early.
 */
export const ROLES = ["OWNER_ADMIN", "CASHIER", "INVENTORY_CAPTAIN"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  OWNER_ADMIN: "Owner / Admin",
  CASHIER: "Cashier",
  INVENTORY_CAPTAIN: "Inventory Captain",
};

/** Each role's landing page after sign-in or a branch switch. */
export const ROLE_HOME: Record<Role, string> = {
  OWNER_ADMIN: "/owner",
  CASHIER: "/pos",
  INVENTORY_CAPTAIN: "/captain",
};

export const PLATFORM_CAPABILITIES = ["BRANCH_PROVISION", "CENTRAL_REPORTS"] as const;
export type PlatformCapability = (typeof PLATFORM_CAPABILITIES)[number];

/** Per-user permissions an Owner may delegate (database: permissions.assignable). */
export const ASSIGNABLE_PERMISSIONS = [
  "RECEIVING_RECORD",
  "DELIVERY_PREPARE",
  "DELIVERY_DISPATCH",
  "DELIVERY_COMPLETE",
  "RETURN_PROCESS",
  "COUNTER_ASSIGNMENT",
] as const;
export type AssignablePermission = (typeof ASSIGNABLE_PERMISSIONS)[number];

export const PERMISSION_LABEL: Record<AssignablePermission, string> = {
  RECEIVING_RECORD: "Record goods receipts",
  DELIVERY_PREPARE: "Prepare deliveries",
  DELIVERY_DISPATCH: "Dispatch deliveries",
  DELIVERY_COMPLETE: "Complete deliveries",
  RETURN_PROCESS: "Process returns (within limits)",
  COUNTER_ASSIGNMENT: "Assign counters",
};

export type Capability =
  | AssignablePermission
  | "BRANCH_MANAGE" | "STAFF_MANAGE" | "PRODUCT_MANAGE" | "PRICE_VIEW" | "COST_VIEW"
  | "POS_SELL" | "INVOICE_VIEW" | "INVOICE_CANCEL" | "DISCOUNT_APPLY" | "CASH_SESSION_OWN"
  | "CASH_REVIEW" | "STOCK_VIEW" | "STOCK_VIEW_SELLABLE" | "STOCK_TRANSFER" | "AUDIT_SUBMIT"
  | "APPROVE_AUDIT" | "APPROVE_RECEIPT" | "APPROVE_RETURN" | "APPROVE_DISCOUNT"
  | "SUPPLIER_MANAGE" | "CREDIT_MANAGE" | "DELIVERY_MANAGE" | "FINANCE_MANAGE"
  | "REPORT_VIEW" | "DAY_CLOSE" | "ACTIVITY_VIEW";

export const ACTIVE_BRANCH_COOKIE = "kv_branch";
