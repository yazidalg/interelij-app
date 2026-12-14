# Deploy

The app is its own Vercel project (`interelij-app`, domain `app.interelij.com`). The landing page is a separate project on `interelij.com`.

1. **Database first.** Apply the Supabase migrations:

   ```sh
   npx supabase link --project-ref <ref> --workdir apps/web
   npx supabase db push --linked --workdir apps/web
   ```

2. **Environment.** From `apps/web`:

   ```sh
   vercel link --project interelij-app
   sh scripts/vercel-env.sh https://app.interelij.com
   ```

   This copies `.env.local` to Vercel and prints names only. It sets `NEXT_PUBLIC_APP_URL` and the passkey RP ID from the URL, because passkeys and steward sign-in are bound to the domain. It never copies the database password or the e2e test signer flag.

3. **Deploy:** `vercel --prod`.

The build needs no database; pages read it at request time.

## Phone sign-in for stewards

Set `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` (a free, public project id from [Reown](https://cloud.reown.com)) and add the app's domains to that project's allowlist. Without it, only the Freighter extension works and the login page shows a warning.
