# Approved snapshot read broker

> Execute inline using superpowers:executing-plans; one fresh independent final review.

**Goal:** Implement a controller-only read-file broker that releases only the requested approved snapshot bytes to an authenticated, currently authorized synthetic session. No worker/transport is enabled.

**Spec:** Master prompt §6 data boundary; runtime contracts tool/secret broker and admission; previous sealed-input baseline increment. User requested the next implementation.

**Architecture:** Extend exact-tree snapshot inspection to optionally retain one requested file's already-verified handle bytes. Add a broker accepting the existing strict `ToolRequest` envelope and an out-of-band session credential. A required trusted controller resolver supplies current session/run/role/approval/workspace authority; it is never a field in the worker request. Under the existing project authorization lock, check active bound approval, policy, scope, current task/inputs/vault exclusions and exact workspace integrity. Recheck authoritative state/session/expiry before releasing bytes. No verify-then-reopen path. No generic file path, write, shell or network operation.

**Constraints and rulings:**

- Preserve mixed checkout/current services; use synthetic fixtures only, no actual approval or vault/model calls.
- Research/development/QA may read only when policy includes `read_files`; no role implies extra tools.
- Internal session grants have controller-supplied identities, active run state and a maximum ten-minute lifetime within the owner approval expiry. This is a conservative controller contract, not a live authenticated process/transport implementation.
- Return bytes only to the private controller caller; failures contain bounded codes and correlation IDs, no credentials, contents or native paths. No HTTP/Discord/UI consumer.
- The internal read reply is not a durable `ToolResult` event: private result-object publication, request deduplication, usage accounting and run/inbox/outbox transactions await the authoritative run ledger. Every read retry reauthenticates and revalidates; never cache successful bytes across revocation.
- File handles, digest checks and local locks do not replace OS isolation against an unrestricted process. Live Codex remains disabled.

## Tasks

- [x] RED tests: authorized exact read; unknown/foreign/stopped sessions before storage; forged paths/roles/operations; wrong grant/file/digest/policy; expired/revoked/stale scope; corrupt/linked snapshots; revocation/expiry during a read; no cached replay.
- [x] Add `readExecutionWorkspaceFile` using the same complete-tree inspection and captured file handle, with integrity checked before bytes are returned.
- [x] Add `execution-read-broker.ts` for strict request/grant validation, controller authority lookup, shared-lock freshness checks and safe private replies.
- [x] Full/focused tests, core/web types, final fresh review; evidence/contracts/checklist/changelog updates. No UI/route change, so no production rebuild solely for this module.

## Ledger

Baseline: 161 passing Hub tests and both type checks. Prior production build/approval browser checks remain their recorded results. The checklist encoding is repaired; all documentation I/O must explicitly use UTF-8. Broker transport authentication, live run registry and durable tool-result transactions remain unimplemented; this core requires trusted injected controller authority and is exercised only synthetically.

Implementation: strict existing request envelope plus controller-only grant resolution and snapshot file IDs; current owner/project/task/policy/vault checks under the existing authorization lock. Full-tree snapshot reads retain only the requested file from successful handle verification. Final authority refresh prevents stale output; no raw/native errors, credentials or contents in denial replies. No approval or live session minted.

Tests: observed missing-module RED, then a mismatched controller approval project RED; the latter now explicitly checks approval project/task identities. Actual snapshot inode-targeted revocation and final lookup expiry/change cases pass. Later path replacement cannot substitute unapproved bytes and the next read refuses corruption. All 173 Hub tests pass with zero skips/failures, both type checks and tracked whitespace check pass. Fresh independent scoped review found no findings or deferred minors, independently passing all 12 broker tests. Production build not repeated for this controller-only/no-route increment.

Closeout: evidence/contracts/checklist/changelog updated with explicit UTF-8 I/O and no suspicious characters in the checklist. No actual approvals, sessions, snapshots, model/provider calls, external changes or running-service operations were performed. The next broker increment needs separately confined change workspaces and digest-checked patch proposals; it must not enable unrestricted file/shell access.
