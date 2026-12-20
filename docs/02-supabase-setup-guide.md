# KRAVEN: Supabase setup guide (owner-operated)

You make every change below yourself in the Supabase Dashboard or your own terminal. Claude has not changed any Supabase setting and cannot see your project.

**Never paste a key, password or token into a chat.** Put them only into `kraven/.env.local` (git-ignored) or your hosting provider's secret settings.

Supabase sometimes renames Dashboard menus. If a path below doesn't match exactly, look for the same setting name nearby.

Do everything first on a **development** project (`kraven-dev`). Repeat it on **production** only when Phase 10 is signed off.

---

## 0. One-time tools on your computer
Already installed on this machine: Node.js 26 (via nvm), git, and PostgreSQL 17 with pgTAP for the local tests.

On a new terminal, run `source ~/.bashrc` (or open a new terminal window) so `node` and `npm` are on your PATH.

---

## 1. Create the development project
| | |
|---|---|
| **Path** | supabase.com → Dashboard → **New project** |
| **Values** | Name `kraven-dev` · Region **South Asia (Mumbai)** · a long random database password, saved in your password manager |
| **Why** | Mumbai is closest to your stores. A separate dev project keeps test data and experiments away from real data. |
| **Verify** | The project dashboard opens and shows "Project is healthy". |
| **Rollback** | Project Settings → General → Delete project (dev only). |

## 2. Copy the keys into `kraven/.env.local`
| | |
|---|---|
| **Path** | Project Settings → **API Keys**; the project URL is under **Connect** or **Data API** |
| **Do** | `cp kraven/.env.example kraven/.env.local`, then fill in `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (starts `sb_publishable_`) and `SUPABASE_SECRET_KEY` (starts `sb_secret_`) |
| **Why** | The publishable key is safe in browsers because RLS protects the data. The secret key bypasses RLS, so it stays on the server only. |
| **Verify** | `git status` does **not** list `.env.local`. |
| **Rollback** | If the secret key ever leaks: API Keys → roll / revoke that secret key, then update `.env.local`. |

## 3. Turn off public sign-up
| | |
|---|---|
| **Path** | Authentication → **Sign In / Providers** (or Settings) → **Allow new users to sign up** |
| **Value** | **Off**. Email provider stays **On**; **Confirm email** stays **On**. |
| **Why** | KRAVEN accounts exist only by invitation. Nobody can register themselves. |
| **Verify** | Phase 3 test: no `/signup` route exists, and the API rejects sign-ups. |
| **Rollback** | Switch it back on. Not recommended. |

## 4. Password policy
| | |
|---|---|
| **Path** | Authentication → **Sign In / Providers** → Email → Password settings |
| **Value** | Minimum length **10**. Requirements: **lowercase, uppercase and digits**. Leaked-password protection **On**, if your plan offers it. |
| **Why** | Matches the app's own checks (`src/lib/auth/password.ts`). |
| **Verify** | Try setting `password123`; it is rejected. |

## 5. URLs and redirects
| | |
|---|---|
| **Path** | Authentication → **URL Configuration** |
| **Values (dev)** | Site URL `http://localhost:3000` · Redirect URLs: `http://localhost:3000/**` |
| **Values (prod, later)** | Site URL `https://<your-domain>` · Redirect URLs: `https://<your-domain>/**` only. No localhost in production. |
| **Why** | Email links may only send people back to your own site. |
| **Verify** | An invitation email link lands on `/invite/accept`. |

## 6. Email templates (required for invitations and password reset)
**Path:** Authentication → **Emails** → **Templates**. In each template, replace the link with:

| Template | Link (`href`) |
|---|---|
| **Invite user** | `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next={{ .RedirectTo }}` |
| **Reset password** | `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password` |
| **Confirm signup** | `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/app` |
| **Change email address** | `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email_change&next=/app` |

**Why:** the app's `/auth/confirm` route verifies the one-time token on the server and only ever redirects within your own site.
**Verify:** send yourself a password reset and confirm it opens `/reset-password`.
**Rollback:** each template has **Reset to default**.

## 7. Custom SMTP (decision D6)
| | |
|---|---|
| **Path** | Authentication → **Emails** → **SMTP Settings** |
| **Value** | The host, port, user and password from your email provider (Resend, Amazon SES, Zoho…). Sender `no-reply@<your-domain>`. |
| **Why** | Supabase's built-in mailer is heavily rate-limited and not meant for production. Until SMTP is set, KRAVEN shows the inviter a copyable invitation link instead. |
| **Verify** | Invite a test address; the email arrives. |

## 8. Two-step verification (MFA)
| | |
|---|---|
| **Path** | Authentication → **Multi-Factor** (or Sign In / Providers → MFA) |
| **Value** | **TOTP (authenticator app): Enabled** for both enroll and verify. |
| **Why** | Platform branch administration and the Owner area require an MFA-verified session (`aal2`). The database itself checks this for platform authority. |
| **Verify** | Visiting `/mfa` shows a QR code. |

## 9. Reduce the API surface
| | |
|---|---|
| **Path** | Project Settings → **Data API** → Exposed schemas; Database → **Extensions** |
| **Value** | Exposed schemas: **`public` only** (remove `graphql_public`). Extension **pg_graphql: disabled**. |
| **Why** | KRAVEN doesn't use GraphQL, and less surface means less risk. The `authz` and `private` schemas are never exposed. |
| **Rollback** | Re-add the schema or re-enable the extension. |

## 10. Apply the database migrations
Run in **your own terminal**, from the `kraven/` folder:
```bash
npx supabase login                               # opens your browser; the token stays on your computer
npx supabase link --project-ref <dev-ref>        # asks for the DB password: type it there, not in chat
npx supabase db push --dry-run                   # lists the 6 migrations it will apply
npx supabase db push                             # applies them
```
**Verify:** Table Editor shows `branches`, `branch_memberships` and the other tables, each with an **RLS enabled** badge. Database → Functions lists `create_branch`, `my_context` and the other RPCs.
**Rollback (dev only):** `npx supabase db reset --linked` wipes the dev database and re-applies the migrations. **Never run this on production.**

## 11. Bootstrap your platform-owner account (one time)
1. Authentication → Users → **Add user → Create new user**: your email, a strong password, **Auto-confirm user** ticked.
2. Run the app (`npm run dev` in `kraven/`), sign in at `http://localhost:3000/login`, then open `/mfa` and scan the QR code with your authenticator app.
3. Supabase Dashboard → **SQL Editor**, run once (put your own email in):
   ```sql
   insert into public.platform_access_grants (user_id, capability, note)
   select id, c::public.platform_capability, 'bootstrap'
   from auth.users, unnest(array['BRANCH_PROVISION','CENTRAL_REPORTS']) as c
   where email = 'YOUR-EMAIL-HERE';
   ```
4. Sign out and back in, complete the MFA code, then open `/platform`.

**Why this is safe:** only someone with database-owner access (you, in the SQL editor) can write that table. The website has no code path that grants platform authority.
**Rollback:** `update public.platform_access_grants set revoked_at = now() where user_id = (select id from auth.users where email = 'YOUR-EMAIL-HERE');`

## 12. Optional: signed-in security tests against the dev project
This creates **synthetic** users (`*@kraven.test`) and two test branches, **in the dev project only**:
```bash
cd kraven
# in .env.test.local (git-ignored): KRAVEN_DEV_PROJECT_REF=<dev-ref>  KRAVEN_TEST_PASSWORD=<12+ chars, Aa1>
npm run seed:dev          # prints KRAVEN_TEST_TOTP_SECRET once: add it to .env.test.local
npm run build && npm start   # in another terminal
KRAVEN_BASE_URL=http://localhost:3000 KRAVEN_E2E_SUPABASE_URL=<url> KRAVEN_E2E_PUBLISHABLE_KEY=<publishable> \
  KRAVEN_TEST_PASSWORD=... KRAVEN_TEST_TOTP_SECRET=... npm run test:http
```
The seed script refuses to run unless `KRAVEN_DEV_PROJECT_REF` matches the URL.

## 13. Backups (before any real data)
On the paid plans, Database → **Backups** shows daily backups; Point-in-Time Recovery is an add-on. A restore rehearsal is planned for Phase 10.
