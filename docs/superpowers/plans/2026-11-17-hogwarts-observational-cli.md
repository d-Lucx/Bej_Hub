# Observational Codex CLI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans task by task.

**Goal:** Apply the owner's explicit Munder/Dev-Labs observational-budget decision while preserving truthful CLI and OS capability gates.

**Architecture:** Extend exact bound policies and the existing ledger/admission path; no alternate scheduler. New observational grants use reported usage and advisory thresholds, hardStop false. Historical missing fields remain strict and serialize unchanged. Native MXC must pass actual denial/termination probes before live dispatch.

**Tech Stack:** Existing TypeScript, Zod, SQLite, Next/React and pinned Windows Codex CLI 0.166.0; no dependency install.

**Spec:** `docs/superpowers/specs/2026-11-17-hogwarts-cli-observational-budget-design.md`. The owner explicitly chose CLI-style observational controls during this turn; implementation remains within that instruction.

## Global constraints

- Preserve mixed edits, old approvals, ledger evidence and the existing worker → project → SQLite lock order; no commits/pushes.
- No new API key, paid fallback, purchase, vault/Discord/Outlook action or service restart.
- Numeric token/USD thresholds are observations, not pre-request caps; unknowns stay unknown. Time, scope, authorization and process uncertainty still enforce stops/recovery.
- All real capability flags derive from current probes, never from a worker/browser declaration.

## Review focus

- Missing policy fields must not change stored digests or silently weaken legacy approvals.
- Cumulative samples, unknown fields and retries must not reset/double-charge observations or manufacture zero cost.
- Observational overruns must continue with hardStop false, and explicit hardStop true must request stop only from actual observations.
- Parent mode and thresholds cannot be changed by a new attempt/approval.
- Declared CLI flags/startup success alone cannot mark filesystem/network/tree guarantees verified.

## Task 1: policy, observation and existing admission

Files: `execution-policy.ts`, `runtime-protocol.ts`, `run-ledger-contracts.ts`, `execution-lease.ts`, new focused observational-budget tests.

- [x] Write failing tests for opt-in policy/default false, unchanged legacy parse/digest, cumulative overrun advisory versus explicit stop, partial/unknown reported usage, immutable parent mode and legacy strict rejection.
- [x] Implement explicit optional observational policy, truthful partial CLI telemetry and ledger/accounting transitions under the existing worker. Keep hard elapsed boundary and uncertain termination unchanged.
- [x] Run focused tests and types; independent spec/quality review found three issues, fixed with regressions. Controller repeated 255 tests/types/build; fresh final reviewer unavailable due tool thread limit.

## Task 2: approval UI

Files: `app/hogwarts/execution-controls.tsx`, approval UI tests. Read bundled Next documentation and requested frontend skills.

- [x] Add clear observational threshold/default hardStop-off controls; bind settings into previews and recorded grants. Keep old strict grant copy accurate.
- [x] Run approval rendering/schema-binding tests, full suite, both types and production build. Live browser submission acceptance remains unclaimed.

## Task 3: no-model native readiness

- [x] Create controller-only pinned probe/evidence boundary after tests establish denied/success expectations; actual probes use disposable canaries only, never real vault contents.
- [x] Verify narrow no-model MXC canaries: allowed/denied read/write, junction escape, controlled IPv4 loopback denial and prompt foreground-descendant disappearance, without fallback.
- [ ] Implement and independently test full Codex driver cancellation/crash/restart and registered toolchain confinement; canary disappearance is not that guarantee.
- [x] Record capabilities honestly; no real run without exact model/task/file approval and verified authentication/process/artifact bridge.

## Task 4: progress evidence

- [x] Update master prompt/checklist to reflect the owner's superseding budget decision, changelog, runtime contracts and source-audit evidence; keep live gates unchecked until observed.
- [x] Record completed work, actual verification, independent review and remaining exact launch setup.

Ruling: the owner's explicit CLI/observational instruction supersedes earlier strict provider-budget requirements for new grants; legacy meanings stay unchanged. Native startup/diagnostic results are insufficient to enable the missing live driver. No actual approval/run was created just to satisfy a checklist.
