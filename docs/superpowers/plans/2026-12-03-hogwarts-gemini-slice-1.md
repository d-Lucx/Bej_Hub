# Hogwarts Gemini Slice 1 Implementation Plan

> **For agentic workers:** Use test-driven development and verify the slice before opening API work.

**Goal**  Add journal-backed task triage and pure projections for the Gemini features approved in chat.

**Architecture**  Extend version 1 project commands with bounded, optional triage metadata. Keep execution inputs and approval digests on their current contract. Project task, agent, and dialogue records into UI types without seeding prototype records.

**Tech stack**  TypeScript, Zod, and Node test runner. No dependency changes.

**Source**  `d-Lucx/Bej_Hub_Gemini@03e21b6175c81adcd7f5083f4f6343af06d653a4` and the approved Slice 0 file map.

- [x] Test legacy journal replay and atomic comment, metadata, ordering, and macro changes in `tests/hogwarts-projects.test.ts`. Add the commands in `src/hogwarts/project-contracts.ts` using `src/lib/hogwarts/task-triage.ts`. Reuse `changeProjects` for persistence and idempotency.
- [x] Test project-scoped dependencies, Manila dates, missing and simulated telemetry, incomplete runner outcomes, and vault path restrictions in `tests/hogwarts-office-projections.test.ts`. Add the office projections and pure utility modules under `src/lib/hogwarts/`.
- [x] Run both compatibility files, related existing tests, and core and web TypeScript checks. Record evidence in the shared checklist.

Slice 2 routes belong under `app/api/hogwarts/`. Slice 4 includes the schematic floor map, lighting, and locally bundled opt-in audio honoring mute and reduced motion, plus the approved Fontsource packages and Hogwarts-scoped styles. Live host checks remain separate from local test evidence.

## Verification

- The requested compatibility suites passed all 13 tests. Tests cover old journal bytes, idempotent comments, stale queue writes, atomic macro validation, Unicode tag replay, project-scoped prerequisites, Manila day boundaries, and provenance of unknown and simulated values.
- Core and web TypeScript checks passed.
- The expanded authority and ledger regression run passed 71 of 72 tests in the sandbox. The sandbox denied temporary Windows junction creation during the remaining execution-input test. A targeted Windows host run passed that test with its original fixture.
- The approved implementation uses the existing owner-authenticated project mutation route and version 1 command journal. Macros apply priority and tag patches. Execution and review decisions still run through their existing commands. Vault undo and runner failure modules produce previews for later broker and controller wiring.
