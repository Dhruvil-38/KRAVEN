export type NavItem = { href: string; label: string; phase?: number };
export type NavGroup = { title?: string; items: NavItem[] };

/**
 * Navigation is a convenience, never a security control: every route
 * re-checks access on the server. An item with `phase` is not built yet; it
 * renders disabled and labelled, never as a dead link.
 */
export const OWNER_NAV: NavGroup[] = [
  { items: [{ href: "/owner", label: "Overview" }, { href: "/owner/approvals", label: "Approvals", phase: 6 }] },
  {
    title: "Sell",
    items: [
      { href: "/pos", label: "POS & Sales", phase: 5 },
      { href: "/owner/returns", label: "Returns", phase: 7 },
      { href: "/owner/discounts", label: "Discounts", phase: 7 },
      { href: "/owner/business-accounts", label: "Business Accounts", phase: 7 },
      { href: "/owner/credit", label: "Credit", phase: 7 },
      { href: "/owner/delivery", label: "Delivery", phase: 7 },
    ],
  },
  {
    title: "Stock",
    items: [
      { href: "/owner/products", label: "Products", phase: 4 },
      { href: "/owner/inventory", label: "Inventory", phase: 4 },
      { href: "/owner/purchase-orders", label: "Purchase Orders", phase: 6 },
      { href: "/owner/receiving", label: "Goods Receiving", phase: 6 },
      { href: "/owner/suppliers", label: "Suppliers", phase: 4 },
      { href: "/owner/reorder", label: "Reorder", phase: 6 },
      { href: "/owner/transfers", label: "Transfers", phase: 6 },
      { href: "/owner/audits", label: "Audit Approvals", phase: 6 },
    ],
  },
  {
    title: "Money",
    items: [
      { href: "/owner/cash-sessions", label: "Cash Sessions", phase: 8 },
      { href: "/owner/expenses", label: "Expenses", phase: 8 },
      { href: "/owner/staff", label: "Staff & Salaries", phase: 8 },
      { href: "/owner/reports", label: "Reports", phase: 8 },
      { href: "/owner/daily-closing", label: "Daily Closing", phase: 8 },
    ],
  },
  {
    title: "Branch",
    items: [
      { href: "/owner/counters", label: "Counters" },
      { href: "/owner/access", label: "User Access" },
      { href: "/owner/settings", label: "Settings" },
      { href: "/owner/activity", label: "Activity Logs" },
      { href: "/select-branch", label: "Switch branch" },
    ],
  },
];

export const CASHIER_NAV: NavGroup[] = [
  {
    items: [
      { href: "/pos", label: "Overview" },
      { href: "/pos/new", label: "New Bill", phase: 5 },
      { href: "/pos/bills", label: "Recent Bills", phase: 5 },
      { href: "/pos/returns", label: "Returns", phase: 7 },
      { href: "/pos/orders", label: "Business Orders", phase: 7 },
      { href: "/pos/session", label: "Cash Session", phase: 5 },
    ],
  },
];

export const CAPTAIN_NAV: NavGroup[] = [
  {
    items: [
      { href: "/captain", label: "Inventory Overview" },
      { href: "/captain/godown", label: "Godown", phase: 4 },
      { href: "/captain/shelf", label: "Shelf", phase: 4 },
      { href: "/captain/transfers/new", label: "Transfer", phase: 6 },
      { href: "/captain/audits/new", label: "Physical Audit", phase: 6 },
      { href: "/captain/variation", label: "Variation Report", phase: 6 },
      { href: "/captain/transfers", label: "Transfer History", phase: 6 },
      { href: "/captain/audits", label: "Audit History", phase: 6 },
    ],
  },
];

export const PLATFORM_NAV: NavGroup[] = [
  {
    items: [
      { href: "/platform", label: "Overview" },
      { href: "/platform/requests", label: "Store requests" },
      { href: "/platform/branches", label: "Branches" },
      { href: "/platform/branches/new", label: "Register branch" },
      { href: "/platform/activity", label: "Activity" },
      { href: "/platform/reports", label: "Central reports", phase: 8 },
    ],
  },
];
