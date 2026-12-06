# Secretary task → project brief

Continue approved daily planning → assignments → reminders and per-project task scope. Implement natively with Superpowers TDD and final independent review. Keep existing checkout, preserve unrelated changes and leave uncommitted. No live Secretary/vault/model/Discord operations during development.

Owner explicitly selects a saved Secretary task and a project, adds instructions/acceptance criteria, then imports a local brief. Copy the exact saved task title, optional estimate and category; retain instance/source identity, plan/date and snapshot version as provenance. Never copy note paths, fingerprints, note contents, reminders or the entire saved plan. This is a point-in-time copy with no automatic synchronization or completion propagation. Duplicate source identity in the same project is rejected; another project may deliberately import it independently.

Use the existing authenticated project command API and journal. New import_task command contains only source reference and owner brief fields. Server fetches the fixed read-only Secretary snapshot, validates freshness/instance/date/task/source and vault reconciliation before commit. Store server-selected metadata separately in the immutable commit. Journal replay never contacts Secretary; exact response retries replay before fetching, including during an outage. Preview imports use only synthetic data.

- [x] 1. RED→GREEN command/metadata contracts, server snapshot validation, provenance, deduplication, journal replay and retry/outage behavior.
- [x] 2. Add selected-task import form inside each project, sourcing already displayed plan data; disable stale/disconnected imports, retain manual briefs independently.
- [x] 3. Fresh review, full tests/types/build/browser checks, setup/changelog and completion checklists.

Interfaces: ProjectCommand gains import_task with sourceRef, brief and acceptance. ImportedTaskMetadata is client-safe schema. applyProjectCommand accepts optional server metadata; Commit gains optional importedTask. changeProjects accepts an injectable snapshot loader for tests and otherwise uses fixed Secretary adapter. Client passes synthetic metadata only when preview; browser-supplied metadata is rejected by the command schema.

Review focus: forged titles/metadata, stale/different instance snapshots, no plan/vault mismatch, duplicate source across draft IDs, response retry after subsequent changes/service outage, corrupt import receipts, no live data fallback to fixtures.

Ruling: Live engine connection remains gated by the enforcing adapter contract; this increment closes a usable planning-to-project workflow without granting vault access or starting agents.

RED: three new functional tests failed with the unimplemented import command. GREEN: all four new import tests pass, including no fingerprint/reminder copies, replay during outage after later changes, stable dedup across drafts, cross-project independence, stale/missing/wrong-instance/vault mismatch, forged browser metadata and corrupt receipt rejection. Full Hub suite: 85/85 passing; both TypeScript configurations pass.

Fresh review: no important findings; 11 focused import/project/API tests passed independently. Browser synthetic import increased selected project to two briefs and displayed source date/category/estimate. Stale preview disabled import fields/button while manual project actions remained available. Restored connected preview. No live service or private source data used.

Documentation: reconciled all 12 completed read-only plan checkboxes with its existing ledger; retained visual-gate/live-setup limitations. Changelog updated under Unreleased, with no version/tag bump or claim of live execution.

Final verification: 85/85 Hub tests pass, both TypeScript configurations pass and production Next build passes. Desktop reduced-motion preview screenshot captured. Browser import and stale-disable checks passed with synthetic data. No new dependencies, real imports, vault changes, Secretary restarts, model requests or Discord deliveries. Changes remain local/uncommitted to preserve the existing mixed working tree.
