# Private development workspace preparation

- [x] Bind candidate preparation to the exact development input review, sealed workspace, original file hashes and proposed replacement hashes.
- [x] Publish a private candidate tree with an exact file manifest, bounded file sizes and authority checks before and after staging.
- [x] Verify disposable Windows fixtures for clean, current, denied and tampered workspace cases.
- [x] Connect workspace preparation to an approved development run and the durable patch proposal journal through a controller-only bridge.
- [x] Bind the bridge to the admitted Development controller's active ledger record and current run grant.
- [ ] Expose the controller through the native Codex Development adapter and exercise it with the approved pilot.
- [x] Add the [fixed check registry and exact registration review](2026-11-18-fixed-development-check-registry.md).
- [x] Provision the focused check bundles and verify the Windows process, filesystem and network boundaries with disposable inputs.

The controller prepares a new candidate from the verified sealed files. Each replacement must target a proposed editable path and carry the original file hash. A private authorization callback sees the exact review and resulting file hashes. Publication preserves the sealed inputs and the working checkout. Staging files and the candidate receipt are controller evidence. They do not grant a worker filesystem access. Incomplete staging is kept for explicit recovery.

The fixture tests verify that a later checkout edit is never copied in place of the sealed baseline. They also verify that a read-only path, stale hash, unknown path and unapproved request cannot publish a candidate, and that post-publication tampering is refused. Fourteen focused tests and both TypeScript checks passed on Windows. This increment added no route or UI and did not stage a live candidate.

## Durable patch bridge

`stageRecordedDevelopmentPatches` resolves an explicit set of patch references in the active, running Development run. It checks the live run grant before reading patch content. It matches the development manifest and sealed workspace, verifies that the baseline files match the review, and compares the patch envelope to its durable receipt. An orphaned object, duplicate file choice, stale file hash, read-only path or inactive run cannot stage.

The candidate stores the producing run digest and selected request/patch references in `revision.json`. The controller rechecks the run and selected receipts during publication, while unrelated ledger updates such as usage can continue. The bridge creates only private candidate files, preserving the checkout and sealed snapshots. A disposable integration fixture exercises the journal transition and actual staged bytes. Thirty focused tests and both TypeScript checks passed. No live candidate or development run was started.
