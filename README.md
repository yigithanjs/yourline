# yourline

yourline is a chess training app for real-game decision practice. Users play a short blind sequence from a master-game position, then compare their plan with the original continuation and engine context.

## Repository Status

This repository contains the public application source for yourline.

## Architecture Direction

The intended open-source model is:

- Public: app code, UI, migrations, GPL notices, and local setup notes.
- Private: production Supabase rows, curated training data, rating pools, user data, secrets, admin/import workflows, and production infrastructure.

Production position data should be accessed through the Next.js server layer, not directly from browser Supabase clients.

## Local Development

1. Install dependencies:

   ```powershell
   npm.cmd ci
   ```

2. Create `.env.local` from `.env.example` and fill in local/private values.

3. Run the dev server:

   ```powershell
   npm.cmd run dev
   ```

4. Verify changes:

   ```powershell
   npm.cmd run typecheck
   npm.cmd run lint
   npm.cmd test
   npm.cmd run build
   ```

## Private Data Boundary

Do not commit production datasets or secrets.

Production datasets and private rating pools are not included in this repository.

## Supabase

Supabase migrations are stored in `supabase/migrations`, but they must be applied manually.

Do not apply `20260523_lock_positions_server_side.sql` to a shared/production Supabase project until the deployed app has `SUPABASE_SERVICE_ROLE_KEY` configured server-side.

For cookie-based email confirmation, update the **Confirm signup** template in
Supabase Authentication > Email Templates so its confirmation link points to:

```text
{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email
```

Set the production Site URL to `https://www.yourline.app`. Keep localhost callback
URLs in the redirect allow list for local development.

## GPL Runtime Notice

yourline currently uses:

- Chessground, GPL-3.0-or-later
- Stockfish.js / Stockfish, GPLv3

See `THIRD_PARTY_NOTICES.md`.

## License

No open-source license has been selected yet. Unless a license is added, the code is source-available but not licensed for reuse.

Before inviting outside contributions or describing the repository as open source,
the owner must select a top-level license that is compatible with the distributed
GPL-covered runtime dependencies. `THIRD_PARTY_NOTICES.md` inventories those
dependencies, but their licenses do not automatically license yourline's original code.
