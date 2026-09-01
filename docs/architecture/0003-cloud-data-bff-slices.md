# ADR 0003: Activation and Rating Progress BFF Slices

Status: Accepted

Date: 2026-09-01

## Context

Activation milestones, marketing preferences, and standard/variant Rating
Sparring progress still queried Supabase directly from browser modules. The
browser therefore knew persistence tables, RPC names, and database columns.
Settings also read marketing consent directly from `user_activation`.

These features are local-first and must continue working for guests and through
temporary network failures.

## Decision

Activation and rating persistence each follow the application BFF boundary:

```text
local browser coordinator
  -> feature API client
  -> route handler controller
  -> feature service
  -> feature repository
  -> authenticated Supabase client and PostgreSQL RLS
```

- `/api/activation` owns activation synchronization, marketing-preference reads,
  and consent changes.
- `/api/rating-progress/[scope]` supports `standard`, `atomic`, and `crazyhouse`
  snapshots and atomic counter increments.
- Route handlers derive the user ID from `supabase.auth.getUser()`. Browser user
  IDs are not accepted as persistence ownership.
- Services own merge-adjacent normalization, milestone/consent semantics, and
  counter bounds. Repositories own table, column, and RPC details.
- The browser retains guest storage, local maximum-based merges, and the variant
  increment fallback because these are offline/local-state concerns.
- Settings reads marketing preference through the activation feature client.
- Browser auth detection and local sign-out remain temporarily on the Supabase
  browser client. They will be addressed in the dedicated auth-boundary phase.
- No ORM or separately deployed backend is introduced.

## Consequences

- Three direct browser Supabase consumers are removed from the architecture
  exception list, reducing it from thirteen to ten.
- Table names, RPC names, and row filters are server-only.
- Standard and variant progress share one bounded server abstraction without
  mixing their persisted scopes.
- Guest and degraded-network behavior remains local-first.
