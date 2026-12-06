# Phase 1 planning code and live acceptance readiness — November 16, 2026

Follow-up: the owner subsequently approved setup and exact test times. Local vault configuration, scoped pairing, live plan/assignment/import, an owner-visible daytime notification, real outage/reconnect/no-duplicate verification and approved source/Hub closeout are complete. See [live evidence](HOGWARTS-PHASE-ONE-LIVE-VERIFICATION.md). Broader release gates remain open; the code-verification record below describes the earlier pre-setup checkpoint.

Planning coordination code is delivered. **Phase 1 is not yet accepted live.** See the [setup/acceptance package](HOGWARTS-PHASE-ONE-LIVE-ACCEPTANCE.md) for the remaining exact setup boundaries. The owner selected a dedicated test task; this does not authorize arbitrary vault/source/Outlook changes or arming reminders.

## Delivered behavior

- Strict project coordination records: local project assignee, explicit planned/due dates and priority, acyclic same-project prerequisites. Only owner completion releases a prerequisite. Transitive reopening blocks dependents again and invalidates affected execution grants. Old no-coordination journal records still replay; QA does not fabricate owner completion.
- Dumbledore's deterministic daily briefing: explicit deadlines/overdue work, blocked/completed/cancelled outcomes, carryover proposals, unscheduled tasks, prerequisite blockers, capacity/interval/overlap conflicts and source/project deadline disagreements. Linked active deadlines are not double counted. A completed Hub task cannot hide an unconfirmed source deadline. Another date's snapshot cannot supply the selected date's assignments/reminders.
- Stable identity projection joins selected saved Secretary tasks, source-plan assignments, project briefs and manual development/QA revision references. Project/source assignments remain separately labeled and governed. Missing/ambiguous source membership is unknown, never inferred deletion/completion. Actual agent run is explicitly unavailable; real run/artifact linkage remains Phase 2.
- Secretary fixed-time controls and dated locks survive rescan/rebuild/reflow. Exact cached approved Outlook blocks are protected; unsafe collisions, capacity, unknown ownership, stale/deleted sources or unsupported dependencies refuse. Source changes during planning refuse persistence. Old unlocked/differently locked/subsequently unlocked drafts cannot override a newer saved lock decision. Hub refuses cross-date carryover of fixed blocks.
- Credential-free native Secretary Source inbox/Today review handoff. Native exact source/Outlook approval screens retain authority and per-tab authentication. Preview/remote views cannot open live review links.
- Read-only `/hogwarts status|today|attention|review` definitions and bot handler, with singular-owner plus server/channel checks before reads; bounded title/reminder-only projection and no mentions. **Not registered or tested on live Discord.** No new Discord writes or approval endpoint exists.

## Verification evidence

| Check | Result |
| --- | --- |
| Hub domain/API/UI-regression suite, including `.test.tsx` handoff coverage | **125 passed**, 0 failed/skipped; [log](../../docs/hogwarts-phase-one-tests.log). Default test script now includes both TS/TSX patterns. |
| Hub core and web TypeScript | Both exit 0. |
| Hub production build, Next 16.4.6 | Exit 0; [log](../../docs/hogwarts-phase-one-build.log). |
| Secretary full Python suite, normal local IPC permissions | **223 run, 3 skipped**, no failures (220 passed); [log](../../docs/hogwarts-phase-one-secretary-tests.log). |
| Secretary frontend, implementer verification | 116 Vitest tests passed; `npm run build:bej` (TypeScript + Vite) passed. Final reflow fix changed Python only. |
| Integrated synthetic browser, isolated temporary production server | Dates/priority/assignee → overdue/carryover briefing → prerequisite blocking/release → selected import → stable source assignment linkage pass at desktop 1440px and phone 390px; no overflow, browser exceptions or live Hogwarts API requests; [log](../../docs/hogwarts-phase-one-browser.log). |

Ignored screenshots under `artifacts/hogwarts/phase-one/` were inspected. The local browser aid is `tmp/phase-one-smoke.mjs`; it waits for hydrated controls before interacting and stops only its own server/browser. Initial automation used an SSR-visible selector and submitted before hydration; the selector was corrected and the complete workflow rerun successfully. No product security control was disabled.

New tests were observed RED→GREEN for dependencies, unsafe/stale locks, old-draft reflow, missing briefing linkage and cross-date isolation. Independent Task 1/3 review passed 34 related tests. Task 2 review found one important old-draft reflow flaw; regressions reproduced it, it was fixed under the persistence lock, and independent re-review passed all 7 locked-route tests with the finding addressed. Final whole-change review found no important remaining issues and passed 19 focused tests; the date-isolation follow-up passed all 6 briefing tests.

## Remaining acceptance and boundaries

Live owner/Secretary pairing, vault reconciliation/backups, one explicitly armed real desktop reminder and restart/offline/quiet-hour/no-duplicate acceptance remain open. Live source-edit/deletion/concurrency and Outlook approval invalidation must use deliberately selected test data and native exact previews. New Discord command registration is an external change requiring approval. Existing Secretary reminder/calendar ownership records are preserved, not reset or published in evidence.

Human teammate expansion stays deferred under the confirmed initial owner-only scope. Real agent runs, enforced vault access, automatic learning and remote heartbeat transport remain later-phase work. No live service was started/restarted, credential grant created, test note written, model invoked, source checkbox edited, Outlook block changed, Discord command registered or message sent. Changes remain uncommitted in the existing mixed working trees. Existing broader visual/accessibility/performance gates remain open.
