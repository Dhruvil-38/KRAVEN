#!/usr/bin/env bash
# Checks the Supabase setup from docs/02-supabase-setup-guide.md. Never prints key values.
set -uo pipefail
cd "$(dirname "$0")/.."
[ -f .env.local ] || { echo "FAIL  .env.local missing"; exit 1; }
set -a; . ./.env.local; set +a
U="${NEXT_PUBLIC_SUPABASE_URL:-}"; K="${NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:-}"; S="${SUPABASE_SECRET_KEY:-}"
fails=0
ok(){ echo "OK    $1"; }; bad(){ echo "FAIL  $1"; fails=$((fails+1)); }
[[ "$U" =~ ^https://[a-z0-9]+\.supabase\.co$ ]] && ok "Project URL format" || bad "Project URL must be exactly https://<ref>.supabase.co (no /rest/v1 or trailing slash)"
[[ "$K" == sb_publishable_* && ! "$K" =~ ^sb_publishable_x+$ ]] && ok "Publishable key set" || bad "Publishable key missing or still the template"
[[ "$S" == sb_secret_* ]] && ok "Secret key set (needed for invitation emails)" || bad "SUPABASE_SECRET_KEY missing"
[[ "${NEXT_PUBLIC_SITE_URL:-}" =~ ^https?:// ]] && ok "Site URL set" || bad "NEXT_PUBLIC_SITE_URL missing"
settings=$(curl -s -m 10 "$U/auth/v1/settings" -H "apikey: $K")
if [[ "$settings" == *'"external"'* ]]; then
  ok "Supabase reachable with publishable key"
  [[ "$settings" == *'"disable_signup":true'* ]] && ok "Public sign-up disabled" || bad "Public sign-up is ON: Authentication > Sign In / Providers > turn off 'Allow new users to sign up' (guide §3)"
  [[ "$settings" == *'"mailer_autoconfirm":false'* ]] && ok "Email confirmation required" || bad "Email confirmation is off (guide §3)"
else bad "Cannot reach Supabase Auth (check URL/key)"; fi
code=$(curl -s -o /dev/null -w '%{http_code}' -m 10 -X POST "$U/rest/v1/rpc/list_public_stores" -H "apikey: $K" -H "Content-Type: application/json" -d '{}')
[ "$code" = 200 ] && ok "KRAVEN migrations applied" || bad "Migrations not applied (HTTP $code): run npx supabase db push (guide §9)"
code=$(curl -s -o /dev/null -w '%{http_code}' -m 10 "$U/rest/v1/branches?select=id&limit=1" -H "apikey: $K")
[[ "$code" = 401 || "$code" = 403 ]] && ok "Tables locked for anonymous visitors" || bad "branches table answered anonymous request with HTTP $code"
g=$(curl -s -m 10 -X POST "$U/graphql/v1" -H "apikey: $K" -H "Content-Type: application/json" -d '{"query":"{__typename}"}')
[[ "$g" == *"not enabled"* || "$g" == *"404"* || -z "$g" ]] && ok "GraphQL disabled" || bad "GraphQL endpoint is enabled (guide §8)"
echo
echo "Not checkable from here (verify by hand): SMTP sender, email templates, redirect URLs, MFA/TOTP enabled,"
echo "your platform grant. Platform grant: sign in, go to /platform; if you reach it after MFA, it's done."
[ $fails -eq 0 ] && echo "All automatic checks passed." || { echo "$fails check(s) failed."; exit 1; }
