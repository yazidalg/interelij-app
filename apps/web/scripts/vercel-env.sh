#!/bin/sh
# Copies apps/web/.env.local into the linked Vercel project's Production environment.
# Usage (from apps/web, after `vercel link`):  sh scripts/vercel-env.sh https://<your-app>.vercel.app
# NEXT_PUBLIC_APP_URL and NEXT_PUBLIC_WEBAUTHN_RP_ID are set from the URL (passkeys and the SEP-10 sign-in
# are bound to the domain). Prints variable names only, never values. Re-running replaces existing values.
set -e
URL="${1:?usage: sh scripts/vercel-env.sh https://<your-app>.vercel.app}"
HOST=$(printf '%s' "$URL" | sed -E 's#^https?://##; s#/.*$##')
cd "$(dirname "$0")/.."

grep -E '^[A-Z0-9_]+=' .env.local | while IFS= read -r line; do
  name=${line%%=*}
  value=${line#*=}
  value=$(printf '%s' "$value" | sed -E 's/^"(.*)"$/\1/')
  case "$name" in
    # Local-only: the Supabase CLI's database password and the e2e signer flag never go to Vercel.
    # The anon key is unused by the app (RLS denies it everything anyway).
    SUPABASE_DB_PASSWORD | NEXT_PUBLIC_E2E_TEST_SIGNER | NEXT_PUBLIC_SUPABASE_ANON_KEY | VERCEL_*) continue ;;
    NEXT_PUBLIC_APP_URL) value="$URL" ;;
    NEXT_PUBLIC_WEBAUTHN_RP_ID) value="$HOST" ;;
  esac
  [ -z "$value" ] && continue
  # Removing needs the name typed back; without it the old value silently stays.
  vercel env rm "$name" production --confirm-name "$name" >/dev/null 2>&1 || true
  case "$name" in
    # Public by design (shipped to the browser): Vercel wants an explicit config type for these.
    NEXT_PUBLIC_*) vercel env add "$name" --environment production --type config --value "$value" --yes >/dev/null ;;
    *) printf '%s' "$value" | vercel env add "$name" production --sensitive >/dev/null ;;
  esac
  echo "set $name"
done
echo "done: redeploy (vercel --prod) so the build picks up NEXT_PUBLIC_* values"
