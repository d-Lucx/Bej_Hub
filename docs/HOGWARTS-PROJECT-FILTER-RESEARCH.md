# Approved project-filter research handoff

Date: 2026-11-18. Task: `77daf43cc268ae7a7a0f0437` in project `d16fc994a91f31684a2d9818`.

**Execution source:** a scoped Codex collaboration research session, with source analysis completed. This was not the proposed installed-CLI model or a Bej Hub native harness run and is not Phase 2 live acceptance. The researcher read only the five approved files; it made no edits, ran no tests, contacted no network service and started no service. Development and independent sequential QA below are proposed, not completed.

Approved input manifest: `42320ff6f8a969ecb56dd46115922a9ffa8a524b2099cc4c76fd945f7c5d3fb4`.
Sealed snapshot: `workspace:45785aee0f7aad703d5a593ed82f4d6128717cd2d1cc9d0e579e89dee40dbb57`.

## Observed behavior

- `projectAttention(state, now)` traverses all projects/tasks and returns attention items, category counts, total, QA-passed, completed/cancelled and owner-action counts. Completed/cancelled tasks leave the attention list; QA and outcome counts may overlap. Classification prioritizes owner-blocked, dependency-blocked, changes requested, awaiting QA, missing approval, then approved planning. [Derivation](../src/hogwarts/attention.ts#L10).
- Each attention item carries projectId and taskId; deterministic ordering uses category, project name, task title and both IDs. Owner actions exclude approved-planning items. [Identity and result](../src/hogwarts/attention.ts#L29).
- `AttentionDesk` owns a category filter and a 12-item display limit. Counts summarize all projects; the category filter affects rows only. Category changes reset pagination. The existing clock refreshes approval classification every 30 seconds. [Component](../app/hogwarts/attention-desk.tsx#L6).
- `ProjectBoard` separately owns the editor project. Opening an attention item sets that project plus a project/task target, then scrolls/focuses the matching task article. Rows and articles already use both IDs. [Selection](../app/hogwarts/project-board.tsx#L27), [navigation effect](../app/hogwarts/project-board.tsx#L34), [attention callback](../app/hogwarts/project-board.tsx#L85), [task articles](../app/hogwarts/project-board.tsx#L94).
- Existing pure attention tests cover cross-project categories, approval validity, ordering, immutability, outcome overlap, privacy and dependencies. They do not test a project filter. [Tests](../tests/hogwarts-attention.test.ts#L10).
- Native selects already have 44px minimum sizing and focus styles; attention controls wrap on narrow screens. Reuse this styling. [CSS](../app/hogwarts/hogwarts.css#L44).

## Recommended behavior

Add a native select labeled **Attention project** inside AttentionDesk, before the category buttons. Default to **All projects**. Include every saved project, including empty and fully completed projects, and use project IDs as values. The filter is independent of the workspace editor: changing either selector does not change the other. Opening a brief retains existing editor navigation and does not reset the attention filter.

Derive a project-scoped attention summary first, then apply the category filter and pagination. Owner actions, completed/cancelled/QA-passed/total counts and every category badge describe the entire selected project set. Visible rows describe its selected category; Show more counts only unseen matching rows. Keep the selected category across project changes and reset pagination to 12.

| Situation | Proposed behavior |
| --- | --- |
| All projects | Existing cross-project summary, ordering and counts |
| One project | Only its tasks/items contribute to every summary count |
| Existing empty project | Zero counts; “No briefs in this project yet” |
| No projects | Explain that a workspace and brief are needed |
| Existing tasks, no attention | Explain QA-passed/completed/cancelled records |
| Category with no matches | State that this category has no briefs in the current project scope |
| Removed/stale selected project | Immediately resolve UI to All projects, normalize local selection, reset pagination and announce the fallback |
| Same task title/ID in two projects | Preserve both under All projects; filter and open by (projectId, taskId) |

Use one effective selected scope for the select value, summary and rows so stale state never labels broader data as one project. A pure helper supplied an unmatched ID should return zero scoped records; the explicit All-projects fallback belongs in the UI. Never use task titles as lookup/deduplication keys. Duplicate project-name support and ID delimiter rules were outside the approved reads and require contract verification before unrelated changes.

Filtering changes only local view state. It must not call project submit/save, grant permissions, approve execution, read new repository/vault context, change assignments, sync or complete source tasks, reschedule reminders, or start agents. Preserve existing onOpen navigation. These are requirements for development; research alone does not verify all application boundaries.

## Minimal development handoff

1. Extend `projectAttention(state, now, projectId?: string)` with project selection outside the task loop. Omitted ID retains existing behavior; exact ID selects one project; unmatched ID returns zero records.
2. Extend `tests/hogwarts-attention.test.ts` with scoped arithmetic, empty/missing ID, duplicate namespaces and immutability cases using a fixed clock.
3. Add local scope selection, effective-scope normalization, scoped summary, empty/status copy and pagination reset in `attention-desk.tsx`. Keep its existing clock.
4. Reuse native select styles. Change `hogwarts.css` only for necessary spacing/width.
5. `project-board.tsx` should need no production change; its current props/callback already carry both IDs. No dependency, renderer, persistence or API change is needed.

## Independent sequential QA checklist — not executed

- [ ] Existing unscoped classification/order/overlap/privacy tests still pass.
- [ ] Two projects with different categories/outcomes produce exact scoped and All-project counts; original input stays unchanged.
- [ ] Empty project and directly invalid helper scope return zeros; the UI renders distinct empty messages.
- [ ] Duplicate task ID/title across projects remains namespaced; Open brief focuses the correct project/task article.
- [ ] Attention and editor selectors remain independent in both directions; opening a brief preserves attention scope.
- [ ] More than 12 rows: category persists, project/category changes reset pagination, and counts never shrink to the visible page.
- [ ] Removed selection resolves value, badges and rows to the same All-project scope with a status announcement and zero save operations.
- [ ] Keyboard labels/focus, category aria-pressed, long names and narrow layout work with synthetic data.
- [ ] Filtering/pagination cause no mutation request or Secretary/source/reminder/runtime action.

## Risks and unknowns

Imported contracts/helpers, schemas, runtime APIs and test/browser tooling were outside the five-file scope. The current navigation effect leaves a target set when its element is absent; this existing concurrent-refresh edge case does not require an unrelated rewrite for the filter. Preserve the approval clock and use fixed test times. Broader authorization/storage guarantees require their own evidence. Passing native harness launch, development and QA remain open.
