# Supervised Codex CLI and Discord recovery implementation

> **For agentic workers:** use superpowers:subagent-driven-development with TDD and independent review. Preserve mixed changes; no commits/pushes.

**Goal:** restore the user's requested Discord replies, then complete the process-supervision and authenticated Codex CLI boundary needed for the already-selected project-filter pilot. No model turn starts until an exact launch package is ready and owner-approved.

**Spec:** master prompt, `HOGWARTS-RUNTIME-CONTRACTS.md`, `HOGWARTS-FIRST-LIVE-PILOT.md`, and `2026-11-17-hogwarts-cli-observational-budget-design.md`.

**Architecture:** keep the existing one-worker admission, project lock and SQLite ledger. Run the pinned local Codex app-server CLI as a child of a kernel-enforced Windows Job Object. Its stdio JSON-RPC authenticates the process/session; the controller exposes bounded broker tools, gathers reported usage and immutable artifact evidence, and requests cancellation/terminates the entire job. Explicit restricted MXC profiles constrain model-generated tool execution. No UI/chat JSON may supply trusted capabilities or process evidence.

## Constraints and rulings

- Owner authorizes repairing `/hogwarts` and starting its restricted reader. Actual diagnosis: command absent from configured guild; no active reader/lease; channel/application access passes. Targeted registration preserves all other commands. No unsolicited channel test message.
- Existing Codex ChatGPT login; no new API key, purchase, paid fallback, cloud execution or scope expansion. Observational budget/default hardStop false remains chosen.
- One active worker; hard elapsed limit; exact input/manifest/approval binding; no ambient personal hooks/plugins/memory or full vault. Model can request only the approved broker operations; no arbitrary shell authorization.
- Local Codex 0.166.0 generated app-server schema is the compatibility source. New session must be ephemeral/fresh, allowProviderModelFallback false, explicit model/permissions, no environment integration, and supplied only approved task context.
- Kernel containment is required before dispatch: create child suspended, assign Job Object without breakaway, resume only after assignment; kill-on-job-close. PID disappearance or taskkill exit status alone cannot confirm all descendants stopped. Failed assignment/inspection/cleanup remains unknown.
- Controller-only files/evidence remain outside tool-readable roots; ordinary model output cannot forge native process-control evidence. Output is bounded; unknown usage/cost is not zero.
- We will finish the reviewable launch package before asking for owner launch approval. Laptop readiness is confirmed; memory-scope decisions are deferred by the owner.

## Tasks

- [x] Diagnose Discord using local preview and read-only application/channel/command inventory; observe missing registration/reader.
- [x] Register only `/hogwarts`, start reader hidden, and confirm ready log/lease/process and command metadata. Owner confirmed the real status reply; a subsequently exited detached reader was replaced by an explicitly approved current-user logon task, installed/started/verified. Remaining views/logon acceptance stay open.
- [x] Implement native Job Object supervisor and private Node boundary; tests before code. Run no-model live process-tree probes for normal exit, cancel, timeout, wrapper crash, assignment failure and descendant retention. Never mark uncertain cleanup successful.
- [x] Implement bounded stdio RPC with current-schema handshake, request correlation, tool/session identity, rejection of unsolicited permission requests and no turn start during inspection. Test malformed/oversized events, spoofed IDs, cancellation and unavailable metrics.
- [ ] Wire pinned CLI preparation and observed-usage/artifact collection into the existing admission boundary; retain authority refresh and unknown recovery. Run no-model readiness first, then prepare exact pilot approval preview.
- [x] Controller repeated 276/276 tests, core/web and strict CLI checks; cross-module review fixes/regressions complete. Fresh whole-increment reviewer unavailable due tool thread limit. No UI/routes changed; previous production build remains recorded. Checklist/changelog/evidence updated; full live admission bridge remains the exact technical gate.

Ruling: preserve the first reader’s unexplained exit honestly; do not attribute cause without evidence. The owner explicitly approved the reviewed limited InteractiveToken logon task, so installation/start required no repeated permission. Recover only the proven-dead unchanged lock with a retained byte backup. Memory-scope questions remain deferred.
