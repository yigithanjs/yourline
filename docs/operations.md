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

## Free beta checks

* Use `node scripts/rehearse-beta.mjs` with Docker to rehearse the old schema, synthetic progress, backup and restore, and both new migrations. It starts a disposable PostgreSQL 17 container without host volumes or networking and deletes that container on exit. It uses synthetic Auth roles. It does not connect to Supabase or test a provider backup.
* A fresh local Supabase CLI project needs two adjustments to its **scratch copy** of the historical migrations. The two filenames starting with 20260221 share a version. Give the second one the version 2026022101. The original positions script declares text IDs although the later foreign key expects UUID. In the empty fixture schema only, declare positions.id as UUID. Never replay these bootstrap steps against existing data. Compare actual schema and migration history first.
* Classic uses the original lesson IDs, local progress version 2, and shared Review Lab queue. Retired lessons must survive an active lesson write. Count both active and fixed reviews when checking a restore. Rows with deleted_at set, a positive interval and last accuracy of at least 85 are fixed reviews. Run `scripts/check-classic-history.sql` in the same privileged session before and after migration while writes are paused. Compare all five counts and fingerprints. Investigate any difference before opening traffic.
* Run `scripts/beta-metrics.sql` in a restricted SQL session for weekly signup cohorts, first training, return and course and Classic participation. These are account aggregates from existing tables. They exclude guest-only work and require no new tracking. The scheduled production smoke workflow now detects missing Classic and Journey routes, catalog fallback and missing Philidor data. Confirm the launch operator receives workflow failures.
* The free beta candidate also requires a private course storage bucket and a confirmed owner as described in [Course Studio](course-studio.md). For email confirmation and recovery verify the hosted callback origins and mail delivery with test accounts. Local Mailpit does not prove delivery to a public mailbox.

## Course and sparring rollout

Before deploying the application, rehearse these steps on a separate staging project with test accounts. The current application reads course progress in account exports. Deploying it ahead of the schema will break those exports.

1. Verify the target project, migration history and backup. The existing rating tables must have the primary key names used by the new RPC definitions. Compare the deployed definitions with the original migrations before replacing customized functions.
2. Apply `20261229_course_progress.sql` and `20261230_sparring_totals.sql` in migration order. Each runs once. Keep the tables, policies and score history intact.
3. Run `scripts/check-progress-schema.sql` in the staging SQL editor. It reads catalog metadata only. Expect zero failed checks. Stop on any returned row or query error. The offline rehearsal is `npx vitest run tests/progress-database.test.ts`.
4. Use two staging accounts in separate browsers. Finish a scene on one device and resume as the same user on another. Check a stale tab cannot undo progress. Verify the other account sees its own history. Play one Standard, Atomic and Crazyhouse sparring session and check totals after reload. Export the test account and check the course rows and any truncation flags.
5. Verify a private draft stays hidden from learners. Publish and restore a fixture with the staging owner. Confirm stale edits are rejected. Clear only test fixtures. The editor keeps one previous revision.
6. Run the production smoke script against the staging build. It checks the advertised canonical URL and requests the social image on the selected host. Repeat the checks on production after an approved rollout.

If the application fails after rollout, revert the application build first. Leave course progress and rating totals intact. Rehearse any database correction against a staging backup before applying it. Reinstating the old increment functions can reintroduce ambiguous column errors.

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

- Complete and record a Supabase restore rehearsal.
- Configure external error alerting and uptime notifications if required.
- Decide the CDN, bot protection, onboarding/trial, and production-email work separately.
