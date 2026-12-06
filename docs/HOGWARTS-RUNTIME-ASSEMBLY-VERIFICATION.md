# Assembled research runtime — 2026-11-17

## Delivered

`createCodexResearchRuntime` in `codex-research-runtime.ts` connects the existing pinned native launch, research-only Codex adapter, sealed-input read broker, transactional artifact store and authoritative single-worker lease. Its controller-only interface exposes just `review` and one-use `execute`. It adds no HTTP dispatch, scheduler, service startup or globally enabled live adapter.

The runtime closes over one immutable RunStart, parent allocation, profile/adapter identity and exact brief (`briefRef` binds the canonical JSON string digest through `ledgerDigest`). Its inputs root must be the verified sealed workspace's `inputs` directory. Review checks current project approval, repository/task/input revisions, vault exclusions and complete snapshot integrity before returning the pinned launch review. Model-readable roots cannot be substituted with the source repository or an arbitrary directory.

Execution requires a trusted synchronous registration check for that exact run and launch digest. That controller port must authenticate the human's launch approval, actual profile/adapter identity and current native/MXC probe evidence; passing a digest or supplying JSON is not authority. A production registry/journal implementation and operator approval package are still required before calling this with actual credentials.

The existing lease reserves before preparation. Outside the project lock, the runtime rechecks scope and prepares the exact fresh CLI home, then starts the native job through the existing adapter. Native/session evidence is persisted before durable running admission and release of the model gate. A private random broker credential and short-lived grant are minted internally and never returned or included in the model brief. Every broker lookup requires the exact active running ledger record/session and current registration; source/input/approval checks remain owned by the existing broker. Native completion disables broker access. Controller completion/failure closes the runtime and invalidates the credential/grant.

Private store authorization accepts only current reserved/running scope with matching project/approval/input/RunStart identities. Confirmed native termination precedes research artifact publication and final measured settlement. The result is a proposed research manifest, not owner completion or passed QA. Project planning/source/reminder states remain separate.

## Verification scope

Five meaningful integration cases use real isolated project journals, bound approvals, sealed snapshots, read broker, migrated SQLite run ledger and artifact database. Only the native process handle and Codex RPC replies are simulated; all authentication bytes are synthetic. Private disposable directories sit outside the unsuitable shared Temp ancestry and are removed after each fixture.

- Success asserts reserved state before native start, running state before the simulated model call, actual selected snapshot delivery, durable proposed artifact/read-back, reported tokens once, unknown subscription cost, one native stop, one-use execution and unchanged project planning state.
- Denial asserts no exact registration approval creates no reservation/credential directory/process, and mismatched brief, input root or registered identity refuses.
- Revocation during native preparation prevents model execution, stops the simulated process, preserves unknown ledger evidence and leaves the original authentication source unchanged.

Independent review found a missing migration assertion in the runtime authority path: a removed migration marker still permitted tool delivery until the lease checked again. The regression was observed releasing selected bytes before the fix. Both full scope verification and active-run lookup now assert current migration evidence; the regression passes with no content and retained blocking worker/run evidence. A second output-time regression revokes registration after the read receipt commits, verifies zero private delivery, and verifies no research artifact. Migration corruption can prevent even an unknown-state write, so the still-active durable record and retained worker lock require explicit recovery rather than invented settlement.

The requested unfinished review subagent completed its re-review and independently passed all5 integration cases across its runs, with no remaining important findings. Final parent verification: **318/318 full host tests pass**, zero failures/skips; core/web and strict standalone CLI type checks pass. Actual production ledger inspection confirms revision0, zero parents/runs, null activeRunId and no worker lock. UI/routes did not change; the prior recorded production build remains build evidence. No actual authentication source was copied or provider/model called. No production project/task/approval/run/budget, vault/Outlook record, Discord message, service lifecycle, commit, push or deployment changed.

## Remaining live gates

Implement and verify the persistent controller registry/owner launch approval journal against exact executable/config/profile/account/run/input digests and fresh native/MXC evidence. Allocate/review the real selected task and scope without altering unrelated work. Assemble the owner-requested concrete launch package before actual credential staging or model execution.

Then verify real account/model access, provider authentication/refresh and the complete selected profile using the approved package. This runtime supports only the first bounded research stage; development/check execution, fresh sequential QA, multi-stage parent allocation and actual timeout/cancel/crash/restart recovery remain later acceptance gates. The default browser/Discord runtime-unavailable status is not changed by importing this private module.
