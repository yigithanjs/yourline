# Public Release Audit Record

Audit date: 2026-09-01

Repository: `yigithanjs/yourline`

Architecture verification base: `main` at `cc22061`

## Repository and History

- GitHub visibility is still private; the visibility setting was not changed.
- The only live remote branch is `main`; there were no open pull requests at
  the verification point.
- `main` contains 22 linear commits and no merge commits.
- The root is the deliberate `Initial yourline public snapshot`; older private
  project history is not part of this repository.
- The seven public-readiness and architecture changes after the initial audit
  were reviewed in focused pull requests, passed CI and Vercel, and were squash
  merged. Earlier closed pull requests were Dependabot updates limited to
  dependency manifests/locks and the Actions workflow files.
- The existing personal author email is retained by explicit owner decision.
- The Git object pack was approximately 160 MiB at audit time. The largest
  tracked file is the 84,964,502-byte Maia ONNX model, below GitHub's 100 MiB
  per-file limit.

## Current Tree and Reachable History

- `.env.local`, debug logs, build output, coverage, TypeScript build metadata,
  Codex context, production data roots, and private rival inputs are ignored
  and untracked.
- `.env.example` contains only placeholders and public/local URLs.
- No production data exports or production rows are tracked.
- Current-tree and reachable-patch Secretlint scans returned zero findings.
- A separate assignment audit found no historical hard-coded Supabase
  service-role value.
- The automated public-path audit passed for 649 tracked files and 653
  historical paths at the architecture verification base.

## GitHub Exposure Review

- Vulnerability alerts were enabled during this audit.
- Merge policy is squash-only; merge commits and rebase merges are disabled;
  merged head branches are deleted automatically.
- All 249 retained GitHub Actions run logs were reviewed and passed a masked
  Secretlint scan during the refreshed verification.
- GitHub reports zero retained Actions artifacts.
- Default workflow token permissions are read-only and workflows cannot approve
  pull-request reviews.
- `main` protection/rulesets are unavailable while the repository is private on
  the current GitHub plan. They must be configured and verified immediately
  after the repository becomes public.

## Public Source and Licensing

- yourline original code: GPL-3.0-or-later, full text in `LICENSE`.
- GPL browser runtimes: exact npm archives/source commits and local hashes are
  recorded in `THIRD_PARTY_NOTICES.md` and `docs/public-assets.json`.
- Maia-2: corrected official MIT notice bundled; official Rapid checkpoint
  source reference and converted ONNX hash recorded.
- Atomic and Crazyhouse NNUE files: official Fairy-Stockfish network index,
  contributor attribution, filenames, and complete SHA-256 values recorded.
- All 17 inventoried public runtime assets passed checksum verification.

## Security and Reliability Baseline

- Before remediation: `npm audit` reported high-severity Next.js and transitive
  runtime advisories.
- Remediation: Next.js 16.3.4, React/React DOM 19.2.8, matching ESLint config,
  removal of the obsolete PostCSS override, and safe transitive updates.
- After remediation: production and full dependency audits report zero known
  vulnerabilities.
- The final architecture gate passed 549 tests in 138 files; enforced coverage
  was 61.38% statements, 51.88% branches, 72.23% functions, and 66.07% lines.
- Five Chromium E2E checks cover health/security headers, guest navigation and
  login, anonymous export denial, cross-origin report rejection, public
  discovery files, and the custom 404 response.
- CI now reproduces the boundary, secret-history, asset-integrity, coverage,
  build, E2E, and production dependency checks. A CodeQL security-extended
  workflow is present and activates only after the repository becomes public.
- Production smoke passed health, security-header, metadata, robots/sitemap,
  and custom-not-found checks.
- npm reports `chessground@9.2.1` as deprecated. The package remains deliberate
  for this release and its GPL source/provenance is recorded; replacement or
  direct source maintenance is a post-release architecture task.

## Architecture Boundary Verification

- Browser HTTP uses native `fetch` through one transport and feature clients;
  Axios is not installed.
- Progression, activation/marketing preferences, and standard/atomic/crazyhouse
  rating progress cross a Next.js BFF and explicit service/repository layers.
  The server derives user ownership from verified Supabase identity.
- Browser application-data modules no longer query Supabase directly. The one
  remaining browser Supabase import is the centralized authentication facade,
  enforced by the architecture ratchet.
- Supabase remains the query/persistence abstraction; no ORM or separately
  deployed backend was added.
- Mutation routes use the shared same-origin guard and bounded JSON reader. The
  architecture audit rejects missing guards and direct `request.json()` calls.
- Access and refresh tokens remain in browser-readable Supabase SSR cookies by
  explicit decision. ADR 0005 documents the XSS exposure and the complete
  server-owned auth work required before an HttpOnly migration is safe.
- The in-memory rate limiter is defense in depth only. Edge or shared-store
  protection remains necessary for strong distributed abuse controls.
- The current request, auth, RBAC/ownership, middleware, and persistence map is
  maintained in `docs/architecture/README.md`.

## Remaining Visibility-Switch Actions

The repository content can be prepared and verified while private, but the
following actions only become possible or meaningful after the owner changes
visibility: require pull requests and CI on `main`, verify secret scanning/push
protection and CodeQL, validate GitHub's license detection, and prove direct
pushes are blocked. Follow `docs/public-release-checklist.md` immediately after
the visibility change.

This record is an engineering audit, not legal advice.
