# Secretary Planning and Reminder Controls Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans and test-driven-development. Review the completed boundary with a fresh reviewer.

**Goal:** Rebuild a local draft from the current saved plan and explicitly arm/disarm reminders through Secretary, without granting general note/calendar/capture access.

**Architecture:** Keep scheduling and reminder ownership in the separate Secretary process. Add fixed scoped command routes with durable idempotency receipts and fresh snapshot checks. Hub proxies only validated commands from a local authenticated owner; fixtures simulate results in memory. Reuse existing planner/reminder functions behind narrow callbacks.

**Tech Stack:** Existing FastAPI/SQLite/Windows keyring and Next.js/React/TypeScript/Zod. No new packages.

**Spec:** ../specs/2026-11-16-hogwarts-planning-office-design.md, increment3, plus confirmed owner answers: Desktop selected/Discord opt-in; separate project workspaces; sequential independent QA.

## Global constraints

- Read credential cannot write. Separate `hub.plan.manage` and `hub.reminders.manage` grants require explicit owner pairing; do not run pairing or restart the live service during implementation.
- Rebuild uses only tasks in the existing plan, with unchanged source fingerprints and current source identities. No arbitrary source discovery through the command proxy.
- Source-note edits, Outlook writes, capture, Codex execution and outbound message tests remain outside this slice. Arming is an explicit configured reminder action; tests never deliver actual notifications.
- Hosted writes denied. Loopback bridge rejects Origin and wrong Host; payloads bounded/strict; snapshots local; no real secrets or private runtime state in tests.
- Durable receipts: same key/body returns prior result; key/body mismatch conflicts; interrupted/ambiguous execution is never automatically replayed. No UI success until confirmed response.
- Preserve existing quiet-hour policy. Urgent bypass and catch-up aggregation remain separate follow-ups; do not claim those are delivered by these controls.

## Review focus

1. A read token or reminder token must not obtain plan/capture/Outlook authority.
2. A lost response/restart must not produce duplicate drafts or notification jobs.
3. Source edits/new drafts while Hub is open must cause refresh-required behavior.
4. Browser/hosted/untrusted origins must fail before the local credential is read.
5. Preview controls and form errors must not initiate real commands or misreport a partial result.

## Tasks

- [x] Test and implement Secretary command receipts, scoped auth and bounded command route; fake callbacks verify no live services.
- [x] Reuse existing server planner/reminder functions behind minimal callbacks, preserving fingerprint and identity checks; extend pairing utility with explicit scopes.
- [x] Test and implement Hub command contracts/client/owner route with fixed destinations and safe errors; retain snapshot-only default grant.
- [x] Build explicit plan/reminder controls with synthetic preview, editable date/capacity, Desktop default and Discord opt-in; refresh from authoritative saved state.
- [x] Run full suites, both type checks, production build and relevant browser screenshots; fresh review, documentation and decision log.

## Execution ledger

- Ruling: this implements the approved third increment. Project namespaces and independent QA are confirmed roadmap decisions, not an implied grant to run more processes or expose existing vault content.
- Ruling: rebuild creates a new local draft only; it does not save to Obsidian or publish Outlook. Original source tasks must still match; source review remains in Secretary.
- Ruling: Desktop is initially selected, but no reminders arm until the owner presses the action. Discord requires selecting that destination and a separately paired reminder scope.
- Source guidance: `workerWake.ts` keeps wakeups in main service; `control.ts` separates enforcement from model messages; `integrationBroker.ts` grants per-capability tokens; `triggers.ts` treats outside directives conservatively. Bej keeps explicit fixed commands rather than port an open proxy or auto-permission flags.

- Complete: scoped receipt service, actual-app safety regressions, paired capability utility, fixed Hub proxy and explicit preview/live controls.
- Review fixes: scoped scans do not reconcile reminders; paused destinations cannot be resumed indirectly; snapshot validation and plan publication share the Secretary reentrant lock.
- Verification: Hub64 tests pass; Secretary204 tests run with3 skips and no failures; both type checks and production build pass. Desktop/mobile synthetic screenshots inspected; actual live setup remains opt-in.
