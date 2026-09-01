# ADR 0002: Progression BFF Vertical Slice

Status: Accepted

Date: 2026-09-01

## Context

Progression synchronization previously combined local-first merge behavior with
direct browser access to four Supabase tables. That exposed table details to the
client and required the browser to transport a user ID for database filtering.

The synchronization must remain resilient: a temporary failure in one domain
must not discard successful data from the other progression domains.

## Decision

Authenticated progression persistence uses this dependency direction:

```text
progression sync coordinator (browser)
  -> progression BFF client
  -> /api/progression/snapshot route handler (controller)
  -> progression service
  -> progression repository
  -> authenticated Supabase client and PostgreSQL RLS
```

- The browser keeps local snapshot creation, conflict resolution, local-storage
  scoping, and scheduling because those responsibilities depend on local state.
- The route handler authenticates with `supabase.auth.getUser()`. It derives the
  user ID from the server session; request payloads do not contain a user ID.
- The service owns per-domain delta selection and partial-success semantics.
- The repository owns table names, column names, filters, and upserts.
- The authenticated Supabase server client is used instead of a service-role
  client, so row-level security remains an independent authorization layer.
- PUT requests use same-origin checks, bounded JSON bodies, strict validation,
  and rate limiting. GET responses are not cached.
- Native Supabase queries remain the persistence mechanism; no ORM is added.

## Consequences

- Browser code no longer accesses progression tables directly.
- A browser-supplied identity cannot select which user's progression is read or
  written.
- Pull and push operations can still report success independently for each
  domain, preserving the existing offline-friendly synchronization behavior.
- Local-first conflict resolution remains testable without database access,
  while database behavior is isolated behind a repository interface.
