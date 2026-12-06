# Hogwarts task outcomes implementation plan

> **For agentic workers:** Use superpowers:executing-plans for inline implementation and one fresh independent review.

**Goal:** Let the owner record blocked, cancelled and completed work with durable evidence while preserving separate QA and source authorities.

**Architecture:** Extend the existing project command journal and pure transition. Keep optional outcome fields backward compatible; project reads and retries remain local. Project UI and attention read the same state; execution readiness rejects closed/blocked work.

**Tech stack:** TypeScript, Zod, React/Next.js, existing filesystem journal and node:test. No new dependencies.

**Spec:** [Owner-recorded task outcomes](../specs/2026-11-16-hogwarts-task-outcomes.md).

## Constraints and rulings

Reuse the authorized current checkout; preserve prior uncommitted work. No commits, service restarts, private vault access, live pairings, reminder changes or model/provider requests. Existing owner/session/origin checks apply. The confirmed private app design takes precedence over landing-page conventions in design-taste-frontend. UI/UX search Python launcher is unavailable; use verified local accessibility/form guidance as fallback.

## Review focus

Legacy journal replay, terminal-state approval bypass, stale/concurrent saves, blocked-to-completed shortcuts, private notes leaking into summary, no source side effects.

## Tasks

- [x] 1. RED→GREEN domain/journal tests: transitions, reasons, history limit, restart/idempotency/CAS, latest-revision QA, blocked/terminal mutation guards. Extend `project-contracts.ts` using a focused `task-work.ts` helper.
- [x] 2. RED→GREEN attention/admission tests: blocked priority, terminal exclusions/counters, private evidence omission and non-open admission refusal. Extend `attention.ts`, `execution-policy.ts` and typed admission inputs as needed.
- [x] 3. Add accessible `task-work-controls.tsx`; integrate with `project-board.tsx` and attention totals. Reuse existing disabled/error/unknown-save behavior. Hide unavailable dev/QA/approval forms while retaining history.
- [x] 4. Full test suite, both type checks, production build; independent scoped review, resolve important findings, document evidence and update checklist/changelog.

## Progress

Planning: scope derived from already approved §5; implement inline without reopening settled product decisions. No full phase-1 completion claim until its live exit conditions pass.

RED observed: five new journal tests rejected the unsupported command; the second RED run exposed missing blocked attention and admission refusal. GREEN: 20 focused domain/attention/admission tests pass. Existing import/journal replay tests also pass.

Final verification: 104/104 tests, both TypeScript configurations and production build pass. Synthetic browser checks at 1440px/390px pass with no live API requests or browser exceptions; screenshots inspected. Fresh independent review found no actionable critical/important issues and independently passed 22 focused tests. Evidence links and diff whitespace checks pass. Shared checklist and changelog updated; full Phase 1/live acceptance remains open. See [verification](../../HOGWARTS-TASK-OUTCOMES-VERIFICATION.md).
