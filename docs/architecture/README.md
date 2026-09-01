# Current Architecture

This page is the current map of Yourline's application boundaries. The numbered
ADRs explain why each boundary was introduced and remain the source of truth for
individual decisions.

## Request and Data Flow

```text
Browser component
  -> feature client in lib/api/*-client.ts
  -> Next.js route handler in app/api/**/route.ts
  -> feature service in lib/server/<feature>/service.ts
  -> feature repository in lib/server/<feature>/repository.ts
  -> authenticated Supabase client -> PostgreSQL + RLS
```

- The shared transport is native `fetch`, centralized in `lib/api/client.ts`.
  Axios is not used.
- Components import feature clients, not the generic transport.
- Progression, activation/marketing preference, and standard/atomic/crazyhouse
  rating progress use the full controller/service/repository path.
- Position and private rating-pool reads use reviewed server-only access. The
  service-role client exists only in `lib/supabase/private-data.ts` and cannot be
  imported into browser bundles.
- Supabase's query client is the persistence abstraction. There is no ORM.

Server Components may call server services directly when an internal HTTP hop
would add no value. The BFF is part of the same Next.js deployment; it is an
application boundary, not a separately deployed backend.

## Authentication and Authorization

```text
Browser auth UI -> lib/auth/browser-client.ts -> Supabase Auth
Authenticated API -> verified getUser()/getClaims() -> server-owned user ID
                                             -> PostgreSQL RLS
```

- The browser auth facade is the only application module allowed to import the
  raw browser Supabase client.
- Browser `getSession()` results are advisory UI/local-sync state only. They do
  not authorize API access or choose record ownership.
- Route handlers derive identity from a verified server session. User IDs from
  browser payloads are not trusted.
- Access and refresh tokens currently use Supabase SSR's browser-readable cookie
  flow. The cookie policy is explicit: `Path=/`, `SameSite=Lax`, Secure in
  production, and not HttpOnly. ADR 0005 explains why a correct HttpOnly move
  requires server-owned login, OAuth/PKCE, recovery, refresh, logout, session
  status, and auth-event replacements.
- Application roles are primarily "guest" and "authenticated owner". Database
  RLS enforces row ownership; service-role access bypasses RLS only for narrow
  private-data operations. There is no broad application-admin RBAC surface.

## Middleware and Request Controls

- The Next.js proxy refreshes Supabase sessions and redirects guests away from
  protected page prefixes.
- Mutation routes require same-origin browser provenance, bounded
  `application/json` bodies, strict feature validation, and rate limits.
- Authenticated BFF mutations use both client-address and account-specific
  limits where appropriate.
- Rate-limit identifiers and logged user references are pseudonymized. Logs use
  bounded request IDs and omit query strings.
- The in-process rate limiter is defense in depth, not DDoS protection. Strong
  volumetric controls belong at the hosting edge or in a shared atomic store.

## Automated Enforcement

`npm run verify:public-readiness` runs the public-path audit, current and history
secret scans, architecture ratchet, public-asset checksum verification, lint,
typecheck, coverage tests, production build, Chromium release flows, and the
production dependency audit.

The architecture ratchet rejects:

- direct component calls to internal `/api` routes;
- component imports of the generic HTTP transport;
- feature clients without a client-only boundary;
- browser Supabase imports outside the auth facade;
- raw browser Supabase factories outside the client constructor;
- mutation routes without the shared same-origin guard; and
- unbounded direct `request.json()` reads in API routes.

## Known Residual Risks

- Browser-readable Supabase tokens increase the consequence of XSS. The current
  engine runtime also requires permissive CSP script exceptions, including
  inline/eval and WASM execution. A future server-owned HttpOnly auth migration
  and further CSP reduction should be threat-modeled together.
- The application rate limiter is process-local and cannot provide globally
  consistent counts across serverless instances.
- Some training controllers remain large. Presentational extraction has begun,
  but state-machine decomposition should proceed only with focused regression
  coverage.
- Provider backup availability, restore rehearsals, external alerting, and
  post-public GitHub rules cannot be proven solely from repository code.

## Decision Records

1. [Client, BFF, and database boundary](0001-client-server-data-boundary.md)
2. [Progression BFF vertical slice](0002-progression-bff.md)
3. [Activation and rating-progress BFF slices](0003-cloud-data-bff-slices.md)
4. [Server request hardening and observability](0004-server-request-hardening.md)
5. [Browser auth boundary and session cookies](0005-browser-auth-and-session-cookies.md)
