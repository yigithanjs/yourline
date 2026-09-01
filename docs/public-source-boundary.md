# Public Source Boundary

This document defines what may be published from this repository. It is a
release rule, not a description of what happens to be present today.

## Included

- Application source, UI, tests, and build configuration.
- Supabase schema migrations and Row Level Security policies.
- Small synthetic or public test fixtures.
- Browser runtime assets whose license, source reference, and checksum are
  recorded in `THIRD_PARTY_NOTICES.md`.
- Documentation required to build, test, and review the public application.

## Excluded

- `.env` files other than the placeholder-only `.env.example`.
- Supabase service-role values, OAuth secrets, access or refresh tokens,
  signing keys, passwords, private certificates, and provider credentials.
- Production database exports, user rows, analytics events, linked-account
  records, private game history, and support/error logs.
- Curated production position packs, rating pools, import inputs, and private
  administration workflows.
- Vercel project state, deployment credentials, local editor state, Codex
  context, generated coverage/build output, and machine-specific caches.

## Runtime Data Access

The browser may use Supabase's publishable key for authenticated, user-owned
tables protected by Row Level Security. Production position and rating-pool
data must go through the Next.js server boundary. The Supabase service-role key
is server-only and must never use a `NEXT_PUBLIC_` name or enter client code.

Public migrations describe the security model; they do not contain production
rows. Sample fixtures must remain synthetic or independently redistributable.

## Environment Files

`.env.example` contains names and empty or unmistakably non-secret examples.
Real values belong in ignored local files and the deployment provider's secret
store. A public release must pass the repository and history secret scans even
when `.env.local` is present on a developer machine.

## Browser Assets

Copied engine, WASM, ONNX, and NNUE files are allowed only when all of the
following are recorded:

1. Exact local path and SHA-256 value.
2. License and bundled license text where required.
3. Immutable source revision or upstream distribution record.
4. Attribution for externally trained model/network files.

`THIRD_PARTY_NOTICES.md` is the authoritative inventory. `npm run
verify:public-assets` detects accidental replacement of the recorded files.

## Release Rule

Run `npm run verify:public-readiness` before publishing. A passing command is a
necessary technical check, but the operator must still review GitHub Actions
logs, repository visibility consequences, and the post-public branch rules in
`docs/public-release-checklist.md`.
