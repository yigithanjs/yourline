# Security Policy

## Current Status

This repository is currently a private/local open-source-readiness workspace. It is not the production deployment.

## Reporting Issues

For now, report security issues privately to the repository owner. Do not open public issues for secrets, database access, payment flows, or auth bypasses.

## Secrets

Never commit:

- `.env`
- `.env.local`
- Supabase service-role keys
- payment provider secrets
- production database exports
- private PGNs or curated datasets
- `data/lichess-rating-pools-2026-03-500k.json`

## Supabase

The production data model depends on RLS and server-side access boundaries.

Do not apply Supabase migrations to a shared or production project unless the deployment order in `docs/local-only-workflow.md` is satisfied.
