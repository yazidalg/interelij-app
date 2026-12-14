# Testing

## Unit and route tests

`pnpm test` runs Vitest over the API routes and libraries: program creation, donations, stage requests, objections, approvals, release and payout (including the rate guard), the store, Reflector and Gaian clients, and the rupiah rate. Chain calls are mocked.

The registry contract has its own tests: `pnpm contracts:test`.

## End to end (Playwright, real testnet)

```sh
pnpm --filter web e2e
```

Builds a local e2e version of the app on port 3100 and runs the whole demo on a desktop (1440 wide) and an iPhone (390 wide) viewport, against real Stellar testnet, Trustless Work and Supabase:

1. Public dashboard in English and Indonesian
2. Steward 1 signs in and requests stage 1 with an invoice
3. A donor creates a passkey wallet, takes test USDC, donates and gets a receipt and secret
4. The donor objects anonymously; a second objection is refused
5. `/lookup` finds the donation
6. 2 of 3 stewards approve; the stage is released and paid out with the oracle reading
7. Onboarding and every main page

Passkeys use Chrome's virtual WebAuthn authenticator, and stewards use a test-only signer that exists only in the local e2e build (CI checks it is never shipped). A full run takes about 8 minutes. Screenshots are saved to `apps/web/e2e/screenshots`.

Against the live site:

```sh
E2E_BASE_URL=https://app.interelij.com pnpm --filter web e2e
```

runs the donor, objection and lookup steps in the browser and the steward steps through the API.
