#!/usr/bin/env bash
# Fails if anything secret, or any privileged server code, reaches the browser
# bundle (threat T13). Run after `next build`.
set -euo pipefail
cd "$(dirname "$0")/.."
STATIC=".next/static"
[ -d "$STATIC" ] || { echo "Run next build first" >&2; exit 2; }

# Extended regexes. The supabase-js library legitimately contains the string
# "sb_secret_" (a prefix check) and admin method names, so the scan looks for
# real key VALUES and for markers from KRAVEN's own server-only modules.
PATTERNS=(
  'SUPABASE_SECRET_KEY'
  'sb_secret_[A-Za-z0-9_-]{16,}'
  'eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]*cm9sZSI6InNlcnZpY2Vfcm9sZS'
  '\[admin\] invite email failed'
  'admin_sign_out_user'
)

fail=0
for p in "${PATTERNS[@]}"; do
  if grep -rlE -- "$p" "$STATIC" >/dev/null 2>&1; then
    echo "LEAK: pattern '${p:0:16}…' found in client bundle:" >&2
    grep -rlE -- "$p" "$STATIC" >&2
    fail=1
  fi
done
# The real secret value, if present in this shell, must not appear either.
if [ -n "${SUPABASE_SECRET_KEY:-}" ] && grep -rlF -- "$SUPABASE_SECRET_KEY" "$STATIC" >/dev/null 2>&1; then
  echo "LEAK: the configured SUPABASE_SECRET_KEY value is in the client bundle" >&2
  fail=1
fi
[ "$fail" -eq 0 ] && echo "Bundle check passed: no secrets or privileged code in $STATIC"
exit "$fail"
