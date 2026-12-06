# Hogwarts ledger migration and admission integration

Date: 2026-11-17. Authorized implementation scope: preview-first migration and the existing single-worker admission boundary. No live adapter, model calls, service restart, vault/Discord/Outlook actions, commits or pushes. Preserve the mixed working tree. Only the parent controller may apply a reviewed empty migration to actual storage after independent review.

## Binding decisions

- Keep worker → project → SQLite lock order and one existing worker lease; no scheduler or alternate dispatch path.
- Migration previews perform bounded link-safe inventory reads and expose counts/digests only. Apply requires an exact reviewed digest and refreshed inventory, verified byte backups, a durable pending marker, and an activation manifest. Missing/pending/corrupt migration blocks admission. Legacy receipts remain untouched. Exact nonempty receipt/store activation is refused pending offline reconciliation of consumed/unknown grants and budgets; never infer usage or refunds.
- Empty migration creates an empty ledger with no parent/run/budget. New parent budgets derive only from a current owner-approved allocation; parent limits never reset. Existing pure ledger fixture APIs remain disconnected from live authority.
- Trusted in-process accounting supplies validated RunStart, fresh authority, cumulative measurements and bound process/artifact evidence. HTTP/model input cannot supply these functions. All current adapters remain synthetic; schema/flag validation proves no OS/provider enforcement.
- Reserve before callback, exact replay never dispatches, timer uses reserved remaining milliseconds. Missing/estimated/overrun usage or unconfirmed termination keeps SQL reservation unknown; unconfirmed termination also retains worker lock.

## Task 1: migration utility and fixture tests

Write failing tests, then implement canonical bounded receipt/lock/ledger inventory, preview-only CLI, reviewed-digest apply with verified backups and pending/active crash states, empty SQLite initialization, nonempty refusal and read-only activation validation. Cover replay/lost response, drift, backup failure, interrupted activation, links, malformed receipts and busy worker. Default CLI must make no writes.

## Task 2: existing admission and accounting

Write failing integration tests, then replace legacy receipt writes in executeApprovedTask with migrated ledger reserve/start/usage/finish transitions under existing locks. Revalidate full RunStart against current v2 approval and manifest, controller authority and immutable parent allocation. Supervise monotonic usage, cancellation and confirmed final settlement; fail closed on unavailable authority/storage/telemetry. Update old fake callbacks to explicit migrated fixtures and accounting, keeping rejection tests for missing contracts.

## Task 3: evidence and independent review

Run fixture tests, typechecks and full suite including synthetic Windows junction tests (escalation if needed). Freeze code before final evidence; report exact commands/counts to parent for independent spec/quality review. Update verification, runtime ownership/status, shared checklist subitems/review date/log and CHANGELOG using UTF-8; leave broad live OS/provider/budget gates open.

## Progress

- Plan written before production changes. Ruling: refuse all nonempty migrations rather than fabricate missing legacy usage/policy; explicit allowed fallback in the task protects budgets at the cost of manual offline reconciliation.

- [x] Task 1: empty-only reviewed migration, CLI and ten fixture tests.
- [x] Task 2: same-worker ledger admission and accounting, twenty-three fixture tests.
- [x] Task 3: parent 229/229 suite and both types, independent re-review, corrected storage/final-authority/startup-cancel findings and test timing; checklist/changelog/runtime/evidence updated.
- [x] Authorized actual empty local activation after review and fresh inventory; same-digest replay and zero-authority readback verified. See [evidence](../../HOGWARTS-MIGRATION-ENFORCEMENT-VERIFICATION.md).
- Live driver, OS/provider enforcement, nonempty import and real recovery acceptance remain outside this completed increment.
