# Execution migration and admission accounting — 2026-11-17

The existing `executeApprovedTask` now uses the transactional run ledger under the same office-wide worker lease. This is controller integration verified with synthetic adapters; no live Codex driver, provider meter, OS sandbox, authenticated worker transport or automatic QA launch is enabled.

Admission requires an active validated migration and trusted in-process accounting callbacks. It binds RunStart to the current exact owner approval, inputs and immutable parent allocation; acquires worker → project → SQLite locks; and durably reserves before invoking the adapter. Existing run/approval identity cannot dispatch again. Subsequent approvals share the original parent limits and consumed budget. The watchdog uses reserved remaining milliseconds; measured cumulative telemetry must meet an independently observed monotonic elapsed-time floor. Missing, estimated, overrun or revoked authority retains an unknown SQL reservation. Unconfirmed process-tree termination also retains the physical worker lock. Fresh authority is checked after final telemetry collection and inside the settlement transaction.

## Migration operation and recovery

Run from the Hub root using Node's SQLite support:

```powershell
node --experimental-sqlite --import tsx scripts/hogwarts-execution-migration.ts
node --experimental-sqlite --import tsx scripts/hogwarts-execution-migration.ts --apply <reviewed-digest>
```

The default command only reads bounded inventory and prints counts/digest. Apply refreshes that inventory under the existing worker lock, writes a pending marker, verifies an exclusive byte backup, initializes zero-authority SQLite state and publishes an activation manifest. Retain the original reviewed digest for idempotent apply replay; a later raw inventory preview includes newly created migration files. Backups and all migration state remain private under `data/hogwarts-execution/`.

Only absent/empty stores can activate. Nonempty receipts, databases, malformed/linked files, drift and busy workers refuse without removing evidence. Nonempty import needs an offline reviewed mapping of every consumed/unknown approval to its parent policy and trusted usage; this utility does not manufacture usage or refunds. A crash leaves pending evidence and blocks automatic retry. Preserve the whole store and reconcile offline; never delete markers, receipts, locks or the database to regain budget. Missing/corrupt established storage, backup parent junctions and later legacy receipt writes block admission.

## Verification

- Full Hub suite: **229/229 passing**, zero failures/skips, `npm test` with isolated Windows junction/hard-link fixtures.
- Focused migration/admission suite: **33/33 passing**.
- Core and web TypeScript checks pass (`tsc --noEmit` and `tsc --project tsconfig.web.json --noEmit`).
- Parent-observed RED → GREEN regressions cover missing established ledger, linked backup parent and revocation during final collection. Startup cancellation regression also passes.
- Independent review identified startup cancellation and final-settlement authority gaps; both were corrected before activation. Final re-review found no remaining Critical/Important code blockers. Its restricted sandbox refused two junction fixtures; those passed in the parent's authorized full suite. A mocked watchdog timing race found by review was corrected by waiting for the admission project lock to release before advancing time.

No UI/routes changed; the production build and browser evidence remain the previously recorded approval increment. No services were restarted and no vault, Discord, Outlook or real model operations were performed.

## Actual local activation

Applied to the actual local store after independent review and two fresh read-only empty previews. Reviewed digest: `4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945`. Inventory contained zero files, zero attempt receipts and zero bytes. Apply returned `replayed:false`; repeating the same reviewed command returned `replayed:true`.

Read-only validation confirmed active manifest and verified backup, ledger revision 0, zero parents/runs/outbox events, null active run, no worker lock and no pending marker. This initialized storage only: no parent allocation, executable approval, model invocation or service restart occurred. The final full suite after test synchronization passed 229/229 with zero skips/failures.
