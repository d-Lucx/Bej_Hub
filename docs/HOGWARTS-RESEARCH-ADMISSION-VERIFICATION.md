# Research admission and durable results — 2026-11-17

The controller now has a research-only Codex adapter connecting the existing native Job Object handle and bounded stdio RPC to authoritative single-worker admission. It remains a private dependency interface, without a live registry declaration, HTTP dispatch route or enabled model worker.

## Admission and execution

The ledger reserves the run before native preparation. Preparation establishes the actual process identity, compatible control plane, explicitly pinned model/cwd and fresh ephemeral thread, then persists session evidence. Native/session preparation runs outside the project lock. Fresh authorization and durable `start_run` precede release of the synchronous model-turn gate. Cancellation during preparation cannot admit a turn.

This first adapter accepts research with exactly `read_files`, explicit observational budgets and at most six minutes. The parent allocation and office-wide worker remain authoritative. Token totals come from CLI reports without counting cached/reasoning components twice; initial unavailable totals remain null. Final completion requires a real reported total, and subscription dollar cost remains null. Admission and adapter use a shared monotonic clock so preparation/publication cannot understate elapsed time.

Tool calls bind the actual session/turn/call identity and pass controller-held credentials to the existing scoped read broker. A durable private result receipt precedes delivery of bytes. Read-only retries reauthorize and rerun broker validation; other RPC users retain completed-effect caching. Unexpected execution tools, changed session/model, malformed counters, authority loss and missing evidence fail closed. Native zero-active proof is required before a proposed research artifact can settle the run. Separate QA is not supplied by this adapter.

## Transactional private artifact store

`execution-artifact-store.ts` uses SQLite WAL with synchronous FULL. One transaction holds content, strict scoped evidence, publication metadata and idempotent read-result receipts. Exact RunStart binding includes the approval/profile/input revisions through its digest. Proposed research manifests never approve their producer or complete a project brief.

Content/reference hashes, size limits, the immutable run output cap, quotas, canonical ancestors, symlinks/hardlinks and final authorization are checked. File/directory identity is compared across database access. Committed records with missing or corrupted dependencies refuse replay; retries do not silently rebuild damaged evidence. A failed transaction exposes no partial object/manifest. A revoked final return may leave private committed data but returns no reference. Unknown nonempty layouts and damaged established schemas are refused rather than reset.

This is a controller-owned private directory that the eventual worker profile must deny. Checks detect links and observed replacement; they do not make mutable owner-writable storage safe against a hostile process with the same Windows account and concurrent replacement privileges. Native evidence publication validates the supplied facts and binding; it does not independently authenticate a fabricated caller. Trusted controller assembly remains required.

## Review and validation

Independent reviews identified and fixed exact-run scope binding, damaged retry reconstruction, nontransactional publication, premature first-token cancellation, understated elapsed time and termination delayed behind polling. Regressions cover these cases, same-batch notifications, stalled termination, final read revocation, hardlinked storage, output limits and transactional interruption. An actual lease with fake contained RPC verifies delayed initial telemetry and publication time settlement through an isolated migrated ledger.

Final parent verification: **302/302 full Hub tests pass**, zero failures/skips; core and web TypeScript configurations and strict standalone readiness/job-probe/Discord CLI types pass. Independent adapter/RPC/lease review passed its 50-test snapshot; the final strict-request regression is included in the parent full suite. No UI/routes changed, so the prior recorded production build remains the build evidence. Read-only inspection confirms actual ledger revision 0, zero parents/runs, null activeRunId, no worker lock and no production artifact directory. Tests use isolated temporary stores and synthetic process/model ports. Host execution is required for native Windows pipe and junction fixtures; sandbox fixture denials do not indicate live worker acceptance.

## Remaining launch work

- Assemble a controller-owned pinned launch registry: executable/config/model/account context, fresh authenticated CLI home, exact input/profile/grant digests and evidence authority.
- Verify that the authentication/provider handoff preserves the selected filesystem/network boundary without exposing account/control material to model tools. No actual credentials were copied in this increment.
- Review the concrete operator launch package, then obtain the already-requested exact launch approval before a real model turn.
- Implement restricted development/check execution and fresh sequential QA; verify actual usage, timeout/cancel/restart recovery and lifecycle evidence using the selected pilot.

No model turn, live grant/run/budget, production artifact store, vault/Outlook edit, Discord message, service restart, commit, push or deployment was performed for this increment. Existing actual execution data remains separate from all fixtures.
