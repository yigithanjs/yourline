# Public Repository Release Checklist

The repository remains private until every pre-public gate below is complete.
Changing visibility is an explicit owner action and is not performed by the
verification scripts.

## Completed Repository Decisions

- [x] The original application code is licensed GPL-3.0-or-later.
- [x] Third-party runtime licenses, immutable sources, and hashes are recorded.
- [x] The public/private data boundary is documented.
- [x] GitHub uses squash-only merges and deletes merged branches automatically.
- [x] Dependency vulnerability alerts are enabled.
- [x] Existing author-email history is intentionally retained.

## Pre-Public Gates

- [x] `npm ci` succeeds from the committed lockfile.
- [x] `npm run verify:public-readiness` passes.
- [x] `npm audit --omit=dev --audit-level=high` reports no high/critical issue.
- [x] The production smoke check passes against `https://www.yourline.app`.
- [x] No production data, credentials, or private operational material appears
      in the current tree, reachable Git history, pull requests, Actions logs,
      or downloadable artifacts.
- [x] The repository owner reviews the 15 retained commits and accepts that the
      commit author email will become public.
- [x] The current private-repository Actions history is reviewed because GitHub
      exposes Actions history and logs when visibility becomes public.

## Visibility Change

1. Record the commit SHA that passed the pre-public gates.
2. Change only `yigithanjs/yourline` from private to public.
3. Immediately configure a `main` ruleset requiring pull requests and the CI
   check. Disable force pushes and branch deletion.
4. Recheck the ruleset. GitHub warns that push rulesets are disabled during a
   private-to-public visibility change.
5. Confirm the repository license is detected as GPL-3.0-or-later and the
   README, security policy, and contribution guide render correctly.
6. Confirm secret scanning, push protection, dependency graph, Dependabot
   alerts, and CodeQL are enabled/healthy for the public repository.
7. Open a disposable documentation-only pull request to prove that direct
   changes to `main` are blocked and CI is required; then close it.

## Post-Public Verification

- Run `npm run verify:production` after the first deployment from public
  `main`.
- Confirm Vercel Preview and Production environment variables remain separated.
- Check that no Actions artifact or log exposes a value that was private before
  the visibility change.
- Review Dependabot and CodeQL alerts, then triage rather than bulk-merging
  unrelated dependency changes.
- Keep feature branches short-lived: branch from `main`, open a focused pull
  request, require checks, squash merge, and let GitHub delete the branch.

This checklist is an engineering control and is not legal advice.
