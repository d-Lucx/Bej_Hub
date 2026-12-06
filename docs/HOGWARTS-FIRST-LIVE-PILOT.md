# First live pilot — Bej Hub project filter

**Target selected by owner on November 16, 2026:** Bej Hub attention desk → project filter with scoped counts → separate QA. This file records concrete future tasks and acceptance criteria. It does not create live runs or approve an account, model allocation, provider charge, file grant, install, vault access, external publication or service restart.

**Current state: Hub native research completed on the approved five-file snapshot.** The proposed research brief and its ledger binding were verified. [Native research completion](HOGWARTS-NATIVE-RESEARCH-COMPLETION.md)

Research → Independent sequential QA — **Research and Development complete. Independent QA pending.** The native Development retry published four proposed patches and passed six focused tests. The read-only QA handoff binds the exact proposal and evidence for a separate reviewer. [QA input review](HOGWARTS-DEVELOPMENT-LAUNCH-REVIEW.md#independent-qa-input-review)

Codex collaboration has implemented the project filter and completed a separate synthetic browser review of its exact patch. [Development evidence](HOGWARTS-ATTENTION-PROJECT-FILTER-DEVELOPMENT.md) · [QA report](HOGWARTS-ATTENTION-PROJECT-FILTER-QA.md)

- [x] Record the native research run and its proposed research brief with the sealed input reference.
- [x] Record the development artifact and exact revision to review.
- [ ] Run independent QA in a fresh session after development releases the worker slot. Record its verdict and actual check results against that revision.

## Parent scope

Human-readable planning identifier: `BEJ-PILOT-PROJECT-FILTER`. Actual project/task/run identities will be allocated and persisted by the controller during approved setup. Repository target is the existing Bej Hub checkout; preserve unrelated edits. Development should use an isolated, approved snapshot/workspace and produce a reviewable patch rather than modifying or committing the owner's mixed working tree.

Candidate source selection (subject to exact manifest/hash approval):

- `src/hogwarts/attention.ts`
- `app/hogwarts/attention-desk.tsx`
- `app/hogwarts/project-board.tsx`
- `app/hogwarts/hogwarts.css`, only if the control needs a small existing-style adjustment
- `tests/hogwarts-attention.test.ts`

The controller must separately register the trusted read-only test/build toolchain, configuration, dependency digests and fixed check commands. Listing these files does not grant unrestricted dependency/system/home/vault access. No new package or framework is needed. Any required new file or access outside the approved manifest is a precise scope-change request rather than an automatic expansion.

Current owner budget decision (2026-11-18): one active office worker; time/token/USD limits unset by default, observational usage and hardStop false, matching the audited reference posture. This supersedes the previous 6/16/8-minute planning split and 30-minute cumulative cap for newly approved scopes. Historical approvals keep their numeric limits. Bound optional limit switches, exact scope, model/account and current driver evidence before launch. No purchases or paid/account/model fallback; unknown usage/cost stays unknown. Access/approval expiry, cancellation and revocation remain enforced.

## Task R — local code research / Hermione

**Brief:** Inspect the current attention derivation, filters, counts and project/task navigation in the selected input manifest. Propose a minimal project filter without changing files or contacting external sources. Use file/line citations from the approved snapshot and separate observation from recommendation.

**Required artifact:** `research_brief`, tied to input-manifest/task/profile revisions. Include observed behavior, proposed filter/count semantics, affected functions/components, test cases, risks and explicit unknowns. No source-note/personal context is needed.

Acceptance:

- [ ] Identify where attention categories, owner-action count and QA-passed count are derived, with exact snapshot citations.
- [ ] Specify All projects as the default and independent project-filter versus workspace-editor selection behavior.
- [ ] Specify counts/items for one project, an empty project, missing/stale project ID, and projects with identical task titles/IDs in separate namespaces.
- [ ] State that filtering is read-only, does not grant access, does not sync Secretary/source/reminders and cannot start agents.
- [ ] Propose bounded affected files and meaningful test cases; no dependency or renderer change.

Controller checks the artifact contract and scope; it may continue to Development within the approved parent policy without asking again for covered work. Missing scope/evidence becomes an explicit blocker.

## Task D — development / Harry

**Brief:** Add a labeled project filter to Dumbledore's attention desk using the approved research artifact. All projects initially shows current global behavior. A selected project scopes list/category counts, total/verified/owner-action counts and show-more results to that project only. A missing project must not silently broaden back to all projects. Filtering must not mutate saved project/task/approval state.

**Required artifact:** `change_set`, exact patch and actual registered-check evidence against the approved input digest. Include setup/change notes and untested areas. Preserve existing category filtering, bounded list, approval semantics and Open brief focus navigation. Keep the workspace editor's selected project separate; opening an item may select its editor project but must not silently change the attention filter.

Acceptance:

- [ ] Project filter has a visible label, keyboard support, All projects default and readable empty/unknown-project behavior.
- [ ] Selected-project list and every displayed count use the same scope; no brief from another project appears accidentally.
- [ ] Combining project/category filters and Show more yields consistent counts and pagination; resetting to All restores global data.
- [ ] Source state remains unchanged; verified exclusions and expired/revoked approval categories still work.
- [ ] Open brief still selects and focuses the exact task in its project, including duplicate titles/IDs across projects.
- [ ] Add tests that fail before the implementation and pass after it for scope/count/isolation/empty cases.
- [ ] Relevant registered tests, both type configurations and build pass; record real results, not predicted success.
- [ ] No new dependencies, network/tool grant, direct note/calendar/reminder action, commit, push or deployment.

## Task Q — separate sequential QA / Cedric

**Brief:** Start a fresh reviewer session after Development has terminated and its immutable patch/check artifacts are persisted. Review the exact change-set digest against the acceptance criteria. Share only permitted snapshot, patch and evidence context. Do not reuse the developer's live session or label a persona rename independent review.

**Required artifact:** `qa_report` with producer artifact digest, separate reviewer run/session identity, acceptance checklist, actual check/browser evidence, reproducible defects and untested areas. Reviewer is read/check-only; fixes return to Development under the remaining approved budget, and changed artifacts require another review.

Acceptance:

- [ ] Confirm fresh reviewer session/context and that no second worker overlaps the development process tree.
- [ ] Inspect immutable input/change digests; reject stale or different artifacts.
- [ ] Reproduce project/category count behavior, empty/missing project handling, duplicate identities and non-mutation tests.
- [ ] Verify keyboard project selection and Open brief focus, narrow-screen layout and reduced motion using synthetic data.
- [ ] Confirm existing owner/preview/live separation, no new APIs/privileges and no source/Secretary side effects.
- [ ] Report passed or changes requested with evidence; do not claim untested behavior passed.
- [ ] A passing QA report proposes completion only; merge, publication, source edits, expenses or expanded access still use their owner gates.

## Launch and exit gates

- [ ] Existing CLI account/model/token/USD warning thresholds and breaker settings are explicitly configured by the owner, with no new purchases implied.
- [ ] Exact input/file/profile/toolchain/approval digests and registered checks are reviewed and bound to the run.
- [ ] Live filesystem/network/termination and reported-usage probes succeed; the driver cannot access unselected personal context, ambient hooks or arbitrary commands.
- [ ] Durable run/event/outbox/artifact ownership and parent-budget accounting meet the contracts, including interrupted-attempt reconciliation.
- [ ] Research → Development → fresh QA complete within one worker and the parent's cumulative allocation, or stop with a bounded handoff/blocker.
- [ ] Owner can inspect the resulting patch and evidence; no automatic merge/push/deployment.

The phase-0 checkbox is complete when these task definitions are recorded. The launch/acceptance checkboxes above stay open until actual execution and evidence exist.

## Research decision and handoff — 2026-11-18

Original reviewed package `48bce4…046d3` was approved in chat, with reference-default limits replacing its restrictive proposal. Project journal revision 6 contains research task `77daf43cc268ae7a7a0f0437` and exact bound scope approval. [Research artifact](HOGWARTS-PROJECT-FILTER-RESEARCH.md) is completed source analysis, not native harness/QA acceptance. [Private owner setup](HOGWARTS-OWNER-STORAGE-SETUP.md) remains a separate reviewed maintenance decision; credential staging/model access still need current launch evidence.
