# Dumbledore's cross-project attention desk

Continue the approved requirement that Dumbledore checks pending work and tells the owner what needs attention. Use the existing project state and owner-authenticated API, without a model call, new permissions, automation, source mutation or Discord message. Implement natively with Superpowers TDD and final independent review; preserve unrelated edits.

Derive one primary attention item per unfinished brief: changes requested, awaiting separate QA, execution approval required, or approved planning awaiting the unconnected runtime. Verified briefs are excluded from action items and counted separately. Approval validity includes expiry, revision and scope shape; it is distinct from runtime readiness. Do not imply that approval means a worker is running. Sort deterministically by category, project, title and IDs. Show global counts, category filters and a bounded list with show-more. Selecting an item switches the selected project and focuses that task. Scope all data to the current preview/live board state and clear it with existing authorization handling.

- [x] 1. RED→GREEN shared approval-validity helper and cross-project attention derivation; tests for statuses, invalid/expired/revoked scope, verified exclusion, isolation and deterministic order.
- [x] 2. Add attention desk UI, filters, bounded rendering and accessible project/task navigation; retain preview/live separation.
- [x] 3. Review, full tests/types/build and synthetic browser verification; mark tasks and update changelog/setup.

Interfaces: execution-policy.ts exports approvalReadiness; executionReadiness retains adapter checks. attention.ts exports projectAttention(state, now). attention-desk.tsx consumes only current ProjectState and onOpen(projectId,taskId). No new endpoint or storage.

Review focus: verified tasks incorrectly prompting approval, stale approval counted as ready, misleading runtime claims, cross-project navigation/focus, preview or auth-state leakage. The runtime remains disconnected.

RED: missing attention module failure observed before implementation. GREEN: three new tests cover category ranking, verified exclusion, no brief/evidence expansion, invalid/expired/revoked/wrong-project/changed-revision grants, stable ordering and input immutability. Shared approval-validity extraction preserves execution adapter checks.

Fresh review: no important findings; 13 focused attention/approval/lease tests passed independently. Browser synthetic filter and Open brief switched to the Secretary sample project and focused its task article. Recording a separate synthetic QA pass removed that task from the attention filter and changed counts to one owner action/one QA-passed record. No live model/worker/service or source data used.

Full Hub suite: 88/88 passing, both TypeScript configurations pass. Production build and screenshot verification pending below. Changelog and local setup updated. Changes stay local/uncommitted in the existing checkout.

Final production build passed; desktop reduced-motion screenshot captured. Owner additionally requested a master progress checklist: created ../docs/BEJ_HOGWARTS_OFFICE_CHECKLIST.md beside the master prompt (relative to repo root), mapped requirements to verified/pending items, and linked the milestone update protocol from the prompt and repository AGENTS.md. No background automation, service access or permission expansion accompanies documentation tracking.
