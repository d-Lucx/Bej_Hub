GATE: FAIL 38 (round 1 of 3)

# Hogwarts read-only increment verification

Verified November 16, 2026. The owner approved the design before implementation. This covers the first read-only increment, not the full harness roadmap.

## Delivered

- Opt-in `/hogwarts` page: original procedural Phaser Great Hall, three selectable personas, equivalent DOM controls, task placement filters and preview states.
- Synthetic preview and live saved-plan mode are separate; fixtures never replace failed live data.
- Eight-hour local owner session, one-use ten-minute bootstrap, separate bridge credential and explicit revoke/reset utilities.
- Scoped Secretary loopback endpoint reads one SQLite transaction without source scans, reminder reconciliation, model calls or external delivery.
- Reminder projection follows date/source identity across drafts; auth denial clears private data. Transport failures may retain a labeled stale screen.
- Existing studio and separate Secretary service remain intact. No live vault, configuration, service, account, Discord or deployment changes were performed.

## Automated evidence

- Hub: **53/53 tests passed**. Baseline:46/46.
- Secretary unittest: **193 tests run,3 skipped, no failures**. Five new bridge tests use synthetic state.
- Both Hub TypeScript configurations passed.
- Next.js production build passed, including all new office and API routes.
- Fresh review findings fixed: reminder association across drafts, auth-denial redaction, abandoned bootstrap-lock recovery. Concurrency testing exposed a Windows rename race; exclusive file locking now allows only one of twenty competing consumers.

Python event-loop sockets and Chrome require an approved unsandboxed run in this Windows environment. Tests/browser checks ran outside that restriction; they did not use live accounts or change services. The pnpm wrapper initially failed on a sandbox symlink operation; installed Node tools ran the checks directly.

## Visual evidence and limitations

Software dashboard; charcoal/stone panels, parchment text, antique gold and house accents. Original procedural room assets, no added remote fonts or stock photography. The generated concept is an art reference, not a runtime background or sprite atlas.

Inspected screenshots at1440,1024,768,390 and320px, including reduced motion and offline preview. Ignored artifacts are under `artifacts/hogwarts/`. Rendering and obvious clipping/overlap were checked. No claim of complete interaction, keyboard or screen-reader testing is made. Compact metadata and mobile room/profile ordering need further usability review; mobile currently retains the room before the task list.

The standalone layout checker crashed (`r.sections is not iterable`), so its five-size automated pass is unverified. The finish gate completed with38 findings and32 warnings; the earlier actionable slash text-contrast finding was fixed. No checker files were edited and no blanket waivers were created. A separate performance audit was not run.

The [full gate output](HOGWARTS-VISUAL-GATE.txt) preserves every open finding and warning summary. They predominantly enforce marketing structure: full-screen heroes, section-height rhythm, conversion CTA, dealt visual moment, kit `.wrap`, and imagery per section. These conflict with the approved persistent-navigation operational dashboard. Padded tables, inset profiles, compact status banners, text-first task records and app navigation are intentional. Marketing-only requirements are superseded by the explicit app brief; this is **not** a `GATE: PASS` claim. The generic heading and fine-grained type scale remain polish candidates.

## Not activated or implemented yet

Live Secretary update/pairing and vault cutover have not been performed. Running configuration is unverified. Planner controls, new urgency/reminder behavior, Codex execution, scoped memory learning and remote heartbeat transport belong to subsequent increments. Local assignment tracking is now implemented as documented below. Existing reminder/calendar policies have not been changed. Source edits remain local and uncommitted; no push or deployment was performed.

See [local setup and rollback](HOGWARTS-LOCAL-SETUP.md).

## Local assignment increment — November 16, 2026

Assignments can now be tracked locally for the owner, Research, Development and QA roles. The immutable assignment journal is separate from Secretary state; it stores stable task identity, assignee, version and time without task titles or note bodies. Live saves require a current plan and local owner session, exact mutation origin, bounded input, expected version and idempotency key. Preview changes are transient and cannot call the live save endpoint.

Verification: **61/61 Hub tests pass**, both TypeScript checks pass and production build passes. Added tests cover persistence, changing draft IDs, no private title storage, duplicate/lost-response retries, conflicting edits, missing tasks, partial/corrupt journal files, stopped-service lock recovery, remote/anonymous/foreign-origin rejection, bounded input and safe conflict/error responses. A reviewed stale-empty-poll regression is fixed: earlier responses cannot erase a newly saved first assignment for a task still in the current plan. Fresh review reports no important remaining findings.

Inspected updated desktop1440px and phone390px/reduced-motion screenshots. Full end-to-end live pairing and assistive-technology interaction remain unverified. The earlier visual gate findings remain open; this increment does not claim a marketing-gate pass. Secretary source was unchanged, so its earlier193-test result was not rerun for this Hub-only increment. No live notes, reminders, calendar, Discord, account or process configuration was changed.

The owner requested local reference clones before continuing. Both are pinned and clean: [source inventory](HOGWARTS-REFERENCE-SOURCES.md). No reference code/assets were copied or installers executed.

## Scoped Secretary controls — November 16, 2026

Implemented local draft rebuilding from the existing task list and explicit reminder arm/disarm commands. Planning and reminder credentials are independent of snapshot access. Desktop is selected initially; Discord is opt-in. These controls do not start agents, edit source notes, publish Outlook blocks or automatically enable paused destinations. Project workspaces and sequential independent QA were confirmed and recorded as later execution work.

Durable SQLite receipts cache exact retries; interrupted outcomes fail closed. Source fingerprints and current snapshot versions are checked. Scoped planning does not reconcile/cancel reminders. The shared reentrant service lock covers freshness validation through the command mutation against concurrent plan commits. Reminder disarming uses same-day stable source identities across drafts, preserving unrelated tasks/channels; the UI shows earlier-draft times rather than implying they moved with a rebuilt plan.

**64/64 Hub tests pass; Secretary204 tests run with3 skips and no failures.** Both type configurations and the production build pass. Tests cover scoped credentials, stale/vault mismatch rejection, idempotency/restart/interruption, actual app registration, no unrelated reminder mutation, paused destination preservation and serialization. Fresh review reports no important remaining findings after the scope/race fixes.

Desktop and reduced-motion phone preview screenshots were inspected. Live pairing and actual notification delivery have not been tested or enabled; no running Secretary restart, vault cutover or account change was performed. The existing marketing-layout gate findings remain open, and this slice does not claim a comprehensive accessibility/performance audit. Urgent quiet-hour exceptions and catch-up summaries remain follow-ups, not delivered by these controls. See [scoped setup](HOGWARTS-LOCAL-SETUP.md).
