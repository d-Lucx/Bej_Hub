# Finish Phase 1 implementation plan

> **For agentic workers:** Use superpowers:subagent-driven-development for independent implementation tasks with scoped review, then a fresh whole-change review. Keep the shared ledger current.

**Goal:** Finish remaining planning coordination code and prepare/perform approved live acceptance without enabling Phase 2 execution.

**Architecture:** Extend the existing project journal and Secretary deterministic planner; derive briefing/linkage from saved records. Reuse existing Secretary review/approval screens. No second scheduler, task source or credential authority.

**Tech stack:** TypeScript/Zod/React/Next, Python/FastAPI/SQLite, existing node:test/unittest and synthetic browser checks.

**Spec:** [Phase 1 finish](../specs/2026-11-16-hogwarts-phase-one-finish.md).

## Constraints and review focus

Preserve separate work/QA/approval/reminder/source statuses, owner authorization, fixed loopback routes, private context and existing journals. No automatic purchases, cloud inference, real agent runs, vault migration, live messages or source/external writes. Reuse current checkout. Focus on dependency cycles/reopened prerequisites; fixed-block collisions/capacity; stale source/preview races; duplicate import linkage; offline vs completed semantics; leaked task/source details; approval side effects.

- [x] Task 1: Project coordination domain, tests and standalone controls; dependency/approval/completion guards. Scoped independent review.
- [x] Task 2: Secretary locked commitments, explicit snapshot metadata and regression tests. Scoped independent review; important old-draft reflow issue reproduced, fixed and re-reviewed.
- [x] Task 3: Existing source/Outlook review handoff and owner-constrained Discord read command; no live registration or sends. Scoped independent review.
- [x] Task 4: Integrate coordination UI, identity/assignment/manual-evidence projection and daily briefing/carryover/conflict views; RED→GREEN tests.
- [x] Task 5: Full Hub and Secretary checks, types/build and synthetic browser checks, fresh final review, checklist/changelog/evidence updates.
- [x] Task 6a: Prepare concrete live setup/acceptance package and record owner selection of a dedicated test task. No setup actions executed.
- [x] Task 6b: Obtain exact setup/time/closeout approvals and execute the authorized daytime pairing/restart/reminder workflow, recording failures and remaining blockers honestly. This checked task is the approved daytime run, not full Phase 1 release acceptance.

## Ledger

2026-11-16: Started from 104 passing Hub tests and existing outcome implementation. Owner asked to finish Phase 1. Ruling: implement all remaining reversible code first; real run/artifact linkage stays Phase 2, and optional human teammate expansion stays deferred because initial access is owner-only. A live acceptance checkbox requires live evidence, not additional mocks.

Tasks 1/3: independent review approved; 34 related tests passed. Task 2 fix round 1/5: important stale older-plan reflow bypass reproduced RED, fixed under persistence lock, all 7 route tests passed on independent re-review; 0 important issues remain. No commits were created in the shared mixed working trees.

Final verification: 125 Hub tests pass; both TypeScript configs and production build pass. Secretary Python 223 run/3 skipped/no failures; frontend 116 tests and build pass. Fresh whole-change review found no important issues (19 focused tests) and approved the date-isolation follow-up (6 tests). Synthetic browser at 1440px/390px passes with no live API calls or exceptions. Phone styling reviewed and adjusted; final screenshots inspected. See [evidence](../../HOGWARTS-PHASE-ONE-FINISH-VERIFICATION.md).

Earlier pre-setup checkpoint (superseded by the final daytime acceptance below): confirmed vault mismatch, existing target directory, 4 saved plans, 32 historical reminder records (none pending), 8 owned calendar records. Only metadata/counts inspected. Owner selected the dedicated acceptance task. [Setup/acceptance package](../../HOGWARTS-PHASE-ONE-LIVE-ACCEPTANCE.md) was prepared for required approval; no live steps had been executed at that checkpoint.

Earlier live checkpoint (superseded below): owner approved setup/vault/grants; backed up, configured new vault/namespace, paired browser/bridge, created dedicated task, verified live plan/assignment/import and pre-arm restart persistence. The first exact reminder (09:30 Manila) was missed with zero attempts when a separately reviewed restart could not execute due to approval-review usage failure. Service restored on continuation. Owner approved moving only the test task to 12:55–13:00 Manila (21:55–22:00 Denver); at that checkpoint the replacement was armed and delivery watch was active. Actual results follow.

Final daytime acceptance: 12:55 sent once/one attempt; owner was unsure and requested 13:00 Manila. A distinct, explicitly labeled repeat task preserved the sent-task deduplication guard. That repeat was sent once/one attempt and **owner confirmed seeing it**. A single stop/outage/recovery operation verified real stale view, reconnect, assignment persistence and no duplicate after exact request replay. Three read-only samples confirmed the repeat stayed sent once. Owner then approved the exact repeat-source checkbox change and Hub closeout; native byte backup, observed completion, spent-preview refusal and completed-source Outlook-preview refusal passed. No Outlook publication endpoint, model request or Discord send occurred. Task 6b's approved daytime run is complete; quiet-hour/laptop-offline, additional source concurrency/deletion, Outlook publication and Discord live-registration gates remain open in the master checklist.
