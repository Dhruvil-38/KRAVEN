# KRAVEN — Architecture, Security Design & Implementation Plan

**Status:** Proposal for owner approval (Phase 1 deliverable). Nothing has been created in Supabase, no migrations have been run and no code has been deployed.
**Date:** 20 December 2026
**Source brief:** [00-KRAVEN-build-brief.pdf](00-KRAVEN-build-brief.pdf)

---

## 1. Repository audit

| Item | Finding |
|---|---|
| Project folder | `/home/dhruvilbhavsar3292/DV MART`: **empty** before this session. No framework, no source, no dependencies, no `.env`. |
| Version control | Not a git repository. **`git` is not installed.** |
| Runtime | **Node.js / npm are not installed.** |
| Database tooling | Supabase CLI, `psql` and Docker are **not installed**. |
| OS | Debian 13 (trixie), x86_64. |
| Added this session | `docs/00-KRAVEN-build-brief.pdf` (the brief), `assets/brand/kraven-logo.png` (the logo you supplied), this document. |
| Existing work worth keeping | None in the repo. From the logo: navy (≈ `#0F2A5C`) as the primary colour, orange (≈ `#F7821B`) as a sparing accent, and the strapline "A DV Finance Initiative". |

**Risks found**

1. With no git, there is no history or rollback. Install git and initialise a repository before writing any code.
2. With no Node.js, nothing can be built or tested yet. Install Node.js 22 LTS or newer.
3. Running Supabase locally needs Docker. Without it, the RLS tests need a separate *development* Supabase cloud project. Never run tests against production. See decision D1.
4. The folder name contains a space (`DV MART`). Most tools cope, but some shell scripts break. I'll put the application in a `kraven/` subfolder.

---

## 2. Route map

Security rule for every row below: the URL proves nothing. Each page, server action, API route and RPC calls the central `authz` layer again. The database applies RLS again on every query. The proxy/middleware only refreshes the session and redirects signed-out users, which is a convenience.

**Active branch:** an httpOnly cookie `kv_branch` holds the selected branch id. Every request checks it against `branch_memberships` on the server, and RLS checks it again. Changing the cookie or a body field to another branch's UUID returns nothing.

### 2.1 Public (no login)
| Route | Purpose |
|---|---|
| `/` | KRAVEN home: retail, wholesale, convenience, business accounts |
| `/about` | Brand story ("A DV Finance Initiative") |
| `/stores` | Active branches (read from a public view that exposes only name, city, address, hours) |
| `/business` | Business-account enquiry form (rate-limited, writes to `business_enquiries`, no login) |
| `/contact`, `/legal/privacy`, `/legal/terms` | Static |
| `/i/[token]` | Shared invoice view: random 256-bit token, stored hashed, expires, rate-limited (for WhatsApp) |

### 2.2 Auth
`/login`, `/forgot-password`, `/reset-password`, `/auth/confirm` (email OTP/PKCE callback), `/invite/accept`, `/mfa/enroll`, `/mfa/verify`, `/logout` (POST only), `/select-branch`, `/denied`, `/account`.
**No `/signup` route.** Public sign-up is also disabled in Supabase.

### 2.3 Platform branch administration (needs a `platform_access_grants` row **and** an MFA aal2 session)
| Route | Purpose |
|---|---|
| `/platform` | Branch status overview |
| `/platform/branches` | List with search, status filter, pagination |
| `/platform/branches/new` | Create-branch wizard (identity → address/contacts → timezone/tax/invoice → counters/locations → confirm) |
| `/platform/branches/[id]` | Detail tabs: profile, counters, users, settings, activity |
| `/platform/branches/[id]/owners` | Invite or assign the branch Owner/Admin |
| `/platform/reports` | Central cross-branch reports |
| `/platform/activity` | Platform audit log |

`/admin` is a permanent redirect to `/owner`, which is guarded like every other route. Guessing `/admin` gets you nothing.

### 2.4 Owner/Admin (`OWNER_ADMIN` in the active branch)
`/owner` (overview) · `/owner/branches` (branches assigned to me; switch) · `/owner/products` (+`/new`, `/[id]`) · `/owner/inventory` · `/owner/sales` (+`/[id]` invoice) · `/owner/purchase-orders` · `/owner/receiving` (+approval) · `/owner/suppliers` · `/owner/reorder` · `/owner/transfers` · `/owner/audits` (approvals) · `/owner/returns` · `/owner/discounts` · `/owner/business-accounts` · `/owner/credit` · `/owner/delivery` · `/owner/counters` · `/owner/cash-sessions` · `/owner/expenses` · `/owner/staff` (staff & salaries) · `/owner/reports` · `/owner/daily-closing` · `/owner/access` (users, invitations, per-user permissions) · `/owner/settings` · `/owner/activity` · `/owner/approvals` (single queue for everything waiting on the Owner).
Owners can also open `/pos` for any counter in their branch.

### 2.5 Cashier (`CASHIER`, or Owner)
`/pos` (new bill: retail/wholesale toggle, search/barcode, cart, per-line Godown/Shelf, customer mobile, discounts within limits, payment) · `/pos/bills` (recent) · `/pos/bills/[id]` (invoice, print A4/thermal, WhatsApp) · `/pos/returns` · `/pos/orders` (business orders/delivery tasks, only with a DELIVERY_* permission) · `/pos/session` (open/close the counter cash session).

### 2.6 Inventory Captain (`INVENTORY_CAPTAIN`, or Owner)
`/captain` (overview) · `/captain/godown` · `/captain/shelf` · `/captain/transfers/new` · `/captain/transfers` (history) · `/captain/audits/new` (physical count) · `/captain/audits` (history) · `/captain/variation`.

### 2.7 Receiving (any role **with** the `RECEIVING_RECORD` permission)
`/receiving` · `/receiving/new` · `/receiving/[id]`. The person who records a receipt can never approve it.

### 2.8 API (route handlers; most mutations are server actions)
| Route | Auth |
|---|---|
| `/api/invoices/[id]/pdf` | Member of the invoice's branch with OWNER_ADMIN or CASHIER |
| `/api/exports/[report]` | OWNER_ADMIN (platform grant for cross-branch) |
| `/api/uploads/sign` | Issues signed upload URLs after checking bucket, type, size and branch |
| `/api/health` | Public, returns no data |

Every `/api/*` response sets `Cache-Control: private, no-store`. Signed out → `401`. Wrong role, wrong branch or a missing record → the same `404`/`403` body, so responses don't reveal whether a record exists.

---

## 3. Data model

### 3.1 Conventions
- UUID primary keys (`gen_random_uuid()`), plus `created_at`/`updated_at` (trigger) and `created_by` where relevant.
- **Money:** `numeric(14,2)`. **Unit costs:** `numeric(14,4)`. **Quantities:** `numeric(18,3)` in the product's base unit. Floats are never used.
- **Branch strategy:** every operational table has a non-null `branch_id`. Every branch-owned parent table also has `unique (branch_id, id)`, and children reference the parent with **composite foreign keys** `(branch_id, parent_id) → parent(branch_id, id)`. A sale line therefore cannot point at another branch's sale, product or batch, even if someone sends forged IDs.
- Ledgers (`inventory_transactions`, `customer_ledger`, `supplier_ledger`, `financial_transactions`, `activity_logs`) are append-only. App roles have no UPDATE/DELETE grant, and a trigger rejects those statements. Corrections are reversing entries.
- Retryable postings (sale, payment, refund, receipt approval, transfer, credit payment) carry a `client_request_id uuid` with `unique (branch_id, client_request_id)`. A repeated request returns the original result.
- Each status column is a Postgres enum, and state transitions happen only inside RPCs.

### 3.2 Core ERD

```mermaid
erDiagram
  branches ||--|| branch_settings : has
  branches ||--o{ branch_memberships : "staff (role)"
  branches ||--o{ billing_counters : has
  branches ||--o{ locations : "GODOWN/SHELF/QUARANTINE"
  profiles ||--o{ branch_memberships : ""
  profiles ||--o{ user_permission_assignments : ""
  branches ||--o{ products : owns
  products ||--o{ product_units : "conversion to base"
  product_units ||--o{ product_prices : "RETAIL/WHOLESALE, effective-dated"
  products ||--o{ product_batches : ""
  product_batches ||--|| batch_costs : "owner-only"
  product_batches ||--o{ inventory_balances : "per location"
  locations ||--o{ inventory_balances : ""
  product_batches ||--o{ inventory_transactions : "ledger"
  billing_counters ||--o{ cash_sessions : ""
  cash_sessions ||--o{ sales : ""
  sales ||--o{ sale_items : ""
  sale_items ||--o{ sale_item_costs : "batch allocation (owner-only)"
  sales ||--o{ payments : ""
  sales ||--o{ sales_returns : ""
  business_customers ||--o| credit_accounts : ""
  credit_accounts ||--o{ customer_ledger : ""
  suppliers ||--o{ purchase_orders : ""
  purchase_orders ||--o{ goods_receipts : ""
  goods_receipts ||--o{ goods_receipt_items : ""
  goods_receipt_items ||--o| product_batches : creates
  business_customers ||--o{ delivery_orders : ""
  delivery_orders ||--o{ stock_reservations : ""
```

### 3.3 Table-by-table proposal

**Platform & branch**
| Table | Key columns / rules |
|---|---|
| `branches` | `code` unique, name, legal_name, address (line1, line2, city, state, state_code, pincode), phone, email, `timezone` (default `Asia/Kolkata`), `status` DRAFT/ACTIVE/SUSPENDED/ARCHIVED. Never hard-deleted. |
| `branch_settings` | PK `branch_id`. invoice_prefix, fiscal_year_start_month (4), `gst_registered`, gstin (nullable, validated format, never invented), state code, prices_include_tax, rounding rule, default invoice format (A4/THERMAL), return limits (max amount/qty/days), WhatsApp mode. |
| `billing_counters` | branch_id, code (unique per branch), name, status. The brief's `branch_counters` and `billing_counters` are merged into this one table. |
| `branch_memberships` | branch_id, user_id, `role app_role` (exactly 3 values), status ACTIVE/SUSPENDED/REVOKED, invited_by. `unique(branch_id, user_id)` means one role per user per branch. |
| `platform_access_grants` | user_id, capability (`BRANCH_PROVISION`, `CENTRAL_REPORTS`), granted_at, revoked_at, note. **No INSERT/UPDATE grant to any app role.** Only the SQL editor (postgres) can write it. |
| `branch_invitations` | branch_id, email (citext), role, initial permissions, `token_hash`, expires_at (72 h), invited_by, accepted_by/at, revoked_at. |

**Identity & RBAC**
| Table | Key columns / rules |
|---|---|
| `profiles` | PK `user_id` → `auth.users`. full_name, phone, status. **No role or authority fields.** Authority never comes from `user_metadata`. |
| `permissions` | Seeded codes: RECEIVING_RECORD, DELIVERY_PREPARE, DELIVERY_DISPATCH, DELIVERY_COMPLETE, RETURN_PROCESS, COUNTER_ASSIGNMENT. `assignable=true`. No approval or financial-visibility permission exists in this table, so none can be delegated. |
| `role_permissions` | Seeded baseline capabilities per role (read-only reference used by `authz`). |
| `user_permission_assignments` | branch_id, user_id, permission_code, optional scope (counter_id / delivery_order_id), granted_by, granted_at, expires_at, revoked_at/by, reason. Rows are only ever revoked, never deleted. |
| `activity_logs` | Append-only. branch_id (nullable for platform events), actor_id, action, entity, entity_id, before/after jsonb (secrets scrubbed), request id, created_at. |

**Store setup:** `locations` (type GODOWN/SHELF/QUARANTINE/OTHER, `is_sellable`), `counter_assignments` (counter, user, from/to), `system_settings` (platform-level, platform grant only).

**Product master** (products belong to a branch; see decision D3)
| Table | Key columns / rules |
|---|---|
| `units` | Global reference: PCS, G, KG, ML, L, BUNCH, BOX, CARTON…, with dimension COUNT/MASS/VOLUME. |
| `categories` | branch-scoped tree. |
| `products` | sku (unique per branch), name, category, description, image_path, `base_unit`, `allow_fractional`, `track_batches`, `track_expiry`, hsn_code, tax_rate_id, reorder_threshold (base units), status. |
| `product_units` | product, unit, `factor_to_base > 0` (BUNCH = 12 PCS), retail/wholesale default flags. |
| `product_prices` | product_unit, price_list RETAIL/WHOLESALE, price, tax_rate_id, `effective_from/to`. An exclusion constraint prevents overlapping periods. Readable by Owner and Cashier only. |
| `tax_rates` | branch-configured name, rate %, cess %. No legal rate is hard-coded. |
| `barcode_aliases` | barcode → product_unit, unique per branch. |
| `product_suppliers` | supplier link, supplier SKU, last cost (**Owner only**). |

**Supplier:** `suppliers`, `supplier_ledger` (append-only), `supplier_payments`, `purchase_returns` (+items). All Owner only.

**Inventory**
| Table | Key columns / rules |
|---|---|
| `product_batches` | product, batch_no, expiry_date, supplier, source receipt item, status AVAILABLE/QUARANTINED/EXPIRED/DEPLETED. **No cost column.** |
| `batch_costs` | batch_id → unit_cost_base. **Owner only**, so Cashier and Captain never see costs. |
| `inventory_balances` | PK (location_id, batch_id). `qty_base CHECK ≥ 0`, `reserved_base CHECK 0 ≤ reserved ≤ qty`. A projection, maintained only by RPCs. |
| `inventory_transactions` | The authoritative ledger: product, batch, location, signed `qty_base`, type (RECEIPT, SALE, SALE_RETURN, TRANSFER_OUT/IN, ADJUSTMENT, WRITEOFF, QUARANTINE, RESERVE/RELEASE), reference, actor. |
| `stock_transfers` (+items) | from_location → to_location, both in the same branch (composite FK). |
| `stock_adjustments` | Produced only by approved audits or write-offs. |

**Audit & stock control:** `stock_audits` (location, status DRAFT/SUBMITTED/APPROVED/REJECTED, submitted_by, `approved_by` with `CHECK approved_by <> submitted_by`), `stock_audit_items` (system qty snapshot, counted qty, variance), `audit_approvals`, `stock_quarantines`, `stock_writeoffs`, `stock_reservations` (for delivery orders).

**Sales & payments**
| Table | Key columns / rules |
|---|---|
| `invoice_sequences` | (branch_id, fiscal_year) → next_seq. Row-locked inside the sale RPC. |
| `sales` | counter, cash_session, cashier, mode RETAIL/WHOLESALE, `invoice_no` (e.g. `KRV-AHM/26-27/000123`, at most 16 characters to meet the GST invoice-number limit), customer_mobile, business_customer_id, totals (subtotal, discount, taxable, tax, round_off, grand_total), status POSTED/CANCELLED, client_request_id. `unique(branch_id, fiscal_year, invoice_seq)`. A cancelled invoice **keeps its number** with status CANCELLED, so numbers are never reused or deleted. |
| `sale_items` | Snapshots of product name, HSN, unit, factor, unit price, discount, tax rate, taxable value, tax, line total. Also qty_units, qty_base, location_id. |
| `sale_item_costs` | (sale_item, batch, qty_base, unit_cost) at posting time. **Owner only.** |
| `payments` | method CASH/UPI/CARD/BANK_TRANSFER/CREDIT/OTHER, amount, reference, cash_session, received_by, client_request_id. |
| `invoice_messages` | WhatsApp share log: recipient, share token hash, expiry, status PREPARED/OPENED. Never "sent" unless a provider confirms delivery. |

**Returns & discounts:** `sales_returns` (status PENDING_APPROVAL/APPROVED/COMPLETED/REJECTED; references the original sale), `sales_return_items` (sale_item, batch, qty, condition, disposition RESTOCK/QUARANTINE/WRITEOFF), `refunds`, `return_approvals`, `discount_rules` (scope ITEM/BILL, optional mode RETAIL/WHOLESALE, max %, max amount), `price_overrides`, `discount_approvals`.

**Procurement:** `purchase_orders` (+items), `goods_receipts` (recorded_by, `approved_by` with `CHECK approved_by <> recorded_by`, `posted_at`, status), `goods_receipt_items` (ordered, delivered, accepted, rejected/damaged, short, batch_no, expiry, unit_cost, location), `receipt_approvals`. Stock becomes sellable only when the receipt is approved. The approval RPC locks the receipt row and refuses if `posted_at` is already set.

**Business customers & credit:** `business_customers` (name, optional GSTIN, contacts, billing/delivery address, delivery_eligible), `credit_accounts` (status, approved_by), `credit_limits` (versioned: limit, due_days, effective_from, set_by), `customer_ledger` (append-only), `credit_payments`.

**Delivery:** `delivery_orders` (status ORDERED → RESERVED → PREPARING → ASSIGNED → DISPATCHED → DELIVERED / PARTIALLY_DELIVERED / FAILED / CANCELLED; payment_mode PREPAID/COD/CREDIT; delivery_charge), `delivery_items`, `delivery_assignments`, `delivery_events`, `proof_of_delivery` (private Storage path).

**Cash & finance:** `cash_sessions` (counter, opened_by, opening_cash, status OPEN/CLOSED/REVIEWED), `cash_movements` (PAY_IN/PAY_OUT, approved_by), `cash_reconciliations` (per payment method: expected, counted, variance, reviewed_by), `expense_categories`, `expenses`, `staff` (employees; optional link to a login user), `salary_records`, `financial_transactions` (append-only), `accounting_periods` (official costing method FIFO/WAVG, locked), `daily_closings` (branch, business_date in branch timezone, snapshot jsonb, closed_by, **immutable**), `daily_closing_payments`, `closing_adjustments`.

**Reporting:** `report_snapshots`. Members, membership plans, subscriptions and loyalty are **deferred**. I'll leave a clean place for them in the design but won't create the tables in release one, per brief section 13.

---

## 4. Role / permission matrix

Legend: ✅ allowed · ⚠️ within Owner-set limits, otherwise an approval request is created · 🔑 only with the named per-user permission · ❌ blocked by server **and** RLS.

| Capability | OWNER_ADMIN | CASHIER | INVENTORY_CAPTAIN |
|---|---|---|---|
| View branch dashboard / analytics | ✅ | ❌ | ❌ |
| Products: view name/SKU/units | ✅ | ✅ | ✅ |
| Products: view selling prices | ✅ | ✅ | ❌ |
| Products: create / edit / price changes | ✅ | ❌ | ❌ |
| Costs, margins, COGS, profit, stock value | ✅ | ❌ | ❌ |
| POS: create sale, collect payment | ✅ | ✅ (assigned counter) | ❌ |
| Per-line Godown/Shelf selection | ✅ | ✅ | ❌ |
| Invoice view / print / WhatsApp share | ✅ | ✅ (own branch) | ❌ |
| Cancel posted invoice | ✅ (reason required) | ❌ | ❌ |
| Discounts | ✅ | ⚠️ | ❌ |
| Returns / refunds | ✅ | ⚠️ (or 🔑 RETURN_PROCESS for non-cashiers) | ❌ |
| Approve over-limit return/discount | ✅ (not own request) | ❌ | ❌ |
| Open/close own counter cash session | ✅ | ✅ | ❌ |
| Review cash variance | ✅ | ❌ | ❌ |
| Stock view (Godown/Shelf qty, batches, expiry) | ✅ | ✅ sellable qty only | ✅ |
| Godown ↔ Shelf transfer | ✅ | ❌ | ✅ |
| Physical audit: submit | ✅ | ❌ | ✅ |
| Physical audit: approve | ✅ (not own submission) | ❌ | ❌ |
| Record goods receipt | ✅ | 🔑 RECEIVING_RECORD | 🔑 RECEIVING_RECORD |
| Approve goods receipt | ✅ (not own receipt) | ❌ | ❌ |
| Suppliers, POs, supplier payments | ✅ | ❌ | ❌ |
| Business accounts: create / credit limits | ✅ | ❌ (view billing identity only) | ❌ |
| Delivery: prepare / dispatch / complete | ✅ | 🔑 DELIVERY_* | 🔑 DELIVERY_PREPARE |
| Expenses, staff, salaries | ✅ | ❌ | ❌ |
| Reports, daily close | ✅ | ❌ | ❌ |
| Invite staff, grant/revoke permissions | ✅ (own branch, 3 roles only) | ❌ | ❌ |
| Assign counters | ✅ | 🔑 COUNTER_ASSIGNMENT | ❌ |
| Create branch / grant platform authority | ❌ | ❌ | ❌ |

**Platform provisioning model**
- Platform authority is **not a role**. It is a row in `platform_access_grants`, readable only through `authz.has_platform_capability()`. That function also requires the current session to be at MFA level `aal2`.
- No route, RPC or permission can create that row. Only the project owner can, running one SQL statement in the Supabase SQL editor (see §5.7 Bootstrap).
- The platform owner can create branches, edit them, change their status, invite branch Owners and see central reports. To *operate* a branch (sell, approve), they also need a branch membership, which keeps operational actions attributable to a branch role.
- Branch Owners see only branches where they hold an ACTIVE `OWNER_ADMIN` membership. Owning several branches means several memberships. The documented cross-branch scope is exactly that set.

---

## 5. Supabase security design

### 5.1 Clients and keys
- `lib/supabase/browser.ts`: `createBrowserClient(URL, PUBLISHABLE_KEY)`. Used only for auth UI and a few RLS-protected reads.
- `lib/supabase/server.ts`: `createServerClient` from `@supabase/ssr` with cookie storage. It runs **as the signed-in user**, so RLS always applies.
- `lib/supabase/admin.ts`: starts with `import 'server-only'` and uses `SUPABASE_SECRET_KEY`. It has exactly three uses: sending invitations, signing out a suspended user's sessions, and bootstrap checks. Each call verifies the caller through `authz` first and writes to `activity_logs`.
- Identity is verified on the server with `supabase.auth.getClaims()` (JWT signature verified against the project's signing keys), never `getSession()`. I'll confirm the exact API against current Supabase docs at implementation time.
- Env vars: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (safe in the browser), and `SUPABASE_SECRET_KEY` (server only, never `NEXT_PUBLIC_`). `.env.local` is git-ignored, and `.env.example` lists names only. A CI check fails the build if the secret key prefix shows up in `.next/static`.

### 5.2 Authorization layer (one source of truth)
In the database, a private schema `authz` that the Data API does not expose holds these functions:
```sql
authz.uid()                                  -- (select auth.uid())
authz.has_role(branch uuid, roles app_role[]) -- ACTIVE membership in ACTIVE branch
authz.has_perm(branch uuid, perm text)        -- unexpired, unrevoked assignment
authz.has_platform_capability(cap text)       -- grant + aal2
```
They are `SECURITY DEFINER`, `STABLE`, `set search_path = ''`, fully schema-qualified, and `EXECUTE` is granted only to `authenticated`.
In the app, `lib/authz/` mirrors them: `requireUser()`, `requireBranchRole(branchId, roles)`, `requirePermission()`, `requirePlatform()`. Every page, action and route handler starts with one of these, and role strings live in one constants file.

### 5.3 RLS and grants
- **Deny by default:** RLS is enabled on every table. `REVOKE ALL` goes to `anon` and `authenticated`, then explicit grants follow. `anon` gets SELECT on one view only (`public_stores`), plus the rate-limited enquiry RPC.
- **Reads:** a SELECT policy per table, for example
  `using (authz.has_role(branch_id, '{OWNER_ADMIN,CASHIER}'))`.
  The `branch_id` comes from the row, never from the request.
- **Simple master data** (categories, products, suppliers, customers, settings) is written directly. INSERT/UPDATE policies check `OWNER_ADMIN` in `WITH CHECK`, and audit triggers log every change.
- **Stock, money and approvals are RPC-only.** `authenticated` has no INSERT/UPDATE/DELETE on ledgers, balances, sales, payments, receipts, audits, closings and similar tables. Writes go through `SECURITY DEFINER` RPCs such as `post_sale`, `approve_goods_receipt`, `post_transfer`, `submit_audit`, `approve_audit`, `process_return`, `close_cash_session` and `close_day`. Each RPC:
  1. derives the caller from `auth.uid()` and checks role, permission and branch;
  2. loads prices, limits and stock **from the database**, ignoring any price, amount or approval flag the client sends;
  3. locks rows (`SELECT … FOR UPDATE` in a fixed order) and enforces maker-checker;
  4. writes ledger + projection + `activity_logs` in one transaction;
  5. is idempotent on `client_request_id`.
- Policies use `(select auth.uid())` and indexed `branch_id` columns, which keeps them fast.
- `pg_graphql` is disabled unless needed, which removes one exposed surface.

### 5.4 Storage
Private buckets only, each with an allowed-MIME list and a size limit. Object paths start with `{branch_id}/…`, and Storage RLS checks `authz.has_role((storage.foldername(name))[1]::uuid, …)`.
| Bucket | Read | Write | Limits |
|---|---|---|---|
| `product-images` | branch members | Owner | jpeg/png/webp, 2 MB |
| `supplier-docs` | Owner | Owner, RECEIVING_RECORD | pdf/jpeg/png, 10 MB |
| `invoices` | Owner, Cashier | server only | pdf, 2 MB |
| `delivery-pod` | Owner, DELIVERY_COMPLETE | DELIVERY_COMPLETE | jpeg/png/pdf, 5 MB |
Downloads use short-lived signed URLs (60 s).

### 5.5 Auth settings
Email + password for staff. Sign-ups disabled, email confirmation on, custom SMTP, and password minimum 10 characters with leaked-password protection if the plan offers it. Redirect URLs are allow-listed per environment. JWT expiry stays at the 1 h default. TOTP MFA is **required** for platform authority (enforced in SQL via `aal2`) and, by default, for OWNER_ADMIN approval actions.

### 5.6 Invitations
1. An Owner (or the platform owner, for branch Owners) submits email + role. The `create_invitation` RPC validates that the caller can grant that role in that branch. Owners can grant only CASHIER/INVENTORY_CAPTAIN, plus OWNER_ADMIN for co-owners if allowed (D9). The RPC stores the invitation with a hashed token and a 72 h expiry.
2. The admin module then sends a Supabase invite email whose link goes to `/invite/accept?token=…`.
3. The invitee sets a password. `accept_invitation(token)` checks the hash, expiry, non-revocation and that the **email matches the signed-in user**, then creates the membership. The token is single-use.

### 5.7 First platform-owner bootstrap (cannot be claimed by a random signup)
1. You create your own user in **Dashboard → Authentication → Users → Add user** (sign-ups stay disabled).
2. You sign in once and enrol TOTP MFA at `/mfa/enroll`.
3. In **SQL Editor** you run, once:
   ```sql
   insert into public.platform_access_grants (user_id, capability, note)
   select id, c, 'bootstrap' from auth.users, unnest(array['BRANCH_PROVISION','CENTRAL_REPORTS']) c
   where email = 'YOUR-EMAIL-HERE';
   ```
   Only someone with database-owner access can run that. The app has no code path that writes this table.

### 5.8 Revocation
Authorization is read live from `branch_memberships` and `user_permission_assignments` on every request and every RLS check. A suspension or revocation therefore applies to the next request, even while an old JWT is still valid. Suspending a user also signs out all their sessions through the admin module.

### 5.9 Web hardening
Strict CSP, `frame-ancestors 'none'`, HSTS, `X-Content-Type-Options`, `Referrer-Policy: strict-origin-when-cross-origin`. Every authenticated page is dynamic with `no-store`. Server actions rely on Next.js origin checks, and Zod validates every input. Login, invite acceptance, `/i/[token]` and the enquiry form are rate-limited.

---

## 6. Threat model

| # | Threat | Controls | Test that proves it |
|---|---|---|---|
| T1 | Typing `/admin`, `/platform`, `/owner`, `/pos`, `/captain` | Server `require*` in every layout **and** page; RLS returns no rows anyway | Playwright: signed-out → login redirect; cashier → `/denied`; captain on `/pos` → denied; no data in HTML |
| T2 | Calling `/api/*` or server actions directly | Same `authz` call inside each handler or action | HTTP tests with no cookie / wrong-role cookie → 401/403 and an empty body |
| T3 | Calling Supabase REST/RPC directly with the publishable key | Grants revoked, RLS deny-by-default, RPCs re-check | SQL tests as `anon` and each role: SELECT/INSERT/UPDATE/DELETE on every table |
| T4 | IDOR: guessing an invoice, receipt or document id | RLS on the row's own `branch_id`; uniform 404 | Branch-A cashier requests a Branch-B invoice id via page, API, REST and Storage |
| T5 | Branch-ID tampering in URL, cookie or body | Server ignores client branch claims and reads membership; composite FKs | Forge `kv_branch` and body `branch_id` → denied; cross-branch FK insert → constraint error |
| T6 | Role escalation via `user_metadata` or edited JWT | Authority only in DB tables; JWT signature verified; `user_metadata` never read for authz | Set metadata `role=OWNER_ADMIN` and retry owner actions → denied |
| T7 | Impersonation by changing `user_id`/`owner_id`/`approved_by` | Actor columns set inside RPCs from `auth.uid()`; client values ignored | Send forged actor fields → stored actor is the caller |
| T8 | Self-approval (receipt, audit, exception) | DB CHECK `approved_by <> recorded_by` + RPC check | Recorder approves own receipt → error |
| T9 | Price, discount or amount tampering | RPC recomputes from `product_prices` and `discount_rules` | Send `price: 1` → server price used; over-limit discount → approval required |
| T10 | Oversell race between counters | Row locks on balances, `CHECK qty ≥ 0`, single transaction | Two concurrent `post_sale` calls for the last unit → exactly one succeeds |
| T11 | Duplicate posting on retry | `client_request_id` unique; receipt `posted_at` guard | Replay the same request ×3 → one sale, one ledger entry |
| T12 | Old session after suspension | Live membership checks + session sign-out | Suspend user/branch, reuse the old cookie/JWT → denied |
| T13 | Secret leakage in the bundle or logs | `server-only` import, no `NEXT_PUBLIC_` secret, log scrubbing | CI grep of the build output for the secret prefix; log-redaction unit test |
| T14 | Malicious or oversized upload | Bucket MIME/size limits + signed upload after authz + path prefix check | Upload `.html`/oversized/another branch's prefix → rejected |
| T15 | Predictable public invoice URL | 256-bit random token, hashed, expiring, rate-limited, minimal fields | Enumerate tokens → 404; expired → 410 |
| T16 | Platform authority abuse | Grant table writable only by postgres, aal2 required | Branch Owner calls `create_branch` → denied; Owner grants platform → impossible |
| T17 | Edits to the closed financial day / ledger | No UPDATE/DELETE grants + triggers; closing is immutable | Attempt UPDATE on `daily_closings`/ledger → error; correction creates an adjustment |
| T18 | Caching private data across users | `no-store`, dynamic rendering, no shared fetch cache for user data | Header assertions on every protected response |
| T19 | XSS / clickjacking / CSRF | React escaping, CSP, frame-ancestors, server-action origin check | Header tests; injected product name renders inert |
| T20 | `SECURITY DEFINER` misuse | `search_path=''`, schema-qualified, EXECUTE restricted, review checklist | SQL test: anon cannot execute; functions are not callable for other branches |

---

## 7. Phased implementation plan

Each phase ends with: files changed, commands run plus test output, migrations/RLS added, open risks, and your next steps. A feature counts as done only when it is implemented and tested.

| Phase | Scope | Acceptance tests (from brief §10) | Owner-operated Supabase tasks |
|---|---|---|---|
| **1** (this doc) | Audit, route map, ERD, matrix, threat model, plan | Your approval | none |
| **2** | Install toolchain; scaffold Next.js + TS + Tailwind + shadcn/ui in `kraven/`; migrations for branches, identity/RBAC, `authz`, store setup; grants + RLS; pgTAP/SQL RLS test harness | RLS matrix: anon/each role/wrong branch/suspended × every table; platform table unwritable | Create **dev** project (region Mumbai `ap-south-1` recommended); copy URL + publishable key into `.env.local` yourself; run/approve migrations |
| **3** | Auth pages, `getClaims` session, proxy refresh, `require*` guards, MFA, invitations, bootstrap, branch switcher, `/platform` branch admin (wizard, detail, suspend + audit) | T1–T7, T12, T16 route/API/REST tests; signed-out, wrong role, wrong branch, suspended, revoked | Auth settings (sign-up off, confirm email, redirect URLs, SMTP, MFA TOTP); bootstrap SQL |
| **4** | Product master, units/conversions, effective-dated prices, tax rates, barcodes, suppliers, locations, batches, inventory ledger + balances, product images | 144 pcs = 12 bunches; conversion exactness; captain sees no prices/costs | Create Storage buckets + policies (migration; you approve) |
| **5** | Counters, cash session open, POS (retail/wholesale, per-line location, FEFO allocation, barcode), `post_sale`, payments, invoice numbering, A4/thermal print, invoice view, WhatsApp click-to-chat | Sell 4 pcs → 140 = 11 bunches + 8; 2 packs → −24; Godown sale leaves Shelf unchanged; expired/quarantined blocked; concurrent last-unit; insufficient stock message; retry idempotency; server offline → billing fails safely | none |
| **6** | Receiving (record → approve → batches sellable), POs, transfers, physical audit + variance + approval, quarantine/write-off | Receipt posts once; self-approval blocked; transfer keeps branch total; audit stays pending until approved | none |
| **7** | Returns + limits/approvals, discount rules/approvals, business accounts, credit limits + ledger, delivery workflow + reservations + POD | Return/discount within vs over limits; credit over-limit/overdue blocked; prepaid/COD/credit reconciliation | none |
| **8** | Cash close + per-method reconciliation, cash movements, expenses, staff & salaries, FIFO/WAVG costing + periods, daily close snapshots + adjustments, reports (all date presets), CSV export | FIFO & WAVG fixtures; expected cash & variance; closing immutable; corrections traceable | none |
| **9** | Responsive polish (5 breakpoints), motion with reduced-motion, a11y, public website pages, print polish, interaction inventory for every control | No horizontal overflow; keyboard/focus; every control is in the interaction inventory with a test | Provide final website copy/photos (D7) |
| **10** | Full security regression, concurrency, bundle secret scan, backup/restore rehearsal, staging → production, handover docs | Entire suite green against staging | Create **production** project, set hosting env vars, enable backups/PITR as plan allows, run restore drill with me guiding |

For each dashboard task I'll give you the exact menu path, the value, why it matters, how to verify it and how to roll it back. I'll never claim I changed a setting. You make every dashboard change yourself, and you never paste a secret into chat.

**Testing stack:** Vitest (unit/domain: conversions, FEFO, FIFO/WAVG, totals), pgTAP or SQL tests via the Supabase CLI (RLS/grants/RPC), Playwright (routes, roles, responsive widths, print), plus a small HTTP suite for direct API/REST attacks with five seeded synthetic users per test branch (Owner A, Cashier A, Captain A, Cashier B, suspended A).

---

## 8. Genuinely unresolved decisions

Each one has a default I'll use if you don't choose otherwise.

| # | Decision | My default |
|---|---|---|
| **D1** | Where to run database tests: install Docker for a local Supabase stack, or use a separate **dev** Supabase cloud project | A separate `kraven-dev` cloud project (no Docker needed on this machine). Production stays untouched. |
| **D2** | Hosting provider | Vercel (first-class Next.js support, env-var secret store, preview deploys) |
| **D3** | Product catalogue: per-branch (simplest, fully isolated) or one shared catalogue with branch-specific prices/stock | **Per-branch**, with a "copy products from branch" tool for the platform owner |
| **D4** | Over-limit discount/return approval: Owner approves from their own device via a queue, or Owner re-authenticates on the cashier's screen | Remote approval queue (live update to the cashier); on-screen override can come later |
| **D5** | WhatsApp: release-one click-to-chat link (opens WhatsApp with a secure expiring invoice link, labelled "Open in WhatsApp", never "Sent"), or a WhatsApp Business API provider (needs a Meta-approved account and template approval) | Click-to-chat now; provider later |
| **D6** | Email (SMTP) provider for invitations and password resets. Supabase's built-in mailer is rate-limited and not for production | Resend or Amazon SES; you create the account and enter the credentials in the dashboard |
| **D7** | Public website content: copy, store photos, opening hours, contact numbers, domain name | I'll build the pages with clearly marked placeholder copy (no invented facts) until you supply content |
| **D8** | Invoice number format and fiscal year | April–March FY; `{PREFIX}/{YY-YY}/{6-digit seq}`, at most 16 characters, prefix set per branch |
| **D9** | May a branch Owner invite a **co-Owner** for their own branch, or only the platform owner? | Only the platform owner assigns OWNER_ADMIN; branch Owners invite Cashiers and Captains |
| **D10** | Delivery staff: only existing staff users with DELIVERY_* permissions, or also non-login drivers recorded by name | Both: login users with permissions, or a free-text external driver name on the assignment |

---

## 9. What I will do once you approve

1. You install the toolchain (commands are in the chat message).
2. I scaffold the app in `kraven/`, initialise git, and write the Phase 2 migrations and RLS tests as **files only**.
3. I walk you through creating the dev Supabase project, then you run or approve the migrations. Nothing touches a live database without your explicit go-ahead.
