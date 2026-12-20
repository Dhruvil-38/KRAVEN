# KRAVEN: Phase 2 & 3 report

**Date:** 20 December 2026
**Scope delivered:** Phase 2 (toolchain, scaffold, three-role schema, branch and membership model, platform provisioning, RLS and grants, RLS tests) and Phase 3 (authentication, invitations, bootstrap, secure route handling, branch switcher, protected branch administration).
**Not done:** no Supabase project was created, no migration was run against any Supabase project, nothing was deployed. Those steps are yours (see [02-supabase-setup-guide.md](02-supabase-setup-guide.md)).

## 1. What works now

| Area | Delivered | Where |
|---|---|---|
| Database | 6 migrations: branches, settings, counters, locations, profiles, memberships, platform grants, capabilities, per-user permissions, invitations, counter assignments, append-only activity log | `kraven/supabase/migrations/` |
| Authorization in SQL | `authz.is_member / has_role / can / can_scoped / has_platform_capability (needs aal2) / manages_user` | migration 0003 |
| Branch admin RPCs | `create_branch`, `update_branch`, `set_branch_status`, `update_branch_settings`, `create_invitation`, `revoke_invitation`, `accept_invitation`, `set_membership_status`, `set_member_role`, `grant_permission`, `revoke_permission`, `my_context`, `list_public_stores`, `admin_sign_out_user` (server only) | migrations 0004, 0005 |
| Auth | Sign in, sign out (POST), forgot/reset password, email-link confirmation, TOTP enrolment and verification, invitation acceptance with password creation. No sign-up route. | `src/app/(auth)`, `src/app/auth`, `src/app/mfa`, `src/app/invite` |
| Route security | Proxy refreshes the session and redirects signed-out users. Every page, action and API calls the `authz` guards again. RLS checks a third time. | `src/proxy.ts`, `src/lib/authz/` |
| Platform console | Overview, branch list (search, status filter, pagination), 4-step create wizard, branch detail tabs (overview, users and access, counters and locations, settings, edit details, activity), activate/suspend/archive with confirmation and reason | `src/app/platform/` |
| Owner area | Overview, User Access (invite Cashier/Captain, suspend, restore, revoke, role switch, grant/revoke permissions), Counters, Settings, Activity Logs | `src/app/owner/` |
| Cashier / Captain | Guarded landing pages. Billing and stock are clearly marked as later phases, with no fake controls. | `src/app/pos`, `src/app/captain` |
| Public site | Home, About, Stores (live from active branches), Business accounts, Contact. Placeholder copy is labelled; no facts invented. | `src/app/(public)` |
| Branch switcher | httpOnly cookie, treated as a preference and re-validated against live memberships on every request | `src/app/select-branch`, `src/lib/authz/guards.ts` |

## 2. Commands run and results

| Command | Result |
|---|---|
| `./scripts/db-test-local.sh` (pgTAP, local PostgreSQL 17 + Supabase shim) | **131 / 131 pass** (4 files) |
| `npx vitest run --project unit` | **16 / 16 pass** |
| `KRAVEN_BASE_URL=http://localhost:3000 npx vitest run --project http`, signed-out attack suite | **24 / 24 pass** |
| Role-matrix suite (signed in as each role) | **25 skipped**: needs the dev Supabase project (guide §12) |
| `npx tsc --noEmit`, `npx eslint src tests scripts` | clean |
| `next build` | success; every private route is dynamic (`ƒ`) |
| `./scripts/check-bundle-secrets.sh` | pass: no secret or privileged code in the browser bundle |
| Headless browser at 320 / 390 / 768 / 1280 px on public and auth pages | no horizontal overflow |

### What the database tests prove (sample)
- RLS is enabled on every table. `anon` has no table access. Nobody can DELETE or TRUNCATE. Every `SECURITY DEFINER` function pins its `search_path`.
- A cashier in branch A cannot see branch B by guessing IDs, and cannot insert or update their own membership or a platform grant.
- A branch Owner cannot create branches, invite Owners, reach branch B (they get "not found", which leaks nothing), raise the fiscal year, or grant approval or cost permissions.
- A platform owner **without MFA** sees nothing and cannot create branches.
- Suspending a branch, a membership or a permission cuts access **on the very next query**, even with a still-valid JWT.
- Invitations: single-use, expire after 72 hours, bound to the email address, require a verified email, and a re-invite revokes the old link.
- Forged JWT claims and `user_metadata` roles grant nothing.
- The activity log is append-only, even for the database owner.
- Composite foreign keys stop cross-branch references even via raw SQL.

## 3. Migrations and RLS policies added
1. `0001_foundation`: schemas `authz` and `private`; deny-by-default privileges (including a global revoke of PUBLIC EXECUTE on functions); enums; helper triggers.
2. `0002_branches_identity`: all tables above, plus a seeded catalogue of 32 capabilities and the role baselines.
3. `0003_authz_rls`: authz functions, audit trigger, and SELECT policies on all 14 tables. INSERT/UPDATE policies exist only on `billing_counters` and `locations` (Owner/platform), plus self-update of name and phone on `profiles`. Column-level grants throughout.
4. `0004_branch_admin_rpc`: the RPCs listed above.
5. `0005_admin_session_revocation`: `admin_sign_out_user`, executable only by `service_role`.
6. `0006_profile_email`: a read-only copy of the login email in `profiles`, maintained by a trigger.

## 4. Changes from the plan, and why
- **Cache Components turned off** (Next.js 16 enables it by default). Nearly every page is private, per-user data, and turning caching off removes any chance of serving one user's page to another.
- **Next.js 16 uses `proxy.ts`** (the renamed `middleware.ts`).
- **Local RLS tests use plain PostgreSQL plus a small Supabase shim**, because installing Docker was not permitted on this machine. The shim reproduces Supabase's permissive default grants, so the tests prove that the migrations really revoke them. The same pgTAP files can run with `supabase test db` wherever Docker is available.
- **Owner area requires MFA**, as planned (D-defaults), enforced in the app layer. The database enforces MFA for platform authority. Requiring `aal2` in SQL for Owner approvals will come with the approval RPCs (Phases 6–7).

## 5. Open risks and items to watch
| Risk | Status / mitigation |
|---|---|
| Signed-in route tests have not run against real Supabase Auth | Run guide §12 once the dev project exists. The database-level equivalents already pass. |
| CSP allows `'unsafe-inline'` scripts (Next.js hydration) | Nonce-based CSP planned for Phase 10 |
| Rate limiting relies on Supabase Auth's built-in limits | App-level limits for `/invite/accept` and the future public `/i/[token]` come in Phase 9/10 |
| Generated TypeScript DB types not yet produced | Run `npx supabase gen types typescript --linked > src/lib/database.types.ts` after the first `db push` |
| Email delivery depends on SMTP (D6) | Until then, inviters get a copyable single-use link |
| Not committed to git | The repository is initialised with nothing committed yet. Ask Claude to commit when you are happy. |

## 6. Your next steps
1. Follow [02-supabase-setup-guide.md](02-supabase-setup-guide.md) §1–§11 on a **dev** project.
2. `cd kraven && npm run dev`, sign in, enrol MFA, run the bootstrap SQL, then register a test branch at `/platform/branches/new`, invite an Owner and activate the branch.
3. Optional: guide §12 to run the signed-in security suite.
4. Tell Claude to start **Phase 4** (product master, units, suppliers, batches, inventory ledger).
