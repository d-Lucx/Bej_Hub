# Pilot source-review package and owner surface

> Use TDD, independent UI/backend work and final cross-module review. Preserve unrelated edits; no production task/approval/run writes, credential copy, native probes, services or messages in this increment.

**Goal:** turn the selected real Bej Hub project-filter research pilot into a concrete, source-hashed draft package and a local owner-only review panel. This is the first review stage, not a launch grant.

**Design:** server-owned files/title/brief/acceptance/observational research defaults; match a saved project to the configured repository and capture exact input metadata using existing vault/path exclusions. Derive the proposed research task ID from a fixed creation idempotency key; do not persist it. Display precise pending scope/model/probe/grant gates. A private-session-authenticated GET route returns only relative file metadata and proposed policy; it has no mutation or execution method. Existing preview mode stays synthetic. Generate the actual current draft Markdown artifact locally without mutating project/ledger/owner state.

**Rulings:** current saved Bej Hub project has only acceptance-test tasks, no approved pilot scope. Do not fabricate that approval to obtain a valid RunStart. The candidate remains a clearly labeled draft until owner file-scope approval, private owner setup and actual native grant are available. Proposed thresholds are not approved allocation or provider caps. Model selection may be suggested from the explicit environment/local root CLI model setting, but catalog/account access is unverified.

## Tasks

- [x] Parent: shared safe candidate contract, read-only builder + exact metadata/changed-source/project/vault tests; strict private-owner GET API and route guards; actual read-only Markdown review artifact.
- [x] UI agent: accessible existing-theme pilot review panel and project-board integration; synthetic preview, no stale cross-project data, explicit pending gates and refresh; compact SSR/behavior checks. No model/approval actions.
- [x] Final review, full host suite/core/web/CLI types/production build; relevant browser checks if available. Update checklist/changelog/evidence with actual draft versus live gates.

Verified 2026-11-18: 336/336 host tests, core/web/strict CLI types and final production build pass. Independent review no blockers. Browser navigation prevented by desktop input guard; no visual acceptance claimed. Actual draft generated, project revision 4/2 tasks unchanged, production ledger revision 0/empty, no worker lock. Private owner-storage preflight failed and remains an unapproved setup gate. See docs/HOGWARTS-PILOT-REVIEW-VERIFICATION.md.
