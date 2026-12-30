# Yourline beta backups

The Windows task "Yourline - Backup and database monitor" runs on login and hourly while signed in. It catches missed runs and retries once after 15 minutes. The separate GitHub Production smoke workflow checks the site every six hours even if the PC is off.

## Check status

Open %USERPROFILE%\YourlineBackups\automatic\status.json. Check checked, lastBackup, issues, counts and the last sample. Times are UTC or Unix milliseconds. The task returns 0 on success, 2 for warnings or failed checks and 1 on fatal errors. A failure raises a timed local alert at most every six hours. If the task itself stops, there is no independent backup alarm. Check timestamps weekly.

Database checks cover REST latency, availability, database size, host memory, deadlocks and host network transmit counters. Warnings include database over 350 MB, two consecutive samples over 3.5 seconds or below 32 MB available, increased deadlocks, over 120 MB observed host traffic or 50 MB maintenance downloads per day, failed backups and backups over 36 hours old. Limits are local warning thresholds. Network deltas can include internal traffic and miss resets and outages. ownBytes24h counts compressed response bodies only. Check the Supabase organization Usage dashboard for actual egress and cached egress.

## Backups

Every 24 hours, read progress and review tables twice to detect concurrent changes. Course objects are stored once per version. Positions and sparring pools refresh every seven days or sooner for missing review references. A history snapshot references a library and any asset files. Keep them together. Retain at least 30 days and 30 history snapshots. A sudden drop above 20% in progress, stars or reviews blocks a new snapshot pending investigation.

These are application snapshots. They omit authentication credentials, sessions, browser-only state, platform configuration and schema. Schema migrations live in git. Windows DPAPI ties decryption to this profile. A lost disk or Windows profile can make all snapshots inaccessible. Plan an independently encrypted off-device copy. Never commit the backup folder or protected credentials.

## Recovery

Run these commands from the project root in Windows PowerShell under the original user. The rehearsal needs Docker and runs a disposable PostgreSQL 17 container without a network. It uses placeholder authentication IDs and verifies table counts and schema. It does not restore storage objects or write to production.

    node "$env:LOCALAPPDATA\YourlineOps\yourline-ops.mjs" verify
    node scripts/rehearse-yourline-restore.mjs

If there is a problem, pause the Windows task and preserve all versions before troubleshooting. Rehearse with the matching schema in isolation. To recover live data, first take a fresh safety copy, reconcile user IDs against existing Auth accounts, review row differences and restore only confirmed missing records in a transaction. Verify totals and review references before resuming. Never replace Auth users with the drill's placeholders.

## Maintenance

Run scripts/install-yourline-monitor.ps1 from the repo root with Node 24 installed in Program Files. It pins reviewed scripts outside the checkout. On first install it reads .env.local and asks for the production origin. It never stores credentials in task arguments. Re-run after reviewing script updates. For key rotation, disable the task and move credentials.dpapi out of the runner folder before installing again. Re-enable and verify a successful run. Keep the old file protected until the change is validated.

    node "$env:LOCALAPPDATA\YourlineOps\yourline-ops.mjs" backup
    powershell.exe -NoProfile -File scripts/yourline-notify.ps1 -TestAlert
