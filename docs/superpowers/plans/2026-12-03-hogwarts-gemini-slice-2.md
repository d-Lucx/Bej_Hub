# Hogwarts Gemini Slice 2 Implementation Plan

**Goal**  Expose local owner task and agent controls and settle classified runner faults through the existing worker controller.

**Architecture**  Keep project and roster mutations in their existing revisioned stores. Use immutable vault lesson versions and the controller-only ledger for native termination and partial output evidence.

- [x] Verify real paired sessions, foreign-origin rejection, idempotency, and revision conflicts. Wire the App Router handlers to project, roster, vault, and runner authority.
- [x] Enforce the availability gate inside automatic worker admission. Keep manual planning and the existing single-worker gate.
- [x] Append scoped lesson supersessions and keep old versions out of normal agent reads and search.
- [x] Persist exact fault requests, capture bounded controller output, and settle only after confirmed process-tree termination. Verify stale requests, competing runs, unknown metrics, and unconfirmed termination.
- [x] Run focused verification and both TypeScript checks. Record evidence in the shared checklist and stop before Slice 3.

## Endpoint contracts

All mutations require the local owner cookie, same origin, a JSON body, and an `Idempotency-Key` header.

| Path below `/api/hogwarts/` | Version boundary |
| --- | --- |
| `comments`, `handoff`, `macros`, `macros/[id]`, `macros/[id]/run`, `agents/availability` | Project journal revision. Handoff also checks the saved assignee and invalidates affected execution approvals. |
| `agents/[id]/rest` | Roster revision. Rest persists its timestamp for display as simulated stamina. |
| `memory/[id]/undo` | Exact current lesson version, digest, and registered agent/project scope. Undo appends a tombstone and preserves prior versions. |
| `runner/failure` | Exact run ledger revision, run ID, and lease fence. The owner request returns 202 while the controller handles native termination. |

Codex app-server context-window and rate-limit codes remain distinct from quota errors. The controller also classifies its output cap as truncation and saves bounded agent text and allowed event names in private evidence. [Codex protocol schema](https://github.com/openai/codex/blob/main/codex-rs/app-server-protocol/schema/json/v2/ErrorNotification.json)

## Verification

- All 157 focused tests passed on the Windows host across owner API, project and agent journals, single-worker admission, controller transport, fault evidence, execution inputs, ledger recovery, and vault lesson history. The sandbox denied some disposable ACL and junction fixtures and could not verify native no-model termination. The host rerun exercised those fixtures and verified the corrected lock-retention regression for lost migration evidence.
- Core and web TypeScript checks passed.
- Fault integration tests verified HTTP 409 for stale revisions, mismatched fences, and a competing launch. Controller tests verified unknown usage, partial output retention, and a retained reservation when native termination is unconfirmed.
- Fixture results cover synthetic provider traffic and disposable Windows no-model processes. Live Windows ConPTY Codex spawning, Secretary daemon IPC, direct Obsidian filesystem sync, Outlook batch writes, and Discord.js token delivery remain open.
