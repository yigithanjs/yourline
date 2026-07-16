# Production Operations

This runbook covers the checks that can be maintained in the repository. It
does not replace external uptime monitoring, alert routing, or provider backup
controls.

## Automated Checks

Run the full local reliability suite before deployment:

```powershell
npm.cmd run verify:reliability
```

Verify the deployed application:

```powershell
npm.cmd run verify:production
```

Set `YOUR_LINE_BASE_URL` to verify another HTTPS origin or a local server. The
production smoke script checks the health endpoint, baseline security headers,
canonical and social metadata, robots and sitemap output, and the custom 404.

GitHub Actions runs the repository CI on pushes to `main` and pull requests. A
scheduled smoke workflow runs every six hours. Scheduled Actions may be delayed
and do not page an operator, so this is regression detection rather than a full
uptime service.

## Client Error Logs

Unexpected client error boundaries send a small sanitized report to
`/api/errors/client`. Reports contain the boundary name, error name, optional
Next.js digest, and pathname without query parameters. Stacks, arbitrary error
messages, browser storage, and user identifiers are not sent.

The API writes structured entries to the deployment runtime logs. Review them
in Vercel by filtering for `client.error`. A separate monitoring provider is
still required for aggregation, alerting, retention, and release tracking.

## Incident Checklist

1. Run `npm.cmd run verify:production` and note the failed check.
2. Inspect the latest Vercel deployment and runtime logs.
3. Confirm the Vercel environment variables exist for Production and Preview.
4. Check Supabase project health, authentication, and recent database changes.
5. Check Lichess status only when imports or OAuth are affected.
6. Roll back to the last known-good Vercel deployment when a recent release is the cause.
7. Record the cause, user impact, fix, and a regression test in the repository.

## Backup Verification

Backup availability is not the same as a verified restore. At least quarterly:

1. Confirm the Supabase plan's current backup or point-in-time recovery settings.
2. Create an isolated non-production Supabase project for the rehearsal.
3. Restore a recent backup or documented SQL export into that isolated project.
4. Verify representative profile, progress, activation, and Lichess-link rows.
5. Confirm Row Level Security policies and required functions/triggers are present.
6. Delete the rehearsal project and record the date, source snapshot, result, and owner.

Never test a restore by overwriting the production project. This repository
cannot prove that a provider backup is usable; an operator must complete and
record the rehearsal.

## Monthly Maintenance

- Review Dependabot pull requests and run `npm.cmd audit --omit=dev`.
- Run the production smoke check manually after DNS, auth, or environment changes.
- Test account signup, confirmation, resend, export, deletion, and Lichess linking.
- Confirm `support@yourline.app` can receive mail.
- Recheck `THIRD_PARTY_NOTICES.md` after dependency or browser-asset changes.

## Release Gates Still Requiring an Owner

- Select a GPL-compatible top-level license before calling the repository open source.
- Resolve the placeholder copyright in the upstream Maia-2 license/provenance review.
- Complete and record a Supabase restore rehearsal.
- Configure external error alerting and uptime notifications if required.
- Decide the CDN, bot protection, onboarding/trial, and production-email work separately.
