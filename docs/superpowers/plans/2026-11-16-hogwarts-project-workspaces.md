# Project workspaces and sequential review tracking

Private operational dashboard; continuation of the approved Hogwarts office design and the owner's explicit project/QA decisions. The owner requested proceeding without another design round. Use the existing checkout and preserve unrelated edits; no broad commits.

## Design and boundaries

Create a local project registry and per-project task briefs. Each project has a generated immutable ID and logical memory namespace, an optional repository label, and independent task records. Repository labels never grant filesystem access. Namespaces reserve future memory access boundaries; this slice does not create vault folders or implement ACLs. Existing Secretary plans and assignments remain unchanged.

Track manually recorded development and a separate QA review: planned → awaiting QA → verified or changes requested → awaiting QA. Every development submission includes a session reference and evidence; QA requires a different session reference and findings. A new development revision invalidates prior verification. These are owner-entered records, not proof of executed sessions. No process starts and no queue/worker capacity is consumed. The actual Codex runner remains a later increment with scope, approval and 30-minute enforcement.

Use a single local append-only immutable journal, exclusive write lock, optimistic global revision and idempotent commands. Fail closed on corruption, lock contention or stale revision. No automatic stale-lock deletion. Reads and writes require the local owner session and exact loopback origin policy. Hosted mode must never read private project storage. Store under ignored data/hogwarts-projects. Preview state is memory-only.

## Tasks

- [x] 1. Test then implement strict project/task contracts, durable journal, workspace isolation, restart/idempotency, revision conflicts, review transitions and distinct reviewer enforcement.
- [x] 2. Test then implement authenticated GET/POST API, bounded JSON, safe errors, no hosted access.
- [x] 3. Add project workspace UI inside /hogwarts, local-only forms and synthetic preview; retain existing plan and controls. Verify types, tests, production build and responsive browser.
- [x] 4. Fresh-context review, fix important findings and update setup/verification docs.

## Interfaces

project-contracts.ts owns ProjectState and ProjectCommand; projects.ts exports readProjects(directory?) and changeProjects(command,{directory?,now?}). project-handler.ts exposes createProjectHandlers(dependencies?). UI imports client-safe contracts only and uses /api/hogwarts/projects. State revision advances once per committed command; request key replay returns latest state without reapplying.

## Review focus

Wrong-project task transitions; replay after subsequent changes; invalid QA/session references; interrupted journal publication/corrupt state; foreign-origin or hosted reads; preview/live race clears private state. No live vault/service/Discord operations.

## Execution ledger

Ruling: Continue in the existing checkout because all preceding office increments and user edits are here; keep changes uncommitted.
Ruling: Implement project briefs separately from Secretary's task sources. This preserves its independent lifecycle and avoids implying that local project labels grant note access.
Ruling: Implement honest manual review tracking before the runner. Owner records evidence explicitly; UI never describes those records as running agents or executed tests.

Tasks 1–2 RED: Missing-module failures observed before implementation. GREEN: seven new persistence/API tests passed; full suite 71/71 passed. Both TypeScript configurations passed.
Task 3: Browser synthetic development handoff → separate QA → passed; new development invalidates verification. Second workspace contains zero briefs. Reduced-motion 390px screenshot inspected. UI uses native required/max-length constraints and announced/focused domain errors.
Review fix: Reproduced invalid preview session causing pending retry loop with disabled fields. Definitive preview ProjectError now clears pending while preserving inputs; browser correction successfully submits. Transport ambiguity still retains the exact command/key for retry. Reviewer recheck requested.
Build: Initial sandbox run failed on generated output mkdir EPERM; repeated with approved build escalation.
Build verification: approved escalated production build completed successfully with the project API route. Changes remain local and uncommitted to preserve the preexisting mixed working tree. No merge, push or service restart.
Fresh review recheck: preview fix resolves the deadlock, preserves inputs and retains ambiguous live retry keys. No important findings remain.
