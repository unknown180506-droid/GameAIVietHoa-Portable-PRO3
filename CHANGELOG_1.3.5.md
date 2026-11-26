# Game AI Việt Hóa Portable PRO 1.3.5

## Review workflow safety
- Prevent ZIP export while approved translation edits are not yet applied to output files.
- On checkpoint restore, reconcile rows against persistent approved Translation Memory and mark stale output files as requiring re-application.
- The QA report records draft, rejected and failed review rows separately, and counts pending approvals without hiding rejected/failed rows.
- The report can only use USER_REVIEWED status when all rows are approved and no approved changes remain unapplied.

## Persistence reliability
- Roll back in-memory Translation Memory changes when IndexedDB/localStorage persistence fails.
- Restore logic preserves the previously exported target and flags a newer approved target as a dirty file.
- Importing a Translation Memory backup immediately reconciles matching editor rows and marks changed outputs for re-application.
- Added offline smoke tests for restore reconciliation and storage-write rollback.

## Validation
- 84 offline smoke assertions pass; test harness makes no network/API calls.
- JavaScript syntax and HTML ID integrity are checked.
- Actual browser interaction, Windows PowerShell runtime and Windows self-contained EXE build remain unverified in this environment.
