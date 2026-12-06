# Execution approval controls

Continuation of the approved master prompt: exact task/project scope, explicit allocation, one worker and maximum 30 minutes per task. Use native implementation, Superpowers plans/TDD/review, and the current checkout. Preserve unrelated edits. No live Codex invocation or user configuration changes.

Owner can approve/revoke a bounded policy for one project brief: Codex model, exact relative file paths (no directory/glob grants), read/edit/test tools, token allocation, USD cost cap and 1–30 minutes. Fixed denials: personal vault, external changes, network tool access, purchases and permission expansion. Approval expires after 24 hours; a new development revision invalidates it. Reuse the project command journal with its revision and idempotency protections.

Readiness is truthful: adapter unavailable by default, so approving does not launch anything. Core admission requires enforcing adapter capabilities, unexpired approval and a global worker lease before dispatch. Prompt instructions do not count as isolation or spend enforcement. Live integration is a later increment after these boundaries are verified.

- [x] 1. RED→GREEN strict policy/path contracts, approve/revoke, expiry, invalidation and journal restart/cross-project checks.
- [x] 2. RED→GREEN global one-worker admission, no dispatch without enforcement capabilities, preserve lease if termination cannot be confirmed. Synthetic adapters only.
- [x] 3. Preview/live owner forms and approval/readiness display; conservative retries inherited from project board.
- [x] 4. Full suite, types/build, browser checks, independent review, docs.

Interfaces: execution-policy.ts owns ExecutionPolicyInput/ExecutionApproval/executionReadiness. ProjectCommand gains approve_execution/revoke_execution. execution-lease.ts owns exclusive admission. Client imports no filesystem code.

Review: path traversal/absolute/glob/secrets, stale/expired/revoked approvals, simultaneous projects, failed termination, cross-project mutations and ambiguous save responses.

Ruling: Approval is a policy record, not proof of enforcement or a running task. Keep live dispatch unavailable until filesystem/network restrictions, budget enforcement and process-tree termination are tested. Keep changes local and uncommitted.

RED→GREEN: Missing policy/lease modules observed first, then initial tests passed. Added a regression proving grants were reusable before durable attempt reservations; it now passes. Added review regression proving revocation during admission IO could dispatch; shared project write lock plus fresh comparisons before synchronous adapter invocation now prevent it. Mutations use the same lock. Release after dispatch permits revocation during a run; a 1-second poll requests cancellation on revocation, replacement, expiry or unreadable state. Core deadline is covered with mock timers. Termination must be confirmed before the worker lock is released; unknown outcomes retain it. Every attempt, including interrupted/failed attempts, consumes its allocation and requires a fresh approval for another dispatch.

Browser: synthetic scope approval and revocation preserve editable inputs, and no live run starts. Found/corrected stale UI clock between approval receipt and the next refresh tick. Existing art and project behavior remain intact.

Fresh reviewer recheck: admission race resolved, no important remaining findings. Full verification pending below.

Final verification: 81/81 full Hub tests pass; both TypeScript configurations and production Next build pass. Additional negative-cost/over-cap/tool assertions pass in the focused policy suite. Desktop 1440px and phone 390px reduced-motion screenshots captured; browser interactions exercised preview-only scope save and revoke. No model requests, live grants, vault reads, Secretary edits or Discord messages. Local changes remain uncommitted. Evidence and remaining adapter requirements: docs/HOGWARTS-EXECUTION-VERIFICATION.md and docs/HOGWARTS-LOCAL-SETUP.md.
