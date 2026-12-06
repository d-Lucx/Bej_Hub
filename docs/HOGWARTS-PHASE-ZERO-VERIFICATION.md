# Phase 0 completion evidence — November 16, 2026

Follow-up: the dependency warning described below was subsequently remediated by upgrading Next.js to 16.4.6. See [security patch verification](HOGWARTS-SECURITY-PATCH-VERIFICATION.md) for fresh advisory, test, type and build results. The phase-0 results below remain a historical record.

Section 0 of the master checklist now has three concrete outputs:

1. [Reference coverage/dispositions](HOGWARTS-REFERENCE-COVERAGE.md), backed by canonical pinned source catalogs: 637 files, 571 parsed runtime files and 11,742 function bodies/callbacks. This proves the stated src inventory coverage, not semantic parity, security or live provider support. Selected Remotion source review is separately pinned; no full clone/dependency or implementation was imported into Hub's runtime.
2. [Runtime contracts](HOGWARTS-RUNTIME-CONTRACTS.md) and strict [protocol schemas](../src/hogwarts/runtime-protocol.ts) for adapter descriptors, start grants, correlated events/acks, registered broker requests/results, artifact proposals, separate review decisions and explicit usage provenance. Ownership, lock/transaction order, output privacy, cumulative parent budgets, recovery and future implementation gaps are specified. Schemas do not authenticate principals, publish artifacts, persist transactions or enforce OS limits by themselves.
3. [First live pilot definitions](HOGWARTS-FIRST-LIVE-PILOT.md): owner selected local Bej Hub attention-desk project filtering/scoped counts, with linked Research → Development → separate QA briefs, selected-input candidates and evidence/acceptance criteria. No pilot was launched and no model/account/allocation or extra spending was authorized by target selection.

## Checks performed

- AST indexer parses canonical Git HEAD blobs without executing reference code; verifies pinned clean checkouts, source presence, blob batch framing, parse success, unique IDs and deterministic CSV/JSON output. `node scripts/audit-hogwarts-references.mjs --check` passes.
- Six initial protocol tests passed after RED→GREEN implementation; the expanded suite has eight focused tests covering authority, budget bounds, opaque references, tool restrictions, artifact/reviewer identity, unknown usage, adapter evidence, durable acknowledgment and result outcomes.
- Review identified duplicate acknowledgments with zero applied high-water mark; observed regression fail, fixed both successful statuses to require positive applied state, and verified all eight tests again. Also verified ordinary bounded adapter version labels such as `1.0.0` rather than requiring an identity-format version.
- Independent review found no important remaining issues in the definitions. Additional review confirmed usage accounting is distinct from outbound analytics and canonical Git blob parsing avoids worktree newline drift.
- Final full suite: **96/96 Hub tests pass**, and both TypeScript configurations pass. Canonical reference `--check` passes. Production compilation, types and page generation completed, but the initial command exited on Next.js 16.4.2's dependency security-advisory notice. The ordinary build retry result is recorded in the plan; it does not remediate the advisory. No packages, lockfile, security-check configuration or upgrade automation were changed. Dependency remediation is a separate open security checklist item.

No upstream application/install/startup script, provider inference, live pilot, Discord message, Secretary restart, private vault operation or permission change was performed. Hub's existing mixed working tree is preserved and changes remain uncommitted. The schemas are available for phase 2 to implement; live execution and enforcement acceptance remain open.

Final ordinary production retry exited **0**, with Next.js explicitly reporting that it was continuing after the security reminder. This verifies compilation/build output while leaving the dependency advisory unresolved. Packages/lockfile were not upgraded and no security control was disabled. The master checklist tracks remediation separately; phase 0 completion is not a statement that the dependency security baseline is clean.
