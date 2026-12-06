# Transactional run and cumulative budget ledger

> Execute inline with superpowers:executing-plans; one fresh independent final review.

**Goal:** Persist parent-task budgets, one-use run reservations, cumulative usage and correlated outbox records in one transactional controller store before enabling write tools/live execution.

**Spec:** Master prompt §§6/8/12–13 and runtime contracts admission, run states, usage and recovery. The owner requested reading the master/checklist and proceeding with the next implementations. Durable run accounting is selected before patch tools because tool request/retry transactions need this authority.

**Architecture:** Node's built-in SQLite, WAL + synchronous FULL, with atomic state/command/outbox updates. Pure transitions validate the existing RunStart/UsageRecord contracts. The existing project journal stays task/approval authority; Secretary's database is untouched. This module does not spawn work or create another scheduler/worker lease. Synchronous trusted controller authorization is required for every mutation; no browser/model command endpoint. No live admission path imports it yet.

## Rulings and scope

- Parent limits are immutable per project/task and cannot reset by changing approval, role, retry or process. Initial ceiling remains 30 minutes, 100k tokens and the authorized cost allocation (integer micro-USD); these records do not themselves grant spending authority.
- Reserve each RunStart allocation against remaining parent limits before any future spawn. Approval IDs are one-use. One persisted active reservation blocks another run office-wide until confirmed termination/settlement. Unknown outcomes retain the reservation/slot; no TTL auto-release.
- Usage is per-run cumulative, strictly sequenced and monotonic. Only measured terminal usage settles/refunds unused reservation; estimated/unknown/over-limit telemetry blocks further execution and cannot become measured zero. Explicit reconciliation/extension is not implemented.
- Final settlement requires controller-verified termination/artifact evidence references. This core validates references, not actual evidence/provenance. Future controller must prove them before authorizing a mutation.
- A mandatory synchronous `authorize` callback checks already-prepared controller authority inside the SQLite transaction. Future caller must acquire existing worker → project → ledger order; no external/model waits inside a transaction.
- Any existing legacy attempt receipt blocks mutations. No actual ledger is initialized and no old receipt writer is migrated/frozen by development tests. Reconciliation/activation is a later gate.
- Node 24.22.1 SQLite support was probed in memory. Node 22.12 needs `--experimental-sqlite`; retain the existing engine floor and update the test launcher to include that flag.
- Preserve mixed checkout/services, use synthetic fixtures, explicit UTF-8 docs and no model/vault/Discord/calendar operations.

## Tasks

- [x] RED tests for persistence, cumulative limits/retries, one-use grants, global active slot, usage order/unknown/overrun, completion/unknown recovery, idempotency/outbox acknowledgment, rollback injection and legacy receipt refusal.
- [x] Implement pure ledger contracts/transitions and SQLite transaction persistence with strict private metadata, safe errors, WAL/FULL checks and bounded storage validation.
- [x] Verify focused/full tests and core/web types, independently review, and fix findings. No UI/runtime route change; production build remains the prior recorded result.
- [x] Update checklist/changelog/runtime contracts and evidence with implemented versus pending live accounting/admission boundaries.

## Ledger

Baseline 173 Hub tests and both type checks pass. Official Node versioned SQLite docs and SQLite synchronous documentation were checked; in-memory DatabaseSync probe passes on installed Node 24.22.1. No application dependency added or live service changed. This core is not the completion of the broad cumulative-budget/live-run gate.

Ruling: use superpowers:subagent-driven-development for the remaining storage implementation, with fresh task/final review. The owner did not require inline execution; isolating the persistence task keeps the transaction audit focused. Existing tests and scope remain binding.

Implementation checkpoint (2026-11-17): 13 focused synthetic ledger tests and the full 186-test Hub suite pass; core/web type checks pass. Full suite required elevated synthetic Windows link creation after an initial sandbox-only EPERM fixture failure. The controller independently repeated all 186 tests; the fresh reviewer separately passed all 13 ledger tests and reported no Critical/Important issues. The review's ownership-table wording inconsistency was corrected to the implemented path and pending live activation boundary. The controller core remains disconnected; no live ledger or service was initialized. See [verification](../../HOGWARTS-RUN-LEDGER-VERIFICATION.md). Broad live-budget/admission acceptance remains open.
