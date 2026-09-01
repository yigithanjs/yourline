# ADR 0004: Server Request Hardening and Observability

Status: Accepted

Date: 2026-09-01

## Context

API routes already used bounded body reads and an in-process fixed-window rate
limiter, but the safeguards were inconsistent. Most mutation routes accepted a
missing `Origin`, position POST routes had no provenance check, and new BFF
routes limited only by client address. Structured error logs also included raw
user UUIDs and lacked consistent request correlation fields.

## Decision

- Browser mutations fail closed unless they present a matching `Origin`, a
  matching browser-controlled `Referer`, or `Sec-Fetch-Site: same-origin`.
  Conflicting fetch metadata is rejected even when another value matches.
- Inbound JSON requires the `application/json` media type and continues to use a
  streamed byte limit before parsing.
- All API mutation route modules must use the shared same-origin guard. The
  architecture audit rejects new exceptions and direct inbound `request.json()`
  calls.
- Authenticated progression, activation, rating-progress, account, and linked-
  account operations use two rate-limit dimensions where appropriate: a broad
  client-address limit followed by an account-specific limit after server
  authentication.
- Rate-limit identifiers are hashed before entering the process-wide bucket
  store. Reusing a scope with a different limit or window resets that bucket so
  policies cannot interfere accidentally.
- Server logs remain one-line structured JSON. Route failures attach a bounded
  request ID, HTTP method, and path without query parameters. User UUIDs are
  converted to stable pseudonymous references before logging.

## Rate-Limit Boundary

The application limiter is intentionally a defense-in-depth control. Its store
is bounded but process-local, so counts are not globally consistent across
serverless instances or regions. Strong volumetric protection must also be
configured at the hosting edge (for example, Vercel Firewall rate-limit rules)
or moved to a shared atomic store. The application limiter must not be described
as DDoS protection.

## Consequences

- Cross-site form/fetch attempts and origin-less scripted mutations are rejected
  before authentication or database work.
- Authenticated abuse cannot rotate source addresses without also encountering
  the per-account limit.
- Support and production debugging gain request correlation without logging raw
  account identifiers.
- Native or third-party API clients cannot call mutation endpoints until an
  explicit non-browser authentication/provenance mechanism is designed.
