# Contributing

This repo is not ready for broad public contribution yet. These notes define the local engineering rules while the project is being prepared.

## Before Coding

- Keep changes scoped to the current launch surface.
- Keep changes aligned with the current open-source-readiness plan.
- Do not add new browser-side `positions` queries.
- Do not add production data to `data/`.

## Project Constraints

- Supabase only. Do not add Prisma, Firebase, Neon, or Vercel Postgres.
- Chessground remains the board UI for now.
- Stockfish stays client-side as WASM/Worker.
- Do not move engine analysis to a server queue.
- Do not add hint systems or gamification that undermines the blind training loop.

## Verification

Run these before handing off changes:

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

## Data and Secrets

Keep production data and secrets private. The public repo should only contain sample data and setup placeholders.
