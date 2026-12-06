# Fixed development check registry

- [x] Use one controller-owned catalog for the four proposed check IDs and their fixed Node argument lists.
- [x] Bind a check review to the exact candidate, development review, Node digest, dependency and support bundle references, and required config hashes.
- [x] Require the owner decision on the exact digest and reverify the inputs and authority before issuing a registration receipt.
- [x] Implement and verify private support and dependency bundle publication and the check-input verifier with disposable Windows fixtures.
- [x] Prepare a reproducible inventory of real installed inputs for the focused attention check. [Inventory review](../../HOGWARTS-ATTENTION-CHECK-INVENTORY-REVIEW.md)
- [x] Publish the approved supporting source and flattened toolchain bundles for the focused attention check.
- [x] Implement private durable storage for candidate-bound check registrations.
- [x] Assemble fresh private check roots from the saved registration, exact candidate and both pinned bundles.
- [ ] Save the first live registration after candidate review and approval. Prepare the other check bundles as needed.
- [x] Build the focused check runner and verify its Windows containment and outcomes with disposable inputs.
- [x] Connect the patch bridge and focused check runner to the admitted Development worker controller.
- [x] Connect the Codex Development transport to the admitted controller and persist proposed change sets with check evidence in disposable fixtures.
- [ ] Connect the sealed-snapshot scope and launch review to production dispatch, then verify a live candidate's check outcomes.

## Admitted Development check integration

1. Bind the controller entry point to a running Development reservation, its native session reference and fence, and the `read_files`, `edit_files` and `run_tests` grant.
2. Stage one candidate from the run's journaled patches and prepare its fixed check review. Retain the candidate identity while the owner reviews its registration.
3. Revalidate the exact registration and active reservation before executing. Prevent duplicate execution, propagate cancellation and retain unconfirmed termination for lease recovery.
4. Verify the handoff and refusal paths with disposable fixtures. Production adapter transport and durable change-set publication remain separate implementation steps.

`executeDevelopmentWorker` uses the shared office lease and gives its check controller the active ledger fence, native session reference and cancellation signal. Model and check shutdown both have to confirm termination before the office releases the worker. The controller stages one patch-backed candidate, reuses its review for an exact retry, verifies the private registration before dispatch and guards against duplicate execution. Revocation suppresses outputs. An unconfirmed result leaves the worker locked for recovery and retains the native control manifest path when available.

Windows verification passed all 376 Hub tests and both TypeScript configurations. The disposable patch fixture exercised the real candidate and registration ports up to refusal of an absent receipt. The lease fixture verified that an unconfirmed check keeps the lock after the model reports it has stopped. The live ledger was idle at revision 70.

## Native Development adapter

Reuse the pinned Codex control session, native process supervision and usage accounting. Keep the Research entry point scoped to reads. The Development entry point exposes three brokered operations: read an approved input, propose one immutable replacement for an editable file, and request the fixed attention check. The controller selects the patch receipts and resolves an owner-approved registration for the exact candidate. Completion uses the controller's check evidence and confirmed native termination to publish a proposed change set. First prove the protocol and the private artifact path with disposable fixtures. A live launch still needs its exact task, source, account, executable and approval review.

The disposable transport fixture used the real worker lease, run ledger and SQLite artifact store. It exercised a read-only input, arbitrary-command refusal, pending and approved check registration, duplicate delivery and artifact publication after native stop evidence. The artifact fixture verified session and termination binding, refusal of altered check logs, exact retry and cross-run denial.

All 378 Hub tests passed on Windows, with zero failures or skips. Both TypeScript configurations passed.

The live ledger was idle at revision 70. The Research control transport and artifact store source changed, so a future live launch needs fresh controller proof. The [owner review draft](2026-11-18-native-development-input-review.md#owner-review-for-the-first-live-pilot) records the decisions for the selected sealed reproduction.

The catalog covers the focused attention tests, core TypeScript, web TypeScript and production build. A caller supplies an ID and candidate references. Command lines, arguments, working directory policy and allowed environment come from the controller. The draft specifies read-only source, denied network, private temporary storage, and bounded timeout, output and scratch requirements. Those requirements are for the future runner to enforce.

The registration function accepts evidence from a trusted input verifier, checks the required supporting config inventory, and binds it to the owner-reviewed digest. The focused attention check has published bundles and still awaits a candidate-bound registration. The five-file baseline alone cannot run these checks.

Seven focused registry, development-review and handoff tests and both TypeScript configurations passed. Fixtures cover exact command resolution, override rejection, missing support, changed input hashes and revoked authorization.

## Private bundle verifier

`development-check-bundles.ts` publishes only the explicitly reviewed inventory from a prepared owner-private directory. It allows supporting source and named config files separately from the flattened dependency tree and pinned `runtime/node.exe`. It verifies exact sizes and hashes with bounded reads, checks directory names and refuses links, hidden environment files and source overlap. The private store is outside the checkout and incomplete stages are retained for recovery.

The registry's input verifier revalidates the candidate and both content-addressed bundles and requires the selected tool's pinned entry file. It checks file and directory identity again after reading the full inventory. Complete dependency resolution and actual command execution require later contained checks. The disposable fixture uses synthetic tool bytes to verify custody and detects Node tampering.

Final verification on November 19: eight focused Windows tests and both TypeScript configurations passed.

## Durable registration receipts

The controller can save a check receipt outside the checkout after verifying the reviewed digest and current authority. Publication uses a synced temporary file and exclusive link, so an existing receipt cannot be overwritten. Reopening requires a current candidate and input verification, matching receipt bytes, and current authorization. The receipt records registration only. It carries no execution capability.

The disposable Windows fixture verifies reopen, exact retry, denial, changed toolchain pins and corrupt receipt refusal. A live development candidate and its approved registration are still pending.

## Private check root staging

The controller reopens the exact registration with current authority before copying. It creates an owner/SYSTEM-only Windows directory, rejects Windows path collisions, and copies only the candidate and two registered bundle inventories. Each file is independently written and hashed. The controller then reopens the registration again, verifies the complete staged file tree, and checks approval before returning the staging result.

Staging returns `runnable: false`. A failed copy can leave a private staging directory for recovery. The runner still needs OS-enforced read-only inputs, network denial, bounded scratch and output, and confirmed process-tree cleanup. The staging fixture uses synthetic inputs and does not launch Node from the check root.

Seven focused Windows tests and both TypeScript configurations passed on November 19. The staging fixture verifies the exact inventory and hashes, preservation of the candidate bytes, rejection before staging without a receipt or approval, revocation during staging, and refusal after a toolchain change.

## Focused check runner

The focused registration binds the desktop Codex launcher digest and a fixed Node command. The controller stages the registered candidate and both bundles, prepares a private MXC home and starts the command in a Windows Job Object. The caller supplies current execution authority and the admitted worker's revocation signal. The runner bounds combined stdout and stderr at 256 KiB, returns a digest of the outcome and captured output, and requires native zero-active proof. Unconfirmed termination retains a control manifest for recovery. Publication and lease recovery belong to the admitted worker.

The command uses Node's native TypeScript transform and pins the supporting Zod entry. The `tsx` invocation stalled in the disposable sandbox. The native transform ran the seven existing attention tests in the checkout and ran a synthetic TypeScript test with Zod inside MXC. The revised focused check sets a zero-byte worker scratch budget. Both the requested scratch path and the effective MXC temporary directory denied synthetic writes. The change to the command, toolchain entry and scratch budget requires a registration against the new review digest. The existing published bundles contain the required inputs.

The [disposable probe](../../../scripts/hogwarts-check-sandbox-probe.ts) verified permitted staged reads, denied writes to the staged input and scratch, denied reads of the private control fixture, dropped a synthetic ambient environment variable, and rejected a connection to an active loopback listener. It observed genuine exit codes 0 and 1, cancellation at the combined output cap, and timeout with confirmed disappearance of a detached child. Every completed case reported zero active processes. The probe used a synthetic test in the fixed command's path and a fresh CLI home.

Final verification passed all 372 Hub tests, both TypeScript configurations and the standalone probe type check.

The runner is connected to the Development controller and native Codex transport. Production dispatch, the first live registration, live check evidence and independent QA remain open. A future research launch must refresh its controller proof.

## Codex update

On November 19, PowerShell resolved Codex CLI `0.170.0`. Hub remained configured for the desktop package's native CLI `0.169.0-alpha.11.1`, SHA-256 `094d4db493de22025712cc5963854e7654b7c97f4cee795e3e986270a0f4f6b4`.

The updated npm installation's native executable, SHA-256 `8d06dc231dba649c7d48d3eecab239c452a1ac498c41dd6492a6f301b90a22ce`, passed the disposable no-model control-plane check with empty stderr and zero active processes at cleanup. Evidence is under `data/diagnostics/codex-control-fb7fc520-5d8b-4e27-817b-2f87837e39f4`. Switching Hub would change its executable pin. A live launch with that binary needs fresh candidate-specific containment proof and launch approval.
