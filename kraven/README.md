# KRAVEN app

Next.js 16 (App Router, TypeScript, Tailwind 4) + Supabase (Postgres, Auth, RLS).
Architecture and plan: [../docs/01-architecture-and-plan.md](../docs/01-architecture-and-plan.md) ·
Supabase setup: [../docs/02-supabase-setup-guide.md](../docs/02-supabase-setup-guide.md) ·
Latest phase report: [../docs/03-phase-2-3-report.md](../docs/03-phase-2-3-report.md)

## Commands
| | |
|---|---|
| `npm run dev` | Local dev server (needs `.env.local`, see `.env.example`) |
| `npm run test:db` | Rebuilds a throwaway **local** Postgres DB from the migrations and runs the pgTAP RLS/security tests |
| `npm test` | Unit tests |
| `KRAVEN_BASE_URL=http://localhost:3000 npm run test:http` | HTTP attack tests against a running app |
| `npm run typecheck` · `npm run lint` | Static checks |
| `npm run build && npm run check:bundle` | Production build, then scan the client bundle for secrets |

## Security rules for contributors
- Authorization lives in the database (`authz.*` + RLS) and is repeated in `src/lib/authz/` guards. Hiding UI is never security.
- Every page, Server Action and Route Handler calls a guard; every mutation of money, stock or access goes through an RPC.
- `src/lib/supabase/admin.ts` (secret key) has exactly two allowed uses. Do not add more without review.
- Never prefix a secret with `NEXT_PUBLIC_`. Never commit `.env*` files (only `.env.example`).
