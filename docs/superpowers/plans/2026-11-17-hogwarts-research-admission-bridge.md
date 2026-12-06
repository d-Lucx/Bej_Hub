# Contained research session → admission → artifact bridge

> **For agentic workers:** use superpowers:subagent-driven-development with tests before code and independent review. Preserve unrelated edits; no commits or pushes.

**Goal:** connect the pinned contained Codex process and bounded RPC to the existing single-worker admission and private, durable result publication. No real model turn until an exact launch package is ready and owner-approved.

**Spec:** master prompt, `HOGWARTS-RUNTIME-CONTRACTS.md`, the selected `HOGWARTS-FIRST-LIVE-PILOT.md`, and the supervised-Codex plan.

## Decisions

- First adapter supports research with exactly read_files, an observational policy and at most six minutes. Refuse development/QA/edit/check rather than implying their runtime paths are ready. The selected pilot remains Research → Development → fresh QA; first-stage readiness does not close the whole pilot.
- Preserve one worker → project → SQLite ordering, durable reservation before process start, fresh authority and unknown retention. Add private start confirmation/admission hooks: confirm native process/session first, persist running state, then release the model-turn gate. No model call may race ahead of ledger start or use callback invocation alone as spawn evidence.
- Use installed CLI schemas, explicit current model and bej-worker profile, fresh ephemeral thread, fallback false, no remote environments/ambient context. Any unexpected session/profile/model/tool event cancels and preserves recovery.
- Tool requests enter the existing read broker with controller-owned run/session/grant identity. Publish private durable request/result evidence before a reply; retries and artifact reads reauthorize. No arbitrary command/URL/secret operation or cached stale output.
- Capture CLI-reported cumulative total tokens once; elapsed time comes from the controller. Subscription dollars remain unknown. Confirm complete job termination before proposing an artifact and settling. Missing or invalid process/storage/authority evidence never becomes success.
- Private artifact store publishes bounded integrity-checked bytes, metadata and receipts atomically using SQLite WAL/FULL; all refs bind run/project/task/input/task revision. Final authority failure preserves private orphans but returns no private reference. Only proposed artifacts; no producer-approved QA/completion.
- No credential copying, model invocation, actual task/approval/run mutation, service restart or Discord message during synthetic verification. Laptop readiness and later exact launch approval are already arranged; memory questions remain deferred.

## Tasks

- [x] Private artifact/evidence/read-result store, authorization and crash/replay/link/corruption tests. Parent owns implementation.
- [x] Existing admission start handshake plus controller-only research adapter, fake-contained-process/session/tool/artifact integration tests. Implementer owns execution-lease.ts, new codex-research-adapter.ts and related tests; parent supplies store independently.
- [x] Independent review, full host-context tests, core/web/CLI types; update checklist/changelog/runtime/evidence. No UI changes imply no new UI acceptance claim.
- [ ] Compose/review the operator launch package only after the complete adapter/config/authentication/evidence registry is verified. Until then keep live dispatch unavailable and distinguish remaining technical work from owner approval.

## Store interfaces supplied to the adapter

Controller dependency ports (never model or HTTP fields):

- `publishSession(facts: {processId:number;threadId:string;turnId:string|null;executableDigest:string;configurationDigest:string}): Promise<string>` returns bound evidence ref.
- `publishTermination(facts: {sessionRef:string;confirmed:true;activeProcesses:0;reason:string;exitCode:number}): Promise<string>` returns bound evidence ref.
- `publishReadResult(facts: {sessionRef:string;requestId:string;fileId:string;digest:string;content:Buffer|null;code?:string}): Promise<{reference:string;evidenceRef:string}>` publishes private content/result receipt, never a model-controlled path.
- `publishResearch(content:string): Promise<{reference:string;manifest:unknown}>` returns proposed bound artifact manifest ref.

All ports close over the validated immutable RunStart and current controller authority. Store exceptions must propagate to fail-closed adapter/accounting recovery; schemas/ref validation remain required at each boundary.

Verified 2026-11-17: 302/302 full host tests, zero skips/failures; core/web/strict standalone CLI types pass. Independent store and adapter reviews resolved material findings. Actual ledger revision 0, zero parents/runs, no worker lock or production artifact directory. [Evidence](../../HOGWARTS-RESEARCH-ADMISSION-VERIFICATION.md). Launch assembly remains a separate open task.
