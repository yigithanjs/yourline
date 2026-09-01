# ADR 0001: Client, BFF, and Database Boundary

Status: Accepted

Date: 2026-09-01

## Context

Yourline is a rich Next.js application. Some browser components historically
called internal API routes with ad hoc `fetch` handling, while other browser
modules called Supabase directly. Position content is already server-only, but
progression, rating progress, activation, settings, and authentication still
contain browser Supabase access.

We need a boundary that improves consistency and protects private application
data without introducing a separately deployed backend or replacing Supabase.

## Decision

Application-owned browser data flows use this dependency direction:

```text
Client component
  -> feature API client (`lib/api/*-client.ts`)
  -> Next.js route handler or Server Action
  -> application service
  -> feature repository
  -> Supabase/PostgreSQL
```

- `lib/api/client.ts` is the client-only HTTP transport. It accepts only
  same-origin `/api` paths, always sends same-origin credentials, supports
  caller cancellation and optional timeouts, and normalizes HTTP errors.
- Components import feature API clients rather than the transport directly.
- Shared request and response contracts contain only JSON-serializable values.
- Native `fetch` remains the transport; Axios is not introduced.
- Server Components may call server services directly instead of making an
  unnecessary HTTP round trip.
- UI-driven form mutations may use Server Actions when progressive enhancement
  is useful. Long-running client sessions and reusable HTTP endpoints continue
  to use route handlers.
- Supabase SQL migrations and its query client remain the persistence tools; no
  ORM is introduced.
- User-scoped repositories should use the authenticated server Supabase client
  so RLS remains defense-in-depth. Service-role access is reserved for narrowly
  reviewed server-only operations such as private position content and account
  administration.

## Enforcement and Migration

`npm run audit:architecture` rejects direct component-level internal API
fetches, generic transport imports from components, feature clients without a
`client-only` marker, and new browser Supabase imports.

At the time of this decision, fourteen browser Supabase consumers were
temporarily allowlisted. The allowlist is a ratchet: later BFF migrations remove
entries, and the audit fails if a resolved entry is left behind or a new
consumer appears. ADR 0005 records their later consolidation behind one browser
authentication facade.

## Authentication

This decision does not replace Supabase SSR session handling. Access and refresh
tokens remain managed by the existing Supabase cookie/PKCE flow. A fully
server-owned HttpOnly session can be evaluated only after application data and
session-dependent behavior no longer require the browser Supabase client.

## Consequences

- API errors and credential behavior become consistent.
- Feature clients become the seam for tests and future mobile/API consumers.
- Browser code stops learning database table and column details as each feature
  moves behind its BFF slice.
- The migration remains incremental; the temporary Supabase allowlist makes the
  remaining debt explicit rather than hiding it.
