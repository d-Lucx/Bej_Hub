# Sealed input workspaces implementation plan

> Use superpowers:executing-plans inline; one fresh independent final review.

**Goal:** Materialize exact approved input bytes in a private, digest-addressed snapshot and verify the snapshot independently of the owner's working tree. No live adapter is enabled.

**Spec:** Master prompt §6 data boundary; runtime contracts prepare/admission/artifact ownership; the preceding bound-approval increment and the owner's request to proceed with sealed execution workspaces.

**Architecture:** Extend the existing bounded handle reader with a controller-only capture operation that returns bytes only after the full prepared manifest matches the expected digest. A new workspace module builds a fresh staging directory, writes only those exact files and seal metadata, syncs/validates them, and atomically publishes a digest-addressed directory under private execution data. Publication is serialized separately from the single-worker execution lease; no second scheduler. Verification rejects missing/extra/changed/linked files, malformed seals, wrong references and unsafe storage roots. Outputs contain opaque references and counts, never absolute paths or source contents.

**Tech stack:** Existing Node filesystem handles/SHA-256, TypeScript/Zod and node:test. No dependency, UI, route, model, network or service change.

## Constraints and rulings

- Preserve mixed checkout, owner's source tree and current services. Use synthetic temp fixtures; no real workspace is created from personal/project files during verification.
- “Sealed” means validated atomic publication of a digest-bound baseline. It does not mean Windows ACL enforcement or an immutable OS filesystem. The same local account can still modify it; every reuse requires integrity verification. A live process remains disabled until independent isolation/enforcement is implemented.
- Snapshot only exact existing approved files: same 2 MiB/file, 16 MiB total and 64-file limits. Do not copy `.git`, dependencies, ambient environment, vault notes or directory trees.
- Storage is controller-owned, link-free and outside vaults; it may be in Hub's excluded private `data` directory. Refuse storage enclosing the repository or any selected source file. A caller-supplied store override is an internal test seam, never browser/model input.
- Crashes/failures may retain private staging directories for explicit recovery. No automatic recursive cleanup or stale-lock clearing; unfinished staging directories are never accepted as published workspaces. Do not delete unknown evidence to retry.
- Existing grants are not upgraded; this module does not approve or dispatch a task. Future admission must verify active owner authority and a current sealed baseline, then build a separately confined writable change workspace/artifact path.

## Tasks

- [x] Write RED tests for exact snapshot bytes, isolation from later source edits, safe idempotent reuse, changed approval inputs, corruption/extras, linked sources/storage, wrong references and interrupted publication.
- [x] Implement same-handle approved capture in `execution-inputs.ts`; preserve metadata-only preparation behavior and bounded/safe errors.
- [x] Implement `execution-workspaces.ts` private staging, digest-addressed publication and exact-tree integrity checks. No public route or adapter activation.
- [x] Focused/full tests, core/web types, fresh independent review; update evidence/contracts/checklist/changelog. No production build required for a controller-only module with unchanged UI/route surface.

## Ledger

Baseline: 151 Hub tests, both type checks and production build passed in the prior approval increment; synthetic desktop/phone approval interactions and independent review passed. This plan implements the next workspace prerequisite only. Live model, OS sandbox, cumulative budget and process-tree acceptance remain open.

Implementation: same-handle approved capture and controller-only baseline publication/verification complete. Initial missing-module RED and later deterministic cross-file modification RED were observed and fixed. Snapshot verification now rechecks files, seal and directory listings after all reads. Synthetic test cleanup corrected from file `rm` to directory `rmdir`; no production recursive cleanup was introduced.

Verification: **161/161 full Hub tests pass, zero skipped/failures**, both type checks and tracked whitespace check pass. Fresh review reports no Critical/Important findings or deferred minors, independently passing eight non-junction fixture tests. Full suite includes ten workspace tests with real Windows junctions/hard links. No live input snapshot, model, Discord/Outlook operation, source/vault edit or service restart occurred. Evidence/contracts/checklist/changelog updated.

User steering: explicitly repaired the shared checklist's encoding errors; 66 malformed sequences corrected and strict UTF-8 verified with no suspicious leftovers. All subsequent checklist I/O uses explicit UTF-8. The workspace objective continued after this requested correction.
