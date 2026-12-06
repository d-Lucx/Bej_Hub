# Hogwarts Local Assignments Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans with test-driven-development and a final fresh-context review.

**Goal:** Assign Secretary plan tasks to the owner or Research/Development/QA roles, preserving local history without executing work.

**Architecture:** A separate append-only local assignment journal links records to Secretary instance/source identities. The existing authenticated Today endpoint projects assignments for the selected plan; a new local-only mutation validates fresh plan membership and snapshot version before saving. Preview edits remain in browser memory only.

**Tech Stack:** Existing TypeScript/Zod/Node filesystem APIs and React. No new dependencies or Secretary changes.

**Spec:** ../specs/2026-11-16-hogwarts-planning-office-design.md — approved local assignment increment and data ownership boundaries.

## Global constraints

- Owner-authenticated local access, exact mutation Origin/Host, no remote writes.
- Assignment tracking only; `Execution unavailable` until the separately reviewed runner exists.
- Stable identity across successive plan drafts; no source titles/bodies or absolute paths in the journal.
- Optimistic assignment versions and idempotency keys; corrupt storage fails closed.
- No vault/configuration changes, live service restarts, Discord messages or paid calls.
- Preserve all pre-existing unrelated working-tree changes; do not commit/push them.

## Review focus

1. Lost response/retry must not create another mutation: exact-body idempotency plus changed-key-payload conflict tests.
2. Two stale writes must not overwrite each other: version checks under an exclusive cross-process lock.
3. Secretary drafts may change while the page is open: fresh task membership/snapshot check; stable source identity survives new draft IDs.
4. Partial writes/corrupt state must not become empty successful state: atomic immutable commits, strict replay validation and explicit stopped-service recovery.
5. Polling must not overwrite a newer saved assignment: client merges by task identity and version; date/auth transitions clear private assignment state.

## Task 1: Assignment journal and domain service

Create `src/hogwarts/assignments.ts` and `tests/hogwarts-assignments.test.ts`.

Interfaces: `assignTask(command, dependencies)`, `assignmentsForSnapshot(snapshot, directory)`, `resetAssignmentLock(directory)`. Command contains exact task/snapshot identity, assignee, expected assignment version, date and idempotency key. Allowed assignees: owner, Hermione, Harry, Cedric, or null.

- [x] Write failing tests for persistence/re-read, draft identity mapping, concurrent CAS, idempotent retries, stale snapshots, missing tasks and corrupt journal.
- [x] Run tests and confirm expected red state.
- [x] Implement private append-only commits published atomically under an exclusive lock. Each commit includes sequence, normalized command hash, task identity, assignment version, assignee, timestamp and unavailable execution state. Store no task text.
- [x] Pass focused tests. An abandoned lock fails closed; provide explicit reset after Hub is stopped.

## Task 2: Authenticated mutation and Today projection

Create `src/hogwarts/assignment-handler.ts`, `app/api/hogwarts/assignments/route.ts`; extend `app/api/hogwarts/today/route.ts`.

Produces a bounded strict JSON mutation, using local owner access only; hosted deployment cannot execute it. Today returns assignment records only for tasks in its normalized snapshot.

- [x] Write failing tests for missing owner, foreign Origin, hosted writes, malformed/oversized body and domain conflict mapping using fake dependencies.
- [x] Implement handler factory for isolated boundary testing and real route registration.
- [x] Pass boundary tests and both TypeScript checks.

## Task 3: Assignment controls and preview

Create a focused React assignment control and add per-task assignment state to Today. Add a pure version-aware client merge helper.

- [x] Test old polling responses cannot regress assignment state.
- [x] Implement labeled assignee selection, explicit save, per-task pending/error feedback, safe retry keys and disabled saving for stale/unavailable live plans.
- [x] Preview allows transient assignments only and labels them simulated. Preserve the three-character room; Harry/Cedric are role options, not running agents.
- [x] Verify narrow-screen rendering and build. Confirm no source/reminder/execution side effects.

## Task 4: Verification, review and documentation

- [x] Run full Hub tests, both TypeScript configurations and production build.
- [x] Fresh-context review; fix material findings with regression tests.
- [x] Update setup/verification docs, scope notes and ledger. Keep live integration opt-in.

## Execution ledger

- Ruling: the owner asked to proceed to the next increment under the already-approved design; no new product-level authority or execution capability is introduced.
- Ruling: use immutable JSON commit files rather than add a database dependency. Single-host writer is serialized with an exclusive file lock; incomplete temporary files are ignored and published commit corruption blocks access. Record storage errors explicitly rather than reset data.
- Pre-flight: Task 1 produces normalized assignment types; Task 2 projects only current plan records; Task 3 must merge records by identity/version, not arrival time.
- Task1: complete. Immutable local journal, stable identity, history, retry/CAS and recovery checks pass.
- Task2: complete. Local-only owner-authorized mutation and current-plan projection verified; malformed/oversized requests, conflicts and private-error handling covered.
- Task3: complete. Assignment controls and transient preview implemented. Fixed the reviewed stale-empty-poll race with explicit plan membership and identity/version merge tests.
- Task4: complete. Full Hub suite61/61; both TypeScript checks and production build pass; desktop/phone reduced-motion screenshots inspected. Fresh review reports no important remaining findings.
- References cloned before continuing at the owner request: Dev-Labs84de86c and munder-difflin6f1ed60. Source inventory: docs/HOGWARTS-REFERENCE-SOURCES.md.
- Live pairing and account/service changes were not performed; Secretary source was unchanged in this increment.
