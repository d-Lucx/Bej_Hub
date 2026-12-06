# Bej-Secretary authenticated localhost bridge

## Connection and authority

Set `BEJ_HUB_LIVE_SECRETARY=1` for the local Hub process. The bridge is disabled in hosted, CI, and test processes. Bej-Secretary owns its Windows process, saved plans, Manila scheduling, task source checks, and durable reminder dispatcher. Hub never starts or stops the daemon and does not send its reminders.

| Hub surface | Secretary contract |
| --- | --- |
| Today and Connections | `GET http://127.0.0.1:8766/bridge/hub/v1/snapshot?date=YYYY-MM-DD` with the `hub.snapshot.read` bearer credential. A validated snapshot serves as the heartbeat and advances last contact, even on a date with no saved draft. |
| Selected task import | Hub preserves the Secretary instance ID and stable source ID. It also binds each selected import to the current snapshot version. Refreshing or importing the same source again cannot create a second task in the same project. |
| Owner plan and reminder controls | `POST /bridge/hub/v1/commands` uses the separately scoped planning or reminder credential and the precise date, plan ID, snapshot version, and original idempotency key. Desktop and Discord arming are explicit owner actions. |

Secretary credentials are read from the existing Windows-backed credential store through `hub_pair.py read-credential`. Hub never returns the bearer credential to a browser. The browser boundary requires a paired Hub owner and same-origin POST. The loopback bridge rejects browser-origin requests and credential mismatches. The snapshot is strictly validated and contains saved task metadata, scheduled task blocks, and reminder statuses. The current contract exposes no free/busy availability and no urgent reminder command. Hub displays availability as unknown and never turns a task priority into an urgency override. Source notes, audio, and transcripts stay outside the bridge.

The Hub outbox persists pending commands and sanitized receipts in its private local data directory. A lost transport reply can be retried from Connections with a current owner session and the original command and key. The scheduler's own receipt prevents a duplicate action. A daemon-declared uncertain effect requires owner review. A GET may refresh health and catch-up status; it never sends a Secretary command. The in-Hub catch-up summary counts current scheduled tasks with missed reminder receipts during the disconnect across up to seven Manila dates. It defers until 06:00, stays associated with one reconnect record, and produces zero outbound notifications.

## Verification on December 4, 2026

- Core `node node_modules/typescript/bin/tsc --noEmit` and web `node node_modules/typescript/bin/tsc --project tsconfig.web.json --noEmit --incremental false` both passed.
- The Windows Hub regression run used `node --experimental-sqlite --import tsx --test --test-concurrency=4` and the Secretary bridge, commands, owner/session, quiet-hours, projects, assignments, Discord office/runtime/extended, Discord review sync, office projections, and Operator panel suites. All 58 tests passed. The transitive controller-pin fixture passed separately. Fixtures covered task re-sync, timeout after commit, retry after Hub restart, conflicting keys, foreign origin, owner denial, upstream uncertainty, and Manila quiet-hour catch-up.
- In `Bej-Secretary/bej-companion`, `python.exe -B -m unittest test_hub_bridge test_hub_command_scopes test_hub_commands test_hub_actions` passed all 22 tests with disposable state.
- The Windows host probe used the existing listener on `127.0.0.1:8766`. The companion snapshot returned 401 without a credential and succeeded with the Windows-backed snapshot credential. Isolated invocations of the real Hub Today and Connections handlers returned 200 using a disposable local owner session. Anonymous Today returned 401. Both December 4 and December 5 Manila returned valid saved-state snapshots with no saved draft. Connections showed Hub online, Secretary online with last contact, and no active runner reservation.
- The listener PID was 24328 before and after the final smoke. The smoke sent zero live POSTs, armed no reminders, and made no source-note, scheduler, or service configuration changes. Its owner and Hub outbox state were isolated and removed. The flag was set for the smoke process only. The running Hub deployment was left in place.
- The Hub audit matched 525 of 536 starting file hashes before documentation. The other eleven paths were the scoped client, route, UI, credentials, configuration example, and changelog changes. No Secretary repository file was edited or staged. `git diff --check` passed.

The live Secretary daemon IPC gate is verified for authenticated snapshot reads. Live reminder arming and delivery were outside this read-only smoke. Windows ConPTY Codex spawning, Outlook batch writes, and Discord.js token delivery remain open.
