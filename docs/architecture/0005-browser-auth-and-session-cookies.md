# ADR 0005: Browser Auth Boundary and Session Cookies

Status: Accepted

Date: 2026-09-01

## Context

Supabase SSR stores the access and refresh session in cookies. Its browser
client performs password and OAuth sign-in, sign-up, password recovery, local
sign-out, automatic token refresh, and auth-state subscriptions. In the
installed `@supabase/ssr` architecture, that client reads and writes the cookie
chunks through `document.cookie`; the package therefore defaults its auth
cookies to `httpOnly: false`.

Changing only the cookie flag to `httpOnly: true` would prevent the browser
client from reading or rotating the session. Login might appear to work in one
path while refresh, logout, OAuth/PKCE, recovery, or cross-tab state silently
breaks. An HttpOnly migration is therefore an authentication-architecture
change, not a cookie-hardening toggle.

## Decision

- All browser Supabase authentication access is consolidated in
  `lib/auth/browser-client.ts`. Components and browser feature modules use its
  task-level functions and do not import the raw browser Supabase client.
- Supabase auth cookie options are explicit and shared across browser, server,
  proxy, confirmation, and callback clients: `Path=/`, `SameSite=Lax`, Secure in
  production, and intentionally not HttpOnly.
- Browser session reads are advisory. They may select UI or local-sync behavior,
  but they never authorize a request or choose server-side ownership.
- Route handlers and server services continue to derive identity from verified
  Supabase `getUser()` or `getClaims()` results. User IDs supplied by the browser
  are not trusted for authorization.
- The architecture audit permits exactly one direct browser Supabase import:
  the centralized browser-auth facade.

## HttpOnly Reassessment

Moving tokens to HttpOnly cookies remains a valuable possible defense against
token theft by injected browser JavaScript, particularly while the application
requires permissive script policy exceptions for chess engines. It is not a
complete XSS defense: malicious script could still issue authenticated
same-origin requests while it runs.

A correct migration requires a server-owned auth design that replaces every
browser dependency listed above. At minimum it needs server endpoints or
actions for password login, sign-up, OAuth/PKCE, recovery, password update and
logout; server-side token refresh and cookie rotation; a safe browser session
status endpoint; and a replacement for browser auth-state subscriptions. That
work should receive its own threat model, integration tests, and rollback plan.

## Consequences

- Browser-readable tokens remain an acknowledged XSS exposure, not an
  accidental default.
- The current Supabase refresh and OAuth behavior remains supported.
- One small facade is now the migration seam for a future server-owned session
  design.
- Reducing XSS opportunities, tightening Content Security Policy where engine
  constraints permit, dependency auditing, and keeping authorization on the
  server remain necessary controls.
