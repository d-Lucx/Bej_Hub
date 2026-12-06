# Execution input preparation implementation plan

> Use superpowers:executing-plans inline, followed by one fresh independent review.

**Goal:** Implement the read-only input preparation portion of the existing Phase 2 contract without enabling execution or upgrading existing approvals.

**Spec:** [Runtime contracts](../../HOGWARTS-RUNTIME-CONTRACTS.md), especially prepare/admission and personal-context boundaries; master prompt §§6/8; checklist Phase 2 revision/link binding. The owner requested continuation of this checklist. This is an incremental implementation of that existing contract, not a new execution authorization.

**Architecture:** A controller-only module prepares an immutable metadata manifest for exact existing policy files and revalidates it against current inputs. Bind project/task, task revision digest, full policy, canonical repository identity and per-file identity/content. Deny symlinks/junctions, hard links, vault overlap, known private runtime paths and non-regular/missing files. No copies of contents, processes, models, Git operations, network, public route or new dependency. Existing approval/admission is unchanged and live execution remains unavailable.

**Tech stack:** Existing TypeScript/Zod, Node filesystem handles and SHA-256, node:test.

## Global constraints and rulings

- Reuse the current mixed checkout; preserve unrelated changes and local services. No commits, pushes or live Discord actions in this increment.
- Controller must supply absolute repository/vault roots and a content-addressed task revision. Do not discover credentials, read vault notes or infer source provenance.
- Ruling: preparer accepts existing regular files only, at most 2 MiB each / 16 MiB total / 64 files. New-file proposals and check scratch paths are later broker features. Smaller limits than the protocol object ceiling are a conservative implementation choice.
- Ruling: metadata preparation alone cannot establish a filesystem sandbox, content provenance, authentic approval, post-return immutability or a sealed workspace. Document those remaining requirements; do not wire this into a live adapter or mark the broad boundary requirement complete.

## Review focus

- Same-byte replacement, policy/task changes, path identity changes and manifest tampering must invalidate revalidation.
- Links at the repository, parent, final file and vault aliases must refuse; Windows junction tests use no symlink privilege.
- Bound reads through file handles, check identity before/after and recheck paths; no file contents or absolute paths in output/errors.
- Missing roots, invalid contexts, malformed authority, unreadable inputs or files changing while hashing fail closed.
- Existing approvals remain insufficient for live dispatch; no application/Discord path can trigger preparation or execute a model.

## Tasks

- [x] Add failing tests in `tests/hogwarts-execution-inputs.test.ts` for stable manifests, stale bytes/identity/policy/task context, private/vault/link refusals, bounded input and safe metadata/errors.
- [x] Implement `src/hogwarts/execution-inputs.ts`: `prepareExecutionInputs(context)` and `verifyExecutionInputs(context, manifest)`; use existing policy validation and strict manifest schema.
- [x] Run focused/full tests and core/web TypeScript checks. Independently review this new module/tests against the contract. No frontend/shared runtime imports change, so no additional production build is required solely for this controller-only module.
- [x] Update runtime-contract status, evidence, checklist and changelog; record verified preparation separately from pending approval binding/live enforcement.

## Ledger

Baseline: 132 passing Hub tests, existing core/web/CLI types and production build passed in the prior Discord tooling increment. Secretary channel configuration/access was subsequently verified through native validation without sending any message; live slash-command registration and delivery acceptance remain open. This increment will not repeat those external actions.

Implementation: watched initial missing-module RED, then implemented bounded metadata preparation and revalidation. Deterministic additional RED→GREEN checks caught cross-file modification during hashing and missing excluded-vault-boundary binding. These are now covered. Real Windows hard-link/junction fixtures pass under reviewed elevated execution; the restricted sandbox denies junction creation. No skips in the final suite.

Verification checkpoint: 10 focused tests and 142/142 full Hub tests pass; both core/web type checks and tracked diff whitespace check pass. Corrected test-only byte-count and TypeScript readonly/unknown issues. No UI or runtime import changed, so the production build/CLI checks remain the prior increment's recorded results rather than claimed fresh results. Independent final review completed below.

Independent review: no blocking issues. One minor coverage recommendation applied: create existing synthetic private/runtime inputs. Mutation check proves removing the private-runtime guard causes failure; restored guard before final checks. No application route, provider, Discord connection or live task was enabled.

Final post-review verification: **142/142 tests pass, zero skipped/failures**, both core/web TypeScript configurations and tracked diff whitespace check pass. Checklist, changelog and evidence updated. Preparation increment complete; broad content-bound approvals/live isolation, Phase 1 live acceptance and Phase 2 exit gates remain open.
