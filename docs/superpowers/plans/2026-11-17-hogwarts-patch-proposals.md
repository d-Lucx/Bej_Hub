# Private Hogwarts patch proposals

Date: 2026-11-17
Status: implementation and verification complete; parent final documentation review pending; no live execution enabled

## Scope and constraints

Implement a controller-only vertical slice that produces private digest-addressed replacement proposals and durable metadata receipts. Preserve the mixed dirty tree. No commits, service restarts, model requests, source/baseline edits, public routes, vault access, or OS isolation claims. A proposal is never an applied change. Keep the existing read broker as the single authority policy and the existing SQLite ledger as the single run store.

## Incremental plan

1. Write failing artifact tests, then implement strict canonical version-1 envelopes with exact binding fields and bounded base64 replacement bytes. Validate exact canonical bytes and reference on every read. Publish with exclusive staging, sync, integrity validation and no overwrite; reject unsafe directory components, symbolic/hard links and corrupt existing evidence. Preserve failed staging.
2. Write failing ledger tests, then add `record_patch_proposal` to the existing transaction, binding active running RunStart project/task/workspace/input manifest and development read/edit capabilities. Store metadata only and use the existing command receipt/outbox transaction. Preserve budgets and run state; reject request reuse conflicts.
3. Write failing controller tests, then add an internal edit-required read broker mode and controller prepare core. Strict worker requests contain only the existing opaque identities and bounded replacement content. Publish after verified snapshot reading, then revalidate grant and approval under the existing project lock before recording the ledger receipt. Denied final authority retains private orphan evidence without returning its reference.
4. Verify artifact corruption/links/bounds, role/tool/grant/stale input denial, revocation during read/publication, ledger bindings/replay/conflicts/rollback and unchanged source bytes. Run full suite and core/web types. Update verification evidence, runtime contract checkpoint, master checklist and changelog in explicit UTF-8.

## Rulings

- Ruling: reuse the current checkout — the requested work builds on substantial uncommitted previous increments and must preserve them; commits and resets are prohibited.
- Ruling: private controller directory overrides are fixture seams, never request fields. This is application integrity checking, not OS isolation.
- Ruling: retain a published private object after failed final authorization or receipt transaction; no cleanup or inferred application success.
- Ruling: parent controller coordinates the fresh independent review after implementation; this implementer does not spawn nested agents.

## Verification ledger

- Artifact storage: behavioral RED against unimplemented publisher, then 7/7 GREEN including corruption/links/bounds/retained staging.
- Ledger transition: behavioral RED with invalid command, then new metadata/receipt/outbox tests GREEN. Follow-up replay-after-unknown regression failed with Missing expected rejection, then shared pre-replay running-scope guard passed. Ledger 17/17 GREEN.
- Controller slice: behavioral RED with denied instead of proposed, then 9/9 GREEN including real sync-time revocation, exact binding/replay/conflict, corrupt replay, expiry and hosted denial.
- Final frozen implementation: full suite 206/206, zero failures/skips; core and web TypeScript checks pass. Windows junction fixtures require the normal escalated test environment.
- Parent independently verified the frozen code: 206/206 and both type checks pass. Fresh review reports no code findings; final documentation wording review is coordinated by the parent.
- Evidence/checklist/runtime checkpoint/changelog saved explicitly as UTF-8. No commits/push, source/baseline edits, services, real model requests or external actions.
- Ruling: exact patch receipt retries must still require current running development scope at the ledger boundary, even when a caller provides a permissive trusted authorization callback; the shared guard executes before idempotency replay and in the pure transition.
