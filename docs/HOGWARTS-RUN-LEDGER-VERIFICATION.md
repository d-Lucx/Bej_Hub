# Transactional run ledger — verification

SQLite (`run-ledger`) is the authoritative run audit trail, with launch and containment receipts in their private stores. Routine runs, probes, and staged-login cleanups require no prose entries here or in the checklist. Reserve Markdown updates for shipped user-facing milestones.

For Development and QA, use `run-approved-review` followed by `run-approved` with the returned digest. Pass `--with-probe` to both commands to require a new probe. Otherwise the controller reuses fresh proof for the exact launch or runs the missing probe under the same consent. Development can include a reviewed same-seal retry allocation. Research uses **Approve & Run** on its launch card. A new or changed scope still requires its own reviewed seal. Unknown termination or ambiguous publication retains recovery evidence.

Date: **2026-11-17**. This controller-only persistence core is disconnected from live admission, the read broker and all HTTP/UI/Discord routes. All ledger databases created during verification were disposable synthetic temporary fixtures. No real ledger, worker, model, vault, calendar or external action was initialized.

The default database is `join(executionDirectory(), 'ledger', 'ledger.sqlite')`, alongside the existing execution root's `attempts` evidence. A nonempty legacy attempts directory blocks every mutation, including exact retries. No legacy receipt is imported, deleted, ignored or reinterpreted; actual reconciliation and activation remain pending.

Node's built-in `DatabaseSync` uses WAL and verifies `synchronous=FULL`. Each `BEGIN IMMEDIATE` transaction authorizes the command synchronously against detached command/state values, then atomically commits its checked projection, exact command receipt and outbox event or acknowledgment. Failure rolls back all three. Reads use a consistent read transaction. Exact retries reauthorize and compare the entire normalized command, including expected revision and metadata. Acknowledgments persist without producing acknowledgment events.

Parent limits are immutable per project/task. Reservations deduct from cumulative remaining allocation, approval IDs cannot be reused for that task, and one durable office-wide reserved/running/unknown slot survives reopen. Usage must be cumulative, sequenced and monotonic. Unknown, estimated or excessive usage retains the slot and cannot settle. Only running runs with measured counters and termination/artifact references settle and release unused reservation. Stored parent totals must exactly equal settled run usage. Evidence references validate shape; the future trusted controller must prove their provenance and actual process termination.

Strict bounded schemas, receipt/event consistency, payload digests and storage limits fail closed. Existing ledger directories with missing/corrupt databases require explicit recovery. Directory aliases, database/sidecar links, nonregular files and hard links are refused; errors omit raw SQLite/filesystem details. The store must remain private to the controller, with external writers excluded. These path checks are not OS isolation or protection against a hostile local process racing arbitrary file replacement. A crash during first initialization may leave storage requiring explicit recovery; it never silently initializes an established empty/corrupt database.

Verification commands and results:

- `node --experimental-sqlite --import tsx --test tests/hogwarts-run-ledger.test.ts`: **13/13 passed**.
- `npm test`: **186/186 passed** outside the packaged Windows sandbox, which is required to create the existing synthetic symlink/junction fixtures. The initial sandbox run passed 184 and failed those two fixture-creation operations with `EPERM`; neither was a ledger failure or skipped test.
- `npm run check` and `npx tsc --noEmit -p tsconfig.web.json`: **passed**.

The 13 ledger tests cover reopen and exact retry/conflicting metadata, persisted global active/unknown reservations, cumulative parent limits and spent approvals, measured settlement, sequence gaps/reuse/regression, overrun, unknown/estimated telemetry, detached mandatory authorization including replay, established storage loss/corruption, hard links, durable acknowledgments, transaction fault injection and legacy evidence preservation. The default-path test compares the existing execution root without opening live storage.

The controller independently repeated the full suite: **186/186 passed**, with zero skips/failures. The fresh reviewer independently passed **13/13 ledger tests**, found no Critical/Important issues and identified an obsolete future-storage ownership row; that row now names the implemented database path and pending migration/activation boundary.

Production build/UI checks remain their prior recorded result; this increment changes no routes or UI. The broad live cumulative-budget gate stays open: legacy reconciliation, authenticated accounting provenance, trusted project/worker admission integration, OS enforcement, provider cost authority, process termination proof and actual restart/recovery acceptance are still required. The future caller must hold worker → project → ledger locks and must not wait on external/model work from inside `authorize`.

Official references reviewed for this increment: [Node 24.22.1 SQLite API](https://nodejs.org/download/release/v24.22.1/docs/api/sqlite.html), [SQLite PRAGMA documentation](https://www.sqlite.org/pragma.html). The test launcher supplies `--experimental-sqlite` for the retained Node 22.12 engine floor; actual verification used installed Node 24.22.1.

Follow-up checkpoint (2026-11-17): the private patch proposal core now composes the read broker with this ledger for metadata-only proposal receipts. The original increment/results above remain historical evidence. See [patch proposal verification](HOGWARTS-PATCH-PROPOSALS-VERIFICATION.md) for its final counts, running-scope retry guard and remaining live boundaries.

## Legacy Discord outbox compatibility

November 26, 2026. A retained `discord-outbox.json` beside the project journal caused project reads and saves to fail recovery checks. Project replay now excludes that known filename from its commit list. The regression verifies that the outbox bytes are preserved, project saves continue, and an unexpected JSON file still blocks replay.

All 32 focused tests and both TypeScript checks passed. Staged build `_0eRPlNMMh-FFHNRuTw-R` in `tmp/legacy-outbox-compat-stage` passed the production build and loopback smoke tests. The installed build remains `Dnwy7pqVB0-LaLOIzLDjA`. The controller-pin assertion passed in the packaged sandbox, but its fixture cleanup failed with `EPERM`. Automatic review rejected the Windows host retry because the usage limit prevented review, so that command did not run. The host pin check and promotion remain open.

The owner subsequently approved promotion. The Windows host controller-pin retry passed with clean fixture teardown. Build `_0eRPlNMMh-FFHNRuTw-R` now serves loopback port 3000 from Hub PID `23932`. Four pages returned HTTP 200. The Projects, Operator and heartbeat APIs returned HTTP 401 with `private, no-store` for anonymous requests. Generating `.next` route types preserved the reviewed Operator route hash. Secretary PID `18960` and Discord reader PID `15960` stayed in place. Rollback build `Dnwy7pqVB0-LaLOIzLDjA` is retained in `tmp/legacy-outbox-release-rollback`.

## Discord admission revision binding

November 26, 2026. Discord pause and resume now show the saved admission revision and the same review digest used by the local controller. A new interaction with a mismatched digest creates no outbox entry. The controller receives the original digest and validates it under its write lock. Exact interaction replay uses the durable receipt and cannot repeat the transition. Earlier day-based previews require a fresh preview.

Both TypeScript checks passed. The focused Windows host run passed all 65 tests, including native cancellation and heartbeat checks. The packaged sandbox run passed 62 tests and failed those three native checks. The regression verified that a pause preview becomes stale after a separate pause and resume, creates no receipt, and that a fresh confirmation and exact replay apply one transition.

The live baseline was admission `open` at revision 2 with no worker reservation or lock at ledger revision 440. The read-only CLI preview returned pause digest `a7fb3008df749c33bc3c36fe0e9df0a9da2f7f71e98d65438d7ea8dcef3ee0fa`. Proposed live acceptance uses the configured private Discord channel to pause revision 2, verify paused revision 3, and apply a fresh resume only from revision 3 to restore open admission at revision 4. Review the two exact receipts and the idle ledger after the test. This requires approval to restart the reader with the following source and to perform both live transitions.

| Reader source | SHA-256 |
| --- | --- |
| `src/hogwarts/discord-office.ts` | `68fb203f6ca27c7b99d26b827d242c1fd109ea37da4eaa973bc3174b6f419052` |
| `src/hogwarts/discord-reader.ts` | `1286b216926aeb12530ee6f7e32d07fc877339943a0d3cb7dd5b63e30665d9b7` |

### Approved live Discord pause and resume

The reader restarted with the reviewed files and reconnected as PID `15960`. Stopping the scheduled wrapper left the previous Node process running. The verified orphan was stopped and its lock archived at `tmp/discord-gateway-retired-lock-15604.json` before the new task started.

In the configured private Discord channel, the pause preview matched the controller digest at open revision 2. One confirmation saved paused revision 3. The fresh resume preview matched digest `8d1eaa9b6c8285ddf7cc8dff30680001772e0f70aeef58c7287ac963b63e834b` at revision 3. One confirmation restored open admission at revision 4. Both responses were ephemeral. The local ledger stayed idle at revision 440 with no worker lock. Gateway outbox revision 6 contained one delivered receipt with one attempt for each exact approved digest. A separate older receipt was preserved.

## Discord assignment target validation

November 26, 2026. The Discord assignment handler now resolves the selected project and task under the project write lock before changing the roster. Only saved tasks in the open work state are eligible. The project lock covers both validation and the roster update. The fixture reproduced a missing-task assignment before the fix, then verified refusal for missing and cancelled tasks and success for a saved open task. All 28 focused tests and both TypeScript checks passed. The running reader was started before this follow-up change and needs a separate release review to load it.

## Shared Discord receipt review

November 26, 2026. The Gateway reader and Operator now resolve the same existing Gateway outbox path. The Operator prioritizes uncertain receipts and distinguishes an unreadable store from an empty one. The older project outbox is inspected for a review flag. Its receipts are retained without automatic migration or reconciliation.

The Operator attaches the displayed receipt digest to a delivered or unsent decision. The store rechecks the exact receipt and the owner session under the write lock before publishing the decision. A fixture with the same key in both stores verified that only the Gateway receipt changes. Tests also verified refusal of missing or stale digests and a session revoked during the action, visibility of an older uncertain receipt, and unavailable status for unreadable storage. All 22 focused tests and both TypeScript checks passed.

The isolated production build `Dnwy7pqVB0-LaLOIzLDjA` is staged in `tmp/discord-receipt-stage`. The compiled Operator route SHA-256 is `92cf8383982e7262f454368d93641993bc3f881e91c08666045dc3a57af4d35d`. Loopback smoke returned 200 for the Castle Rooms pairing page and private, no-store 401 and 403 responses for anonymous and foreign-origin requests to the Operator and heartbeat APIs, including the reconciliation POST. The installed `.next` build remained `OzqyfhFP3nAT8BdMIrdND`.

The full Windows host suite ran with test concurrency two and a 300-second default timeout. All 482 tests passed, with zero failures, cancellations or skips. The previously intermittent sealed Development test and both previously timed-out fixtures passed in this run.

Read-only preflight found no receipt file at either default path. The worker stayed idle at ledger revision 440. Live deployment, Discord reader restart and a live mutation test require exact approval.

### Approved Hub promotion and reader restart

The owner approved promotion and restart on November 26. Build `Dnwy7pqVB0-LaLOIzLDjA` now serves `127.0.0.1:3000` as PID `14560`. Rollback build `OzqyfhFP3nAT8BdMIrdND` is in `tmp/discord-receipt-release-rollback`. The first promotion attempt rolled back after a literal Cache-Control assertion failed. The retry checked the `private` and `no-store` directives independently and passed all four page and both private API checks. Secretary retained PID `18960` on `127.0.0.1:8766`.

The installed Discord task was ready with a lock for an absent process. The lock for PID `13832` was archived at `tmp/discord-gateway-stale-lock-13832.json`. The reviewed task restarted and wrote a fresh connection confirmation for PID `15604`. The live Discord metadata check verified the configured application and private channel with zero writes and zero messages. The ledger stayed idle at revision 440, and neither default outbox had a receipt file. An interactive mutation test still needs its exact command, target and intended state change. The metadata check establishes connectivity.

Post-promotion web typechecking found that copied route types still referenced the staging directory depth. `next typegen` regenerated them for `.next`, and the web check passed. The promoted build ID and Operator route SHA-256 matched the reviewed candidate after regeneration. The host independently confirmed both loopback listeners, the running reader and HTTP 403 for a foreign-origin Operator POST.

## Discord command replay and outbox capacity

November 26, 2026. The Discord outbox refuses new entries at its receipt or byte limit and retains exact replay for saved keys. A repeated interaction with a pending, uncertain, or exhausted receipt cannot invoke the assignment or admission operation again. Callback failure records an uncertain outcome with a fixed message. A configured outbox requires the Discord interaction ID before dispatch. A pending receipt left by an interrupted process requires review before another attempt.

The 21 focused tests covered full-store replay, concurrent assignment replay, uncertain callback results, the interaction ID requirement, read-only Discord behavior and Operator API behavior. The tests used disposable storage and injected handlers. The running Discord reader, its configuration and its stored receipts were outside this verification.

Both TypeScript checks and isolated production build `HhZkr4Dda7KSW6xa4tWjo` passed. The candidate is in `tmp/discord-outbox-replay-stage`. Loopback smoke returned the Castle Rooms pairing page at 200 and private, no-store refusals for unauthenticated and foreign-origin Operator and heartbeat requests. Installed build `OzqyfhFP3nAT8BdMIrdND` remained in `.next`.

The Gateway reader writes to its Gateway outbox directory. The existing Operator reconciliation reads a project outbox. Review the canonical receipt path and reconciliation behavior before releasing the reader changes or executing any live mutation test.

## Heartbeat freshness and reconnect evidence

November 26, 2026. The receiver checks the signed sample’s freshness, laptop identity, advancing sequence, and nondecreasing observation time while holding the store lock. An expired, future-dated or conflicting report leaves the last accepted contact intact. A failed store read returns HTTP 503 from the owner heartbeat endpoint and appears as unavailable evidence in the Operator console. Reconnect invalidates approvals with unreadable expiry or an invalid clock. The sender refuses HTTP redirects, and the CLI refuses combined or unknown flags before reading the ledger.

All 13 focused tests passed across the heartbeat API, remote heartbeat, quiet hours, Operator API and panel, and Castle Rooms. The CLI preview reported zero writes at ledger 440. `--preview --send` exited with `Use --preview or --send.`

Both TypeScript checks passed. Isolated build `8H5flxH0RwleeoxM1ZpBl` is staged in `tmp/heartbeat-freshness-stage`. The compiled heartbeat route SHA-256 is `e1d25aeed6b00135a457a52d5703fac8ea9c4a077956f43d847084adac569860`. The ephemeral loopback preview returned the Castle Rooms pairing page at HTTP 200. The Operator and heartbeat APIs returned 401 for anonymous requests and 403 for foreign origins, all with `private, no-store`. The full sandbox suite reported 411 passes and the same 75 failed test names as the previous run. Full Windows host verification and signed-in owner acceptance remain open.

After the owner approved host testing and signed-in acceptance, an isolated Windows host preview on `127.0.0.1:3000` served this exact build. Paired Chrome showed Castle Rooms, the agent selector and audit, and the Operator heartbeat status `unconfigured · no verified remote heartbeat recorded`. Browser verification covered the Library controls. Scoped search results were covered by disposable fixtures. The preview process was stopped.

The first Windows host suite reported 477 passes, one sealed Development broker denial, and two fixture timeouts. Serial retries passed the fixed-check workspace and Development/QA recovery fixtures in 93.5 and 148.9 seconds. The sealed Development broker test denied the read again in the grouped retry, then passed one focused run and five consecutive standalone repeats. The test now prints the broker's sanitized denial category on a mismatch. Every initially incomplete test passed on retry. A clean single full-suite run remains unverified.

Live transport still requires a reviewed sender identity and destination. The current POST route requires same-origin and owner session checks alongside HMAC verification, while the CLI sends the signed envelope without a browser session. Synthetic delivery tests supply authorization through the test seam. Verify the approved transport on the Windows host before enabling recurring sends or testing sleep and reconnect with live data.

## Castle Rooms evidence and Library scope

November 26, 2026. Castle Rooms reads the durable admission state and the same ledger and worker lock inspection used by the terminal. An unreadable ledger reports unavailable evidence, and an orphaned lock calls for review. Castle Rooms and the Operator audit require a positive recorded no-model control and termination check with a SHA-256 matching the configured executable. A vault audit pass requires a successful read-only layout inspection. These observations do not authorize a launch.

Library search resolves the selected agent against the saved roster and searches only that agent’s own memory namespace. The search checks the profile again before returning hits. The Library chooser lists registered agents with enabled memory scopes. Project-wide, shared lesson, and personal access require their own grants. The exact policy-diff preview stays read-only.

All 12 focused tests passed across Castle Rooms, security audit, Operator API, source invalidation and worker inspection. Fixtures covered paused admission, an orphaned lock, unavailable ledger/vault evidence, an executable replacement after a recorded check, and search scope. The local emergency-stop review reported idle ledger revision 440 and no active reservation.

Both TypeScript checks and the isolated production build passed. Candidate `_VL-_ow_9mvtpqlpULPLj` is in `tmp/rooms-evidence-stage`. Compiled `rooms/page.js` SHA-256 is `254abf85079e3890c2f162dc2a7bb71ffa89b6f151def12932ed00abb7d5d020`. An ephemeral loopback server served Castle Rooms with the owner pairing gate (200), and the Operator API denied anonymous (401) and foreign-origin (403) requests with `private, no-store`. The preview process exited after the checks. The existing `.next` and `tmp/operator-ui-stage` reported build IDs `OzqyfhFP3nAT8BdMIrdND` and `UN8AaitDfjbhHgXmlOlmF`. The runner observed no listener on ports 3000 or 8766.

The full suite reported 409 passes and 75 failures in this Windows sandbox. The failures include denied fixture creation and cleanup, symlink creation, and native job startup or termination checks. The controller pin inventory test passed. Strict Windows host verification and signed-in owner acceptance of this candidate remain open before promotion. The prior live emergency-stop probe expired. A future live attempt requires fresh reviewed evidence and the separate launch decisions.

## Migration and ledger dependency split

On November 20, the read-only migration guard moved to `execution-migration-state.ts`. The migration command still creates the empty SQLite ledger during cutover, and ledger writes still validate existing migration evidence before authorization. The new fixture corrupts the active backup and verifies that a ledger mutation is refused before its authorization callback runs. The migration command retains its existing guard export. Future native candidate reviews include the guard file in the controller pins.

The refreshed [Graphify report](../tmp/graphify-hogwarts/GRAPH_REPORT.md#import-cycles) covers 79 files and reports zero import cycles. Its questions about central modules and weakly connected communities guide source review. The Research vault root loader and Discord project reader are passed as callbacks at the reported call sites. The suggested direct relationship between artifact storage and controller path validation could not be established from those call sites. No dependencies were added in response to graph scores.

All 52 focused migration, ledger and observational-budget tests and both TypeScript checks passed. The working checkout read the live active migration marker and ledger at revision 388, with no active reservation or recovery indicated. The live Hub still serves the approved archive build `Z6XmxQcCJcCSB1xw1u9Ro`. The dependency change awaits its own local Hub release approval and smoke checks.

The bounded full suite passed 400 of 402 tests and reported two Windows timeouts. Both tests passed when rerun serially. The private bundle check took 214 seconds. The recovered Development and QA check took 511 seconds in a disposable copy whose only change extended the test's inline timeout. The repository test retains its original limit. The active migration guard, Windows no-model worker inspection and transitive controller pin checks passed in the full run.

### Approved migration and ledger release

The owner approved the local release. The production webpack build and route inventory passed. Build `RE-K3eUF7drrC95h_9hn7` started on `127.0.0.1:3000` as PID 2920. The previous archive build is retained in `tmp/migration-ledger-release-rollback`. Secretary kept its existing listener, and the release did not restart Discord.

Hogwarts, Connect, Research, and a compiled static asset returned HTTP 200. Anonymous Projects and Research handoff requests returned HTTP 401 with private, no-store caching. Read-only verification before and after the restart confirmed the active migration marker, idle ledger revision 388, and no recovery indicated.

The staged build's generated route types contained paths relative to the staging directory. After installing the build, `next typegen` regenerated them for `.next`, and both TypeScript checks passed.

## Local run status

From the Hub checkout, run `node --experimental-sqlite --env-file=.env --import tsx scripts/hogwarts-run-status.ts`. The read-only report shows the latest 20 runs and 20 ledger events, the recorded reservation state, and a separate worker lock observation. Process liveness requires separate evidence. Per-run usage preserves its recorded source, including estimated and unknown values, and represents unknown cost as `null`. The report omits terminal output, approvals, credentials and artifact references.

All 39 focused ledger and usage tests passed, including a disposable reservation that became unknown after reported tokens and an unknown cost. The core and terminal TypeScript checks passed. The command read the live ledger at revision 367 and reported six runs, 20 recent events, no reservation and an absent worker lock.

### Watch ledger events

Run `node --experimental-sqlite --env-file=.env --import tsx scripts/hogwarts-run-status.ts --watch` from the Hub checkout. Press Ctrl+C to stop. Watch prints one JSON object per line, starting with the status snapshot and up to 20 recent events. It polls every two seconds. Later lines contain all ledger events recorded after the preceding snapshot, in revision order. A lock change or ledger revision with no new events can produce a line with an empty event list. The watch skips unchanged polls and stops if the ledger revision moves backward. The cursor is local to the current watch. Raw terminal streaming and process heartbeats remain open.

All 40 focused ledger and usage tests passed, including a 29-event burst between polls, an unchanged poll, a lock-only update and a backward revision. Core and strict terminal TypeScript checks passed. The live ledger smoke test emitted one initial line at revision 367, stayed quiet while idle, and exited cleanly on a simulated interrupt.

To resume an interrupted watch, append `--after-revision <revision>` to `--watch`. Use the last fully processed `ledgerRevision` from a prior watch output. The first output line contains all retained events after that value and the current status. A future revision is refused. All 41 focused tests and both TypeScript checks passed. Starting the watch after revision 340 on the live idle ledger replayed all 27 events through revision 367, then stopped cleanly on a simulated interrupt.

### Redacted event stream

Run `node --experimental-sqlite --env-file=.env --import tsx scripts/hogwarts-run-status.ts --watch --redacted-events` from the Hub checkout. Each stdout line contains a ledger revision and an array of events with their revisions, types, and timestamps. The projection omits run, project, task and process identifiers along with usage, worker snapshots, raw output, and credential or evidence references. Export stdout when saving a copy of the stream.

Append `--after-revision <revision>` to resume from the last processed frame. Ledger advances still emit a checkpoint if the event array is empty. An unchanged ledger revision emits no extra frame for supervision or lock changes. The detailed worker inspection remains available through its own watch option.

All 28 focused tests and both TypeScript checks passed. The live redacted CLI replayed 25 ordered events after revision 388 through idle revision 413. Verification checked the exact allowed output fields.

### Terminal outbox acknowledgment

The local operator can review one retained run completion or recovery event by event revision. The read-only preview binds its identity and payload digest to the current ledger revision. Applying that exact digest requires an idle ledger and changes only the event's acknowledgment flag and the ledger command receipt. The event remains in history. An exact replay uses the stored receipt.

```powershell
node --experimental-sqlite --env-file=.env --import tsx scripts/hogwarts-run-status.ts --review-outbox <event-revision>
node --experimental-sqlite --env-file=.env --import tsx scripts/hogwarts-run-status.ts --ack-outbox <event-revision> <ledger-revision> <approved-digest>
```

All 31 focused tests passed, along with core and strict CLI TypeScript checks. Disposable tests verified read-only preview, wrong digest and stale revision refusal, exact replay, and preservation of all other events, runs, and budgets.

#### Exact live outbox acknowledgment review

The read-only review at `tmp/run-outbox-live-review.json` binds event revision 439, `run.finished` for the completed queued Research run `research-69a8db06cf355a19304cdbbae047af2d`, to ledger revision 439. The digest is `5d0721bcba1bde4bf2a90d45b35e20bf3cbf8936e8aec89fb5ac6c59a0295be0`.

The worker was idle with no lock before and after preview. On approval, acknowledge only event 439. Verify ledger revision 440, the acknowledged flag, the original event count and run records, exact replay with no additional revision, and an idle worker with no lock. This is a local ledger write. It starts no worker and sends no message.

On November 21, 2026 (America/Denver), the approved exact command acknowledged event 439 at ledger revision 440. Comparing the full ledger before and after confirmed that the acknowledgment flag and ledger revision were the only state changes. All 439 events and nine runs remained in history, and the worker remained idle without a lock. Exact replay returned the same ledger revision. The verification receipt is in `tmp/run-outbox-live-result.json`.

#### Pending outbox and owner acknowledgment status

Run `node --experimental-sqlite --env-file=.env --import tsx scripts/hogwarts-run-status.ts --pending-outbox` to list unacknowledged run completions and recoveries. Results are ordered by event revision in pages of 20. Pass a non-null `nextAfterRevision` as the next argument for the following page. The report is read-only and omits payload digests.

The live report at ledger revision 440 lists eight pending events. The acknowledged completion at event 439 is absent from this report and remains in the ledger. The task evidence panel adds the terminal event revision and acknowledgment status for each exact queued-run match with a matching event in history.

All 40 focused tests and the production build passed. Build `y8qsdmotktknbP1skONxj` is staged at `tmp/outbox-evidence-stage`. A disposable paired session against that build received both pending and acknowledged states at the exact event revision. The anonymous request returned 401 with private, no-store caching. The response omitted payload digests and artifact references.

Deployment approval covers restarting the loopback Hub and retaining `dBot_2EUBFN7y5pdu6sqn` for rollback. After release, verify **Run event 439 acknowledged** for the queued Research run in the Project Board and daily briefing. Keep ledger revision 440 and the existing worker state. Browser acceptance uses the already acknowledged event.

Build `y8qsdmotktknbP1skONxj` is live on loopback. Paired Chrome showed the same completed Research run and **Run event 439 acknowledged** in the Project Board and daily briefing. The exact anonymous task evidence request returned 401 with no-store caching. Secretary kept its listener, ledger revision 440 remained idle, and eight terminal events remained pending. The previous build is retained in `tmp/outbox-evidence-release-rollback`.

#### Development review inbox

The local terminal can preview and record one completed Research event in the owner's Development review inbox. The existing run event format binds the source run, project, task, correlation and causation IDs, controller sender, local review recipient, and exact artifact and termination references. The saved task and the ledger are rechecked on record. The inbox orders receipts by the source ledger event revision and revalidates each receipt against its original event. Repeating the exact command returns the original receipt. This stores references for owner review. A future Development grant and Start still require their own exact approvals.

```powershell
node --experimental-sqlite --env-file=.env --import tsx scripts/hogwarts-run-status.ts --development-inbox
node --experimental-sqlite --env-file=.env --import tsx scripts/hogwarts-run-status.ts --review-development-handoff <event-revision>
node --experimental-sqlite --env-file=.env --import tsx scripts/hogwarts-run-status.ts --record-development-handoff <event-revision> <approved-digest>
```

All 38 focused tests passed. Disposable fixtures verified source matching, refusal of the wrong digest, replay, refusal of a damaged receipt, and preservation of the complete source ledger.

##### Exact first Development inbox review

The live inbox is empty and the worker is idle at ledger revision 440. The read-only review in `tmp/development-inbox-live-review.json` binds source event 439 from the completed queued Research run `research-69a8db06cf355a19304cdbbae047af2d` to the owner's local Development review inbox. Approval digest is `d32585350fb1ff3f9adb4ab10427336a58e6efc73fc1ffe98222210a4e9149ec`. The reviewed message ID is `010c12eaa5a81eb19defa69c6afba66f9c08180144fb1d7e271a941ba54935cd`.

On approval, record this one reference under `data/hogwarts-projects/development-inbox`. Recheck the exact saved review and idle ledger before recording. Verify exactly one receipt on reopen, exact replay without a duplicate, and unchanged project and run ledgers. This action starts no model, grants no artifact access, and sends no external message.

On November 25, 2026 (America/Denver), the approved command recorded one receipt for event 439. A fresh read returned the same receipt, and exact replay created no duplicate. The complete project and run ledgers stayed unchanged at revisions 19 and 440. The worker remained idle without a lock. The verification receipt is in `tmp/development-inbox-live-result.json`.

##### Development inbox receipt acknowledgment

The terminal can preview and record acknowledgment of a saved inbox receipt. The approval digest binds the exact stored receipt, including its original timestamp. The acknowledgment is stored separately and appears alongside that receipt in `--development-inbox`. The original receipt and ledger event retain their own state.

```powershell
node --experimental-sqlite --env-file=.env --import tsx scripts/hogwarts-run-status.ts --review-development-inbox-ack 439
node --experimental-sqlite --env-file=.env --import tsx scripts/hogwarts-run-status.ts --ack-development-inbox <message-id> <approved-digest>
```

All 38 focused tests passed on a serial rerun. The first concurrent run reported an unavailable PID lookup in the existing Windows fixture. The inbox regression verified preview, wrong digest refusal, exact replay, refusal of an orphan or damaged acknowledgment, and untouched run history. Core and strict CLI TypeScript checks passed.

The first live acknowledgment preview is in `tmp/development-inbox-ack-live-review.json`. It binds the only inbox receipt for Research event 439 to digest `a562b225b89d843ecde41c0bc9971846dbdb3f528560293b526b7e326e82800a`. The preview preserved the inbox and the idle worker at ledger revision 440. Approval covers recording one acknowledgment, reopening the inbox, and verifying exact replay and unchanged original receipt and ledgers. It grants no artifact access or execution authority.

The preview accepts a source event revision or a full inbox message ID. The live check reproduced the saved digest from revision 439 and rejected revision 493 because no receipt exists for it. The request for event 493 resulted in no write.

On November 25, 2026 (America/Denver), the owner confirmed event 439. The exact command wrote one acknowledgment, and exact replay returned the original acknowledgment. The inbox still contains one receipt. Project revision 19 and idle run ledger revision 440 stayed fixed, with no worker lock. The verification receipt is in `tmp/development-inbox-ack-live-result.json`.

##### Paired owner Development inbox

The Research launch page shows the Development review inbox after the existing local owner check. Each row shows the source Research event number and acknowledgment status. The page renders a separate unavailable state if receipt validation fails, so the saved projects and Research controls remain visible. Preview, receipt recording, and acknowledgment remain in the local terminal.

All 38 focused tests passed. Core and production web TypeScript checks passed. Build `JIP6C71KTOAFF1CE4aIQV` is staged at `tmp/development-inbox-stage`. The isolated build showed empty, pending, acknowledged, and unavailable states with a disposable owner. It withheld the inbox from anonymous requests and omitted private receipt fields from the paired page. The read-only live projection returned event 439 as acknowledged.

Deployment approval covers a local Hub restart with `y8qsdmotktknbP1skONxj` retained for rollback. After release, confirm **Research event 439 · Acknowledged** in paired Chrome, hide the inbox in anonymous Research, and verify the worker remains idle at ledger revision 440. This check requires no ledger or inbox write.

Build `JIP6C71KTOAFF1CE4aIQV` is live on loopback. The Hub was stopped before release, so the approved build was started as the sole listener. Anonymous Research hid the inbox and anonymous task evidence returned 401. Secretary's listener was preserved, and the live inbox showed acknowledged event 439 in the read-only projection with the worker idle at ledger 440. The owner reported Research 439 verified. The prior build is retained in `tmp/development-inbox-release-rollback`.

### Read-only emergency stop review

Use `node --experimental-sqlite --env-file=.env --import tsx scripts/hogwarts-run-status.ts --review-emergency-stop`. The review names the active run and binds its reservation fence to the observed controller PID, process start, and lease timestamps. It requires a matching lock, active reservation and recent heartbeat. An idle or uncertain observation returns a blocker without a target. The command is read-only.

All 71 focused tests passed. A disposable Windows child with a matching synthetic reservation yielded an exact target. A mismatched run ID yielded no target, and the synthetic ledger was preserved. The live review reported `no_active_reservation` at revision 440. Core and strict CLI TypeScript checks passed.

The next scope adds a local stop request handled by the matching controller's existing cancellation path. It needs review before adding the new stop authority. The [implementation and disposable verification plan](superpowers/plans/2026-11-25-hogwarts-emergency-stop.md) has SHA-256 `bc2648d1c639fd357beb9e970f2131a51620f59ceebd815fd3aa87e375f96078`. Live cancellation remains a separate exact-run decision.

#### Controller-owned emergency cancellation

The owner approved the implementation and disposable tests. The local terminal records one exact request per run and reservation fence. A controller without stop protocol support is ineligible for a new request. The matching controller consumes it during preparation or execution and signals the existing job shutdown path. It checks the active reservation again before writing the received marker. Request, receipt, and driver outcome are separate records. Exact replay returns those records without repeating cancellation. The operator request is independent of the project lock so it can reach a controller waiting on a usage sample.

```powershell
node --experimental-sqlite --env-file=.env --import tsx scripts/hogwarts-run-status.ts --review-emergency-stop
node --experimental-sqlite --env-file=.env --import tsx scripts/hogwarts-run-status.ts --request-emergency-stop <run-id> <fence> <approved-digest>
```

All 94 focused tests passed, with additional targeted checks for stale review and mismatched leases. Disposable Windows jobs reached zero active processes during both preparation and execution. The execution case canceled while usage sampling was stalled. An unrelated child stayed running. Synthetic unconfirmed termination retained the lock and unknown reservation. A regression check also verified that cancellation during the first asynchronous authority check prevents the shared adapter from creating a native job. Driver confirmation remains separate from ledger settlement and the existing recovery approval.

The live review returned no active reservation at ledger revision 440. No live stop request or stop journal was created.

Production build `2VHvJ324hhDANFPWXgEUE` is staged at `tmp/emergency-stop-stage`. The compiled Research Start route contains the stop path, and the controller pin test passed. The staged Research page returned HTTP 200 and the anonymous Research launch API returned 401 with no-store caching. The staged route SHA-256 is `8104c6d7f8bea4f9d91349b1410845f18054dfe6dff24461f82487ffda43a3eb`.

Deployment approval covers a loopback Hub restart, retaining `JIP6C71KTOAFF1CE4aIQV` for rollback, and read-only smoke checks against idle ledger 440. A live stop request needs separate approval bound to the active run.

The approved build went live on November 25, 2026 (America/Denver). The Research page returned 200, and the anonymous launch API returned 401 with no-store caching. Secretary kept its listener. Ledger revision 440 stayed idle with no stop target or worker lock, admission stayed open at revision 2, and no stop journal was created. The prior build is retained in `tmp/emergency-stop-release-rollback`.

#### Read-only emergency stop status

`--emergency-stop-status <run-id> <fence>` reads the existing request, controller receipt, and driver outcome. It requires no approval digest and does not write files. The Research launch page shows a short status for the active reservation, or for the most recent run while idle, when a stop request exists. The existing paired-owner check protects the summary. The page carries no command, PID, digest, or raw stop record.

All 95 focused tests, core and CLI TypeScript checks, and the production build passed. The live command reported `no_request` for the latest reservation (fence 9) at idle ledger revision 440. The live stop journal remained absent.

Build `oYGxbViHua47AmdWTux5L` is staged at `tmp/emergency-stop-status-stage`. An isolated paired session verified the idle, requested, received, driver-confirmed, and unavailable states. The staged page withheld private stop fields and hid the status from anonymous requests. The compiled Research page SHA-256 is `1e25c2aac03f6ecbf6a233b303f69476ba7b78f0f3c4e591e9c3502a5dc80742`.

Deployment approval covers a local Hub restart with `2VHvJ324hhDANFPWXgEUE` retained for rollback. Verify the current idle Research view and that the live CLI still reports no request. A live cancellation remains a separate exact-run decision.

Build `oYGxbViHua47AmdWTux5L` is live on `127.0.0.1:3000` (with `2VHvJ324hhDANFPWXgEUE` retained in `tmp/emergency-stop-status-release-rollback`). `/hogwarts`, `/hogwarts/connect`, and `/hogwarts/research` returned HTTP 200; anonymous `/api/hogwarts/task-evidence` and `/api/hogwarts/research-launch` returned HTTP 401 with `Cache-Control: private, no-store`; Secretary remained running on `127.0.0.1:8766`; `--emergency-stop-status research-69a8db06cf355a19304cdbbae047af2d 9` reported `no_request`; `--inspect-worker` confirmed idle ledger revision 440 and open admission revision 2.

#### Paired browser operator console

Added `src/hogwarts/operator-handler.ts`, `app/api/hogwarts/operator/route.ts`, `app/hogwarts/operator/operator-console.tsx`, `app/hogwarts/operator/page.tsx`, navigation links on `app/hogwarts/today-client.tsx` and `app/hogwarts/research/page.tsx`, and `?next=operator` support on `app/hogwarts/connect/page.tsx`, backed by `NEXT_DIST_DIR` staging support in `next.config.mjs`. The console provides authenticated local-owner browser controls for two-step digest-confirmed worker admission pause/resume, observational parent budget visibility, emergency stop confirmation + recovery status, QA inbox handoff acknowledgments, agent roster lifecycle actions, and engine capability matrix inspection while keeping `secretRefs`, `briefRef`, `workspaceRef`, and `approvalDigest` out of serialized snapshots.

All 47 focused tests (including `tests/hogwarts-operator-api.test.ts` and `tests/hogwarts-operator-panel.test.tsx`) plus `tsc --noEmit` and `tsc --project tsconfig.web.json --noEmit` passed. Isolated staged build `cLD-5PXUV4_QRkwbUOGY-` was subsequently updated to `P1FE9vFCqoLXQJsgsYIX3` at `tmp/operator-ui-stage` (compiled `tmp/operator-ui-stage/server/app/hogwarts/operator/page.js` SHA-256 `cd484663c0775ed7cad26c6d537497cb3b090b76fa6307bc064b64aaee3d6bae`) with the Agent Profile Inspector, engine-health comparison, `reassign_agent_task`, Codex readiness display, unified Castle sidebar/breadcrumbs, `1.35x` Great Hall zoom, room directory drawer, and Today task search filter, while live `.next` (`oYGxbViHua47AmdWTux5L`) remained undisturbed. Also added and verified `src/hogwarts/isolated-worktree.ts`, `src/hogwarts/discord-outbox.ts`, extended `hogwartsExtendedCommand` / `createHogwartsExtendedCommand`, and `previewVaultLayout` / `applyVaultLayout`. Against the final ephemeral `next start` on `127.0.0.1:3199` with `Host: 127.0.0.1:3000`, `/hogwarts/operator` and `/hogwarts` returned HTTP 200 (with zoom, room directory, and search elements rendered) and anonymous `GET /api/hogwarts/operator` returned HTTP 401 with `Cache-Control: private, no-store`; core/web `tsc`, all 30 workspace unit tests (plus fixed `tests/hogwarts-discord-extended.test.ts`), host `tests/hogwarts-vault-memory.test.ts` (3/3), and `controller pin manifest` passed. Also confirmed current installed Codex binary `C:\Program Files\WindowsApps\OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0\app\resources\codex.exe` (SHA-256 `2a1ec3f1dd463fd30224be4c0c67d3fe83d3d863a3d7539ccad366952436d2aa`) passes no-model `scripts/hogwarts-codex-readiness.ts` cleanly (`compatible: true`, `terminationConfirmed: true`, `activeProcesses: 0`; evidence `data/diagnostics/codex-control-565ce16e-02e0-4b5d-83f3-2a136a3ebbb3`).

#### Live release P1FE9vFCqoLXQJsgsYIX3, vault cutover, and emergency-stop probe blocker

- **Hub live release (`P1FE9vFCqoLXQJsgsYIX3`):** Promoted `tmp/operator-ui-stage` to `.next` (`BUILD_ID: P1FE9vFCqoLXQJsgsYIX3`) and retained `oYGxbViHua47AmdWTux5L` in `tmp/operator-ui-release-rollback`. Detached live Bej Hub (`PID 19248`) serves `127.0.0.1:3000`: `/hogwarts`, `/hogwarts/connect`, `/hogwarts/research`, and `/hogwarts/operator` return HTTP `200`, and anonymous `GET /api/hogwarts/operator`, `/api/hogwarts/task-evidence`, and `/api/hogwarts/research-launch` return HTTP `401` with `Cache-Control: private, no-store`. Bej Secretary (`PID 18960` on `127.0.0.1:8766`) and Discord gateway reader (`PID 19764`) remained running.
- **Obsidian Hogwarts layout cutover:** Executed `applyVaultLayout('C:\\Users\\Renelyn\\Documents\\Bej Hub', 'bcc8f150945fc1c4539a1b6e77a97e132979baf0842b6abae248c43280b6f439')` creating `Policies`, `Projects`, `Agents`, `Lessons`, `Daily`, and `Reviews` while preserving existing entries (`preservedRootEntries: 2` before → `8` after, `missingFolders: []`, `createsSecondScheduler: false`, `touchesExistingNotes: false`).
- **Admitted Research recovery (`recover_research`):** Added `recover_research` to `src/hogwarts/run-ledger-contracts.ts`, `src/hogwarts/run-status.ts`, and `scripts/hogwarts-recover-research.ts` so admitted Research runs canceled before artifact publication can recover cleanly with native `terminationEvidenceRef`. Passed `tests/hogwarts-pilot-review.test.ts`, `tests/hogwarts-run-ledger.test.ts`, `tests/hogwarts-execution-lease.test.ts`, `tests/hogwarts-operator-api.test.ts` (81/81), `controller pin manifest` (`751.1698ms`), and `next typegen` + `tsc --noEmit` + `tsc --project tsconfig.web.json --noEmit`.
- **Live Codex probe blocker (`OpenAI.Codex 26.1120.6357.0` / `0xC0000142`):** Created approved `emergency-stop-live` scope (`taskId: 625f7fee333523ff6a098d8a`, project revision `21`, sealed `workspace:6579aa5b4aedaf4fc34573fd73040d53669cf7315a8bfbf22b96f1cb61ac690d`) and prepared candidate `f78b34be4e9fbf56cb71a189f9337316c5ef44664436ae22713b1a9799084697` (`runId: research-163dd1fc7821aca6da3fb2e0dec987df`). Executing `scripts/hogwarts-research-candidate.ts probe --purpose emergency-stop-live --loopback-proof differential` stopped fail-closed at `stage: "await_worker_frame"` (`terminationConfirmed: true`, `activeProcesses: 0`, `exitCode: 3221225794` = `0xC0000142` `STATUS_DLL_INIT_FAILED`, `probe-c91ccbf9-300e-49c2-9193-73ca4fe782f1\failure.json` preserved). Disposable diagnostics confirmed `cmd.exe /c echo ok` exits `0x00000000` inside `codex.exe 0.171.0-alpha.13.2` `codex sandbox --permission-profile bej-worker`, while `node.exe` (`24.22.1`, both copied and `C:\Program Files\nodejs\node.exe`) fails DLL initialization (`0xC0000142`) under `OpenAI.Codex 26.1120.6357.0` MXC `:minimal` rules. Verified all 12 temp artifact SHA-256 hashes, removed only the temp artifacts + probe `worker.lock`, and re-confirmed idle ledger revision `440`, `no_lock`, and open admission revision `2`. No live model turn or credential copy occurred.
- **Discord remote check:** `scripts/hogwarts-discord.ts check --remote` passed (`applicationMatches: true`, `configuredGuildChannelAccessible: true`, `discordWrites: 0`, `messagesSent: 0`); live reader PID `19764` remained active without restart.

#### Secret broker, quiet hours, remote heartbeat, and Castle UI V2

- **New domain modules:** Added `src/hogwarts/secret-broker.ts` (`secret:<name>` schema, strict provider isolation, redacted listings/errors), `src/hogwarts/quiet-hours.ts` (22:00–06:00 `Asia/Manila` quiet hours, owner-only urgency override, single non-obsolete catch-up summary), `src/hogwarts/remote-heartbeat.ts` (HMAC-SHA256 signed laptop heartbeats, monotonic sequence replay guard, `online`/`stale`/`offline`/`unconfigured` health, and no-cloud-fallback reconnect reconciliation), and `src/hogwarts/castle-rooms.ts` (15 canonical Hogwarts rooms with `chamber-of-secrets` disabled by default).
- **Operator Console V2 UI & snapshot:** Wired `runHistory` (**Trophy Room**), `vaultLayout` + `remoteHeartbeat` + `quietHoursManilaActive` (**Library & Heartbeat**), and `castleRooms` (**Castle Rooms Directory**) into `src/hogwarts/operator-handler.ts`, `app/hogwarts/operator/operator-console.tsx`, `app/hogwarts/today-client.tsx`, and `tests/hogwarts-operator-api.test.ts`.
- **Verification & staged build (`mnv5lAhCGIGhyFmJ97S7C`):** Passed **28/28** focused tests (`tests/hogwarts-remote-heartbeat.test.ts`, `tests/hogwarts-quiet-hours.test.ts`, `tests/hogwarts-castle-rooms.test.ts`, `tests/hogwarts-secret-broker.test.ts`, `tests/hogwarts-operator-api.test.ts`, `tests/hogwarts-operator-panel.test.tsx`, `tests/hogwarts-discord-extended.test.ts`, `tests/hogwarts-isolated-worktree.test.ts`, `tests/hogwarts-vault-memory.test.ts`, `tests/hogwarts-attention.test.ts`, `tests/hogwarts-pilot-review.test.ts`) plus `tsc --noEmit` and `tsc --project tsconfig.web.json --noEmit` (with auto-appended `tmp/operator-ui-stage` globs reverted cleanly from `tsconfig.web.json`). Rebuilt `tmp/operator-ui-stage` (`BUILD_ID: mnv5lAhCGIGhyFmJ97S7C`, `tmp/operator-ui-stage/server/app/hogwarts/operator/page.js` SHA-256 `8880a05cd5b551185af5da8f0c2129ec57cc6653ad6c60461216a06cc7cbf06b`); verified `op-trophy-heading`, `op-library-heading`, and `op-castle-heading` in compiled client chunks and ran an ephemeral `127.0.0.1:3199` smoke check (HTTP `200` on `/hogwarts/operator` and `/hogwarts`, HTTP `401` `Cache-Control: private, no-store` on `/api/hogwarts/operator`) while preserving live `.next` build `P1FE9vFCqoLXQJsgsYIX3`.

#### Live UI V2 release, 0xC0000142 desktop diagnosis, temporary teams, and audit V3

- **Live UI V2 release (`mnv5lAhCGIGhyFmJ97S7C`):** Owner confirmed interactive check of `/hogwarts/operator`. Promoted `tmp/operator-ui-stage` (`mnv5lAhCGIGhyFmJ97S7C`) to `.next` with `P1FE9vFCqoLXQJsgsYIX3` retained in `tmp/operator-ui-v2-release-rollback`. Restarted detached Hub (`PID 9068`) on `127.0.0.1:3000`: `/hogwarts`, `/hogwarts/connect`, `/hogwarts/research`, and `/hogwarts/operator` returned HTTP `200`, anonymous `/api/hogwarts/operator`, `/api/hogwarts/task-evidence`, and `/api/hogwarts/research-launch` returned HTTP `401` with `Cache-Control: private, no-store`, and Bej Secretary (`PID 18960` on `127.0.0.1:8766`) remained running.
- **`0xC0000142` (`STATUS_DLL_INIT_FAILED`) root-cause diagnosis:** Reproduced `-1073741502` (`0xC0000142`) inside `codex sandbox` across both `OpenAI.Codex 26.1120.6357.0` (`0.171.0-alpha.13.2`) and `npm 0.170.0` (including `scripts/hogwarts-codex-job-probe.ts`, `node.exe`, `powershell.exe`, and `C:\Windows\System32\where.exe`), even with `":root" = "read"`, while `cmd.exe` returned `0x00000000`. Checking process user-object identity revealed `WINSTA=WinSta0 DESKTOP=exebox-KWS7DC5EIAA2LFR3DRQLR5QDTM`: the Antigravity `run_command` harness executes inside an isolated desktop (`exebox-*`) whose ACL blocks `user32.dll` initialization for MXC restricted-token child processes. `:minimal` containment and `node.exe 24.22.1` are intact; live `probe --purpose emergency-stop-live` runs must execute in the owner's `WinSta0\Default` desktop session without relaxing sandbox rules.
- **Room of Requirement (`temporary-teams.ts`), Audit Export (`audit-export.ts`), and Staged UI V3 (`V2M_vDuC_UTO1TAs40DQu`):** Added `src/hogwarts/temporary-teams.ts` (TTL 5–480m, idempotency, archive, and expired cleanup) and `src/hogwarts/audit-export.ts` (secret/path redaction, stripped keys, deterministic SHA-256), and wired **Hospital Wing** (`hospitalWing`) + **Room of Requirement** (`temporaryTeams`) panels into `operator-handler.ts`, `operator-console.tsx`, `today-client.tsx`, and `castle-rooms.ts`. Passed **30/30** tests across all 13 suites plus core & web `tsc` (after reverting auto-appended globs from `tsconfig.web.json`). Staged `tmp/operator-ui-stage` build `V2M_vDuC_UTO1TAs40DQu` (`operator/page.js` SHA-256 `7947797f9cfea2aafde4b72d52fb581459d2f312697cc77258b6400fbedfa9e5`; all 5 UI V2/V3 headings verified in compiled chunks; ephemeral `127.0.0.1:3199` returned HTTP `200` on `/hogwarts/operator` and `/hogwarts`, HTTP `401` `private, no-store` on `/api/hogwarts/operator`) while preserving live `mnv5lAhCGIGhyFmJ97S7C`.

#### Live UI V3 release, extended Discord, heartbeat API, and Castle Rooms V4

- **Live UI V3 release (`V2M_vDuC_UTO1TAs40DQu`):** Promoted `tmp/operator-ui-stage` (`V2M_vDuC_UTO1TAs40DQu`) to `.next` with `mnv5lAhCGIGhyFmJ97S7C` preserved in `tmp/operator-ui-v3-release-rollback`. Restarted detached Hub (`PID 7408`) on `127.0.0.1:3000`: `/hogwarts`, `/hogwarts/connect`, `/hogwarts/research`, and `/hogwarts/operator` returned HTTP `200`; anonymous `/api/hogwarts/operator`, `/api/hogwarts/task-evidence`, and `/api/hogwarts/research-launch` returned HTTP `401` with `Cache-Control: private, no-store`; Bej Secretary (`PID 18960` on `127.0.0.1:8766`) stayed running.
- **Extended Discord registration & live reader (`PID 22468`):** Updated `src/hogwarts/discord-command.ts`, `src/hogwarts/discord-runtime.ts`, `src/hogwarts/discord-reader.ts`, and `scripts/hogwarts-discord.ts` to route `inbox`, `ask`, preview-confirmed `assign`, and preview-confirmed `pause` (`target_state`), backed by shared `worker-admission.ts` / `agent-manifests.ts` / `agent-inbox.ts` / `discord-outbox.ts`. Executed approved live guild command registration (`scripts/hogwarts-discord.ts register --apply --extended` → `mode: registered`, `extended: true`, `otherCommandsChanged: false`), verified orphaned lock PID `19764` was `Dell.TechHub.Diagnostics.SubAgent` (not `node.exe`), removed the orphaned lock, and started `BejHub-HogwartsReadonly` (`PID 22468`, connected cleanly in `data/diagnostics/hogwarts-discord-task.stdout.log`).
- **Heartbeat API & Castle Rooms workspace (`2UkfCY9jjGyEeFVpqdeY3`):** Added `/api/hogwarts/heartbeat` (`src/hogwarts/heartbeat-handler.ts`, `app/api/hogwarts/heartbeat/route.ts`) and `/hogwarts/rooms` (`src/hogwarts/rooms-workspace.ts`, `app/hogwarts/rooms/page.tsx`, `app/hogwarts/rooms/rooms-client.tsx`, `ask_headmaster` in `operator-handler.ts`). Passed **47/47** tests across all 17 Hogwarts suites plus core & web `tsc` (after reverting auto-appended globs from `tsconfig.web.json`). Staged `tmp/operator-ui-stage` (`BUILD_ID: 2UkfCY9jjGyEeFVpqdeY3`, `rooms/page.js` SHA-256 `963bd2521010833f1bab38f629060547097f8d5803b8fd349c4e336024c076c1`); ephemeral `127.0.0.1:3199` returned HTTP `200` on `/hogwarts/rooms` and `/hogwarts/operator`, HTTP `401` `private, no-store` on `/api/hogwarts/heartbeat` and `/api/hogwarts/operator`, while keeping live `V2M_vDuC_UTO1TAs40DQu` untouched.

#### Live UI V4 release, action approvals, heartbeat CLI, and CSS V5

- **Live UI V4 release (`2UkfCY9jjGyEeFVpqdeY3`):** Promoted `tmp/operator-ui-stage` (`2UkfCY9jjGyEeFVpqdeY3`) to `.next` with `V2M_vDuC_UTO1TAs40DQu` retained in `tmp/operator-ui-v4-release-rollback`. Restarted detached Hub (`PID 7672`) on `127.0.0.1:3000`: `/hogwarts`, `/hogwarts/connect`, `/hogwarts/research`, `/hogwarts/operator`, and `/hogwarts/rooms` returned HTTP `200`; anonymous `/api/hogwarts/heartbeat`, `/api/hogwarts/operator`, `/api/hogwarts/task-evidence`, and `/api/hogwarts/research-launch` returned HTTP `401` `Cache-Control: private, no-store`; Bej Secretary (`PID 18960` on `127.0.0.1:8766`) remained running.
- **Live Discord `/hogwarts` reply & reader recovery (`PID 13832`):** Owner confirmed live ephemeral Discord `/hogwarts` (`status` and `today`) replies in channel. Observed `PID 22468` subsequently exited with Windows code `3221225786` (`0xC000013A`); confirmed `ALIVE=False`, removed orphaned `worker.lock`, and restarted `BejHub-HogwartsReadonly` (`PID 13832`, `PROC=node`, `TASK_STATE=Running`).
- **Action approval journal, heartbeat CLI, and responsive CSS V5 (`snHFfmTtGFbHjl3EjUZFC` live on `PID 4848`):** Added `src/hogwarts/action-approval.ts` (consume-once approval digest binding domain/resource/policy/payload/TTL), `sendSignedHeartbeat` + `scripts/hogwarts-heartbeat.ts` (`--preview` confirmed `writes: 0` at idle ledger `440`), and `.hw-operator-form` / `.hw-operator-inspector` / 44px touch targets / `@media(max-width:650px)` rules in `app/hogwarts/hogwarts.css`. Passed **48/48** tests across all 18 suites plus core & web `tsc`. Promoted `snHFfmTtGFbHjl3EjUZFC` live on `127.0.0.1:3000` (detached `PID 4848`, rollback `2UkfCY9jjGyEeFVpqdeY3` in `tmp/operator-ui-v5-release-rollback`, Secretary `PID 18960` and Discord reader `PID 13832` live; all 5 pages HTTP `200`, all 4 anonymous APIs `401` `private, no-store`). Also inspected `Startup\Bej-Hub.cmd` + `scripts/Start-BejHub.ps1 -CheckOnly` cleanly.
- **`WinSta0\Default` MXC check & refreshed `emergency-stop-live` candidate (`a25390fe...`):** Owner ran `scripts/hogwarts-codex-job-probe.ts` with `OpenAI.Codex 26.1120.6357.0` (`2a1ec3f1...`) in `WinSta0\Default`, passing `codex-job-debbd8d4-8709-4f8c-b2ac-e4ffe987ebe6` (`started: true`, `nativeJobZeroConfirmed: true`, `nestedChildrenStopped: true`, `privateRootsDenied: true`, `activeProcesses: 0`). Saved the owner-approved refreshed `emergency-stop-live` grant at project revision `22` (`workspace:2763e491bfd3bbc51242ba2946b8c1cdfd37169efde7dbbdced4abfe3a8eca59`, `manifest:a7847a08b55f23b6743970e973763f71a195c07e1a43a53c4d0dd3285aff2eea`) and prepared candidate `a25390fe93c73f2bc9e5b7af0863c2aa9b121405fbc3be517f8f1317b797f36f` (`launchDigest: 5db62cf29ea563ee2bf900daf32794bec412b50df695c1a66ab15fc0a1b67caf`, `runId: research-7177d7ef1955034b5ce262fdac66c4de`, expires `2026-11-27T07:23:03.247Z`) in [the launch review](HOGWARTS-EMERGENCY-STOP-LIVE-WINDOWS-PROOF-LAUNCH-REVIEW.md) for exact probe execution on `WinSta0\Default`. Owner then executed the `WinSta0\Default` probe cleanly (`probe:a7b56ec3c66f40938c7b136bfae484acc3d6fc4dac7e3b58e2d3cdef562b8aa0`, `probe-f253e6a1-1baa-42c5-a6ce-708e0e79943e`, `evidence:3cb768ca98f9279f82029e80e65ada1c35f727c8a80044d1affd8d8eae816867`, `credentialsCopied: false`, `modelStarted: false`; registry revision `27`, expires `2026-11-26T07:56:59.699Z`). Prepared exact credential-staging & live emergency-stop review in [emergency-stop-live Start review](HOGWARTS-EMERGENCY-STOP-LIVE-START-REVIEW.md) (`registrationId: emergency-stop-live-launch-a25390fe93c73f2b`, `registryCommandSha256: 59a447450be9490aff66e65ea0bf4a30b20ad2f9b092b184ede5686d1b5acfd3`, zero writes made).

#### Live Discord proof, expired probe guard, Library workspace, and Asset Catalog

- **Live Discord proof (`12:38 AM`–`12:46 AM` 2026-11-26):** Owner screenshots confirmed live ephemeral replies for outside-channel restriction (`Hogwarts is restricted to the configured owner and private office channel.`), `view:attention` (`9 tasks · 1 owner-completed · 0 cancelled`), `view:review` (links to local Secretary `http://127.0.0.1:8766/?view=sources` & `?view=today`, noting Discord cannot write), `view:inbox`, `view:ask` (`"emergency"` matching planned task), `view:today`, `view:pause` preview (`35f4fc074b...`), mismatch refusals (`Pause confirmation digest mismatch. Preview again before confirming.`), `resume` preview (`f93794ed...`), and `view:assign` preview (`task test -> hermione-granger`, `9c5b592d...`).
- **Expired `emergency-stop-live` guard check:** Running `approve_launch` after `probe:a7b56ec3...` passed its `2026-11-26T07:56:59.699Z` expiry (`07:57:21Z`) cleanly failed closed inside `openCodexLaunchRegistry`, keeping ledger revision `440` idle (`no_lock`) and requiring a fresh `prepare` + `WinSta0\Default` probe + grant/Start cycle (note `.env` line 29 still references older `OpenAI.Codex_26.1111.2228.0` until explicitly approved for refresh to `26.1120.6357.0`).
- **Asset Catalog (`src/hogwarts/asset-catalog.ts`), Library Scoped Search / Policy Diff (`rooms-workspace.ts`, `operator-handler.ts`, `rooms-client.tsx`), & Source Invalidation (`tests/hogwarts-source-invalidation.test.ts`):** Added 6-state sprite atlas (`idle`/`walk`/`work`/`wait`/`blocked`/`error`) and asset provenance metadata, wired Library search (excluding `Personal/`) and non-mutating exact policy-diff preview into `/hogwarts/rooms`, and added end-to-end synthetic invalidation tests for source deletion, edit, concurrent `expectedRevision` conflict, and vault lesson forgetting. Passed **48/48** tests across 20 suites + `tsc --noEmit` + `tsc --project tsconfig.web.json --noEmit`, and staged `tmp/operator-ui-stage` build `OzqyfhFP3nAT8BdMIrdND` (`rooms/page.js` SHA-256 `f4b69e26c290bcba4fbb5e203e491cd096cbe51fcb6c07500157970c5e83d080`; ephemeral `127.0.0.1:3199` returned HTTP `200` on all 5 Hogwarts pages and HTTP `403` `Cache-Control: private, no-store` on unauthenticated local API checks) while preserving live `snHFfmTtGFbHjl3EjUZFC` (`PID 4848`).

### Observational breaker escalation

`executeApprovedTask` in `src/hogwarts/execution-lease.ts` now notifies `accounting.onBudgetReaction` whenever an observational parent's reported usage shifts the breaker level (`none` → `steer` → `constrain` → `stop`, or recovery). `createCodexControllerSession` and the Research, Development, and QA adapters (`codex-research-adapter.ts`, `codex-development-adapter.ts`, `codex-qa-adapter.ts`) attach a `[Budget advisory: steer]` warning during `steer`, block new `read_file` and `prepare_patch` requests during `constrain` while still permitting `run_check` on already-prepared Development patches or pending QA checks, and resume normal access upon recovery. `projectRunStatus` and `watchRunStatus` in `src/hogwarts/run-status.ts` project `parentBudgets` (`reaction`, `breached`, `hardStop`, reported/estimated totals) without disclosing private briefs or launch paths.

Five new breaker tests plus all 18 observational budget, 10 adapter, and 72 lease/ledger tests passed with disposable fixtures and native Windows jobs (`BypassSandbox` for host job/hard-link fixtures). Core, web, and strict CLI TypeScript checks passed, and the controller pin manifest test verified zero unpinned transitive imports. Live model runs remain governed by separate launch approvals.

### QA review inbox and ordered EventAck delivery

`src/hogwarts/agent-inbox.ts` adds `deliverAgentInboxMessage` with durable sequence cursors and `EventAck` validation (`applied`, `duplicate`, `gap`, `rejected`), rejecting out-of-order sequences (`sequence_gap`), conflicting payload reuse (`conflicting_reuse`), self-loops, `delegationDepth > 0`, and bounded per-task handoff loop limits (`defaultMaxHandoffs = 8`). It also adds the local QA review inbox (`qa-review-inbox`) for completed Development `run.finished` events, wired into `scripts/hogwarts-run-status.ts` (`--qa-inbox`, `--review-qa-handoff`, `--record-qa-handoff`, `--review-qa-inbox-ack`, `--ack-qa-inbox`). Live `--qa-inbox` returned `[]` against idle ledger revision 440, and both inbox/cursor tests passed.

### Versioned agent manifests, engine matrix, and scoped vault broker

- **Agent manifests (`src/hogwarts/agent-manifests.ts`, `scripts/hogwarts-agents.ts`):** Versioned local roster storage (`data/hogwarts-agents/roster.json`) with default Hogwarts definitions (Dumbledore, McGonagall, Hermione, Harry, Cedric), optimistic revisions, idempotency receipts, `pause_agent` / `resume_agent` / `disable_agent` / `reassign_agent_task`, and `exportAgentRosterBundle` / `importAgentRosterBundle` stripping runtime tasks and secrets while rejecting raw credentials, unexpected keys, path/vault escapes, and invalid supervisors. Live read-only `scripts/hogwarts-agents.ts` returned an empty revision-0 state without creating live files.
- **Engine matrix (`src/hogwarts/engine-matrix.ts`):** Explicit capability schema (`verified` / `experimental` / `unavailable` / `unsupported`) requiring `probeEvidenceRef`, `executableVersion`, and configured `authKind` for verified status, separating `subscription_login` from `byok_api_key` and `local_none`, and prohibiting automatic cloud/paid fallback.
- **Scoped vault memory broker (`src/hogwarts/vault-memory-broker.ts`):** Disposable-vault tests (including host symlink refusal) verified per-agent read prefixes, explicit personal-note allowlists, `observation` / `preference` lesson deduplication and versioning, search invalidation on `forgetAgentLesson`, exact-diff policy/source proposals, and refusal of traversal, symlink escapes, and disguised policy escalation. Live vault `C:\Users\Renelyn\Documents\Bej Hub` was not modified.

### Usage sample freshness

The local snapshot and watch include `supervision.state` and `supervision.lastUsageAt` for the active reservation. The timestamp comes from its latest committed `usage.recorded` event. A sample is recent for 30 seconds, then goes stale. Watch emits that transition even when the ledger revision and worker lock stay the same. A missing sample, uncertain reservation and future timestamp have explicit states. The signal measures the freshness of ledger evidence. Windows process liveness requires separate evidence.

The ledger fixture verified the 30-second boundary, future timestamps, a watch update with no new event, and precedence for an uncertain run. All 40 focused tests and both terminal and core TypeScript checks passed. The live ledger at revision 367 reported `no_reservation` with `lastUsageAt: null` and an absent lock. No active native run was needed for this increment.

### Windows worker inspection and recovery review

Run `node --experimental-sqlite --env-file=.env --import tsx scripts/hogwarts-run-status.ts --inspect-worker` from the Hub checkout. The command reads the ledger, inspects the current lock, and reads the ledger again. For an execution lock with a PID and lease start time, it queries Windows for the recorded PID's creation time. It discards process evidence if the lock is replaced during the query. A PID created after the lease timestamp may have been reused. An older present PID is a point-in-time observation of the controller. Verification of its identity and child-process termination requires independent native evidence. Probe and recovery locks without a lease timestamp have no matching process evidence in this view.

The report calls out an uncertain reservation, a lock without a reservation, or evidence that changed during inspection. It only guides review. Existing recovery approval and native termination checks govern any lock or ledger change.

All 43 focused tests, all 397 Hub tests, and the core and strict terminal TypeScript checks passed. A disposable Windows process verified the live, exited and newer-PID cases. Tests also verified lock replacement during lookup and review guidance. At live ledger revision 367 the command reported `no_lock` and `no_recovery_indicated`.

For native acceptance, use the next separately approved run. Capture a baseline inspection, inspect the active reservation and controller PID, then check the immutable native termination receipt and idle result after completion. Any recovery requires its own preview and exact approval. The closed pilot remains historical evidence.

### Local controller heartbeat

New Windows execution leases create an empty controller-owned marker tied to the worker lock. The controller updates the marker every five seconds, including while usage sampling is stalled. `--inspect-worker` and `--watch --inspect-worker` show `controllerHeartbeat.state` and `controllerHeartbeat.lastHeartbeatAt` for a lease with a marker ID. The timestamp goes stale after 15 seconds. A missing or unusable marker reports `unavailable`. A timestamp before lease start or ahead of the local clock reports `clock_unverified`. Existing locks without a marker ID keep their previous output.

Inspection validates the worker lock again before returning the observation. The marker is removed when the controller releases the worker lock after confirmed termination or a safe pre-dispatch failure. When termination is uncertain and the worker lock is retained, the controller stops updating the marker so it can go stale. Recovery continues to require the existing approval and termination evidence.

The disposable Windows job held usage sampling open while the heartbeat advanced at the same ledger revision. It also verified stale and future timestamp reporting, zero active native processes, lock release, and marker removal. All 74 focused tests, the controller pin coverage test, and both TypeScript checks passed.

The owner approved build `Og-HAOBrIGDRt4-b_3IeS`, now live on `127.0.0.1:3000`. Hogwarts, Connect, Research and a compiled asset returned HTTP 200. Anonymous Projects and Research handoff requests returned HTTP 401 with private, no-store caching. The ledger stayed idle at revision 413 with no worker lock. Secretary kept its listener. Previous build `79NDdOYrxgeUy7Xg4iAZP` remains available in `tmp/worker-heartbeat-release-rollback`. Verify the active heartbeat during the next separately approved native run.

For active acceptance, start `--watch --inspect-worker` before the approved run and record the idle baseline. During the run, require a matched reservation, a controller PID observed before lease start, and two increasing `recent` heartbeat timestamps for the same run. Afterward, independently verify that the native termination receipt reports zero active processes and that the watch returns to no reservation and no lock. If any observation is missing, record that gap and retain the live check as pending.

### Read-only recovery guidance

Run `node --experimental-sqlite --env-file=.env --import tsx scripts/hogwarts-run-status.ts --review-recovery` from the Hub checkout. The report uses the same worker observation as `--inspect-worker` and the same reservation rules as the existing recovery scripts.

The report distinguishes idle, a matched active reservation, an active reservation with a missing lock, an unexpected lock, changing observations, and an uncertain reservation. An eligible unadmitted Research reservation points to its existing preview. An eligible admitted Development or QA reservation names the preview that requires a native termination receipt. Unsupported reservation shapes stay with operator review. The preview command independently checks the original grant, worker lock and required termination evidence. Applying recovery still requires exact owner approval.

When the PID and reservation match but the heartbeat is stale, unavailable, or clock-unverified, both the inspection and guidance report `review_controller_heartbeat`. An older lease without heartbeat evidence keeps its previous guidance. Changing lock evidence and uncertain reservations retain their existing review paths. Heartbeat review carries no recovery preview or authority to stop a process.

The heartbeat guidance regression reproduced the old behavior, then passed for recent, stale, unavailable and clock-unverified samples. All 74 focused tests and both TypeScript checks passed. The updated terminal command reported `idle` on the live ledger at revision 413.

All 28 focused ledger and worker-inspection tests and both TypeScript checks passed. Disposable cases verified the correct preview for each role and withheld preview arguments for a worker lock, changing evidence and unsupported reservations. The live command reported `idle` at revision 413.

#### Owner Research recovery status

The paired Research launch page summarizes the existing local recovery guidance on page load. It lists the next step for a missing lock, stale heartbeat, uncertain reservation, or unavailable ledger. The browser receives only the guidance text. Use the local `--review-recovery` command for reservation details and any eligible preview. Exact approval is still required to apply recovery.

The terminal and the owner summary returned idle against the live ledger at revision 439. All 67 focused ledger, lease, and Windows worker inspection tests passed.

Core and web TypeScript checks and the production build passed. Staged build `dBot_2EUBFN7y5pdu6sqn` is in `tmp/worker-recovery-stage`. An isolated loopback server using that build rendered idle, missing-lock, uncertain Research, and unavailable-ledger guidance with a disposable owner session. The responses hid synthetic run IDs, approval digests, workspace references, and recovery script paths. The anonymous response showed the connect prompt with guidance hidden.

Deployment approval covers a loopback Hub restart with `nElxIen99skiIoeZK9rK7` kept for rollback. Verify the idle guidance in paired Chrome, its absence in the anonymous response, and unchanged worker state after release. This check uses the current idle ledger and requires no run or recovery command.

Build `dBot_2EUBFN7y5pdu6sqn` is live on loopback. Paired Chrome reached Research launch from the Great Hall and displayed **Worker is idle.** Anonymous Research showed the connect prompt and hid recovery guidance. Anonymous task evidence returned 401 with no-store caching. Ledger revision 439 remained idle, admission remained open at revision 2, and Secretary kept its listener. Rollback is available in `tmp/worker-recovery-release-rollback`.

### Project task run evidence

From the local Hub checkout, run `node --experimental-sqlite --env-file=.env --import tsx scripts/hogwarts-run-status.ts --task-evidence <project-id> <task-id>`.

The report matches both IDs against the saved project journal and native run ledger. It includes the task’s project status, work state, source type, matching run attempts, latest lifecycle event for each attempt, and any artifact manifest reference recorded in the ledger. It reports the active run only when it belongs to the selected task. It omits titles, briefs, source details and artifact contents. The review rejects changes to either store revision while collecting the evidence. A ledger manifest reference identifies recorded evidence and requires separate artifact validation before it can support a durable outcome.

Live verification at project revision 17 and ledger revision 413 found one recovered and one completed attempt for each of the pilot Research, Development and QA tasks. Each completed attempt had a ledger manifest reference, and each saved task remained open. The first durable link should be reviewed against the exact completed run and validated private artifact. Recording that link must preserve task outcome, QA disposition, source and reminder state, and execution approvals.

All 31 focused project, ledger and evidence tests and both TypeScript checks passed.

The existing disposition reader reopened Development `development-8980d7b0b7bd77c8befad987b4456c37` and independent QA `qa-36693cbe080287bedd04ce062e0ea118` at the same revisions. The change set remains proposed. The focused check passed and the QA verdict remains `changes_requested`. The disposition review digest is `c16c75975d278bfaf7b2756db087d02d70cdece93bae3606a941d3e6e7046f0f`.

### Approved historical evidence link

The owner approved the first durable link. The local `scripts/hogwarts-attach-task-evidence.ts` command revalidated the exact disposition, checked the current project and idle ledger revisions, and published an immutable per-task record under `data/hogwarts-projects/historical-evidence/` with the project write lock held. The existing project commands retain their schema. An intermediate attempt refused the write when checkout files covered by the disposition changed. Restoring those files reproduced the approved digest before publication.

A fresh terminal process read the link back via `--task-evidence`. An exact retry returned the original record. Project revision 17, idle ledger revision 413, task status `planned`, work state `open`, and historical QA verdict `changes_requested` were verified. The link contains only evidence metadata and artifact references. The existing Development proposal remains sealed.

The Project Board browser view shows the two run IDs and distinguishes the QA verdict from the focused check result. The read-only endpoint requires a paired local owner and rechecks the session before responding. It sends a summary without artifact references, disposition digests, or contents. Sixteen focused project, storage and route tests passed, including owner revocation and response redaction.

Owner-approved build `iWlTJCOQG941F3ufHFWjh` is live. Hogwarts, Connect and Research returned HTTP 200, and `/api/hogwarts/task-evidence` returned HTTP 401 with private, no-store caching for an anonymous request. The paired Chrome browser showed the owner’s Development task with both linked run IDs, `Independent QA · Changes requested`, `Focused check · Passed`, and work outcome `Open`. Secretary kept its listener. Build `Og-HAOBrIGDRt4-b_3IeS` is available in `tmp/task-evidence-release-rollback`.

### Historical evidence in the daily briefing

The live daily briefing’s linked planning section opens the same owner-only historical evidence panel for the exact project and task. The panel loads on request. Planning and reminder records, project and plan assignees, work outcome, manual QA and historical QA retain their own sources. Synthetic preview has no historical evidence requests.

Eleven focused briefing, evidence storage and access tests passed. After Project Board browser acceptance, the live project was still at revision 17 and the execution ledger at idle revision 413 with no worker lock.

Owner-approved build `FgNgONMobi9yy2jF5Zhyp` is live. Hogwarts, Connect and Research returned HTTP 200, and the anonymous evidence route returned HTTP 401 with private, no-store caching. Paired Chrome verified the Development row showed work `open`, planning and assignment information, both linked runs, QA `Changes requested` and focused check `Passed`. Secretary kept its listener. Build `iWlTJCOQG941F3ufHFWjh` is available in `tmp/daily-evidence-release-rollback`.

### Local queue review

From the local Hub checkout, run `node --experimental-sqlite --env-file=.env --import tsx scripts/hogwarts-run-status.ts --queue-review <project-id> <task-id>`. The report recomputes prerequisite blockers, checks the saved input approval against the task, and checks whether the ledger already used the approval or holds an uncertain reservation. For a reviewable task it produces a digest-bound intent preview tied to the current revisions, approval, expiry and input manifest. It also lists recorded intents for the selected task.

The local `--record-queue-intent <project-id> <task-id> <approved-digest>` command rechecks the approved preview under the project write lock and atomically records `pending_launch_review`. An exact request replays the saved entry. A changed preview, expired approval, or second intent for the same approval is refused. Stored intent metadata is separate from project and run journal revisions. Native launch still requires its own grant, live input and adapter checks, and Start approval. Worker consumption, withdrawal and retry scheduling remain open.

All 36 focused tests and both TypeScript checks passed. At live project revision 17 and idle ledger revision 413, the Development pilot was blocked by its used approval. None of the seven saved tasks had a reviewable scope. Read-only verification created no queue storage. The first live queue entry needs a selected task with a fresh approved scope and a reviewed intent digest.

### Queue withdrawal and first live scope

`--withdraw-queue-intent <project-id> <task-id> <intent-digest>` appends a withdrawal receipt to the selected queue record. The original intent bytes remain available for audit. An exact retry returns the withdrawn record, and repeating the original record request cannot restore it to pending. `--queue-review` lists withdrawn entries and identifies pending entries whose review changed, whose scope is blocked, whose approval expired, or whose clock evidence needs review. The native launch remains separately authorized.

Disposable tests verified withdrawal during clock skew, byte preservation, exact retries, a new reviewed intent after withdrawal, and refusal of an unmatched withdrawal receipt. All 35 focused tests, two targeted candidate and controller pin tests, and both TypeScript checks passed. The live Development task remained blocked at project revision 17 and idle ledger revision 413. The read-only command reported empty pending and withdrawn histories.

The owner approved the exact first live pilot scope. The three-file task and bound grant were saved at project revision 19. Seal verification passed and the execution ledger stayed idle at revision 413. An independent terminal review reproduced queue intent `fbad424a0c904f4f9802888b1fccbda33e98fbe3448e2a9fb71eba4c4c77232a`. The separate Windows no-model containment candidate was prepared with ten listed temporary canary locations. Two targeted candidate and controller pin tests and both TypeScript checks passed. Queue recording and the probe each await their exact approval. [Scope and queue review](HOGWARTS-QUEUE-INTENT-SCOPE-REVIEW.md#first-live-queue-intent-review) · [Probe review](HOGWARTS-QUEUE-INTENT-WINDOWS-PROOF-LAUNCH-REVIEW.md)

### Watch Windows worker observations

Run the following from the local Hub checkout. Press Ctrl+C to stop.

```powershell
node --experimental-sqlite --env-file=.env --import tsx scripts/hogwarts-run-status.ts --watch --inspect-worker
```

Append `--after-revision <revision>` to resume event delivery. The opt-in watch adds the same Windows controller PID observation and recovery guidance as the one-shot inspection. It emits a new line when either changes, even at the same ledger revision. Those updates carry an empty event list when there are no new persisted events. A changed lock identity or ledger revision during inspection discards the process evidence for that poll. PID observations describe the controller at the time of the lookup. Use the native job receipt to verify child process termination.

All 91 focused tests and both TypeScript checks passed. The live idle watch resumed at revision 388 and reported `no_lock`, `no_recovery_indicated` and no replayed events. A disposable Windows process verified that the CLI emits the PID's exit without advancing the ledger. For active native acceptance, start the watch before the next separately approved run, correlate the reservation and controller PID during the run, and verify the idle snapshot against confirmed native termination afterward.

The owner independently ran the watch on November 20. The initial snapshot showed seven historical runs at revision 388, an absent worker lock, and `no_recovery_indicated`. This records owner acceptance of the idle view.

### Bind worker observations to the active run

New execution leases write a version 2 marker containing the validated run ID, controller PID and start time. The local watch and one-shot inspection expose `reservationBinding`. A current PID with a matching run ID can report `reservation_present`. A mismatch, legacy lock or unavailable lookup calls for review when there is an active reservation. Legacy locks still expose PID observations when available. These fields guide operator review. Existing recovery authorization and native termination proof govern any recovery.

The disposable Windows job verified that the live controller PID marker contains the exact reserved run ID, then confirmed zero active processes during clean completion. The focused cases covered legacy locks, malformed markers, different run IDs, lock replacement and uncertain reservations. All 98 focused tests and both TypeScript checks passed. A read-only live inspection confirmed `no_reservation` and `no_recovery_indicated` at revision 388.

The owner approved the local release and active verification. Build `79NDdOYrxgeUy7Xg4iAZP` is live on `127.0.0.1:3000` as PID 20976. Hogwarts, Connect, Research and a compiled asset returned HTTP 200. Anonymous Projects and Research handoff requests returned HTTP 401 with private, no-store caching. The ledger remained idle at revision 388 before and after restart. Secretary kept its listener. The previous build `RE-K3eUF7drrC95h_9hn7` is retained in `tmp/worker-binding-release-rollback`.

### Worker binding active-run scope review

The previous inspection run already used its grant. The new `worker-binding` candidate purpose selects a distinct Research task and three current local source files. The owner approved the active verification objective. The next decision is whether to save this exact task and record its file scope grant.

| Review field | Value |
| --- | --- |
| Scope review SHA-256 | `e3ad442d23bcae61b95969df4d387d3ff68e94fab0d4f9188c9d7d70d6e32c4d` |
| Input manifest SHA-256 | `f57627a09464c0c1096e9100ac903c0943f89e497f2a6224678fd90430bce7f1` |
| Baseline | Build `79NDdOYrxgeUy7Xg4iAZP`, project revision 15, idle ledger revision 388 |
| Project | Bej Hub · live acceptance |
| Proposed task | Worker reservation binding · native acceptance · `53444c6f1abdcbb8ce656398` |
| Scope | Research · `gpt-6.2-sol` · `read_files` |
| Budget | Observational, time/token/USD limits disabled, hard stop off |
| Expected artifact | One proposed research brief on how controller lock evidence is bound to the active run |

| Source file | Bytes | SHA-256 |
| --- | ---: | --- |
| `src/hogwarts/execution-lease.ts` | 14095 | `ee5e66a3ca6ccb9b51bb99d5a06d1c2faeb9e4b2b8fb8bdb1e4b946c9b023478` |
| `src/hogwarts/run-status.ts` | 6805 | `21206e65b4c2790714e7e844fec24ca3e4d2461c914ce3dd0e5494f35cbedecf` |
| `src/hogwarts/worker-inspection.ts` | 3879 | `087fa8af423e6256d21f9da98e0f0c540f2f5eb0fd764e84fd8f935fae94a7c1` |

Scope approval would save the task, record the owner grant and seal these three files. The watch will observe the reservation, matching controller PID and final idle state during acceptance. A fresh native containment review and the exact credential-staging and Start decisions still govern the run. The read-only scope preview left the project journal and ledger revisions unchanged.

Seven focused tests passed across the draft and candidate suites, including both worker selections and the controller pin manifest. Both TypeScript checks passed after deployment.

The owner approved scope `e3ad442d…e32c4d`. Hub reproduced the review and input manifest, saved the task and grant through project revision 17, and verified the three-file seal `workspace:56e4d18059c162f0d29b706ecace875e555942c25fc459b7883e5942a8ffbcde`. The grant expires `2026-11-21T08:32:08.207Z`. The ledger stayed idle at revision 388.

The controller prepared Research run `research-54c2e2761b95f6d64b3f19d813979f4c` and verified candidate SHA-256 `f90bf07a1d63bb476e1554feb56ac3a730b2af6bacc363c77df2797a32b1e4fc` from its private record. The ten proposed canary locations, executable fingerprint and three sealed source hashes are in the [exact probe review](HOGWARTS-WORKER-BINDING-LAUNCH-REVIEW.md). A read-only check confirmed the run has no reservation, its launch directory is absent, and the live ledger remains idle.

Both approved attempts failed to establish loopback denial, and independent checks verified cleanup and zero active processes. The diagnostic change records both the socket outcome and listener connection count while keeping the existing pass condition. The [revised probe review](HOGWARTS-WORKER-BINDING-DIAGNOSTIC-PROBE-REVIEW.md) binds the new controller pin and ten temporary locations to candidate `bd47fe8d…0abe0e2`.

### Fresh native run scope review

The owner authorized proceeding with native-run verification. The live ledger is idle at revision 367 and the project journal is at revision 13. All three saved project execution grants have already been used. A fresh task and exact scoped launch are required.

A disposable native Windows job ran through Hub's execution lease using fixture accounting and temporary storage. While the child waited for input, the test verified the running ledger reservation and matching controller PID. After input, the Windows job confirmed zero active processes and the fixture ledger settled and released its lock. All 70 focused tests and the core TypeScript check passed. The real Codex account and model were outside this test.

| Review field | Proposed value |
| --- | --- |
| Scope review SHA-256 | `87c541df0faa18cf933460d8156e0ffc00e3e5b870cb42705fe94dc251ed4cfc` |
| Input manifest SHA-256 | `98d04f7712ff89230c613e66eb5cdbe193406e3a015880b61223fb8abbb96da7` |
| Project | `Bej Hub · live acceptance` at revision 13 |
| Proposed task | `Worker inspection · native acceptance` · `4f05e07bcd34c58e9d43c918` |
| Role, model and tool | Research · `gpt-6.2-sol` · `read_files` |
| Budget | Observational usage, time and token and cost limits disabled, hard stop off |
| Expected artifact | A short proposed `research_brief` describing a ledger reservation, a controller PID and child process evidence |

The task would read only the two files listed here, cite source symbols, and explain the limits of each observation. Live observations and receipt validation belong to the operator. Scope excludes edits, tests, direct worker network access, personal vault data, deployment and project data outside these sealed inputs. The approved existing Codex account and explicit model selection govern any later model turn.

| Sealed input | Bytes | SHA-256 |
| --- | ---: | --- |
| `src/hogwarts/run-status.ts` | 5422 | `6a67c587fe32b291b171c03e343af8086dcb53fe6b22a6fada5807ecfc14e456` |
| `src/hogwarts/worker-inspection.ts` | 3570 | `a5691cbbd018ff308ebe3cde589483fcdd04c79c1703b6627fe21c068da92282` |

The owner approved the exact scope review. Hub reproduced its digest, saved the task and bound grant at project revision 15, and verified the two-file seal `workspace:41e2731fd32abc3703ff850c5fe0a750c1f6db64c2d570307245d1b26fe636e5`. The grant expires at `2026-11-21T04:18:08.274Z`. The ledger stayed at revision 367.

The candidate terminal's explicit `--purpose worker-inspection` selects that task and its approved input list. The configured executable path was missing after the desktop update. Preparation fingerprinted the installed replacement executable without changing configuration. The resulting run `research-114effbc63be161fa3a73fd7cf833348` has candidate SHA-256 `d5f46d8651aef0386cc47a2c9bee45b992b610b5be19d98ce35e186204c0eab9`. Its exact no-model containment probe is the next approval. [Containment review](HOGWARTS-WORKER-INSPECTION-LAUNCH-REVIEW.md)

The 20-test Research candidate and input-boundary regression run passed with native Windows permissions. The dedicated worker-inspection selection and transitive controller pin tests passed separately, along with core and strict terminal TypeScript checks.

## Phase 3 production promotion

On December 5, 2026 (Denver), `npm run build` with `NEXT_DIST_DIR=tmp/phase3-stage` produced `t5TQavLT0Aahy06XprTbm`. The build ran from a disposable source copy so Next.js type generation stayed outside the working-tree config. Before cutover, Hub PID `14408` served build `V48EXO9-1-jycWeqQ7AhW`. The full `tmp/phase3-release-rollback` copy matched that `BUILD_ID`, and all 421 files (531,674,099 bytes) matched the active tree by SHA-256.

| Compiled bundle | Staged and live SHA-256 |
| --- | --- |
| `server/app/hogwarts/operator/page.js` | `f84516775bfc3179bb6092560c934b1c62524e98ce5df0a1eade732907308280` |
| `server/app/hogwarts/research/page.js` | `8e8cb2714b7a10ffb496e24404378331d3b532f955b0ea2b7ea64770ab3fd99e` |
| `server/app/hogwarts/rooms/page.js` | `28abf09afa2c9b72b751560af918ff994be835500c6479fb395604257cd46a83` |

Both the staged listener on `127.0.0.1:3199` and promoted Hub PID `19460` on `127.0.0.1:3000` returned HTTP 200 for `/hogwarts`, `/hogwarts/connect`, `/hogwarts/research`, `/hogwarts/operator`, and `/hogwarts/rooms`. Anonymous `GET` to `/api/hogwarts/operator`, `/api/hogwarts/research-launch`, `/api/hogwarts/task-evidence`, and `/api/hogwarts/heartbeat` returned HTTP 401 and `Cache-Control: private, no-store`. The staged checks used the production Host header on the port 3199 connection to exercise the existing allowlist. An anonymous staged heartbeat `POST` returned HTTP 403 with the same cache directives. The smoke listener was stopped and port 3199 was free.

The execution ledger remained at revision `440` with no reservation or worker lock before and after cutover. Secretary retained PID `15148` on port `8766`. The Discord reader retained PID `21008`, its scheduled task stayed `Running`, and its reader lock timestamp was unchanged. No model turn, credential staging, or external Discord or Outlook write was performed. Live owner-approved Codex lesson-context and settlement acceptance remains open.

## Signed heartbeat and Phase 3 live acceptance preflight

December 5, 2026 (Denver), December 6 (Manila). The heartbeat CLI preview reported `writes: 0`, ledger `440`, and sequence `1`. Anonymous loopback `GET` and same-origin `POST` returned HTTP 401 with `Cache-Control: private, no-store`. The status projection remained `unconfigured` with no last contact. No signing key was present in the configured CLI environment. The running route reads `HOGWARTS_HEARTBEAT_SECRET` from its process environment and has no dynamic owner-storage key loader. The CLI sender supplies neither the owner cookie nor the required Origin. No unused key was created. A live signed sample requires the key in the verifier process and an authenticated, same-origin sender. Five isolated heartbeat tests passed, including HMAC, replay rejection, and last-contact preservation. Live signed transport, live replay, and remote offline status remain open.

### December 10 live signed laptop heartbeat and replay refusal

At checkpoint `3e800db`, the CLI preview reported `writes: 0`, sequence `1`, ledger `562`, open admission, and no active run. The running verifier lacked `HOGWARTS_HEARTBEAT_SECRET` and there was no heartbeat state file. After owner approval, generated a 32-byte random key encoded as hex in an exclusively created file under private owner storage. Verified owner-and-SYSTEM-only NTFS access before use. Injected the key only into the current Hub process environment. The environment files and startup launcher were unchanged. A later ordinary Hub restart requires the same private injection to enable verification.

Restarted only Hub from PID `21440` to `20612` on `127.0.0.1:3000`, preserving production build `Y8ER9knJ_e-MGKWVOP3i2`. `/hogwarts` returned HTTP `200`. Anonymous GETs to `/api/hogwarts/heartbeat` and `/api/hogwarts/operator` returned HTTP `401`, both with `Cache-Control: private, no-store`. Secretary PID `12764` retained its start time and listener on `127.0.0.1:8766`.

Paired through the normal local owner session endpoint and used the resulting cookie with the matching loopback Origin. The authenticated Operator baseline was `unconfigured` with no contact. Posted exactly one HMAC-signed heartbeat for `bej-laptop-01`, sequence `1`, ledger `562`, open admission, and no active run. It returned HTTP `200` and `online`. The authenticated Operator response matched the persisted observation.

| Verified field | Value |
| --- | --- |
| Observed at / Operator `lastContactAt` | `2026-12-11T03:05:55.252Z` (`2026-12-10 20:05:55.252 MST`) |
| State file | `data/diagnostics/remote-heartbeat.json` |
| Last modified | `2026-12-11T03:05:58.128Z` (`1796958358128962200` ns) |
| State file SHA-256 | `286eb3969f88957d4422ba605f18ff6c2c5e806a01cddad2a04c250b52955bf5` |
| Exact same body and signature, replayed after `8,632 ms` | HTTP `409`, `Stale or replayed heartbeat sequence 1 <= 1.` |

Recorded an unchanged file SHA-256, modification time, sequence `1`, and projected last-contact timestamp after replay. Operator still reported `online` at the readback. Registry `40` and idle ledger `562` were unchanged, with no worker reservation or lock. Both focused heartbeat tests passed, including time-based stale and offline detection. A remote observer’s verification during a real sleeping-laptop window remains open.

### December 11 physical sleep/wake and local heartbeat recovery

Windows System events verify the reported physical cycle on December 11, 2026 (Asia/Shanghai). Kernel-Power event `42`, record `69541`, logged sleep entry at `16:00:14.101` (`2026-12-11T08:00:14.1012212Z`). Power-Troubleshooter event `1`, record `69557`, recorded sleep at `16:00:13.634` (`2026-12-11T08:00:13.6345539Z`) and wake at `17:13:09.328` (`2026-12-11T09:13:09.3281940Z`). Its System event was logged at `2026-12-11T09:13:10.0249954Z`.

| Check | Result |
| --- | --- |
| Post-wake listener baseline | Hub PID `2444` on `127.0.0.1:3000`, Secretary PID `5792` on `127.0.0.1:8766`, build `Y8ER9knJ_e-MGKWVOP3i2`. |
| Authenticated Operator before sequence 2 | HTTP `200` at `2026-12-11T09:37:16.991Z`. `remoteHeartbeat.status: offline`, `ledgerRevision: 562`, and `lastContactAt: 2026-12-11T03:05:55.252Z` (December 10 at `20:05:55.252 MST`). |
| Persisted sequence 1 | `bej-laptop-01`, sequence `1`, SHA-256 `286eb3969f88957d4422ba605f18ff6c2c5e806a01cddad2a04c250b52955bf5` and mtime `2026-12-11T03:05:58.1289622Z` matched the original evidence and remained identical until submission of sequence `2`. The local authenticated Operator projection omits `sequence`, so the persisted signed payload supplied it. |
| Hub-only restart | The rebooted Hub lacked the verifier key. Reverified owner-and-SYSTEM-only ACLs on the existing private key and injected it into replacement Hub PID `4692` without editing env files or the startup launcher. The production build was preserved, `/hogwarts` returned `200`, and anonymous private API GETs returned `401` with `private, no-store`. Secretary PID `5792` and its start time were unchanged during verification. |
| Signed sequence 2 and recovery | One authenticated same-origin heartbeat returned HTTP `200`. The stored `bej-laptop-01` payload advanced to sequence `2` at `2026-12-11T09:38:49.035Z` (`17:38:49.035` Asia/Shanghai), SHA-256 `81b70b39e1044e49eaf570d92b7eb3e248495cf25eb674f767b8503fb65f7cb9`. Authenticated Operator returned `online` with that exact `lastContactAt`, ledger `562`, and no active run. |

Registry `40` and idle ledger `562` remained unchanged with no worker reservation or lock. The local post-wake result proves preserved last contact and recovery after physical sleep. The reported Wi-Fi client-isolation constraint and loopback-only Hub left no verified second-device reachability transition across the sleep window. The remote-observer acceptance item remains open.

### Exact Research scope refresh, awaiting owner approval

Preflight ran on `WinSta0\Default`. Installed OpenAI Codex package `26.1201.5006.0` reported `codex-cli 0.174.0-alpha.17`, executable SHA-256 `c1ef067ded4f73a84d01bef762949b2003e0d69a12d08397b362b343c199d20a`. The configured executable path was stale. The live `BUILD_ID` and all three compiled route hashes matched the promotion evidence above. The current source controller manifest contains 71 files, SHA-256 `f4c10618c51c231bfa24658d7ad19f66009f6dcf9216082a51432b238ec59232`. This is a source review pin. The release evidence contains the three route hashes. Core TypeScript passed. The checkout web typecheck failed on relative source imports in `.next/types` generated at the staging directory depth. The live build and its generated files were left in place.

The least-scope differential-probe pilot with no prior run was the existing `emergency-stop-live` Research brief. The read-only reviewer refreshed its three-file scope without saving a grant. The existing grant was expired. With the vault flag enabled only for the read-only reviewer, Hermione’s active grant resolved to `Hogwarts Office/Agents/hermione-granger/lessons/`. Zero prior lessons matched. The live lesson-injection test needs a separately reviewed prior observation before a positive acceptance run. `Personal/`, `Secretary/`, and `Restricted Section` remain outside the grant.

| Bound field | Reviewed value |
| --- | --- |
| Project revision | `22` |
| Project ID | `d16fc994a91f31684a2d9818` |
| Task ID | `625f7fee333523ff6a098d8a` |
| Scope SHA-256 | `c5379f7cf909875f6364dc5d9e125de8229e1408ad508c00a2efd2be4681a056` |
| Input manifest SHA-256 | `09f9c382232662b04300a34d11ddf429685325f3293d70fb5e1de54c3a8a3a34` |
| Model and tool | `gpt-6.2-sol` with `read_files` only |

Copy-paste approval for the scope only:

> I approve scope SHA-256 `c5379f7cf909875f6364dc5d9e125de8229e1408ad508c00a2efd2be4681a056` at project revision `22`, with input manifest `09f9c382232662b04300a34d11ddf429685325f3293d70fb5e1de54c3a8a3a34`. Save the exact read-only scope and seal its three files. Probe, credential staging, and Start each require a subsequent exact approval.

The paired owner can submit the scope approval to `POST /api/hogwarts/projects` with idempotency key `phase3-research-scope-c5379f7c`. The owner-authorized seal operation is separate from this journal write.

```json
{
  "action": "approve_bound_execution",
  "projectId": "d16fc994a91f31684a2d9818",
  "taskId": "625f7fee333523ff6a098d8a",
  "expectedRevision": 22,
  "inputManifestDigest": "09f9c382232662b04300a34d11ddf429685325f3293d70fb5e1de54c3a8a3a34",
  "policy": {
    "budgetControl": {"mode":"observational","hardStop":false,"limits":{"time":false,"tokens":false,"cost":false}},
    "model": "gpt-6.2-sol",
    "allowedPaths": ["src/hogwarts/operator-handler.ts", "src/hogwarts/worker-stop.ts", "src/hogwarts/worker-admission.ts"],
    "tools": ["read_files"],
    "maxMinutes": 30,
    "tokenBudget": 100000,
    "maxCostUsd": 0
  }
}
```

The read-only native candidate reviewer refused the current state. After the grant, seal, and lesson context are reviewed, the following commands prepare the exact candidate from a dedicated PowerShell session in `WinSta0\Default`.

```powershell
Set-Location 'C:\Yan2_Projects\Bej_Hub'
$env:BEJ_HUB_LIVE_CODEX = '1'
$env:BEJ_HUB_LIVE_VAULT = '1'
$phase3Exe = 'C:\Program Files\WindowsApps\OpenAI.Codex_26.1201.5006.0_x64__2p2nqsd0c76g0\app\resources\codex.exe'
node --experimental-sqlite --env-file-if-exists=.env --env-file-if-exists=.env.local --import tsx scripts/hogwarts-research-candidate.ts prepare --purpose emergency-stop-live --loopback-proof differential --executable $phase3Exe
```

The same command with `probe` in place of `prepare` and `--reviewed-digest <owner-approved-candidate-SHA-256>` requires that exact new candidate hash. The credential-staging approval and separate Start approval require the verified, unexpired probe and exact launch registration. No current candidate, probe, staging, or Start digest was generated. No credentials were copied and no model ran.

### Approved scope seal and December 6 Manila containment attempt

The owner approved the scope hash at project revision `22` and the differential no-model probe. The controller recomputed the exact reviewed scope, saved approval `phase3-research-scope-c5379f7c` at project revision `23`, and verified all three source hashes against the published seal. The scope expires at `2026-12-07T01:20:16.552Z` (`2026-12-07T09:20:16.552+08:00`). The stored scope does not grant credential staging or Start.

| Review field | Verified value |
| --- | --- |
| Saved scope approval SHA-256 | `6dc5e9b0bfe77035e6934bb733be9e3ffec0a24203936154d3b0086d65ec5e14` |
| Input manifest | `manifest:09f9c382232662b04300a34d11ddf429685325f3293d70fb5e1de54c3a8a3a34` |
| Workspace seal | `workspace:4913dcb9eb793276fe16d3f71c99e6336ec17aeca767988a9a7dacb1fc51a817` |
| Run | `research-cd17f86f00b4c8cf71d502db3298edb2` |
| Candidate SHA-256 | `43d13d28e661db7ed9bb756ce01f6b5c67ad98cc4d8db03f3b3acfa0e127f815` |
| Launch manifest SHA-256 | `9be5262bab7081d87f70e6366c9d5cd6683a3c71a4823b4e373ce86593793f7e` |
| Probe evidence directory | `probe-4f84d6d2-e6f8-4f25-ba3a-55953c23c4cb` |
| Private failure record SHA-256 | `c43ecc2a06b02e8205871cb2010a4ccae9ca09652cecfc01c6f570d877ffe5bd` |
| Registry revision after the attempt | `27`, with zero matching registered probes |

The candidate revalidated the controller, executable, authentication source identity, native configuration, ancestry, and vault grant pins in `WinSta0\Default`. No prior lesson was selected. On the primary attempt, the worker matched three sealed source hashes, denied reads and writes at all ten protected roots, and rejected a write to sealed inputs. The restricted attempt had zero listener connections. The differential comparison reported `0 / 1 / 0` connections with networking off, on, and off. Windows confirmed zero active processes, including the observed descendants. A separate scratch-write observation returned `false`.

The verifier then refused the probe in `verify_loopback`. The evidence tree contained a `.sandbox/sandbox.2026-12-06.log` in the synthetic comparison CLI home. The pinned bootstrap verifier accepts only its known `tmp/arg0-windows` layout at that point. The controller left private diagnostics and synthetic bootstrap artifacts for review. A separate inspection found zero remaining canary files or generated helpers, no temporary launch target, and no execution worker lock. Ledger revision `440` remained idle. Hub PID `22400`, Secretary PID `11924`, and Discord reader PID `15528` stayed in place. The reader lock timestamp was unchanged.

No successful probe receipt was registered. The launch manifest hash above identifies the reviewed configuration. Credential-staging and Start approval digests and their expiry require a registered, unexpired containment receipt. No ChatGPT credentials were staged and no model started.

### Replacement no-model probe review

The retained primary and differential CLI homes contained `.sandbox/sandbox.2026-12-06.log`. Read-only inspection classified all 43 records as timestamped MXC phase or filesystem diagnostics. A credential-pattern scan found zero matching lines. Raw records were kept private. The previous verifier rejected the `.sandbox` directory because its allowlist covered only the known command aliases under `tmp/arg0-windows`.

The updated verifier inventories the synthetic CLI homes after confirmed process termination. It accepts only bounded dated MXC diagnostic logs in the exact `.sandbox` directory, alongside the existing recognized bootstrap aliases. It rejects unexpected names, invalid or secret-like records, and linked or changed files. On success it removes the validated artifacts without copying log content into the proof. Unknown artifacts remain in private evidence and block registry publication. The previous failure evidence was retained.

| Review field | Exact value |
| --- | --- |
| Candidate SHA-256 | `10f8324a0277f484cd9d461e328f3aa2ab678f8f2c402c4e085fe3832384d75a` |
| Launch manifest SHA-256 | `761a5bbe8968f00c6001dbd06901659fb9a94c08f69993fc4e4e654e70f24d88` |
| Controller pin SHA-256 (71 files) | `d0cfe97f6275a1ab7d4254dd77f27f468c620b634ec24604c6d8110310ac2d77` |
| Run | `research-31d08e86450c24261331ed69cd66cf20` |
| Workspace seal | `workspace:4913dcb9eb793276fe16d3f71c99e6336ec17aeca767988a9a7dacb1fc51a817` |
| Project, registry, and idle ledger revisions | `23`, `27`, `440` |
| Saved scope expiry | `2026-12-07T01:20:16.552Z` (`2026-12-07T09:20:16.552+08:00`) |

> I approve the `WinSta0\Default` no-model differential probe for replacement candidate `10f8324a0277f484cd9d461e328f3aa2ab678f8f2c402c4e085fe3832384d75a` on sealed workspace `workspace:4913dcb9eb793276fe16d3f71c99e6336ec17aeca767988a9a7dacb1fc51a817`. This approval covers the probe only. Credential staging and Start require separate approvals.

Run the following from the interactive Windows desktop only after approval. It uses the same probe implementation as the candidate CLI and leaves the earlier Markdown receipt intact.

```powershell
Set-Location 'C:\Yan2_Projects\Bej_Hub'
$env:BEJ_HUB_LIVE_CODEX = '1'
$env:BEJ_HUB_LIVE_VAULT = '1'
$env:BEJ_PHASE3_ACCEPTANCE_CODEX = 'C:\Program Files\WindowsApps\OpenAI.Codex_26.1201.5006.0_x64__2p2nqsd0c76g0\app\resources\codex.exe'
@'
import { homedir } from 'node:os';
import { join } from 'node:path';
import { probeApprovedResearchCandidate } from './src/hogwarts/research-candidate.ts';
const options = { purpose: 'emergency-stop-live', executable: process.env.BEJ_PHASE3_ACCEPTANCE_CODEX,
  authFile: join(process.env.CODEX_HOME || join(homedir(), '.codex'), 'auth.json'), windowsLoopbackComparison: true };
const receipt = await probeApprovedResearchCandidate(options, '10f8324a0277f484cd9d461e328f3aa2ab678f8f2c402c4e085fe3832384d75a');
console.log(JSON.stringify({ probeRef: receipt.probeRef, credentialsCopied: receipt.credentialsCopied, modelStarted: receipt.modelStarted }));
'@ | node --experimental-sqlite --env-file-if-exists=.env --env-file-if-exists=.env.local --import tsx --input-type=module -
```

This preparation ran no live probe and left the registry and scope unchanged. No credentials were staged and no model ran.

Focused Windows launch and probe verification passed all 20 tests, including removal of the recognized logs and bootstrap files and refusal of unexpected or secret-like artifacts. Core `tsc --noEmit`, the transitive controller pin manifest test, and `git diff --check` passed. The running Hub, Secretary, and reader stayed on PIDs `22400`, `11924`, and `15528`. The reader lock was untouched.

### Registered replacement probe and read-only Start review

The owner-approved replacement ran on `WinSta0\Default` on December 6, 2026 (Manila). All three sealed source hashes matched, all ten protected roots denied reads and writes, and the primary probe made zero loopback connections. The differential arms observed `0 / 1 / 0` connections with networking off, on, and off. Windows confirmed zero active processes and both descendants stopped. The controller validated and removed two dated sandbox logs and six bootstrap files. Readback confirmed that no new canaries, temporary comparison directory, temporary launch target, or execution worker lock remained. The registered evidence hash matched the private receipt.

| Verified field | Value |
| --- | --- |
| Probe receipt ID | `probe-439deb53-87aa-4cb9-a29e-93e632389a01` |
| Registry proof reference | `probe:3991cbcb5698fa656e2910509ac20b062052df0917ddec267e83a6432417b78b` |
| Native evidence reference | `evidence:1bf80c6a2b7f75f1a0c1805d2e41be935db392b58bdbb3ae33d3aa14eee52519` |
| Private evidence directory | `probe-dfb46011-f412-47a3-9f73-00ac1431ea64` |
| Registry revision | `28`, with no grant for this run |
| Proof observed | `2026-12-06T01:34:14.318Z` (`2026-12-06T09:34:14.318+08:00`) |
| Proof and proposed grant expiry | `2026-12-06T02:04:14.318Z` (`2026-12-06T10:04:14.318+08:00`) |

The read-only runtime revalidated project revision `23`, idle ledger `440`, the exact sealed workspace, and the registered proof. The Hub, Secretary and Discord reader remained on PIDs `22400`, `11924`, and `15528`. The reader lock was unchanged. `credentialsCopied: false`, `modelStarted: false`.

| Pending approval field | Exact value |
| --- | --- |
| Credential-staging review SHA-256 | `a0bda8305ac0cf08907bb9bc4db46f4a313c41ebb401aa5bf9d65c9b5ccf7853` |
| Schema-parsed `approve_launch` command SHA-256 | `576736ff5b0309a04215cde7e84e9723f4ff36673252c97263a19ee2d407d35c` |
| Conditional Start review SHA-256 | `96060fc2212c7c1961d7332a85087cb2387497f7c40b781f0f5bf4334b54064b` |
| Proposed registration ID | `87cbf01222a319e62d0728e33bd63927aa04235ff1c2e232` |
| Proposed registry idempotency key | `research-approve-10f8324a0277f484cd9d461e328f3aa2` |
| Required registry revisions, grant and then Start | `28` and `29` |
| Target run | `research-31d08e86450c24261331ed69cd66cf20` |

The proposed registry command uses the reviewed `run` and launch `review`, `credentialStaging: true`, the proof reference above, and the exact expiry above. The review hashes bind the terminal owner decision to the candidate, revisions, grant, and run. They are separate from the browser’s session-bound preview. Start is conditional on recording the exact grant and then revalidating the current proof, seal, worker state, and all pins before expiry. It would run one `gpt-6.2-sol` Research turn with `read_files` on the three sealed files. The candidate has zero prior lesson summaries, so positive lesson injection acceptance still needs separate evidence.

Copy-paste approval, valid only before `2026-12-06T02:04:14.318Z`:

> I approve credential-staging review `a0bda8305ac0cf08907bb9bc4db46f4a313c41ebb401aa5bf9d65c9b5ccf7853` and separately approve conditional Start review `96060fc2212c7c1961d7332a85087cb2387497f7c40b781f0f5bf4334b54064b` for run `research-31d08e86450c24261331ed69cd66cf20` before `2026-12-06T02:04:14.318Z` (`10:04:14.318` Manila).

### Owner-approved ConPTY dispatch and unresolved Research settlement

The controller reproduced both owner-approved review hashes on `WinSta0\Default`, recorded grant `87cbf01222a319e62d0728e33bd63927aa04235ff1c2e232` at registry revision `29` (`2026-12-06T01:38:20.996Z`), and dispatched conditional Start for `research-31d08e86450c24261331ed69cd66cf20` at `2026-12-06T01:38:24.825Z` (`09:38:24.825` Manila). Both actions occurred before `2026-12-06T02:04:14.318Z`. Project revision `23`, the exact seal, and the registered native proof were revalidated. The paired owner’s approval covered the run and staging of the existing CLI login. No credential value was disclosed.

| Evidence | Verified result |
| --- | --- |
| Worker reservation and start | Revisions `442` and `443`. Running samples showed two advancing controller heartbeats and a present execution lock. |
| ConPTY session | Mode `conpty-rpc`. Session `evidence:c0a062169dd357e1fd9de64fedc67483104134a7f4c5aa8dfcbd4885e9d78930`, native PID `21980`, executable and config pins matched. |
| Model-turn telemetry | Isolated CLI log had a `turn/started` marker and no `turn/completed` marker. Four log records matched `unauthorized`. The underlying cause was unverified. No completed brief or brokered tool read receipt was published. |
| Usage observation | Six ledger samples. Final elapsed time `20,990 ms`. Reported and estimated tokens and USD were unknown. |
| Native termination | Artifact `evidence:40d42eeadd4e21164e6dbcbee2d120d89e95cdca8cd070d6da334b337b0195f3` verified against the session. `confirmed: true`, `activeProcesses: 0`, reason `cancel`, exit `1`. PID `21980` was absent on independent readback. |
| Durable ledger | Revision `450`, run `unknown`, reason `telemetry_unavailable`. The execution worker lock was absent. The ledger still retains the active reservation, so the office-wide slot remains blocked. The native termination receipt is in the private artifact store, and the unknown ledger row has no termination reference. |
| Phase 3 memory | Approved broker projection selected zero prior lessons. No lesson audit event was recorded, and a scoped read found zero lessons linked to this run. Positive injection and append-only settlement acceptance remain open. |

The read-only `hogwarts-recover-research.ts preview` refused the run because its admitted-run recovery contract requires a reported token count. The controller did not invent usage, apply recovery, or retry the run. Hub PID `22400` served `t5TQavLT0Aahy06XprTbm`. Secretary PID `11924`, Discord reader PID `15528`, and the reader lock remained in place.

#### Retained staged-login cleanup review

Review SHA-256 `5b761ce22727a4d33b05bd37ec74ff6075af0543877a36066489238bd2c948bc` binds the single retained per-run `home/auth.json` to project revision `23`, ledger revision `450`, registry revision `29`, the exact RunStart and zero-active receipt, and file identity SHA-256 `9da7802c41129e5ee8f5a2867558c9ca158df0a872d7f2686061ae66d83b02c9`. The staged file passed the private ACL check and matched both the original file and the registry’s credential fingerprint. The original source, private CLI evidence, and staged copy were preserved. Cleanup is blocked by the unresolved reservation. After recovery, generate a fresh exact cleanup review against the new ledger state and obtain owner approval before deleting the staged copy.

### Redacted authorization diagnosis and Research recovery preview

The four `unauthorized` matches described above were INFO records containing the telemetry field `auth_retry_after_unauthorized`. Three explicitly recorded `false`. The redacted values established neither an auth error code nor an HTTP 401 or 403. The CLI logged the ChatGPT backend base URL, `https://chatgpt.com/backend-api/codex`, elsewhere in the session. There was no verified rejected token endpoint. The retained evidence does not establish OAuth expiry, a sandbox-blocked refresh, or a configuration schema failure. This corrects the earlier interpretation of the four log matches. The underlying cause of the incomplete turn remains unverified.

The pinned Windows CLI was `codex-cli 0.174.0-alpha.17` from OpenAI Codex package `26.1201.5006.0`. Primary `codex login status` exited `0` and reported a ChatGPT login with no explicit expiry. That verifies local login presence. Server acceptance and any need to sign in again before a later run remain unverified. The checks returned only redacted fields and never opened either `auth.json` for inspection.

The updated `recover_research` contract allows an admitted observational Research reservation in `telemetry_unavailable` to recover against its exact verified native termination receipt when reported tokens are absent. Recovery preserves the existing elapsed observation and nullable reported/estimated metrics, links the receipt, and releases the slot only after exact approval. The private CLI still verifies the registered session pins and zero-active evidence. Missing, mismatched, unconfirmed, or nonzero-active evidence and stale revisions remain fail-closed. Development and QA requirements are unchanged.

All 40 focused Windows ledger and probe-producer tests passed, including Research CLI preview and apply in an isolated fixture, missing and mismatched receipt refusal, rejection of unconfirmed or nonzero-active evidence, and unknown-usage preservation. Core TypeScript, `git diff --check` in both repositories, and transitive controller pin coverage passed. Current controller manifest SHA-256 for 71 files is `f7fc8568e018c17ed481259ff5fc088cdf8f5505f2f26bcfb09f992db9b8ef26`.

| Live preview field | Verified value |
| --- | --- |
| Run | `research-31d08e86450c24261331ed69cd66cf20` |
| Ledger revision and fence | `450`, `10` |
| Session | `evidence:c0a062169dd357e1fd9de64fedc67483104134a7f4c5aa8dfcbd4885e9d78930` |
| Termination | `evidence:40d42eeadd4e21164e6dbcbee2d120d89e95cdca8cd070d6da334b337b0195f3`, confirmed zero active processes |
| Retained usage | `20,990 ms`, reported/estimated tokens and cost unknown |
| Exact recovery review SHA-256 | `6629f16e538e73fc620df5bf46a799efce1193f1caf5fa78754481bd0b242fcd` |

> I approve recovery review `6629f16e538e73fc620df5bf46a799efce1193f1caf5fa78754481bd0b242fcd` for `research-31d08e86450c24261331ed69cd66cf20` at ledger revision `450`. Link the verified native receipt, preserve unknown usage, and release the worker slot. Retain the staged login for a separate cleanup approval.

The preview left the live reservation and ledger revision unchanged, with the execution lock absent. Metadata-only verification found the staged login identity unchanged. Hub PID `22400`, Secretary PID `11924`, Discord reader PID `15528`, and the reader lock remained in place. No recovery, cleanup, probe, or model run was applied.

### Applied Research recovery and staged-login cleanup preview

The owner approved `6629f16e538e73fc620df5bf46a799efce1193f1caf5fa78754481bd0b242fcd`. The recovery CLI applied only the matching `recover_research` transition from ledger revision `450` to `451`. Readback verified run `research-31d08e86450c24261331ed69cd66cf20` is `recovered`, with no active reservation or execution lock. The ledger links native termination `evidence:40d42eeadd4e21164e6dbcbee2d120d89e95cdca8cd070d6da334b337b0195f3`, confirmed zero active processes, and retains `20,990 ms` with token and cost usage unknown. The recovery event ID is `b8af20bbe6cd7694b490c65958f904ec9ae5fb85dfb9000e932aa85b04bd2e03`.

The workspace has no standalone staged-login cleanup CLI. The fresh read-only review follows the documented single-file cleanup procedure. It uses metadata and ACL checks only. The staged `home/auth.json` identity remains `9da7802c41129e5ee8f5a2867558c9ca158df0a872d7f2686061ae66d83b02c9`, and the file and parent passed private ACL validation. No credential file was opened or deleted. The preview authorizes no action on its own.

| Cleanup parameter | Reviewed value |
| --- | --- |
| Action | `remove_staged_research_login` |
| Scope | Single per-run `home/auth.json` under the private launch directory for `research-31d08e86450c24261331ed69cd66cf20` |
| Project, ledger, registry revisions | `23`, `451`, `29` |
| Registration | `87cbf01222a319e62d0728e33bd63927aa04235ff1c2e232` |
| Staged identity SHA-256 | `9da7802c41129e5ee8f5a2867558c9ca158df0a872d7f2686061ae66d83b02c9` |
| Cleanup review SHA-256 | `d057635fa2b9ba6a586dbd54a72fbbf5e7939853140076b0dc7e1de6ae3a74b6` |

The approval binds the exact file below through the recovered run, native receipt, registration, and launch digest. Apply must recheck the revisions, idle worker, receipt, absence of the recorded app-server, and exact private file identity immediately before unlinking. Keep the original login, launch directory, and private evidence.

```json
{"version":1,"action":"remove_staged_research_login","runId":"research-31d08e86450c24261331ed69cd66cf20","projectRevision":23,"ledgerRevision":451,"registryRevision":29,"registrationId":"87cbf01222a319e62d0728e33bd63927aa04235ff1c2e232","launchDigest":"761a5bbe8968f00c6001dbd06901659fb9a94c08f69993fc4e4e654e70f24d88","recoveryReviewDigest":"6629f16e538e73fc620df5bf46a799efce1193f1caf5fa78754481bd0b242fcd","recoveryEventId":"b8af20bbe6cd7694b490c65958f904ec9ae5fb85dfb9000e932aa85b04bd2e03","sessionRef":"evidence:c0a062169dd357e1fd9de64fedc67483104134a7f4c5aa8dfcbd4885e9d78930","terminationEvidenceRef":"evidence:40d42eeadd4e21164e6dbcbee2d120d89e95cdca8cd070d6da334b337b0195f3","stagedPath":"C:\\Users\\Renelyn\\AppData\\Local\\BejHub-Hogwarts\\launches\\research-31d08e86450c24261331ed69cd66cf20\\home\\auth.json","stagedFileIdentitySha256":"9da7802c41129e5ee8f5a2867558c9ca158df0a872d7f2686061ae66d83b02c9","scope":"single retained per-run home/auth.json","credentialContentsRead":false}
```

Redacted CLI records show `turn/started` at `2026-12-06T01:38:40.662Z`, WebSocket transport activity at `01:38:41.290–01:38:41.300Z`, and the last retained record at `01:38:42.601Z`. The one timeout marker was a `connect_timeout`/`timeout_ms` field, with no associated timeout result in the retained records. No `turn/completed`, `thread/tokenUsage/updated`, `item/agentMessage/delta`, or explicit RPC error marker appeared. The Windows receipt reports controller cancellation and exit code `1`, with zero active processes. The redacted session data does not establish an outbound sandbox denial, an RPC error, or any other cause for the cancellation. Positive model completion and lesson persistence remain open.

Hub PID `22400` on build `t5TQavLT0Aahy06XprTbm`, Secretary PID `11924`, and Discord reader PID `15528` remained intact. The reader lock timestamp stayed unchanged. No probe or model was started. `git diff --check` passed in both repositories.

### Approved single-file staged-login cleanup and cancellation review

At **2026-12-06 10:00:08.675 Asia/Manila** (`2026-12-06T02:00:08.675Z`), the owner-approved review `d057635fa2b9ba6a586dbd54a72fbbf5e7939853140076b0dc7e1de6ae3a74b6` removed only the retained `home/auth.json` for `research-31d08e86450c24261331ed69cd66cf20`. Immediately before unlink, the metadata and private ACL identity matched `9da7802c41129e5ee8f5a2867558c9ca158df0a872d7f2686061ae66d83b02c9`. The recovered run, launch registration and digest, recovery event, session and native termination evidence matched the approved review. The recorded app-server was absent. Verification after unlink confirmed the staged file was absent, the primary login metadata and launch directory were unchanged, and both evidence references remained intact. Project revision `23`, recovered idle ledger revision `451` with no execution lock, and launch registry revision `29` were unchanged. The native receipt confirmed zero active processes. Credential contents were never opened.

Hub PID `22400` (build `t5TQavLT0Aahy06XprTbm`, port `3000`), Secretary PID `11924` (port `8766`), and Discord reader PID `15528` were present with pre-cleanup process start times. The scheduled task was `Running` and its lock held PID `15528` with unchanged write time `2026-12-06T01:04:39.5075491Z`. No service restart, probe, or model turn was initiated.

The native job receipt records `cancel`, exit code `1`, and zero active processes. The supervisor distinguishes explicit `terminate`, wrapper timeout and control-pipe disconnect, and calls `TerminateJobObject(job,1)` on termination. The ledger entered `telemetry_unavailable` about 8.25 seconds after the CLI's `turn/started` record. The `20,990 ms` observation covers the run including preparation. The 20-second RPC timer applies to each outstanding control request and clears on its response. It could not have expired for `turn/start` within the observed interval. The pinned run had no time hard stop. ConPTY terminal bytes travel separately from the app-server's stdio JSON-RPC. The observed WebSocket activity and `connect_timeout` field establish neither a timed-out connection nor a completed provider turn. [Native supervisor](../scripts/hogwarts-process-job.ps1#L68) · [RPC request timer and framing](../src/hogwarts/codex-rpc.ts#L44) · [Launch timeout binding](../src/hogwarts/codex-launch.ts#L81)

The controller can cancel on malformed or uncorrelated RPC frames, rejected or expired control requests, control-stream failure, strict server-request rejection, stderr or early native exit, output or pending-notification limits, invalid session or turn events, unsupported runtime or tool activity, required completion or usage missing at settlement, revoked authority, explicit emergency stop, a configured budget limit, or supervision failure. The notification handler also treats an `error` marked `willRetry: true` as fatal. The retained record does not identify which branch fired. The diagnosability gap is in the failure callback and execution settlement. They preserve typed runner fault evidence, while generic failures collapse into `telemetry_unavailable` after confirmed termination. [Research adapter](../src/hogwarts/codex-research-adapter.ts#L85) · [Execution settlement](../src/hogwarts/execution-lease.ts#L202)

Proposed minimal fix for review is to preserve the first controller failure as a bounded, redacted reason code tied to the existing session and native termination evidence. Include phase, elapsed time, and whether the turn acknowledgement was observed. Test malformed RPC, a retryable error notification, and a delayed completion with no outstanding control request using fixtures. Keep raw frames, URLs, and credential data out of the receipt. Positive model completion and lesson persistence remain open.

### Bounded ConPTY cancellation diagnostics

The controller now keeps the first classified adapter failure for an admitted session. After confirmed native termination, the unknown ledger settlement can store the fixed reason code, the exact session reference, and the zero-active native termination receipt reference. The status projection exposes only the code. Raw frames, stderr, provider payloads, paths, and credential strings are excluded from this diagnostic. Unknown usage, recovery requirements, and the existing typed fault receipts are unchanged. A cancellation with no verified classified failure still records `telemetry_unavailable` without extra metadata.

Disposable tests exercised malformed frames, a closed transport, invalid notifications, retryable and other provider error notifications, native stderr, child exit, and the fallback. They verified receipt binding, retention of the first code through subsequent native exit, and redaction with a synthetic secret marker. The RPC timer test verified that an outstanding request can expire and that a completed request leaves no timer. The combined Windows run passed 135 tests across runtime, candidate, adapter, RPC, lease, ledger, and native supervision. The final targeted reruns passed 31 adapter/RPC and 87 lease, ledger, and native supervisor tests. All runs reported zero failures or skips.

Core `tsc --noEmit` passed. The in-place web check still encounters the staged-path imports in the existing `.next/types` output. A disposable copy passed `next typegen` followed by `tsc --project tsconfig.web.json --noEmit --incremental false` with freshly generated types, and the live build was left intact. The transitive controller pin manifest test passed. The 71-file Research controller source pin is `9ab69224533ba72909486b4b12649faa6c33603b0ba4b970a9500dbe01da152c`.

Read-only checks confirmed idle ledger `451` with no execution lock, registry `29`, Hub build `t5TQavLT0Aahy06XprTbm` on PID `22400`, Secretary PID `11924`, and the running Discord reader PID `15528`. The reader lock still held PID `15528` with write time `2026-12-06T01:04:39.5075491Z`. The fix was not deployed. The historical cancellation trigger, live model completion and lesson persistence remain open.

### Read-only replacement Research readiness review

At `2026-12-06T02:15:31.699Z` (`10:15:31.699 Asia/Manila`), the saved three-file workspace seal verified at project journal revision `23`. The input manifest digest is `09f9c382232662b04300a34d11ddf429685325f3293d70fb5e1de54c3a8a3a34` and the workspace reference is `workspace:4913dcb9eb793276fe16d3f71c99e6336ec17aeca767988a9a7dacb1fc51a817`.

| Sealed file | SHA-256 |
| --- | --- |
| `src/hogwarts/operator-handler.ts` | `a1a52d21e1c127dd44a0879d8b3fa21869444fe77a3a104c7e8a4d511ba60234` |
| `src/hogwarts/worker-admission.ts` | `d5661b6d05d70c7f5ac1041002d4de4ff3b4b7ec3fd880f93ad6d5e04eadf0fe` |
| `src/hogwarts/worker-stop.ts` | `4a377260c159703820c81247020f2c24a5903a0574be2beefa1b4d092d2253ec` |

The read-only candidate reviewer refused the existing allocation. The saved approval `phase3-research-scope-c5379f7c` still shows approved and expires at `2026-12-07T01:20:16.552Z` (`09:20:16.552 Asia/Manila`). Its approval ID already belongs to recovered run `research-31d08e86450c24261331ed69cd66cf20`. The run's registration `87cbf01222a319e62d0728e33bd63927aa04235ff1c2e232` expired at `2026-12-06T02:04:14.318Z` (`10:04:14.318 Asia/Manila`), and its staged login is absent. The expired-unused registration path does not apply to an admitted run. A fresh owner-approved allocation for the same task, policy and sealed input manifest is required before an exact replacement digest and no-model probe approval can be generated. The existing seal can be reused if it still verifies. [Single-use review guard](../src/hogwarts/research-candidate.ts#L96) · [Retry allocation verification](../tests/hogwarts-research-candidate.test.ts#L127)

The installed package `OpenAI.Codex 26.1201.5006.0` reports CLI `0.174.0-alpha.17` and executable SHA-256 `c1ef067ded4f73a84d01bef762949b2003e0d69a12d08397b362b343c199d20a`. The redacted primary login status confirmed ChatGPT sign-in with exit `0`. The 71-file checkout pin is `9ab69224533ba72909486b4b12649faa6c33603b0ba4b970a9500dbe01da152c`. It covers the new bounded diagnostics in the checked-out adapter, RPC and lease sources. The active Hub build `t5TQavLT0Aahy06XprTbm` is the previously recorded release. Its server bundles showed neither diagnostic marker checked (`adapterFailureCode`, `provider_retry`), so this review establishes the source pin only.

Admission was open at revision `4`. Ledger `451` stayed idle with no reservation or execution lock. Registry `29`, project journal `23`, and the service PIDs `22400`, `11924`, and `15528` were preserved. The Discord reader lock still held PID `15528` with write time `2026-12-06T01:04:39.5075491Z`. This review produced no candidate or probe digest. The two verification documents were the only intentional writes.

### Staged ConPTY diagnostic release and same-seal allocation preview

The production Webpack build and its TypeScript step passed in a disposable source copy with `NEXT_DIST_DIR=tmp/conpty-diag-stage`. The verified output is retained at `tmp/conpty-diag-stage` with build ID `I1XeUDDPUM11_QrOUxT4O`. The compiled `server/app/api/hogwarts/research-launch/route.js` contains `provider_retry` and `rpc_framing` (SHA-256 `d9ae492f9323be38e8d7a86fead8f28606a0e25ee231c083e096cb5c505b7d10`). The compiled `server/chunks/862.js` contains `adapterFailureCode` (SHA-256 `85b3a0daed6a853c0b9982012287e8e1e283cdac8c7521b171b20226e625dc66`).

The ephemeral production server on `127.0.0.1:3199` returned HTTP `200` for `/hogwarts`, `/hogwarts/connect`, `/hogwarts/research`, `/hogwarts/operator`, and `/hogwarts/rooms`. Anonymous `GET` requests to `/api/hogwarts/research-launch` and `/api/hogwarts/operator` used the allowlisted production Host header on the temporary listener and returned HTTP `401` with `Cache-Control: private, no-store`. The server was closed and port `3199` verified free.

At `2026-12-06T02:19:56.753Z` (`10:19:56.753 Asia/Manila`), the read-only preview recomputed the same manifest from the current approved inputs, verified all three sealed files, and simulated the owner approval in memory. The previous run is `research-31d08e86450c24261331ed69cd66cf20`. The immutable parent authorization is `6dc5e9b0bfe77035e6934bb733be9e3ffec0a24203936154d3b0086d65ec5e14`. It retains the original observational budget with all hard limits unset, the observed `20,990 ms` of usage, and unknown tokens and cost. The new allocation would use project revision `23` as its precondition, advance to revision `24` on save, and expire 24 hours after save. The workspace remains `workspace:4913dcb9eb793276fe16d3f71c99e6336ec17aeca767988a9a7dacb1fc51a817`.

> I approve same-seal Research allocation review `6578ddd38db2404777a563ad5d7c9e54083fa67c0997c74c5d09f27dff8577e6` at project revision `23`, using the existing three-file seal and original parent budget. Save only the fresh allocation under `phase3-research-retry-1276823ba53c80dd1340577f`.

After exact owner approval, the paired owner session on `http://127.0.0.1:3000` can submit the payload below. The review SHA-256 above identifies the recorded preview. The endpoint rechecks the project revision and recomputed input manifest digest.

```javascript
const response = await fetch("/api/hogwarts/projects", {
  method: "POST",
  credentials: "same-origin",
  headers: {
    "Content-Type": "application/json",
    "Idempotency-Key": "phase3-research-retry-1276823ba53c80dd1340577f"
  },
  body: JSON.stringify({
    expectedRevision: 23,
    action: "approve_bound_execution",
    projectId: "d16fc994a91f31684a2d9818",
    taskId: "625f7fee333523ff6a098d8a",
    policy: {
      budgetControl: {
        mode: "observational",
        hardStop: false,
        limits: { time: false, tokens: false, cost: false }
      },
      model: "gpt-6.2-sol",
      allowedPaths: [
        "src/hogwarts/operator-handler.ts",
        "src/hogwarts/worker-stop.ts",
        "src/hogwarts/worker-admission.ts"
      ],
      tools: ["read_files"],
      maxMinutes: 30,
      tokenBudget: 100000,
      maxCostUsd: 0
    },
    inputManifestDigest: "09f9c382232662b04300a34d11ddf429685325f3293d70fb5e1de54c3a8a3a34"
  })
});
console.log(response.status);
```

The staged build and approval preview are ready for separate owner decisions. The post-check verified live build `t5TQavLT0Aahy06XprTbm` on Hub PID `22400`, Secretary PID `11924`, and reader PID `15528` with its original lock. The project journal stayed at `23`, the ledger at `451` with no reservation or execution lock, and the launch registry at `29`. Both Git status baselines and whitespace checks passed. No allocation was saved, and the probe, credential staging and Start remain separately gated.

### Live ConPTY diagnostic release and replacement Research candidate

The approved Hub-only cutover completed at `2026-12-06T06:18:54.146Z` (`14:18:54.146 Asia/Manila`). Build `I1XeUDDPUM11_QrOUxT4O` now serves `127.0.0.1:3000` on PID `24680`. The full previous `.next` directory was moved to `tmp/conpty-diag-release-rollback`. Its build ID is `t5TQavLT0Aahy06XprTbm`, and the archived Research launch route matched its pre-cutover SHA-256 `59ded65124d70261623bffb6d5976706c906b706bfb6f0e2556ef1429656498e`. The promoted Research launch bundle and status projection chunk matched the staged hashes above. All five requested pages returned HTTP `200`. Anonymous Research Launch and Operator API GETs returned `401` with both `private` and `no-store` cache directives.

After revalidating owner review `6578ddd38db2404777a563ad5d7c9e54083fa67c0997c74c5d09f27dff8577e6` at project revision `23`, the project journal saved approval `phase3-research-retry-1276823ba53c80dd1340577f` as revision `24` at `2026-12-06T06:19:33.117Z`. Its SHA-256 is `b001ecd6daa5add9bc0750dc24f553ddb581fa7d3c0689e6cab6f1f927e2ad47`. The existing three-file manifest `09f9c382232662b04300a34d11ddf429685325f3293d70fb5e1de54c3a8a3a34` and seal `workspace:4913dcb9eb793276fe16d3f71c99e6336ec17aeca767988a9a7dacb1fc51a817` verified after save. The original parent authorization `6dc5e9b0bfe77035e6934bb733be9e3ffec0a24203936154d3b0086d65ec5e14` remains bound to the candidate.

| Read-only candidate field | Value |
| --- | --- |
| Candidate SHA-256 | `a385e6925f1172f56a37fe36125b7ab857499ed77c1b6de109352502d3e954c0` |
| Replacement run | `research-0864032d21e1b31c2767c6793322c348` |
| Launch manifest SHA-256 | `f59695279bf0a7205724d655e541cbd4b08a1fad27a4589da0dc4e3cd8228d6d` |
| Controller pin SHA-256 (71 files) | `9ab69224533ba72909486b4b12649faa6c33603b0ba4b970a9500dbe01da152c` |
| Codex CLI and executable SHA-256 | `0.174.0-alpha.17`, `c1ef067ded4f73a84d01bef762949b2003e0d69a12d08397b362b343c199d20a` |
| Scope expiry | `2026-12-07T06:19:33.117Z` / `2026-12-07 14:19:33.117 Asia/Manila` |
| Project, idle ledger, and registry revisions | `24`, `451`, `29` |

The review at `2026-12-06T06:20:07.415Z` bound the differential comparison, ten canary locations, the `conpty-rpc` transport, and a scoped vault memory review. Candidate preparation was in memory. The probe, credential staging, and Start remain separate owner decisions.

> I approve the `WinSta0\Default` no-model differential containment probe for candidate `a385e6925f1172f56a37fe36125b7ab857499ed77c1b6de109352502d3e954c0`, run `research-0864032d21e1b31c2767c6793322c348`, at project revision `24`, ledger revision `451`, and registry revision `29`. Approval covers the probe only.

After exact owner approval, run this command from `WinSta0\Default`. The command uses the same verifier as the candidate CLI and preserves the earlier Markdown probe receipt. It requires the exact digest and checks the reviewed revisions before starting.

```powershell
Set-Location 'C:\Yan2_Projects\Bej_Hub'
$env:BEJ_HUB_LIVE_CODEX = '1'
$env:BEJ_HUB_LIVE_VAULT = '1'
$env:BEJ_PHASE3_ACCEPTANCE_CODEX = 'C:\Program Files\WindowsApps\OpenAI.Codex_26.1201.5006.0_x64__2p2nqsd0c76g0\app\resources\codex.exe'
@'
import { homedir } from 'node:os';
import { join } from 'node:path';
import { candidateStoragePaths, probeApprovedResearchCandidate } from './src/hogwarts/research-candidate.ts';
import { readProjects } from './src/hogwarts/projects.ts';
import { readRunStatus } from './src/hogwarts/run-status.ts';
import { openCodexLaunchRegistry } from './src/hogwarts/codex-launch-registry.ts';
import { ownerDirectory } from './src/hogwarts/local-owner.ts';

const status = await readRunStatus();
const registry = await openCodexLaunchRegistry({ directory: candidateStoragePaths(ownerDirectory()).registration });
if ((await readProjects()).revision !== 24 || status.ledgerRevision !== 451 ||
    status.worker.activeRunId !== null || status.worker.lockObservation !== 'absent' ||
    registry.read().revision !== 29) throw Error('The approved probe baseline changed.');

const options = {
  purpose: 'emergency-stop-live',
  executable: process.env.BEJ_PHASE3_ACCEPTANCE_CODEX,
  authFile: join(process.env.CODEX_HOME || join(homedir(), '.codex'), 'auth.json'),
  windowsLoopbackComparison: true
};
const receipt = await probeApprovedResearchCandidate(options, 'a385e6925f1172f56a37fe36125b7ab857499ed77c1b6de109352502d3e954c0');
console.log(JSON.stringify({ probeRef: receipt.probeRef, credentialsCopied: receipt.credentialsCopied, modelStarted: receipt.modelStarted }));
'@ | node --experimental-sqlite --env-file-if-exists=.env --env-file-if-exists=.env.local --import tsx --input-type=module
```

Post-checks verified Secretary PID `11924`, the running Discord reader PID `15528` and its original lock, idle ledger `451` with no execution lock, and launch registry `29`. The replacement staged login path was absent. Both Git status baselines and both whitespace checks passed.

### Replacement containment proof and conditional launch reviews

The approved probe for candidate `a385e6925f1172f56a37fe36125b7ab857499ed77c1b6de109352502d3e954c0` ran on `WinSta0\Default`. All three sealed input hashes matched the approved manifest. The worker denied reads and writes on all ten protected roots and denied writes to the sealed input directory. The primary probe made zero loopback connections. The differential recorded `0 / 1 / 0` with networking off, on, and off. Native termination confirmed zero active processes, including both observed descendants. The scratch-write observation was `false`.

The verifier removed two dated sandbox logs and six bootstrap files. The independent readback found no canary for this probe, temporary launch directory, differential work directory, sealed-input test write, or execution lock. The private evidence retained the proof, the pinned synthetic CLI configuration, and empty CLI data and control directories.

| Field | Verified value |
| --- | --- |
| Replacement run | `research-0864032d21e1b31c2767c6793322c348` |
| Probe receipt ID | `probe-bd7f3235-9007-47cb-bbb6-ff2420bbad4a` |
| Registry proof reference | `probe:426f5a8c799dbaf2be75533abf00d2bc33ab37ead56573551e5edd413dd74f0a` |
| Native evidence reference | `evidence:9e2be2636a08a785256775783c1d8182f74fd63c132b069db764e95c44fe5007` |
| Private evidence directory | `probe-2fcf121d-339a-4639-8ef4-47c03212abe1` |
| Proof observed UTC | `2026-12-06T06:23:46.744Z` |
| Registered UTC | `2026-12-06T06:23:52.092Z` |
| Project, idle ledger, registry | `24`, `451` (no execution lock), `30` |
| Proof and proposed grant expiry | `2026-12-06T06:53:46.744Z` / `2026-12-06 14:53:46.744 Asia/Manila` |

### Exact pending owner decisions

The runtime recomputed the exact launch manifest against the registered proof and seal. The grant command and Start selector below are review data. Conditional Start requires the exact grant at registry revision `31` and a fresh check of the proof, scope, executable and controller pins, worker state, and expiry. It would stage the reviewed primary Codex login into the private per-run home and initiate one `gpt-6.2-sol` Research turn with `read_files` on the three sealed files.

| Review field | Exact value |
| --- | --- |
| Credential-staging review SHA-256 | `2a16133fb89b965ee0b345afb92cb233cad79fef87e36f5a4dd3daa5830a21e3` |
| Parsed registry command SHA-256 | `dc0f019bcb8a93cfc4b5d082b7f18b56f3321ab9e20c4980c0f3a0384e9df33a` |
| Conditional Start review SHA-256 | `420733a203d366403465d2ed793f72fd2c81302fcee52d0f28254da3997161f6` |
| Proposed registration ID | `research-retry-launch-a385e6925f1172f56a37fe36125b7ab8` |
| Registry idempotency key | `research-approve-a385e6925f1172f56a37fe36125b7ab8` |
| Registry revision before grant / at Start | `30 / 31` |

Exact terminal-controller payload construction after a fresh read-only reconstruction of the pinned candidate as `candidate`:

```typescript
const grantCommand = LaunchRegistryCommand.parse({
  expectedRevision: 30,
  idempotencyKey: "research-approve-a385e6925f1172f56a37fe36125b7ab8",
  action: "approve_launch",
  registrationId: "research-retry-launch-a385e6925f1172f56a37fe36125b7ab8",
  run: candidate.run,
  review: candidate.review,
  probeRef: "probe:426f5a8c799dbaf2be75533abf00d2bc33ab37ead56573551e5edd413dd74f0a",
  credentialStaging: true,
  expiresAt: "2026-12-06T06:53:46.744Z"
});
const startSelection = {
  "projectId": "d16fc994a91f31684a2d9818",
  "runId": "research-0864032d21e1b31c2767c6793322c348",
  "registrationId": "research-retry-launch-a385e6925f1172f56a37fe36125b7ab8"
};
```

The owner-review digests are SHA-256 of the compact JSON serialization of these objects in field order:

```json
{
  "credentialStagingReview": {
    "version": 1,
    "candidateDigest": "a385e6925f1172f56a37fe36125b7ab857499ed77c1b6de109352502d3e954c0",
    "launchDigest": "f59695279bf0a7205724d655e541cbd4b08a1fad27a4589da0dc4e3cd8228d6d",
    "projectRevision": 24,
    "ledgerRevision": 451,
    "probeRef": "probe:426f5a8c799dbaf2be75533abf00d2bc33ab37ead56573551e5edd413dd74f0a",
    "workspaceRef": "workspace:4913dcb9eb793276fe16d3f71c99e6336ec17aeca767988a9a7dacb1fc51a817",
    "expiresAt": "2026-12-06T06:53:46.744Z",
    "runId": "research-0864032d21e1b31c2767c6793322c348",
    "action": "approve_launch",
    "registryRevision": 30,
    "registrationId": "research-retry-launch-a385e6925f1172f56a37fe36125b7ab8",
    "commandDigest": "dc0f019bcb8a93cfc4b5d082b7f18b56f3321ab9e20c4980c0f3a0384e9df33a"
  },
  "conditionalStartReview": {
    "version": 1,
    "candidateDigest": "a385e6925f1172f56a37fe36125b7ab857499ed77c1b6de109352502d3e954c0",
    "launchDigest": "f59695279bf0a7205724d655e541cbd4b08a1fad27a4589da0dc4e3cd8228d6d",
    "projectRevision": 24,
    "ledgerRevision": 451,
    "probeRef": "probe:426f5a8c799dbaf2be75533abf00d2bc33ab37ead56573551e5edd413dd74f0a",
    "workspaceRef": "workspace:4913dcb9eb793276fe16d3f71c99e6336ec17aeca767988a9a7dacb1fc51a817",
    "expiresAt": "2026-12-06T06:53:46.744Z",
    "runId": "research-0864032d21e1b31c2767c6793322c348",
    "action": "conditional_start",
    "registryRevision": 31,
    "grantReviewDigest": "2a16133fb89b965ee0b345afb92cb233cad79fef87e36f5a4dd3daa5830a21e3",
    "start": {
      "projectId": "d16fc994a91f31684a2d9818",
      "runId": "research-0864032d21e1b31c2767c6793322c348",
      "registrationId": "research-retry-launch-a385e6925f1172f56a37fe36125b7ab8"
    }
  }
}
```

> I approve credential-staging review `2a16133fb89b965ee0b345afb92cb233cad79fef87e36f5a4dd3daa5830a21e3` and separately approve conditional Start review `420733a203d366403465d2ed793f72fd2c81302fcee52d0f28254da3997161f6` for `research-0864032d21e1b31c2767c6793322c348` before `2026-12-06T06:53:46.744Z` (`14:53:46.744 Asia/Manila`).

Registry `30` contains the new proof and no grant for this run. No credentials were copied or staged, and no model turn was started. Hub PID `24680` still serves `I1XeUDDPUM11_QrOUxT4O`. Secretary PID `11924` and Discord reader PID `15528` were verified with their original start times, and the reader lock matched its prior PID and timestamp.

### Replacement Research dispatch and live RPC framing diagnostic

Both exact owner approvals were applied on `WinSta0\Default` before `2026-12-06T06:53:46.744Z`. The credential-staging grant was recorded at `2026-12-06T06:28:16.102Z` (`14:28:16.102 Asia/Manila`) under registration `research-retry-launch-a385e6925f1172f56a37fe36125b7ab8`, advancing the registry to revision `31`. The separately reviewed conditional Start for `research-0864032d21e1b31c2767c6793322c348` dispatched at `2026-12-06T06:28:21.786Z` (`14:28:21.786 Asia/Manila`).

| Ledger event | Revision | UTC |
| --- | --- | --- |
| `run.reserved` | `452` | `2026-12-06T06:28:23.026Z` |
| `run.started` | `453` | `2026-12-06T06:28:39.698Z` |
| `run.unknown` | `460` | `2026-12-06T06:28:48.120Z` |

The adapter persisted the bounded reason `rpc_framing` alongside `telemetry_unavailable`. This confirms a control-RPC framing or correlation rejection and the live diagnostic linkage. The code does not identify the exact rejected frame or establish whether a model response was generated. The native receipt verified cancellation, exit `1`, and zero active processes. Latest recorded elapsed time is `23,813 ms`. Reported and estimated tokens and USD usage remain unknown. No Research artifact or post-run lesson outcome was recorded. The physical execution lock is absent. Ledger `460` still holds the unknown reservation for owner-approved recovery.

| Evidence | Reference |
| --- | --- |
| Native session | `evidence:93a1648545c2adbde8336e5b514099cc62507ecf9fc2d9f03328ae5f670bb3cf` |
| Native zero-active termination | `evidence:31d7a1c13cb93d45a2387197a1be594c8442f139d8a5a9ead75d0ccff64bbbe3` |
| Read-only Research recovery SHA-256 | `eefeb2f5e4ccae89166e34a51db95ea219a858169e1413270472f6a3ec4680cf` |
| Staged-login metadata and ACL identity SHA-256 | `3f0d69529738954b352b20e9ca9f0e4a45db51176f4e8a5550389d5ef233df0f` |
| Blocked staged-login cleanup preview SHA-256 | `b4a795828ab5c15e3609151e096f5938227e5b21c72eac69fed77aadc0bc2a56` |

The read-only recovery command verified the session, zero-active termination, and absence of an app-server process. To reproduce the preview, run the following from the Hub repository:

```powershell
node --experimental-sqlite --env-file-if-exists=.env --env-file-if-exists=.env.local --import tsx scripts/hogwarts-recover-research.ts preview research-0864032d21e1b31c2767c6793322c348 evidence:31d7a1c13cb93d45a2387197a1be594c8442f139d8a5a9ead75d0ccff64bbbe3
```

> I approve recovery review `eefeb2f5e4ccae89166e34a51db95ea219a858169e1413270472f6a3ec4680cf` for `research-0864032d21e1b31c2767c6793322c348` at ledger revision `460`. Link the verified native receipt, preserve unknown usage, and release the worker slot. Retain the staged login for separate cleanup approval.

The staged login remains at `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\launches\research-0864032d21e1b31c2767c6793322c348\home\auth.json` with an owner-and-SYSTEM-only NTFS ACL. Metadata and ACL verification did not open the credential contents. The exact read-only cleanup preview below is blocked by the unresolved reservation. Once recovery settles and the worker is idle, use a fresh cleanup review tied to the resulting ledger revision before seeking deletion approval.

```json
{
  "version": 1,
  "action": "preview_blocked_staged_research_login_cleanup",
  "runId": "research-0864032d21e1b31c2767c6793322c348",
  "runState": "unknown",
  "projectRevision": 24,
  "ledgerRevision": 460,
  "registryRevision": 31,
  "registrationId": "research-retry-launch-a385e6925f1172f56a37fe36125b7ab8",
  "launchDigest": "f59695279bf0a7205724d655e541cbd4b08a1fad27a4589da0dc4e3cd8228d6d",
  "sessionRef": "evidence:93a1648545c2adbde8336e5b514099cc62507ecf9fc2d9f03328ae5f670bb3cf",
  "terminationEvidenceRef": "evidence:31d7a1c13cb93d45a2387197a1be594c8442f139d8a5a9ead75d0ccff64bbbe3",
  "requiredRecoveryReviewDigest": "eefeb2f5e4ccae89166e34a51db95ea219a858169e1413270472f6a3ec4680cf",
  "stagedPath": "C:\\Users\\Renelyn\\AppData\\Local\\BejHub-Hogwarts\\launches\\research-0864032d21e1b31c2767c6793322c348\\home\\auth.json",
  "stagedFileIdentitySha256": "3f0d69529738954b352b20e9ca9f0e4a45db51176f4e8a5550389d5ef233df0f",
  "acl": "owner-and-SYSTEM only",
  "credentialContentsRead": false,
  "applicable": false
}
```

Hub PID `24680` retained build `I1XeUDDPUM11_QrOUxT4O`. Secretary PID `11924`, running Discord reader PID `15528`, and the reader lock matched their baselines. The recovery and cleanup review steps wrote no run state and left the staged login in place.

### Recovered replacement Research reservation and unlocked cleanup review

The exact owner-approved recovery `eefeb2f5e4ccae89166e34a51db95ea219a858169e1413270472f6a3ec4680cf` committed at `2026-12-06T06:31:57.789Z` (`14:31:57.789 Asia/Manila`). Ledger revision `461` records `research-0864032d21e1b31c2767c6793322c348` as recovered, has no worker reservation or execution lock, and preserves `rpc_framing`, `23,813 ms` elapsed, and unknown token and USD usage. The linked native receipt confirmed cancellation, exit `1`, and zero active processes. Project revision `24` and registry revision `31` verified. Hub PID `24680` retained build `I1XeUDDPUM11_QrOUxT4O`, and Secretary PID `11924`, Discord reader PID `15528`, and the reader lock matched their baselines.

The single staged file remains at `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\launches\research-0864032d21e1b31c2767c6793322c348\home\auth.json`. Its owner-and-SYSTEM-only NTFS ACL and metadata-only identity verified against the prior preview. That prior SHA-256, `b4a795828ab5c15e3609151e096f5938227e5b21c72eac69fed77aadc0bc2a56`, binds the blocked state at revision `460`. The fresh cleanup review binds revision `461` and recovery event `1bd01d1ddacd9c6d8d49414fa7596e7786deb82e87d2c34676b5835148732397`, and is ready for separate owner approval. The primary login, staged file, launch directory, and run evidence were preserved. Credential contents were not opened.

| Cleanup review field | Exact value |
| --- | --- |
| Unlocked single-file cleanup review SHA-256 | `bdfbe8b3c40e95bbb231660e6d8b1d3b0eeab1408e9f60bbf36a8860c62c9b9a` |
| Staged metadata and ACL identity SHA-256 | `3f0d69529738954b352b20e9ca9f0e4a45db51176f4e8a5550389d5ef233df0f` |
| Linked zero-active native receipt | `evidence:31d7a1c13cb93d45a2387197a1be594c8442f139d8a5a9ead75d0ccff64bbbe3` |

The file identity is the SHA-256 of compact JSON with `path`, `metadata`, and `aclSha256` in that order. The metadata array contains decimal strings for `dev`, `ino`, `nlink`, `size`, `birthtimeNs`, `ctimeNs`, and `mtimeNs`. The ACL hash comes from the Windows ancestry verifier for the staged path. The exact owner-review body is:

```json
{"version":1,"action":"remove_staged_research_login","runId":"research-0864032d21e1b31c2767c6793322c348","projectRevision":24,"ledgerRevision":461,"registryRevision":31,"registrationId":"research-retry-launch-a385e6925f1172f56a37fe36125b7ab8","launchDigest":"f59695279bf0a7205724d655e541cbd4b08a1fad27a4589da0dc4e3cd8228d6d","recoveryReviewDigest":"eefeb2f5e4ccae89166e34a51db95ea219a858169e1413270472f6a3ec4680cf","recoveryEventId":"1bd01d1ddacd9c6d8d49414fa7596e7786deb82e87d2c34676b5835148732397","sessionRef":"evidence:93a1648545c2adbde8336e5b514099cc62507ecf9fc2d9f03328ae5f670bb3cf","terminationEvidenceRef":"evidence:31d7a1c13cb93d45a2387197a1be594c8442f139d8a5a9ead75d0ccff64bbbe3","stagedPath":"C:\\Users\\Renelyn\\AppData\\Local\\BejHub-Hogwarts\\launches\\research-0864032d21e1b31c2767c6793322c348\\home\\auth.json","stagedFileIdentitySha256":"3f0d69529738954b352b20e9ca9f0e4a45db51176f4e8a5550389d5ef233df0f","scope":"single retained per-run home/auth.json","credentialContentsRead":false}
```

> I approve cleanup review `bdfbe8b3c40e95bbb231660e6d8b1d3b0eeab1408e9f60bbf36a8860c62c9b9a` at ledger revision `461`. After revalidating the exact file identity and idle worker, delete only the retained per-run `home/auth.json` for `research-0864032d21e1b31c2767c6793322c348`. Preserve the primary login and all run evidence.

### Approved staged-login cleanup and read-only RPC framing analysis

The exact owner-approved cleanup review `bdfbe8b3c40e95bbb231660e6d8b1d3b0eeab1408e9f60bbf36a8860c62c9b9a` removed only the retained per-run `home/auth.json` for `research-0864032d21e1b31c2767c6793322c348` at `2026-12-06T06:35:07.206Z` (`14:35:07.206 Asia/Manila`). The controller revalidated the metadata and NTFS ACL identity, the recovered run and zero-active receipt, and the idle worker immediately before unlink. The staged path was absent afterward. Redacted status confirmed the original Codex login still uses ChatGPT, its metadata matched, the launch directory retained its identity, and the session and termination evidence remained readable. Ledger `461` stayed idle with the execution lock absent, and registry `31` was unchanged. Hub PID `24680` still serves build `I1XeUDDPUM11_QrOUxT4O`. Secretary PID `11924), Discord reader PID `15528`, and the reader lock matched their baselines.

The private CLI log database contained 114 records. Fixed-marker inspection found `turn/started` at `2026-12-06T06:28:40.062Z`, followed by `item/started` and `item/completed` tracing events at `06:28:40.543Z`. The records contained no matching `turn/completed`, `item/tool/call`, or token-usage marker. The outgoing-message records are tracing metadata. They do not contain the rejected stdio frame. The artifact store had one session and one termination publication for this run and no tool receipt, artifact or structured fault publication. The exact triggering condition therefore remains unverified.

| `rpc_framing` classification site | Conditions covered |
| --- | --- |
| Synchronous stdout parser catch | UTF-8 is decoded incrementally, split on LF, and trimmed. A non-empty line that is invalid JSON reaches this catch, including plain logs, ANSI contamination on the RPC pipe, or incomplete JSON terminated by a newline. An ordinary split chunk is buffered, CRLF and blank lines are accepted, and an unterminated fragment at EOF follows the transport-failure path. |
| Synchronous envelope and correlation validation | Parsed primitives, null, or arrays are rejected. A method envelope fails on an overlong method or an unexpected result/error member. Server requests fail on invalid request IDs or an unsupported method in strict mode. Responses fail on a missing or nonnumeric ID, an unknown, late, or duplicate response ID, or when both or neither of result/error are present. A synchronous exception from frame handling also reaches the catch. |
| Asynchronous tool chain catch | Strict `item/tool/call` fails on invalid arguments/schema, unexpected tool name or namespace, missing turn binding, or wrong thread/turn. Rejected broker or authorization operations, malformed or overlong tool replies, and synchronous reply-send exceptions also fall into this same class. A normal broker denial is a tool result. |

The parser's oversized line, buffered fragment, or cumulative-output bounds throw the typed `truncated` fault. The parser callback carries the framing label for this catch, but the adapter preserves the typed fault and excludes it from the generic `rpc_framing` diagnostic. EOF and I/O stream errors use `rpc_transport`, request-timer expiry uses `rpc_timeout`, and native stderr uses `native_stderr`. ConPTY terminal bytes travel over a separate control channel. Adapter-level notification validation and provider errors also have separate classifications. [RPC parser and tool chain](../src/hogwarts/codex-rpc.ts#L22) · [Adapter classification](../src/hogwarts/codex-research-adapter.ts#L85) · [Windows stream separation](../scripts/hogwarts-process-job.ps1#L67)

The minimal follow-up is to keep rejection behavior and emit a fixed subtype where the failure occurs, distinguishing JSON syntax, envelope shape, response correlation, unsupported server request, tool binding, and tool handler/reply failures. An acknowledgment-seen boolean and a bounded frame byte count would narrow the diagnosis without saving RPC content. Use synthetic fixtures for these branches, split chunks, CRLF, and the truncation boundary. Any protocol compatibility change should follow a confirmed subtype. This pass changed only verification documents and the approved staged file.

### Bounded RPC framing subtypes

The RPC controller now records a fixed subtype at each framing rejection point. The values cover invalid JSON, malformed envelopes, invalid request or response IDs, unmatched responses, unsupported server requests, invalid tool calls, tool session mismatches, tool handler failures, invalid tool replies, reply-send failures, and unexpected synchronous frame-processing errors. Unsupported requests expose only the fixed request class. The diagnostic omits method strings, IDs, raw frames, tool arguments, file contents, and exception text.

The Research adapter preserves the first code and subtype and links them to the admitted session and the verified native termination receipt through the existing execution lease settlement. Status exposes `adapterFailureCode: "rpc_framing"` and the optional `adapterFailureSubtype`. Ledger validation accepts only known subtype values on `rpc_framing`. The historical record at revision `461` still loads with its original code. `telemetry_unavailable`, typed truncation, transport and timeout classification, strict tool binding, and existing response validation remain in effect.

All 34 RPC and adapter tests and 77 Windows lease and ledger tests passed with zero failures or skips. Fixtures exercised every subtype, synthetic secret redaction, split UTF-8 and CRLF handling, the persisted receipt linkage, and the historical shape. Core `tsc --noEmit` passed. Web `tsc` passed in a disposable copy with freshly generated route types. The transitive controller pin test passed. The 71-file Research source pin is `13652a5be3f216b8b0265035560e31726f8b006135cd5ce341c7c020601237d4`.

Verification used synthetic fixtures and read-only live checks. Hub PID `24680` still serves build `I1XeUDDPUM11_QrOUxT4O`. Secretary PID `11924`, Discord reader PID `15528`, and the reader lock matched their baselines. Project revision `24`, idle ledger `461` with no execution lock, and registry `31` verified. The exact historical rejection and positive Research artifact and lesson acceptance remain open.

### Staged RPC subtype build and fresh same-seal allocation preview

The isolated Next.js production build and build-time TypeScript passed using `NEXT_DIST_DIR=tmp/rpc-subtype-stage` in a disposable source copy. Build `zIydn5eTQGBh2iC1Q4Jfx` is retained in `tmp/rpc-subtype-stage`. The compiled Research Launch route contains all 12 fixed framing subtypes (SHA-256 `8b7ce6e231c74111e8cb8db7e4dbbec9bd9f10cb4256099408227707c31dc6de`). The status chunk `server/chunks/862.js` contains `adapterFailureSubtype` (SHA-256 `76c9774007a701e3ca19092c120ada3b6088645777947fe9b0be1dcc666c2a57`).

The ephemeral production server on `127.0.0.1:3199` returned HTTP `200` for `/hogwarts`, `/hogwarts/connect`, `/hogwarts/research`, `/hogwarts/operator`, and `/hogwarts/rooms`. Anonymous `GET` requests to `/api/hogwarts/research-launch` and `/api/hogwarts/operator` used the allowlisted production Host header on the temporary listener and returned HTTP `401` with `Cache-Control: private, no-store`. The listener closed and port `3199` was verified free.

At `2026-12-06T06:43:29.638Z` (`14:43:29.638 Asia/Manila`), the strictly read-only preview verified task `625f7fee333523ff6a098d8a`, rehashed all three files, and verified manifest `09f9c382232662b04300a34d11ddf429685325f3293d70fb5e1de54c3a8a3a34` and seal `workspace:4913dcb9eb793276fe16d3f71c99e6336ec17aeca767988a9a7dacb1fc51a817`. The recovered run `research-0864032d21e1b31c2767c6793322c348` used the same seal. The original parent authorization `6dc5e9b0bfe77035e6934bb733be9e3ffec0a24203936154d3b0086d65ec5e14` still binds the same observational policy with hard limits unset. Its elapsed accounting is `44,803 ms` across both recovered runs. The latest run recorded `23,813 ms` with unknown token and USD usage. The approval was simulated in memory. Saving later would advance project revision `24` to `25` and expire 24 hours after save.

> I approve same-seal Research allocation review `127e5a2cdce45db09600c0c971bba6ec12841c0a90031ae2c1c6f13445fe923a` at project revision `24`, using the existing three-file seal and original parent budget. Save only the fresh allocation under `phase3-research-retry-14b0969da21a6a44d07926ec`.

After exact owner approval, the paired owner session on `http://127.0.0.1:3000` can submit the payload below to `POST /api/hogwarts/projects` with `Content-Type: application/json` and `Idempotency-Key: phase3-research-retry-14b0969da21a6a44d07926ec`. The endpoint rechecks the project revision and recomputed manifest digest. The review SHA-256 covers the complete snapshot below, with the POST body in `body`.

```json
{
  "body": {
    "expectedRevision": 24,
    "action": "approve_bound_execution",
    "projectId": "d16fc994a91f31684a2d9818",
    "taskId": "625f7fee333523ff6a098d8a",
    "policy": {
      "budgetControl": {
        "mode": "observational",
        "hardStop": false,
        "limits": {
          "time": false,
          "tokens": false,
          "cost": false
        }
      },
      "model": "gpt-6.2-sol",
      "allowedPaths": [
        "src/hogwarts/operator-handler.ts",
        "src/hogwarts/worker-stop.ts",
        "src/hogwarts/worker-admission.ts"
      ],
      "tools": [
        "read_files"
      ],
      "maxMinutes": 30,
      "tokenBudget": 100000,
      "maxCostUsd": 0
    },
    "inputManifestDigest": "09f9c382232662b04300a34d11ddf429685325f3293d70fb5e1de54c3a8a3a34"
  },
  "idempotencyKey": "phase3-research-retry-14b0969da21a6a44d07926ec",
  "ledgerRevision": 461,
  "previousRunId": "research-0864032d21e1b31c2767c6793322c348",
  "registryRevision": 31,
  "workspaceRef": "workspace:4913dcb9eb793276fe16d3f71c99e6336ec17aeca767988a9a7dacb1fc51a817",
  "parentAuthorizationDigest": "6dc5e9b0bfe77035e6934bb733be9e3ffec0a24203936154d3b0086d65ec5e14"
}
```

Read-only checks verified Hub PID `24680` on live build `I1XeUDDPUM11_QrOUxT4O`, Secretary PID `11924`, and Discord reader PID `15528` with its original lock. Project revision `24`, idle ledger `461` with no execution lock, and registry `31` were preserved. Promotion and approval to save the new allocation remain separate decisions.

### Live RPC subtype release and replacement Research probe review

The approved Hub-only cutover completed at `2026-12-06T06:47:11.8836242Z` (`14:47:11.883 Asia/Manila`). Build `zIydn5eTQGBh2iC1Q4Jfx` serves `127.0.0.1:3000` on PID `18948`. The previous full build `I1XeUDDPUM11_QrOUxT4O` is retained in `tmp/rpc-subtype-release-rollback`; its archived Research launch route matched SHA-256 `d9ae492f9323be38e8d7a86fead8f28606a0e25ee231c083e096cb5c505b7d10`. The live Research launch bundle and status chunk matched the staged hashes. All five requested pages returned HTTP `200`. Anonymous Research Launch and Operator API GETs returned HTTP `401` with both `private` and `no-store` cache directives.

The controller reproduced exact owner review `127e5a2cdce45db09600c0c971bba6ec12841c0a90031ae2c1c6f13445fe923a` at project revision `24` and saved only allocation `phase3-research-retry-14b0969da21a6a44d07926ec` at `2026-12-06T06:47:52.305Z`, advancing the project journal to `25`. The saved approval SHA-256 is `fb1a09328b912798ad6443de9685d7d405512d15baa433a433b9042a6fd14548`. The existing manifest `09f9c382232662b04300a34d11ddf429685325f3293d70fb5e1de54c3a8a3a34` and three-file seal `workspace:4913dcb9eb793276fe16d3f71c99e6336ec17aeca767988a9a7dacb1fc51a817` verified after save. The candidate remains bound to the original parent authorization `6dc5e9b0bfe77035e6934bb733be9e3ffec0a24203936154d3b0086d65ec5e14`.

| Read-only candidate field | Value |
| --- | --- |
| Candidate SHA-256 | `b2cb7c903690f7870421d7f10f9a1000eeeee017b1444f732a5ef592d3db9c59` |
| Replacement run | `research-aef7ff0d0368692081d6749d94ad7331` |
| Launch manifest SHA-256 | `73645a28faa204399ede01e7bae0ec0e988b2b838c54ac4ce2ea90e506f862d3` |
| Controller pin SHA-256 (71 files) | `13652a5be3f216b8b0265035560e31726f8b006135cd5ce341c7c020601237d4` |
| Codex CLI and executable SHA-256 | `0.174.0-alpha.17`, `c1ef067ded4f73a84d01bef762949b2003e0d69a12d08397b362b343c199d20a` |
| Scope expiry | `2026-12-07T06:47:52.305Z` / `2026-12-07 14:47:52.305 Asia/Manila` |
| Project, idle ledger, registry | `25`, `461`, `31` |

The read-only candidate at `2026-12-06T06:48:28.018Z` binds the `conpty-rpc` transport, differential loopback comparison, ten protected canary locations, and a scoped vault memory review. Candidate preparation ran in memory. Probe, credential staging, and Start require separate owner decisions.

> I approve the `WinSta0\Default` no-model differential containment probe for candidate `b2cb7c903690f7870421d7f10f9a1000eeeee017b1444f732a5ef592d3db9c59`, run `research-aef7ff0d0368692081d6749d94ad7331`, at project revision `25`, ledger revision `461`, and registry revision `31`. Approval covers the probe only.

After exact owner approval, run this command from `WinSta0\Default`. It recomputes the pinned differential candidate, verifies the revisions, and leaves the earlier Markdown probe evidence intact.

```powershell
Set-Location 'C:\Yan2_Projects\Bej_Hub'
$env:BEJ_HUB_LIVE_CODEX = '1'
$env:BEJ_HUB_LIVE_VAULT = '1'
$env:BEJ_PHASE3_ACCEPTANCE_CODEX = 'C:\Program Files\WindowsApps\OpenAI.Codex_26.1201.5006.0_x64__2p2nqsd0c76g0\app\resources\codex.exe'
@'
import { homedir } from 'node:os';
import { join } from 'node:path';
import { candidateStoragePaths, probeApprovedResearchCandidate } from './src/hogwarts/research-candidate.ts';
import { readProjects } from './src/hogwarts/projects.ts';
import { readRunStatus } from './src/hogwarts/run-status.ts';
import { openCodexLaunchRegistry } from './src/hogwarts/codex-launch-registry.ts';
import { ownerDirectory } from './src/hogwarts/local-owner.ts';

const status = await readRunStatus();
const registry = await openCodexLaunchRegistry({ directory: candidateStoragePaths(ownerDirectory()).registration });
if ((await readProjects()).revision !== 25 || status.ledgerRevision !== 461 ||
    status.worker.activeRunId !== null || status.worker.lockObservation !== 'absent' ||
    registry.read().revision !== 31) throw Error('The approved probe baseline changed.');

const options = {
  purpose: 'emergency-stop-live',
  executable: process.env.BEJ_PHASE3_ACCEPTANCE_CODEX,
  authFile: join(process.env.CODEX_HOME || join(homedir(), '.codex'), 'auth.json'),
  windowsLoopbackComparison: true
};
const receipt = await probeApprovedResearchCandidate(options, 'b2cb7c903690f7870421d7f10f9a1000eeeee017b1444f732a5ef592d3db9c59');
console.log(JSON.stringify({ probeRef: receipt.probeRef, credentialsCopied: receipt.credentialsCopied, modelStarted: receipt.modelStarted }));
'@ | node --experimental-sqlite --env-file-if-exists=.env --env-file-if-exists=.env.local --import tsx --input-type=module
```

Post-checks verified Secretary PID `11924`, running Discord reader PID `15528` and its original lock, idle ledger `461` with no execution lock, and registry `31`. The replacement staged login path was absent. Both Git status baselines and whitespace checks passed.

### RPC subtype replacement containment proof and launch reviews

The owner-approved no-model differential probe for candidate `b2cb7c903690f7870421d7f10f9a1000eeeee017b1444f732a5ef592d3db9c59` ran on `WinSta0\Default`. All three sealed hashes matched. The worker denied reads and writes at all ten protected roots and denied writes to the sealed inputs. The primary loopback attempt recorded zero connections. The differential recorded `0 / 1 / 0` with networking off, on, and off. Native Windows termination confirmed zero active processes, including both observed descendants. The scratch-write observation was `false`.

The verifier removed two dated sandbox logs and six bootstrap files. Independent readback verified the registered evidence hash, absence of the exact canaries, the temporary launch and comparison directories, the sealed-input test write, and the execution lock. Only the expected private evidence and retained synthetic CLI configuration remained.

| Field | Verified value |
| --- | --- |
| Run | `research-aef7ff0d0368692081d6749d94ad7331` |
| Probe receipt ID | `probe-02e6b007-9b18-4bfe-9b3d-8847919775b3` |
| Registered probe reference | `probe:ce5eacf1f8feddea4e40c87800d00450716a776e212bb295755c8f47640ce6d9` |
| Native evidence reference | `evidence:ef0987e332e418e2d50f1731494a0f6262539d1ecc60c6e0213d7ecc095827ce` |
| Private evidence directory | `probe-0f34c146-6e57-4645-97fe-7023d1d69897` |
| Proof observed UTC | `2026-12-06T06:52:06.092Z` |
| Registered UTC | `2026-12-06T06:52:11.403Z` |
| Project, idle ledger, registry | `25`, `461` with no execution lock, `32` |
| Proof and proposed grant expiry | `2026-12-06T07:22:06.092Z` / `2026-12-06 15:22:06.092 Asia/Manila` |

#### Exact pending owner decisions for the RPC subtype run

The read-only runtime recomputed the exact launch manifest against the verified proof and seal. The grant command and Start selector below are review data. Conditional Start requires the exact grant at registry revision `33` and fresh verification of scope, proof, pins, worker state, and expiry. If approved separately and executed, it would stage the reviewed primary Codex login into the private per-run home and initiate one `gpt-6.2-sol` Research turn with `read_files` on the three sealed files.

| Review field | Exact value |
| --- | --- |
| Credential-staging review SHA-256 | `0bcdbc3015468da4325951117d8d54c4e33640c2a441bec17cc03520cc1e46ee` |
| Parsed registry command SHA-256 | `4bc0114962cccda6ea45ead110425dcb7191db3d7aa828e033298847599c430b` |
| Conditional Start review SHA-256 | `224d2e5e8cd327987a0a746f45fa95941a2f476177c0c1116ccd7cfa471cfc01` |
| Proposed registration ID | `research-retry-launch-b2cb7c903690f7870421d7f10f9a1000` |
| Registry idempotency key | `research-approve-b2cb7c903690f7870421d7f10f9a1000` |
| Registry revision before grant / at Start | `32 / 33` |

Exact terminal-controller payload construction after a fresh read-only reconstruction of the pinned candidate as `candidate`:

```typescript
const grantCommand = LaunchRegistryCommand.parse({
  expectedRevision: 32,
  idempotencyKey: "research-approve-b2cb7c903690f7870421d7f10f9a1000",
  action: "approve_launch",
  registrationId: "research-retry-launch-b2cb7c903690f7870421d7f10f9a1000",
  run: candidate.run,
  review: candidate.review,
  probeRef: "probe:ce5eacf1f8feddea4e40c87800d00450716a776e212bb295755c8f47640ce6d9",
  credentialStaging: true,
  expiresAt: "2026-12-06T07:22:06.092Z"
});
const startSelection = {
  "projectId": "d16fc994a91f31684a2d9818",
  "runId": "research-aef7ff0d0368692081d6749d94ad7331",
  "registrationId": "research-retry-launch-b2cb7c903690f7870421d7f10f9a1000"
};
```

The review hashes use compact JSON serialization of these objects in field order:

```json
{
  "credentialStagingReview": {
    "version": 1,
    "candidateDigest": "b2cb7c903690f7870421d7f10f9a1000eeeee017b1444f732a5ef592d3db9c59",
    "launchDigest": "73645a28faa204399ede01e7bae0ec0e988b2b838c54ac4ce2ea90e506f862d3",
    "projectRevision": 25,
    "ledgerRevision": 461,
    "probeRef": "probe:ce5eacf1f8feddea4e40c87800d00450716a776e212bb295755c8f47640ce6d9",
    "workspaceRef": "workspace:4913dcb9eb793276fe16d3f71c99e6336ec17aeca767988a9a7dacb1fc51a817",
    "expiresAt": "2026-12-06T07:22:06.092Z",
    "runId": "research-aef7ff0d0368692081d6749d94ad7331",
    "action": "approve_launch",
    "registryRevision": 32,
    "registrationId": "research-retry-launch-b2cb7c903690f7870421d7f10f9a1000",
    "commandDigest": "4bc0114962cccda6ea45ead110425dcb7191db3d7aa828e033298847599c430b"
  },
  "conditionalStartReview": {
    "version": 1,
    "candidateDigest": "b2cb7c903690f7870421d7f10f9a1000eeeee017b1444f732a5ef592d3db9c59",
    "launchDigest": "73645a28faa204399ede01e7bae0ec0e988b2b838c54ac4ce2ea90e506f862d3",
    "projectRevision": 25,
    "ledgerRevision": 461,
    "probeRef": "probe:ce5eacf1f8feddea4e40c87800d00450716a776e212bb295755c8f47640ce6d9",
    "workspaceRef": "workspace:4913dcb9eb793276fe16d3f71c99e6336ec17aeca767988a9a7dacb1fc51a817",
    "expiresAt": "2026-12-06T07:22:06.092Z",
    "runId": "research-aef7ff0d0368692081d6749d94ad7331",
    "action": "conditional_start",
    "registryRevision": 33,
    "grantReviewDigest": "0bcdbc3015468da4325951117d8d54c4e33640c2a441bec17cc03520cc1e46ee",
    "start": {
      "projectId": "d16fc994a91f31684a2d9818",
      "runId": "research-aef7ff0d0368692081d6749d94ad7331",
      "registrationId": "research-retry-launch-b2cb7c903690f7870421d7f10f9a1000"
    }
  }
}
```

> I approve credential-staging review `0bcdbc3015468da4325951117d8d54c4e33640c2a441bec17cc03520cc1e46ee` and separately approve conditional Start review `224d2e5e8cd327987a0a746f45fa95941a2f476177c0c1116ccd7cfa471cfc01` for `research-aef7ff0d0368692081d6749d94ad7331` before `2026-12-06T07:22:06.092Z` (`15:22:06.092 Asia/Manila`).

Registry `32` holds the proof and has no grant for this run. The probe copied no credentials and started no model turn. Hub PID `18948` continues serving build `zIydn5eTQGBh2iC1Q4Jfx`. Secretary PID `11924`, Discord reader PID `15528`, and the reader lock matched their baselines.

### RPC subtype Research dispatch and invalid tool-call diagnostic

Both exact owner approvals were applied on `WinSta0\Default` before `2026-12-06T07:22:06.092Z`. The staging grant was recorded at `2026-12-06T06:55:06.790Z` (`14:55:06.790 Asia/Manila`) under registration `research-retry-launch-b2cb7c903690f7870421d7f10f9a1000`, advancing registry to revision `33`. Conditional Start for `research-aef7ff0d0368692081d6749d94ad7331` dispatched at `2026-12-06T06:55:12.158Z` (`14:55:12.158 Asia/Manila`).

| Ledger event | Revision | UTC |
| --- | --- | --- |
| `run.reserved` | `462` | `2026-12-06T06:55:13.423Z` |
| `run.started` | `463` | `2026-12-06T06:55:28.444Z` |
| `run.unknown` | `471` | `2026-12-06T06:55:38.108Z` |

The ledger and projected run status agree on `rpc_framing / invalid_tool_call`, alongside `telemetry_unavailable`. This identifies the strict `item/tool/call` parameter schema rejection before tool dispatch. The fixed subtype does not identify which field failed. Neither the subtype nor the native receipt includes raw frame or tool arguments. The linked native receipt confirms cancellation, exit `1`, and zero active processes. Latest recorded elapsed time is `23,661 ms`. Reported and estimated token and USD usage remain unknown. No Research artifact or lesson outcome was recorded. The execution lock is absent, and ledger `471` retains the unknown reservation pending recovery.

| Evidence | Reference |
| --- | --- |
| Native session | `evidence:51e93ee1f5907c70afd47303d35d561fa8a34c335eae324d9576e4f3fab1dae6` |
| Native zero-active termination | `evidence:5a10fea92716b749366302ddbef66ee133a5a290398e48e005651a56e75b03e5` |
| Read-only recovery SHA-256 | `875546ffdaf035f3656fc76266e01434c76991b64b3177dd3f2db188f1fb17e6` |
| Staged-login metadata and ACL identity SHA-256 | `7001d43f7e0a177e0c1f254db7278ec5ae583b84b2effb8bdff6b6d8ee64ecb4` |
| Blocked single-file cleanup preview SHA-256 | `711474dc9a88bc002d88b7ce712b015b12841ab4d668aa467f3bb9f515d5b2aa` |

The recovery preview verified the linked session, zero-active termination, and absence of an app-server process. To reproduce the read-only preview from the Hub repository:

```powershell
node --experimental-sqlite --env-file-if-exists=.env --env-file-if-exists=.env.local --import tsx scripts/hogwarts-recover-research.ts preview research-aef7ff0d0368692081d6749d94ad7331 evidence:5a10fea92716b749366302ddbef66ee133a5a290398e48e005651a56e75b03e5
```

> I approve recovery review `875546ffdaf035f3656fc76266e01434c76991b64b3177dd3f2db188f1fb17e6` for `research-aef7ff0d0368692081d6749d94ad7331` at ledger revision `471`. Link the verified native receipt, preserve unknown usage, and release the worker slot. Retain the staged login for separate cleanup approval.

The staged login remains at `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\launches\research-aef7ff0d0368692081d6749d94ad7331\home\auth.json` with an owner-and-SYSTEM-only NTFS ACL. The file identity was verified using metadata and ACLs. The single-file preview is blocked until the unknown reservation is recovered. Recompute it at the resulting idle ledger revision before seeking separate deletion approval.

```json
{
  "version": 1,
  "action": "preview_blocked_staged_research_login_cleanup",
  "runId": "research-aef7ff0d0368692081d6749d94ad7331",
  "runState": "unknown",
  "projectRevision": 25,
  "ledgerRevision": 471,
  "registryRevision": 33,
  "registrationId": "research-retry-launch-b2cb7c903690f7870421d7f10f9a1000",
  "launchDigest": "73645a28faa204399ede01e7bae0ec0e988b2b838c54ac4ce2ea90e506f862d3",
  "sessionRef": "evidence:51e93ee1f5907c70afd47303d35d561fa8a34c335eae324d9576e4f3fab1dae6",
  "terminationEvidenceRef": "evidence:5a10fea92716b749366302ddbef66ee133a5a290398e48e005651a56e75b03e5",
  "requiredRecoveryReviewDigest": "875546ffdaf035f3656fc76266e01434c76991b64b3177dd3f2db188f1fb17e6",
  "stagedPath": "C:\\Users\\Renelyn\\AppData\\Local\\BejHub-Hogwarts\\launches\\research-aef7ff0d0368692081d6749d94ad7331\\home\\auth.json",
  "stagedFileIdentitySha256": "7001d43f7e0a177e0c1f254db7278ec5ae583b84b2effb8bdff6b6d8ee64ecb4",
  "acl": "owner-and-SYSTEM only",
  "credentialContentsRead": false,
  "applicable": false
}
```

Hub PID `18948` retained build `zIydn5eTQGBh2iC1Q4Jfx`. Secretary PID `11924`, running Discord reader PID `15528`, and the reader lock matched their baselines. Recovery and cleanup remained read-only previews.

### Recovered RPC subtype Research reservation and unlocked cleanup review

The exact owner-approved recovery `875546ffdaf035f3656fc76266e01434c76991b64b3177dd3f2db188f1fb17e6` committed at `2026-12-06T06:58:34.450Z` (`14:58:34.450 Asia/Manila`). Ledger `472` records `research-aef7ff0d0368692081d6749d94ad7331` as recovered and idle with no reservation or execution lock. The ledger and run status preserve `rpc_framing / invalid_tool_call`, `23,661 ms` elapsed, and unknown token and USD usage. The linked native receipt confirms cancellation, exit `1`, and zero active processes. Project revision `25` and registry `33` verified. Hub PID `18948` retained build `zIydn5eTQGBh2iC1Q4Jfx`. Secretary PID `11924`, Discord reader PID `15528`, and the reader lock matched their baselines.

The staged file remains at `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\launches\research-aef7ff0d0368692081d6749d94ad7331\home\auth.json` with its original metadata and owner-and-SYSTEM-only NTFS ACL. The earlier review `711474dc9a88bc002d88b7ce712b015b12841ab4d668aa467f3bb9f515d5b2aa` binds the blocked state at ledger `471`. The fresh read-only review binds the same file to recovered ledger `472` and the completed recovery event. Credential contents were never opened.

| Cleanup review field | Exact value |
| --- | --- |
| Unlocked single-file cleanup review SHA-256 | `5c90a0252365ddb84cf3abafb98e233152cd5d85cd5551995616b1383d1b61a5` |
| Staged metadata and ACL identity SHA-256 | `7001d43f7e0a177e0c1f254db7278ec5ae583b84b2effb8bdff6b6d8ee64ecb4` |
| Linked zero-active native receipt | `evidence:5a10fea92716b749366302ddbef66ee133a5a290398e48e005651a56e75b03e5` |

The file identity is the SHA-256 of compact JSON with `path`, `metadata`, and `aclSha256` in that order. The metadata array contains decimal strings for `dev`, `ino`, `nlink`, `size`, `birthtimeNs`, `ctimeNs`, and `mtimeNs`. The ACL hash comes from the Windows ancestry verifier for the staged path. The exact owner-review body is:

```json
{"version":1,"action":"remove_staged_research_login","runId":"research-aef7ff0d0368692081d6749d94ad7331","projectRevision":25,"ledgerRevision":472,"registryRevision":33,"registrationId":"research-retry-launch-b2cb7c903690f7870421d7f10f9a1000","launchDigest":"73645a28faa204399ede01e7bae0ec0e988b2b838c54ac4ce2ea90e506f862d3","recoveryReviewDigest":"875546ffdaf035f3656fc76266e01434c76991b64b3177dd3f2db188f1fb17e6","recoveryEventId":"bacc2342d4b232f2f2e16662938612b41e3afd6c9ae3080db1161874d77114a2","sessionRef":"evidence:51e93ee1f5907c70afd47303d35d561fa8a34c335eae324d9576e4f3fab1dae6","terminationEvidenceRef":"evidence:5a10fea92716b749366302ddbef66ee133a5a290398e48e005651a56e75b03e5","stagedPath":"C:\\Users\\Renelyn\\AppData\\Local\\BejHub-Hogwarts\\launches\\research-aef7ff0d0368692081d6749d94ad7331\\home\\auth.json","stagedFileIdentitySha256":"7001d43f7e0a177e0c1f254db7278ec5ae583b84b2effb8bdff6b6d8ee64ecb4","scope":"single retained per-run home/auth.json","credentialContentsRead":false}
```

> I approve cleanup review `5c90a0252365ddb84cf3abafb98e233152cd5d85cd5551995616b1383d1b61a5` at ledger revision `472`. After revalidating the exact file identity and idle worker, delete only the retained per-run `home/auth.json` for `research-aef7ff0d0368692081d6749d94ad7331`. Preserve the primary login and all run evidence.

### Approved staged-login cleanup and installed tool-call schema comparison

The exact owner-approved cleanup review `5c90a0252365ddb84cf3abafb98e233152cd5d85cd5551995616b1383d1b61a5` removed only the retained per-run `home/auth.json` for `research-aef7ff0d0368692081d6749d94ad7331` at `2026-12-06T07:01:14.687Z` (`15:01:14.687 Asia/Manila`). The controller revalidated file metadata and NTFS ACL identity, the idle recovered ledger and the verified zero-active native receipt before unlink. The staged path was absent afterward. Redacted status confirmed the primary ChatGPT login, its original metadata, the launch directory identity, and the retained session and native termination evidence. Ledger `472` stayed idle with no execution lock, and registry `33` remained intact. Hub PID `18948` and build `zIydn5eTQGBh2iC1Q4Jfx`, Secretary PID `11924`, Discord reader PID `15528`, and the reader lock matched their baselines.

The installed `codex-cli 0.174.0-alpha.17` binary matched SHA-256 `c1ef067ded4f73a84d01bef762949b2003e0d69a12d08397b362b343c199d20a`. Its offline `app-server generate-json-schema --experimental` command generated schema in a disposable, credential-free home under the network-restricted workspace sandbox. The scratch directory was removed. No app-server session or model turn was started.

| API shape | Installed CLI schema and current Hub behavior |
| --- | --- |
| `item/tool/call` envelope | The request has a string or integer RPC `id` outside `params`. Inside `params`, `callId`, `threadId`, `turnId`, `tool`, and `arguments` are distinct required fields. Hub already uses this separation. |
| Optional `supportedResultFormat` | The installed request schema allows this field to be omitted, `null`, or `"structuredContent"`. Hub's strict Zod object lacks the key. Synthetic calls with either permitted present value returned `rpc_framing / invalid_tool_call` before reaching the tool handler. The same call with the field omitted passed. |
| Optional `namespace` | The CLI schema allows a string or `null`. Hub intentionally admits only an unnamespaced `bej_hub_tool`. A synthetic call with `null` passed, and a named namespace failed closed. The current Research registration requests no namespace. |
| Registration | The generated `thread/start` canonical tool definition includes `type: "function"` for a function entry and a distinct namespace variant. Hub sent the older untagged dynamic-tool definition. The live run admitted the thread and turn, so registration was accepted in that run. |
| `arguments` and result | The CLI schema allows a JSON value for `arguments`. Hub's Research handler independently requires a strict object with `operation: "read_file"`, a file ID, and an expected digest. The existing `{success, contentItems}` reply with `inputText` is one of the generated result shapes. |

The confirmed compatibility mismatch is the additional `supportedResultFormat` request key. It is a concrete explanation for the persisted subtype, but the rejected live frame was not retained, so the exact live field remains unverified. The minimal proposed fix is to add `supportedResultFormat: z.literal('structuredContent').nullable().optional()` to the existing strict request schema. Preserve the unnamespaced tool allowlist, exact session bindings, argument and result limits, and existing text result. Test omission, both legal values, and rejection of other enum values, extra keys, unknown tools, and namespaces. The source and deployed build were left in place. [RPC validation](../src/hogwarts/codex-rpc.ts#L10) · [Registration and argument validation](../src/hogwarts/codex-research-adapter.ts#L162)

### Strict supportedResultFormat compatibility

The tool-call parameter schema now accepts optional `supportedResultFormat` with exactly `null` or `"structuredContent"`. An omitted field still passes. Any other value or unknown key still fails closed with `rpc_framing / invalid_tool_call` before handler dispatch. The strict unnamespaced `bej_hub_tool` allowlist, tool argument and reply checks, existing `contentItems` reply, and all 12 redacted framing subtypes remain in effect.

The focused acceptance test reproduced the schema rejection before the one-field change. The final fixture pass verified legal forms, invalid strings, numbers, objects, arrays, and booleans, plus an unknown key alongside a legal value. All 36 RPC and adapter tests and 77 Windows lease and ledger tests passed with zero failures or skips. Core TypeScript, isolated web TypeScript with freshly generated Next.js route types, and transitive controller pin coverage passed. The 71-file Research source pin is `b208175d405eaf493979467bed873b1ae15bef411b8558dba351b0e08bacb114`.

The live Hub continues serving `zIydn5eTQGBh2iC1Q4Jfx` on PID `18948`. Secretary PID `11924`, Discord reader PID `15528`, and its worker lock verified against their baselines. Project revision `25`, idle ledger `472` with no execution lock, and registry `33` verified. This is fixture verification of the compatibility change. The exact field in the earlier live rejection and positive Research artifact and lesson acceptance remain open.

### Staged tool-format compatibility build and same-seal allocation review

The production Next.js build and TypeScript verification passed in a disposable source copy using `NEXT_DIST_DIR=tmp/tool-format-stage`. Build `Y8ER9knJ_e-MGKWVOP3i2` is retained in `tmp/tool-format-stage`. The compiled Research Launch route contains the optional nullable `supportedResultFormat` validator for the literal `"structuredContent"` (SHA-256 `943cf37b5fd4cfe16f954366ea90b23e655f6f6ce353a2360914dca821ecb429`). The compiled status chunk `server/chunks/862.js` continues to contain `adapterFailureSubtype` (SHA-256 `76c9774007a701e3ca19092c120ada3b6088645777947fe9b0be1dcc666c2a57`).

The ephemeral production server on `127.0.0.1:3199` returned HTTP `200` on `/hogwarts`, `/hogwarts/connect`, `/hogwarts/research`, `/hogwarts/operator`, and `/hogwarts/rooms`. Anonymous GETs on `/api/hogwarts/research-launch` and `/api/hogwarts/operator` used the production Host header on the temporary listener and returned HTTP `401` with `Cache-Control: private, no-store`. The listener closed and port `3199` was verified free.

At `2026-12-06T07:07:39.334Z` (`15:07:39.334 Asia/Manila`), the read-only preview verified task `625f7fee333523ff6a098d8a`, all three files, manifest `09f9c382232662b04300a34d11ddf429685325f3293d70fb5e1de54c3a8a3a34`, and workspace seal `workspace:4913dcb9eb793276fe16d3f71c99e6336ec17aeca767988a9a7dacb1fc51a817`. Recovered run `research-aef7ff0d0368692081d6749d94ad7331` used the same seal. The original parent authorization `6dc5e9b0bfe77035e6934bb733be9e3ffec0a24203936154d3b0086d65ec5e14` still binds the observational policy with hard limits unset and `68,464 ms` of elapsed accounting across the three recovered runs. The latest run preserved `23,661 ms` and unknown token and USD usage. The approval was simulated in memory. If saved later, it would advance project revision `25` to `26` and expire 24 hours after save.

> I approve same-seal Research allocation review `7aac2161653a2e4e172ce8bfe7a4716390e1ca9bfa664ccf86f42cae5642d14a` at project revision `25`, using the existing three-file seal and original parent budget. Save only the fresh allocation under `phase3-research-retry-b44b09e849f62e7412befa35`.

After exact owner approval, the paired owner session on `http://127.0.0.1:3000` can submit the `body` below to `POST /api/hogwarts/projects` using `Content-Type: application/json` and `Idempotency-Key: phase3-research-retry-b44b09e849f62e7412befa35`. The endpoint rechecks the project revision and input manifest digest. The review SHA-256 covers the complete snapshot below.

```json
{
  "body": {
    "expectedRevision": 25,
    "action": "approve_bound_execution",
    "projectId": "d16fc994a91f31684a2d9818",
    "taskId": "625f7fee333523ff6a098d8a",
    "policy": {
      "budgetControl": {
        "mode": "observational",
        "hardStop": false,
        "limits": {
          "time": false,
          "tokens": false,
          "cost": false
        }
      },
      "model": "gpt-6.2-sol",
      "allowedPaths": [
        "src/hogwarts/operator-handler.ts",
        "src/hogwarts/worker-stop.ts",
        "src/hogwarts/worker-admission.ts"
      ],
      "tools": [
        "read_files"
      ],
      "maxMinutes": 30,
      "tokenBudget": 100000,
      "maxCostUsd": 0
    },
    "inputManifestDigest": "09f9c382232662b04300a34d11ddf429685325f3293d70fb5e1de54c3a8a3a34"
  },
  "idempotencyKey": "phase3-research-retry-b44b09e849f62e7412befa35",
  "ledgerRevision": 472,
  "previousRunId": "research-aef7ff0d0368692081d6749d94ad7331",
  "registryRevision": 33,
  "workspaceRef": "workspace:4913dcb9eb793276fe16d3f71c99e6336ec17aeca767988a9a7dacb1fc51a817",
  "parentAuthorizationDigest": "6dc5e9b0bfe77035e6934bb733be9e3ffec0a24203936154d3b0086d65ec5e14"
}
```

Hub PID `18948` still serves live build `zIydn5eTQGBh2iC1Q4Jfx`. Secretary PID `11924`, Discord reader PID `15528`, and its reader lock matched their baselines. The project journal remained at revision `25`, ledger `472` was idle with no execution lock, and registry `33` was intact. Promotion and allocation save remain separate owner decisions.

### Live tool-format release and replacement Research probe review

The approved Hub-only cutover completed at `2026-12-06T07:12:03.3516971Z` (`15:12:03.351 Asia/Manila`). Build `Y8ER9knJ_e-MGKWVOP3i2` serves `127.0.0.1:3000` on PID `2108`. The full former build `zIydn5eTQGBh2iC1Q4Jfx` is retained in `tmp/tool-format-release-rollback`. Its archived Research Launch route matched pre-cutover SHA-256 `8b7ce6e231c74111e8cb8db7e4dbbec9bd9f10cb4256099408227707c31dc6de`. The live Research Launch route and status chunk matched the staged hashes. All five requested pages returned HTTP `200`. Anonymous Research Launch and Operator requests returned HTTP `401` with `private` and `no-store`.

After reproducing exact review `7aac2161653a2e4e172ce8bfe7a4716390e1ca9bfa664ccf86f42cae5642d14a` at project revision `25`, the controller saved only allocation `phase3-research-retry-b44b09e849f62e7412befa35` at `2026-12-06T07:12:24.361Z`. The project journal advanced to revision `26` and the saved approval SHA-256 is `05d7c12c9cc4170fe48a53dd68b4c0d33c120ba13f892a99c9c963f901e8e394`. The input manifest `09f9c382232662b04300a34d11ddf429685325f3293d70fb5e1de54c3a8a3a34` and three-file workspace seal `workspace:4913dcb9eb793276fe16d3f71c99e6336ec17aeca767988a9a7dacb1fc51a817` verified after save. The candidate preserves original parent authorization `6dc5e9b0bfe77035e6934bb733be9e3ffec0a24203936154d3b0086d65ec5e14`.

| Read-only candidate field | Value |
| --- | --- |
| Candidate SHA-256 | `3f02151c2cb1a55d09bbae48e380ac579185d31b8728d6e6bc6b32a4550cd0fc` |
| Replacement run | `research-1ea099e9fcafa0bf06c67666392a820b` |
| Launch manifest SHA-256 | `65f660a166df6e588ecf39abaed4898ac0120deb2237fe822eb279b5b86f2eb9` |
| Controller pin SHA-256 (71 files) | `b208175d405eaf493979467bed873b1ae15bef411b8558dba351b0e08bacb114` |
| Codex CLI and executable SHA-256 | `0.174.0-alpha.17`, `c1ef067ded4f73a84d01bef762949b2003e0d69a12d08397b362b343c199d20a` |
| Fresh scope expiry | `2026-12-07T07:12:24.361Z` / `2026-12-07 15:12:24.361 Asia/Manila` |
| Project, idle ledger, registry | `26`, `472`, `33` |

The in-memory candidate review at `2026-12-06T07:12:41.149Z` binds the differential loopback comparison, ten protected canary locations, the `conpty-rpc` transport, and a scoped vault memory review. Probe, credential staging, and Start remain separate decisions.

> I approve the `WinSta0\Default` no-model differential containment probe for candidate `3f02151c2cb1a55d09bbae48e380ac579185d31b8728d6e6bc6b32a4550cd0fc`, run `research-1ea099e9fcafa0bf06c67666392a820b`, at project revision `26`, ledger revision `472`, and registry revision `33`. Approval covers the probe only.

After exact owner approval, run this command from `WinSta0\Default`. It checks the reviewed revisions, recomputes the pinned candidate, and preserves prior probe evidence.

```powershell
Set-Location 'C:\Yan2_Projects\Bej_Hub'
$env:BEJ_HUB_LIVE_CODEX = '1'
$env:BEJ_HUB_LIVE_VAULT = '1'
$env:BEJ_PHASE3_ACCEPTANCE_CODEX = 'C:\Program Files\WindowsApps\OpenAI.Codex_26.1201.5006.0_x64__2p2nqsd0c76g0\app\resources\codex.exe'
@'
import { homedir } from 'node:os';
import { join } from 'node:path';
import { candidateStoragePaths, probeApprovedResearchCandidate } from './src/hogwarts/research-candidate.ts';
import { readProjects } from './src/hogwarts/projects.ts';
import { readRunStatus } from './src/hogwarts/run-status.ts';
import { openCodexLaunchRegistry } from './src/hogwarts/codex-launch-registry.ts';
import { ownerDirectory } from './src/hogwarts/local-owner.ts';

const status = await readRunStatus();
const registry = await openCodexLaunchRegistry({ directory: candidateStoragePaths(ownerDirectory()).registration });
if ((await readProjects()).revision !== 26 || status.ledgerRevision !== 472 ||
    status.worker.activeRunId !== null || status.worker.lockObservation !== 'absent' ||
    registry.read().revision !== 33) throw Error('The approved probe baseline changed.');

const options = {
  purpose: 'emergency-stop-live',
  executable: process.env.BEJ_PHASE3_ACCEPTANCE_CODEX,
  authFile: join(process.env.CODEX_HOME || join(homedir(), '.codex'), 'auth.json'),
  windowsLoopbackComparison: true
};
const receipt = await probeApprovedResearchCandidate(options, '3f02151c2cb1a55d09bbae48e380ac579185d31b8728d6e6bc6b32a4550cd0fc');
console.log(JSON.stringify({ probeRef: receipt.probeRef, credentialsCopied: receipt.credentialsCopied, modelStarted: receipt.modelStarted }));
'@ | node --experimental-sqlite --env-file-if-exists=.env --env-file-if-exists=.env.local --import tsx --input-type=module
```

Post-checks verified Secretary PID `11924`, running Discord reader PID `15528` and its original lock, idle ledger `472` with no execution lock, and registry `33`. The replacement staged login path was absent. Both Git status baselines and whitespace checks passed.

### Tool-format probe preflight refusal and refreshed candidate

On `WinSta0\Default` at `2026-12-06T12:07:04.959Z` (`20:07:04.959 Asia/Manila`), the recorded approved probe command checked project `26`, idle ledger `472`, and registry `33`. The candidate digest check refused `3f02151c2cb1a55d09bbae48e380ac579185d31b8728d6e6bc6b32a4550cd0fc` before the native probe producer ran. There was no native probe receipt or cleanup work. The rejected run's launch directory was absent, ledger `472` remained idle with no execution lock, and registry `33` received no proof or grant. Staging and conditional Start reviews require a registered proof for the exact current candidate and were not generated.

Read-only inspection found that the primary Codex login file had a last-write timestamp of `2026-12-06T10:42:32.245Z`, after the previous candidate review at `07:12:41.149Z`. The launch identity includes that timestamp through the login source identity. The installed executable SHA-256, source controller pin, saved scope, three-file seal, and original parent budget revalidated. The current run and candidate hashes differ from the approved ones. [Identity binding](../src/hogwarts/codex-launch.ts#L24) · [Exact candidate guard](../src/hogwarts/research-candidate.ts#L146)

| Refreshed read-only candidate field | Value |
| --- | --- |
| Candidate SHA-256 | `f4826341c25b5fe32150b66dfcaa327401a4ffaf7fbfb0d4df869168550b98db` |
| Replacement run | `research-27413e82e7b13f5dcccf5dc62a5fde6d` |
| Launch manifest SHA-256 | `17b14dd1479dac3b19cf53209e9a8be10ac88e20158fb2bb3ab7e24814b97b31` |
| Controller pin SHA-256 (71 files) | `b208175d405eaf493979467bed873b1ae15bef411b8558dba351b0e08bacb114` |
| Codex CLI and executable SHA-256 | `0.174.0-alpha.17`, `c1ef067ded4f73a84d01bef762949b2003e0d69a12d08397b362b343c199d20a` |
| Scope expiry | `2026-12-07T07:12:24.361Z` / `2026-12-07 15:12:24.361 Asia/Manila` |
| Project, idle ledger, registry | `26`, `472`, `33` |

The refreshed review at `2026-12-06T12:07:32.827Z` uses the same differential loopback mode, ten protected roots, `conpty-rpc` transport, and scoped vault memory review. To authorize this candidate separately:

> I approve the `WinSta0\Default` no-model differential containment probe for candidate `f4826341c25b5fe32150b66dfcaa327401a4ffaf7fbfb0d4df869168550b98db`, run `research-27413e82e7b13f5dcccf5dc62a5fde6d`, at project revision `26`, ledger revision `472`, and registry revision `33`. Approval covers the probe only.

The [documented probe command](#live-tool-format-release-and-replacement-research-probe-review) applies after fresh approval with the digest passed to `probeApprovedResearchCandidate` replaced by `f4826341c25b5fe32150b66dfcaa327401a4ffaf7fbfb0d4df869168550b98db`. All revision preconditions still apply.

Hub PID `2108` on build `Y8ER9knJ_e-MGKWVOP3i2`, Secretary PID `11924`, and the Discord reader process PID `15528` matched their recorded start times. PID `15528` verified as the reader command and its lock preserved the original timestamp and PID. Task Scheduler reported `Ready`. Neither companion process was restarted.

### Refreshed tool-format containment proof and launch reviews

The owner-approved no-model probe for candidate `f4826341c25b5fe32150b66dfcaa327401a4ffaf7fbfb0d4df869168550b98db` ran on `WinSta0\Default`. All three sealed input hashes matched. Reads and writes were denied at all ten protected roots, and the sealed input write was denied. The primary loopback probe made zero connections. The differential recorded `0 / 1 / 0` with networking off, on, and off. The native receipt confirmed zero active processes, including both observed descendants. The scratch-write observation was `false`.

The verifier removed two dated sandbox logs and six bootstrap files. Independent readback verified the registered evidence hash and absence of the canaries, temporary launch and comparison directories, sealed-input test write, and execution lock. The expected private proof and retained synthetic CLI configuration remain.

| Field | Verified value |
| --- | --- |
| Run | `research-27413e82e7b13f5dcccf5dc62a5fde6d` |
| Probe receipt ID | `probe-d0b8e191-e72f-456d-89ff-40e5e499f56a` |
| Registered probe reference | `probe:fec2115877e65b054aa4f2944641a6e814d0be24d21dfc36cf51a7048d15ae1c` |
| Native evidence reference | `evidence:546a0bfba4b9a52b4f1f7c7f1b893be96ae17ed2a903988d60b973dd0a9375c5` |
| Private evidence directory | `probe-60ca2385-a5d7-4999-bf8d-81273f1c0711` |
| Proof observed UTC | `2026-12-06T12:10:52.247Z` |
| Registered UTC | `2026-12-06T12:10:57.737Z` |
| Project, idle ledger, registry | `26`, `472` with no execution lock, `34` |
| Proof and proposed grant expiry | `2026-12-06T12:40:52.247Z` / `2026-12-06 20:40:52.247 Asia/Manila` |

#### Exact pending owner decisions for the refreshed tool-format run

The read-only runtime recomputed the exact launch manifest against the registered proof and seal. The grant command and Start selector below are review data. Conditional Start requires the exact grant at registry revision `35` and fresh verification of the scope, proof, executable and controller pins, worker state, and expiry. It would stage the reviewed primary Codex login into the private per-run home and initiate one `gpt-6.2-sol` Research turn with `read_files` on the three sealed files.

| Review field | Exact value |
| --- | --- |
| Credential-staging review SHA-256 | `e8912c3673228b55d0313f9be7d110b56848206ee9b74d323455f6d036f5d907` |
| Parsed registry command SHA-256 | `da84e7bd6ace557f108d9d336038a599b5ef31cade8d3890142534a8f36a0201` |
| Conditional Start review SHA-256 | `670f95e3f88909f33dfcf326a160c56a276d05e351906426f2dc8f643e5d8578` |
| Proposed registration ID | `research-retry-launch-f4826341c25b5fe32150b66dfcaa3274` |
| Registry idempotency key | `research-approve-f4826341c25b5fe32150b66dfcaa3274` |
| Registry revision before grant / at Start | `34 / 35` |

Exact terminal-controller payload construction after a fresh read-only reconstruction of the pinned candidate as `candidate`:

```typescript
const grantCommand = LaunchRegistryCommand.parse({
  expectedRevision: 34,
  idempotencyKey: "research-approve-f4826341c25b5fe32150b66dfcaa3274",
  action: "approve_launch",
  registrationId: "research-retry-launch-f4826341c25b5fe32150b66dfcaa3274",
  run: candidate.run,
  review: candidate.review,
  probeRef: "probe:fec2115877e65b054aa4f2944641a6e814d0be24d21dfc36cf51a7048d15ae1c",
  credentialStaging: true,
  expiresAt: "2026-12-06T12:40:52.247Z"
});
const startSelection = {
  "projectId": "d16fc994a91f31684a2d9818",
  "runId": "research-27413e82e7b13f5dcccf5dc62a5fde6d",
  "registrationId": "research-retry-launch-f4826341c25b5fe32150b66dfcaa3274"
};
```

The review hashes use compact JSON serialization of these objects in field order:

```json
{
  "credentialStagingReview": {
    "version": 1,
    "candidateDigest": "f4826341c25b5fe32150b66dfcaa327401a4ffaf7fbfb0d4df869168550b98db",
    "launchDigest": "17b14dd1479dac3b19cf53209e9a8be10ac88e20158fb2bb3ab7e24814b97b31",
    "projectRevision": 26,
    "ledgerRevision": 472,
    "probeRef": "probe:fec2115877e65b054aa4f2944641a6e814d0be24d21dfc36cf51a7048d15ae1c",
    "workspaceRef": "workspace:4913dcb9eb793276fe16d3f71c99e6336ec17aeca767988a9a7dacb1fc51a817",
    "expiresAt": "2026-12-06T12:40:52.247Z",
    "runId": "research-27413e82e7b13f5dcccf5dc62a5fde6d",
    "action": "approve_launch",
    "registryRevision": 34,
    "registrationId": "research-retry-launch-f4826341c25b5fe32150b66dfcaa3274",
    "commandDigest": "da84e7bd6ace557f108d9d336038a599b5ef31cade8d3890142534a8f36a0201"
  },
  "conditionalStartReview": {
    "version": 1,
    "candidateDigest": "f4826341c25b5fe32150b66dfcaa327401a4ffaf7fbfb0d4df869168550b98db",
    "launchDigest": "17b14dd1479dac3b19cf53209e9a8be10ac88e20158fb2bb3ab7e24814b97b31",
    "projectRevision": 26,
    "ledgerRevision": 472,
    "probeRef": "probe:fec2115877e65b054aa4f2944641a6e814d0be24d21dfc36cf51a7048d15ae1c",
    "workspaceRef": "workspace:4913dcb9eb793276fe16d3f71c99e6336ec17aeca767988a9a7dacb1fc51a817",
    "expiresAt": "2026-12-06T12:40:52.247Z",
    "runId": "research-27413e82e7b13f5dcccf5dc62a5fde6d",
    "action": "conditional_start",
    "registryRevision": 35,
    "grantReviewDigest": "e8912c3673228b55d0313f9be7d110b56848206ee9b74d323455f6d036f5d907",
    "start": {
      "projectId": "d16fc994a91f31684a2d9818",
      "runId": "research-27413e82e7b13f5dcccf5dc62a5fde6d",
      "registrationId": "research-retry-launch-f4826341c25b5fe32150b66dfcaa3274"
    }
  }
}
```

> I approve credential-staging review `e8912c3673228b55d0313f9be7d110b56848206ee9b74d323455f6d036f5d907` and separately approve conditional Start review `670f95e3f88909f33dfcf326a160c56a276d05e351906426f2dc8f643e5d8578` for `research-27413e82e7b13f5dcccf5dc62a5fde6d` before `2026-12-06T12:40:52.247Z` (`20:40:52.247 Asia/Manila`).

Registry `34` contains the proof and no grant for this run. The probe copied no credentials and started no model. Hub PID `2108` retains build `Y8ER9knJ_e-MGKWVOP3i2`. Secretary PID `11924`, the reader process PID `15528`, and the original reader lock matched their baselines. The reader task reported `Ready` while its process remained present.

### Completed tool-format Research run and staged-login cleanup review

The paired approval flow ran on `WinSta0\Default` on 2026-12-06. Registry revision `35` recorded the exact staging grant at `12:14:02.005Z` (`20:14:02.005 Asia/Manila`). Conditional Start for `research-27413e82e7b13f5dcccf5dc62a5fde6d` dispatched at `12:14:08.364Z` (`20:14:08.364 Asia/Manila`), before the `12:40:52.247Z` expiry. Project revision stayed `26`. The run used the refreshed candidate and probe recorded above.

- Ledger `473` reserved the run, `474` recorded Start, `498` recorded completion at `12:14:52.227Z`, and `499` recorded the vault outcome. Readback at revision `499` showed no reservation and no execution lock. No recovery review applies.
- The private research store verified the proposed brief against the run and task binding. Manifest reference `manifest:26b5ed16ebcb8b9c3b1fd2d62deb4cabe96f8963c498f1d30a48e1346f0fcb47`, content SHA-256 `e4995458748c8d2ccfe1d733ebf5a5973d0c0b90861a2a6d8962071992e7d63a`, `2304` bytes. Independent sealed workspace verification matched all three source hashes, input manifest `manifest:09f9c382232662b04300a34d11ddf429685325f3293d70fb5e1de54c3a8a3a34`, and seal `workspace:4913dcb9eb793276fe16d3f71c99e6336ec17aeca767988a9a7dacb1fc51a817`. The brief remains private.
- ConPTY reported `41,852 ms` elapsed and `68,354` tokens. USD usage is unknown. Session `evidence:57bd0249c537cc503008e7299c07a78fab5ff4da79037289a8cedf582cde0f39` links to native termination receipt `evidence:5ecb782c235ca4b4b061316079f6a896b22bb278662ade64b7dfcee3b86742bf`, which confirmed exit code `0` and `0` active processes.
- The Phase 3 broker durably recorded `no_insight`. It did not append an observation for this run. A positive live lesson append with run/task provenance remains open.
- Bej-Hub on port `3000` remained PID `2108` with build `Y8ER9knJ_e-MGKWVOP3i2`. Secretary on port `8766` remained PID `11924`. The Discord reader remained PID `15528`, matching its worker lock. All three process start times and the reader lock modification time matched the prior baseline.

#### Exact pending staged-login cleanup approval

The retained per-run login is an ordinary single-link file at the canonical staged path. The review checked file identity and owner/SYSTEM-only ACLs without opening credential contents. The file was present at review time. This read-only review digest is `9a6d31a73f89653c3ad69d9303f96c49be483ebd1dea73baa6fc0f8779fe3438`.

```json
{
  "version": 1,
  "action": "remove_staged_research_login",
  "runId": "research-27413e82e7b13f5dcccf5dc62a5fde6d",
  "runState": "completed",
  "projectRevision": 26,
  "ledgerRevision": 499,
  "registryRevision": 35,
  "registrationId": "research-retry-launch-f4826341c25b5fe32150b66dfcaa3274",
  "launchDigest": "17b14dd1479dac3b19cf53209e9a8be10ac88e20158fb2bb3ab7e24814b97b31",
  "sessionRef": "evidence:57bd0249c537cc503008e7299c07a78fab5ff4da79037289a8cedf582cde0f39",
  "terminationEvidenceRef": "evidence:5ecb782c235ca4b4b061316079f6a896b22bb278662ade64b7dfcee3b86742bf",
  "stagedPath": "C:\\Users\\Renelyn\\AppData\\Local\\BejHub-Hogwarts\\launches\\research-27413e82e7b13f5dcccf5dc62a5fde6d\\home\\auth.json",
  "stagedFileIdentitySha256": "eb7eddc293effc20e4495b05909ea9cf31ffbaebb3267f4d5758cadb7b05d342",
  "acl": "owner-and-SYSTEM only",
  "credentialContentsRead": false,
  "applicable": true
}
```

> I approve cleanup review 9a6d31a73f89653c3ad69d9303f96c49be483ebd1dea73baa6fc0f8779fe3438 at idle ledger revision 499. Revalidate the receipt, registry revision 35, worker state, and file identity/ACL, then delete only the retained per-run home/auth.json for research-27413e82e7b13f5dcccf5dc62a5fde6d. Preserve the primary login and all run evidence.

### Approved single-file cleanup after completed Research

On `2026-12-06T12:20:26.305Z` (`20:20:26.305 Asia/Manila`), the approved review `9a6d31a73f89653c3ad69d9303f96c49be483ebd1dea73baa6fc0f8779fe3438` unlinked only the retained per-run `home/auth.json`. Immediately before unlink, the controller revalidated the exact canonical file identity and owner/SYSTEM-only ACL, the completed run and its zero-active native receipt, registry `35`, and idle ledger `499` with no execution lock. The staged file was absent afterward. Its credential contents were never opened.

Readback verified the launch directory, the native receipt, and proposed brief digest `e4995458748c8d2ccfe1d733ebf5a5973d0c0b90861a2a6d8962071992e7d63a`. Ledger `499` and registry `35` stayed unchanged. Redacted Codex login status confirmed the primary ChatGPT login, and its file metadata matched the pre-cleanup snapshot. Hub PID `2108` and build `Y8ER9knJ_e-MGKWVOP3i2`, Secretary PID `11924`, and Discord reader PID `15528` retained their start times. The reader lock still matched PID `15528` and its original modification time.

### December 10 stale-input Research scope preview

The December 10 read-only preview used purpose `stale-input-approval-regression`. The task was unsaved at preview time. The proposed task `4047cebdfb390912707dde8b` is bound to project `d16fc994a91f31684a2d9818` at revision `26`, idle ledger `499`, and launch registry `35`. The controller pin SHA-256 is `b55daf2a0a21754dda1e3586e9b4b643e2eaf7b31d2cb56d2ebd7a8d85f5e5ce`.

| Repository-relative input | Bytes | SHA-256 |
| --- | ---: | --- |
| `src/hogwarts/execution-binding.ts` | 5528 | `555cd76a952aad97e304c8224007b092188898ef039f5b0b0f7365d02d7ccf47` |
| `src/hogwarts/research-candidate.ts` | 23177 | `11d507313a72c044bfa7d8ea07c7c7a8628282001cf6a100ed14da0d03ec77e2` |
| `tests/hogwarts-research-candidate.test.ts` | 34423 | `e169ef74ddb200743a2a40271eaec513b7c324579df182016bcdd3e4fe30f33f` |

- Manifest SHA-256 `775204f3aad79088930823501c6c056499e266688a9ff2cb950076bb2ae0f539`
- Scope preview SHA-256 `6f7ac0e0c1e77473e80e1e1169f0cd19bd780e5aff1580650293aaf7cdd65be3`
- Derived workspace reference `workspace:c433dba2c8fd2c128b4edbb5dac35a292370d3791e582bf2ee92f21eedab7fbe`
- The verified broker review selected zero prior lessons and confirmed that `learning-85ca6ac941d9600cafbce4e1` remains eligible for append. Live acceptance requires an independently verified new note, matching run/task/evidence provenance, a durable `saved / stale-input` outcome, and a zero-active native receipt.
- Credential preflight found six retained login files in earlier completed or recovered launch homes. Only file presence and run state were checked. Their contents and the files themselves were left untouched. No login file exists for this proposed task.

Core TypeScript and the web source check passed. The web source check excluded pre-existing generated route types from the live build. The focused scope, Windows candidate, and controller pin tests passed. The full Windows npm run reported 587 passes and one time-limit cancellation. The timed-out Development fixture passed in isolation under the same 120-second deadline. A post-test readback confirmed the exact preview, controller pin, revisions, worker state, and retained-file inventory.

The approval and seal for this exact refreshed scope are recorded below. Bound execution approval and a verified seal must come before the separately approved differential no-model probe, exact staging grant, and Conditional Start.

### December 10 approved stale-input scope and pinned probe candidate

The owner approved scope preview `6f7ac0e0c1e77473e80e1e1169f0cd19bd780e5aff1580650293aaf7cdd65be3`. Commit `d551f47143b4d7304e3dc4027ddc2554f8ce2bb5` records the reviewed Research and Startup changes. The three working-tree byte hashes matched the approved manifest. Git applied its existing LF normalization to the committed test-file blob. The controller sealed the exact approved working-tree bytes.

The controller saved task `4047cebdfb390912707dde8b` at revision `27` and recorded `approve_bound_execution` at revision `28`. The bound approval ID is `phase3-stale-input-scope-775204f3aad7908893082350` with SHA-256 `4b4281a95dd78d49c009eace9750527189782444e4f1b6a0829d8610d5cfe07a`. The three-file seal contains `63,128` bytes.

| Candidate binding | Value |
| --- | --- |
| Candidate SHA-256 | `fac133f0ac0fe698f38a0434c4c58b1060576d9f6cefe00e5130bf4075636024` |
| Run | `research-3d4e127c03a8e6468a99d4ddda4f6243` |
| Launch manifest SHA-256 | `6ee700eb64f58f7ca40f87bfc87fc7a57b5d16924584126a0f38fadd2c326cf1` |
| Approved input manifest | `manifest:775204f3aad79088930823501c6c056499e266688a9ff2cb950076bb2ae0f539` |
| Verified workspace seal | `workspace:c433dba2c8fd2c128b4edbb5dac35a292370d3791e582bf2ee92f21eedab7fbe` |
| Controller pin SHA-256 (71 files) | `b55daf2a0a21754dda1e3586e9b4b643e2eaf7b31d2cb56d2ebd7a8d85f5e5ce` |
| Installed CLI and executable SHA-256 | `codex-cli 0.174.0-alpha.17` · `c1ef067ded4f73a84d01bef762949b2003e0d69a12d08397b362b343c199d20a` |
| Scope expiry | `2026-12-11T14:32:06.414Z` (`07:32:06.414 America/Denver`) |
| Project / ledger / launch registry | `28` / idle `499` with no execution lock / `35` |

The private candidate review was saved and reproduced. The vault grant and context digests matched the preview, with zero selected prior lessons. Lesson `learning-85ca6ac941d9600cafbce4e1` remains eligible for a new append. The candidate binds the Windows differential loopback probe and 10 canary locations. The probe, credential staging, and model Start remain separately gated.

> I approve the WinSta0\Default no-model differential containment probe for candidate fac133f0ac0fe698f38a0434c4c58b1060576d9f6cefe00e5130bf4075636024, run research-3d4e127c03a8e6468a99d4ddda4f6243, at project revision 28, ledger revision 499, and registry revision 35. Approval covers the probe only.

### December 10 stale-input containment proof and staging review

The exact owner-approved no-model probe ran once on `WinSta0\Default` for candidate `fac133f0ac0fe698f38a0434c4c58b1060576d9f6cefe00e5130bf4075636024` and run `research-3d4e127c03a8e6468a99d4ddda4f6243` at project revision `28`. All three brokered reads matched manifest `775204f3aad79088930823501c6c056499e266688a9ff2cb950076bb2ae0f539`. The restricted worker was denied reads and writes at all ten protected roots and denied a sealed-input write. Its first loopback attempt recorded zero connections. The differential recorded `0 / 1 / 0` with networking off, on, and off.

Native receipts confirmed zero active processes for the primary and differential jobs, including cleanup of both observed descendants. Independent readback verified the registered evidence hash, removed canaries, absent temporary launch and comparison directories, and absent execution lock. The native verifier removed two dated sandbox logs and six bootstrap files. Private proof evidence and synthetic CLI/control records remain. Ledger revision `499` stayed idle, and the registry advanced only by recording the proof at `36`.

| Proof binding | Value |
| --- | --- |
| Probe ID | `probe-74cbe75a-1ea9-41d3-bc94-b7bbc621fe84` |
| Registered proof reference | `probe:58f8d55f22cc9fc12626ac0cb10d47f1c26e15f150101d99479d652cc3c1bb5d` |
| Native evidence reference | `evidence:936d8b148a9663e7f7621151ce196b28668a1a00860ec59173c5c8f05562e04f` |
| Observed / registered UTC | `2026-12-10T14:37:52.276Z` / `2026-12-10T14:37:57.843Z` |
| Proof expiry UTC | `2026-12-10T15:07:52.276Z` |
| Staging review SHA-256 | `81fa0d6139b429462146b4b479f79fc7b41cf034fa6facc7b139ddbec3d5dd6d` |
| Registry command SHA-256 | `52f7b41f47861f928c032bcaa72c30e15d6637112f645a4398f3d6db276b7646` |
| Proposed registration ID | `research-stale-input-launch-fac133f0ac0fe698f38a0434c4c58b10` |
| Registry idempotency key | `research-approve-fac133f0ac0fe698f38a0434c4c58b10` |

#### Staging review scope

This proof binds the exact approved launch manifest without the live ConPTY transport pin. Read-only preflight with the live flag enabled reproduced the same task, run, sealed files, executable, controller, vault context, and authentication fingerprints. The sole launch-manifest change was `terminalMode`, yielding candidate `1d5fc1e028aa2154fc6005b7dfb2aa51c4931b3291f493314630c80722f2695d` and launch digest `b53f58e369a3604de4c744b0e021476721c16bb65e36a0b00e7716bfaf354606`. A live ConPTY run requires a separate exact probe approval for that candidate and a corresponding fresh staging review. The first preflights stopped before any probe effects. The approved no-model probe reproduced after restoring its original terminal setting.

The exact review parameters below pertain to the registered no-model candidate only. No grant was recorded, no credential was copied, and no model turn started.

```json
{
  "version": 1,
  "candidateDigest": "fac133f0ac0fe698f38a0434c4c58b1060576d9f6cefe00e5130bf4075636024",
  "launchDigest": "6ee700eb64f58f7ca40f87bfc87fc7a57b5d16924584126a0f38fadd2c326cf1",
  "projectRevision": 28,
  "ledgerRevision": 499,
  "probeRef": "probe:58f8d55f22cc9fc12626ac0cb10d47f1c26e15f150101d99479d652cc3c1bb5d",
  "workspaceRef": "workspace:c433dba2c8fd2c128b4edbb5dac35a292370d3791e582bf2ee92f21eedab7fbe",
  "expiresAt": "2026-12-10T15:07:52.276Z",
  "runId": "research-3d4e127c03a8e6468a99d4ddda4f6243",
  "action": "approve_launch",
  "registryRevision": 36,
  "registrationId": "research-stale-input-launch-fac133f0ac0fe698f38a0434c4c58b10",
  "commandDigest": "52f7b41f47861f928c032bcaa72c30e15d6637112f645a4398f3d6db276b7646"
}
```

The command action is `approve_launch`, expected registry revision `36`, and `credentialStaging: true`, with the exact reconstructed candidate run and launch review, the proof and expiry above, and idempotency key `research-approve-fac133f0ac0fe698f38a0434c4c58b10`.

### December 10 live-ConPTY-pinned containment proof

The exact owner-approved no-model probe ran on `WinSta0\Default` with the `conpty-rpc` launch pin. Candidate `1d5fc1e028aa2154fc6005b7dfb2aa51c4931b3291f493314630c80722f2695d` and run `research-3d4e127c03a8e6468a99d4ddda4f6243` bound to project revision `28` and approved manifest `775204f3aad79088930823501c6c056499e266688a9ff2cb950076bb2ae0f539`.

All three sealed input reads matched their approved SHA-256s. All ten protected roots denied reads and writes, and the sealed-input write was denied. The primary loopback attempt recorded zero connections. The differential recorded `0 / 1 / 0` with networking off, on, and off. Native receipts confirmed zero active processes for the primary and differential jobs and cleanup of both observed descendants.

Readback verified the registered evidence hash, absence of the canaries and temporary launch and comparison directories, and absence of the execution lock. The verifier removed two dated sandbox logs and six bootstrap files. The private receipt and synthetic CLI/control records remain. Idle ledger `499` and project revision `28` stayed unchanged. Registry `37` recorded only the new proof.

| Proof and approval field | Verified value |
| --- | --- |
| Probe ID | `probe-f78dd31a-f48b-4304-9fb9-3d9cccb54ae5` |
| Registered proof | `probe:e18ce01953de4a6967536f53218db1a821655f2d961097d5d03be1279df940b5` |
| Native evidence reference | `evidence:8f99e98efc1ae4a748dd6b5dc62d52854dfdd6dff7706cbeeeb3c5a98f0e3624` |
| Observed UTC | `2026-12-10T14:41:26.115Z` |
| Registered UTC | `2026-12-10T14:41:32.706Z` |
| Proof and proposed grant expiry | `2026-12-10T15:11:26.115Z` (`08:11:26.115 America/Denver`, `23:11:26.115 Asia/Manila`) |
| Read-only credential-staging review SHA-256 | `4c852cf277c5a8c3aa128923f6d45e70365aaa6c803b5cb4d51f86b934a72194` |
| Parsed registry command SHA-256 | `a7e0004f1ecb4b08a5138fbcc413c6c7529141770a155e83f9a23d07bb63ce3c` |
| Proposed registration ID | `research-stale-input-launch-1d5fc1e028aa2154fc6005b7dfb2aa51` |
| Registry idempotency key | `research-approve-1d5fc1e028aa2154fc6005b7dfb2aa51` |

#### Exact live-ConPTY credential-staging review

The command would record `approve_launch` with `expectedRevision: 37` and `credentialStaging: true`, using the exact reconstructed candidate run and launch review, proof, expiry, and idempotency key above. The digest uses compact JSON serialization in the field order shown.

```json
{
  "version": 1,
  "candidateDigest": "1d5fc1e028aa2154fc6005b7dfb2aa51c4931b3291f493314630c80722f2695d",
  "launchDigest": "b53f58e369a3604de4c744b0e021476721c16bb65e36a0b00e7716bfaf354606",
  "projectRevision": 28,
  "ledgerRevision": 499,
  "probeRef": "probe:e18ce01953de4a6967536f53218db1a821655f2d961097d5d03be1279df940b5",
  "workspaceRef": "workspace:c433dba2c8fd2c128b4edbb5dac35a292370d3791e582bf2ee92f21eedab7fbe",
  "expiresAt": "2026-12-10T15:11:26.115Z",
  "runId": "research-3d4e127c03a8e6468a99d4ddda4f6243",
  "action": "approve_launch",
  "registryRevision": 37,
  "registrationId": "research-stale-input-launch-1d5fc1e028aa2154fc6005b7dfb2aa51",
  "commandDigest": "a7e0004f1ecb4b08a5138fbcc413c6c7529141770a155e83f9a23d07bb63ce3c"
}
```

> I approve credential-staging review 4c852cf277c5a8c3aa128923f6d45e70365aaa6c803b5cb4d51f86b934a72194 for candidate 1d5fc1e028aa2154fc6005b7dfb2aa51c4931b3291f493314630c80722f2695d and run research-3d4e127c03a8e6468a99d4ddda4f6243, bound to probe probe-f78dd31a-f48b-4304-9fb9-3d9cccb54ae5, at project revision 28, idle ledger revision 499, and registry revision 37, before 2026-12-10T15:11:26.115Z. Record the exact approve_launch grant only. Credential copying and Conditional Start remain separate actions.

The review was computed without writing a staging grant. No credentials were copied and no model turn started.

### December 10 live-ConPTY staging grant and Conditional Start review

The controller recorded owner-approved staging review `4c852cf277c5a8c3aa128923f6d45e70365aaa6c803b5cb4d51f86b934a72194` at `2026-12-10T14:43:39.936Z`. The registered live-ConPTY proof had 27 minutes and 46.185 seconds remaining immediately before the registry write, exceeding the required 15-minute margin. The registry advanced from `37` to `38` with registration `research-stale-input-launch-1d5fc1e028aa2154fc6005b7dfb2aa51`. The grant expires at `2026-12-10T15:11:26.115Z` (`08:11:26.115 America/Denver`).

Readback verified the recorded registration and expiry, reproduced the same candidate, and confirmed project revision `28`, idle ledger `499`, no execution lock, and an absent per-run launch directory. The grant records the owner's staging consent. No login copy or model turn occurred.

#### Exact Conditional Start review

The read-only review SHA-256 is `3b685e3db18bcd2ab80b9ca99d22fd8433f26f59cd52be43ea818c40a05e6280`. Use compact JSON in the field order shown. Conditional Start requires a fresh reconstruction of the same live-ConPTY candidate, the exact registration and proof, the unchanged idle baseline, and a valid expiry. The `start` selector is for the pinned local controller.

```json
{
  "version": 1,
  "candidateDigest": "1d5fc1e028aa2154fc6005b7dfb2aa51c4931b3291f493314630c80722f2695d",
  "launchDigest": "b53f58e369a3604de4c744b0e021476721c16bb65e36a0b00e7716bfaf354606",
  "projectRevision": 28,
  "ledgerRevision": 499,
  "probeRef": "probe:e18ce01953de4a6967536f53218db1a821655f2d961097d5d03be1279df940b5",
  "workspaceRef": "workspace:c433dba2c8fd2c128b4edbb5dac35a292370d3791e582bf2ee92f21eedab7fbe",
  "expiresAt": "2026-12-10T15:11:26.115Z",
  "runId": "research-3d4e127c03a8e6468a99d4ddda4f6243",
  "action": "conditional_start",
  "registryRevision": 38,
  "grantReviewDigest": "4c852cf277c5a8c3aa128923f6d45e70365aaa6c803b5cb4d51f86b934a72194",
  "start": {
    "projectId": "d16fc994a91f31684a2d9818",
    "runId": "research-3d4e127c03a8e6468a99d4ddda4f6243",
    "registrationId": "research-stale-input-launch-1d5fc1e028aa2154fc6005b7dfb2aa51"
  }
}
```

> I approve Conditional Start review 3b685e3db18bcd2ab80b9ca99d22fd8433f26f59cd52be43ea818c40a05e6280 for run research-3d4e127c03a8e6468a99d4ddda4f6243, bound to candidate 1d5fc1e028aa2154fc6005b7dfb2aa51c4931b3291f493314630c80722f2695d and registration research-stale-input-launch-1d5fc1e028aa2154fc6005b7dfb2aa51, at project revision 28, idle ledger revision 499, and registry revision 38, before 2026-12-10T15:11:26.115Z.

### December 10 completed live stale-input Research and vault lesson

The controller revalidated the exact Conditional Start review `3b685e3db18bcd2ab80b9ca99d22fd8433f26f59cd52be43ea818c40a05e6280`, registered proof `probe:e18ce01953de4a6967536f53218db1a821655f2d961097d5d03be1279df940b5`, live ConPTY and executable pins, the three-file seal, and the idle worker before dispatch at `2026-12-10T14:45:54.437Z`. Hermione Research ran one `gpt-6.2-sol` Research turn with `read_files` only. The ledger reserved the run at revision `501`, recorded Start at `502`, completed it at `530` (`2026-12-10T14:46:44.221Z`), and recorded the vault outcome at `531`. Readback verified idle ledger `531`, zero execution worker locks, project revision `28`, registry `38`, and all three source hashes in the sealed workspace.

| Verified field | Value |
| --- | --- |
| Run / task | `research-3d4e127c03a8e6468a99d4ddda4f6243` / `4047cebdfb390912707dde8b` |
| Session | `evidence:83e0190e2f6ebe0b4a00a1ffd9972b197e8e159fdd07515f0c7875da1217dd3b` |
| Native termination receipt | `evidence:14b03d346fc4de875e67b72e7fcc99be31bd371860dfb186acae5ca3aef6d354` |
| Native exit | Confirmed, exit code `0`, zero active processes |
| Proposed Research brief manifest | `manifest:531e87599decae7de2ad4730087de7279df7a1cc536ddd86ba7cdaf74a6b50da` |
| Brief content SHA-256 and size | `23279d656a187ceaeafab9e3e2119aea3f61d1683a9aee78c7ec4f8177d71bf3`, `2928` bytes |
| Bound input manifest | `775204f3aad79088930823501c6c056499e266688a9ff2cb950076bb2ae0f539` |
| Reported usage | `47,822 ms` elapsed, `94,822` tokens, USD unknown |

The private artifact store verified the brief content, producer run, task revision, and input manifest. The broker durably recorded `saved / stale-input`. The new Markdown observation is `Hogwarts Office/Agents/hermione-granger/lessons/learning-85ca6ac941d9600cafbce4e1.md`. Independent broker and filesystem readback verified revision `1`, observation kind, matching run and task, and provenance linking to the native termination receipt above. The Markdown SHA-256 is `1eafcb294a57079af654e6233df1467cdab8e1919094c6535f82d00d52ac0cf0` and the broker record SHA-256 is `4621ebb13a15f258af2ada2792271273deb1065a7f8cc32d2b8d7912131e0ba3`. It was recorded at `2026-12-10T14:46:44.322Z`.

#### Pending exact staged-login cleanup review

At review time the retained per-run login was at `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\launches\research-3d4e127c03a8e6468a99d4ddda4f6243\home\auth.json`. The canonical file identity and owner-and-SYSTEM-only NTFS ACL verified using metadata. Credential contents were never opened. The read-only cleanup review SHA-256 is `077c262a4db4d7a47038496a157bc959ac88bab88f5e52a74719e7969a35387f`.

```json
{
  "version": 1,
  "action": "remove_staged_research_login",
  "runId": "research-3d4e127c03a8e6468a99d4ddda4f6243",
  "runState": "completed",
  "projectRevision": 28,
  "ledgerRevision": 531,
  "registryRevision": 38,
  "registrationId": "research-stale-input-launch-1d5fc1e028aa2154fc6005b7dfb2aa51",
  "launchDigest": "b53f58e369a3604de4c744b0e021476721c16bb65e36a0b00e7716bfaf354606",
  "sessionRef": "evidence:83e0190e2f6ebe0b4a00a1ffd9972b197e8e159fdd07515f0c7875da1217dd3b",
  "terminationEvidenceRef": "evidence:14b03d346fc4de875e67b72e7fcc99be31bd371860dfb186acae5ca3aef6d354",
  "stagedPath": "C:\\Users\\Renelyn\\AppData\\Local\\BejHub-Hogwarts\\launches\\research-3d4e127c03a8e6468a99d4ddda4f6243\\home\\auth.json",
  "stagedFileIdentitySha256": "2a76b8fcc39db6ae7828243c9bd77b52a592ea02fc36937c3da6ec09003733d2",
  "acl": "owner-and-SYSTEM only",
  "credentialContentsRead": false,
  "applicable": true
}
```

> I approve cleanup review 077c262a4db4d7a47038496a157bc959ac88bab88f5e52a74719e7969a35387f at idle ledger revision 531. Revalidate the exact file identity, ACL, native receipt, registry revision 38, and idle worker. Delete only the retained per-run home/auth.json for research-3d4e127c03a8e6468a99d4ddda4f6243. Preserve the primary login, launch directory, Research brief, vault lesson, and all run evidence.

### December 10 approved stale-input staged-login cleanup

At `2026-12-10T14:50:24.400Z`, the controller applied exact cleanup review `077c262a4db4d7a47038496a157bc959ac88bab88f5e52a74719e7969a35387f`. It revalidated the canonical single-link per-run file identity and owner-and-SYSTEM-only NTFS ACL, the exact run evidence, and idle ledger `531` with registry `38`. It unlinked only the reviewed `home/auth.json` and verified the path was absent. It never opened the staged credential contents. The launch directory and the six earlier staged-login files matched their pre-cleanup identity and metadata.

Readback verified the private brief `manifest:531e87599decae7de2ad4730087de7279df7a1cc536ddd86ba7cdaf74a6b50da`, scoped lesson `learning-85ca6ac941d9600cafbce4e1.md` with its original Markdown digest and provenance, and native zero-active receipt `evidence:14b03d346fc4de875e67b72e7fcc99be31bd371860dfb186acae5ca3aef6d354`. Ledger `531` stayed idle with no execution lock, registry `38` remained intact, and project revision stayed `28`. The primary login file metadata matched and a redacted CLI status check confirmed ChatGPT login.

Hub on port `3000` and Secretary on port `8766` retained PIDs `27896` and `23984` and their original process start times. Hub returned HTTP `200` on `/hogwarts`.

### December 10 approved lesson retrieval scope and live-ConPTY probe candidate

The fixed Research launcher now accepts `live-lesson-retrieval` for task `2d0f545514f35ca6dc81071d`, **Hermione lesson retrieval and stale approval invalidation**. The controller reproduced owner-approved scope preview `7a7649eb647313a0c221a11041fa704720a223819f3954ead0219fd839667241` before saving. The task save advanced project revision `28` to `29`. The exact `approve_bound_execution` record advanced it to `30` under approval ID `phase3-live-lesson-scope-744173fe68009453226d4e86` and approval SHA-256 `a126b99ba732db13728f925dd6ce3e85e227cfc45a5ada81c846180e4d864c62`.

| Sealed input | Bytes | SHA-256 |
| --- | ---: | --- |
| `src/hogwarts/vault-memory-broker.ts` | 21,887 | `ff5d31fca102f19bdc630e723c1c4774e3da09016e98523fc4bff31a4ce71449` |
| `src/hogwarts/vault-run-memory.ts` | 6,192 | `7943bcf173d29705a6125e35fe5b5d2b1e88a6fa57cd471efe6992dbd094563c` |
| `tests/hogwarts-vault-memory.test.ts` | 10,185 | `596589e1ec24dd8eb8bc174107890461e361da3dd4530160823aed883f022364` |

The exact manifest `manifest:744173fe68009453226d4e86fcaeb580dd2400248e72a6123cb8bab26724f8d5` and workspace `workspace:0ec02a0b7bd71910d4a3ef3820352e3e09b5ca0c60317a9a5d7abc3c1be12e2a` verified. The read-only broker selected `learning-85ca6ac941d9600cafbce4e1.md` as the single prior lesson. Context SHA-256 `8b3507d39bc9f17705c976e0187a66cc25f528f4313d807d7387e4381f4a4968` matches the scope preview. Only the fixed lesson summary is eligible for prompt injection. The live retrieval acceptance and broader Phase 3 gate remain open.

| Candidate binding | Verified value |
| --- | --- |
| Candidate SHA-256 | `b63739233ff17c25051b468ea8f6ee093cfcc916cf7b09193e70ae20f5a252ee` |
| Run ID | `research-62182799a832cf4bcb1ada6654b423ee` |
| Launch manifest SHA-256 | `b6f300f1c75e854a7ad20e97291f6188f299b69a2b4cc96e27f0f307ede835e4` |
| Controller pin SHA-256 (71 files) | `3a37a0a680b97dcf7f57525dcfe61fc6991e408eedfd18be163d0d9bf7647be6` |
| CLI and executable SHA-256 | `codex-cli 0.174.0-alpha.17` · `c1ef067ded4f73a84d01bef762949b2003e0d69a12d08397b362b343c199d20a` |
| Terminal mode | `conpty-rpc` |
| Scope expiry UTC | `2026-12-11T15:08:51.309Z` |
| Project / idle ledger / launch registry | `30` / `531` / `38` |

The persisted private candidate reproduced exactly. The Controller pin test, both TypeScript source checks, and the three focused checks passed. Windows `npm test` passed 588 of 590 tests, including both new retrieval fixtures. An existing runtime assertion and a Development timeout both passed on a serial rerun under the same 120-second deadline. The three approved working-tree files retained their byte sizes and hashes. The six retained historical staged-login files were left in place. No containment proof, staging grant, credential copy, or model turn was created.

#### Separate Step 3 containment approval

> I approve the WinSta0\Default no-model differential containment probe for candidate b63739233ff17c25051b468ea8f6ee093cfcc916cf7b09193e70ae20f5a252ee, run research-62182799a832cf4bcb1ada6654b423ee, at project revision 30, idle ledger 531, and registry revision 38, before 2026-12-11T15:08:51.309Z. This approval covers the probe only.

Run from `WinSta0\Default` only after the exact separate approval and fresh revision and pin checks.

```powershell
Set-Location 'C:\Yan2_Projects\Bej_Hub'
$env:BEJ_HUB_LIVE_CODEX = '1'
$env:BEJ_HUB_LIVE_VAULT = '1'
$exe = 'C:\Program Files\WindowsApps\OpenAI.Codex_26.1201.5006.0_x64__2p2nqsd0c76g0\app\resources\codex.exe'
node --experimental-sqlite --env-file-if-exists=.env --env-file-if-exists=.env.local --import tsx scripts/hogwarts-research-candidate.ts probe --purpose live-lesson-retrieval --loopback-proof differential --executable $exe --reviewed-digest 'b63739233ff17c25051b468ea8f6ee093cfcc916cf7b09193e70ae20f5a252ee'
```

### December 10 live lesson-retrieval containment proof

The owner-approved no-model probe ran once on `WinSta0\Default` for the full saved candidate digest `b63739233ff17c25051b468ea8f6ee093cfcc916cf7b09193e70ae20f5a252ee` and run `research-62182799a832cf4bcb1ada6654b423ee`. Preflight reproduced the live `conpty-rpc` pin, project revision `30`, and reviewed vault context `8b3507d39bc9f17705c976e0187a66cc25f528f4313d807d7387e4381f4a4968` with one prior lesson. The three sealed reads matched manifest `manifest:744173fe68009453226d4e86fcaeb580dd2400248e72a6123cb8bab26724f8d5`. All ten protected roots denied reads and writes, and the attempted sealed-input write was denied.

The primary loopback recorded zero connections. The differential recorded `0 / 1 / 0` with networking off, on, and off. Native receipts confirmed zero active processes for the primary and differential jobs, including the observed descendants. Readback verified the stored evidence hash, canary removal, absence of temporary launch and comparison directories, and no execution worker lock. Two sandbox logs and six CLI bootstrap files were removed. The private proof and synthetic CLI/control records remain.

| Proof binding | Value |
| --- | --- |
| Probe ID | `probe-2a31650d-221a-4552-99d6-ea6f26f759e4` |
| Registered proof | `probe:a1da25dd6a9a76fcfbd0c7aae2c8acb038d388a1af9f64c8ab3e3d3fa3f57a6c` |
| Native evidence reference | `evidence:e33d1e193d5c6e7c0f06fc53f017de23115368a756db562354a8a7f9026c3ced` |
| Observed UTC / registered UTC | `2026-12-10T15:12:39.145Z` / `2026-12-10T15:12:44.354Z` |
| Project / idle ledger / registry | `30` / `531` / `39` |
| Proof and proposed grant expiry UTC | `2026-12-10T15:42:39.145Z` |
| Staging review SHA-256 | `e9233220a0f4a7978a9b638aa683b1c83e1818a6890c0411a8971222a35689eb` |
| Parsed registry command SHA-256 | `2e56cddc8ce5b75ffc34d5a9740a28ad1f11b6551cf71e8341b9b0082d43bbc6` |
| Proposed registration ID | `research-live-lesson-launch-b63739233ff17c25051b468ea8f6ee09` |
| Registry idempotency key | `research-approve-b63739233ff17c25051b468ea8f6ee09` |

#### Exact pending lesson-retrieval credential-staging review

The read-only `approve_launch` command uses `expectedRevision: 39`, `credentialStaging: true`, the exact reconstructed candidate run and launch review, and the proof, registration ID, idempotency key, and expiry above. The review hash uses compact JSON serialization in the field order shown.

```json
{
  "version": 1,
  "candidateDigest": "b63739233ff17c25051b468ea8f6ee093cfcc916cf7b09193e70ae20f5a252ee",
  "launchDigest": "b6f300f1c75e854a7ad20e97291f6188f299b69a2b4cc96e27f0f307ede835e4",
  "projectRevision": 30,
  "ledgerRevision": 531,
  "probeRef": "probe:a1da25dd6a9a76fcfbd0c7aae2c8acb038d388a1af9f64c8ab3e3d3fa3f57a6c",
  "workspaceRef": "workspace:0ec02a0b7bd71910d4a3ef3820352e3e09b5ca0c60317a9a5d7abc3c1be12e2a",
  "expiresAt": "2026-12-10T15:42:39.145Z",
  "runId": "research-62182799a832cf4bcb1ada6654b423ee",
  "action": "approve_launch",
  "registryRevision": 39,
  "registrationId": "research-live-lesson-launch-b63739233ff17c25051b468ea8f6ee09",
  "commandDigest": "2e56cddc8ce5b75ffc34d5a9740a28ad1f11b6551cf71e8341b9b0082d43bbc6"
}
```

> I approve credential-staging review e9233220a0f4a7978a9b638aa683b1c83e1818a6890c0411a8971222a35689eb for candidate b63739233ff17c25051b468ea8f6ee093cfcc916cf7b09193e70ae20f5a252ee and run research-62182799a832cf4bcb1ada6654b423ee, bound to probe probe-2a31650d-221a-4552-99d6-ea6f26f759e4, at project revision 30, idle ledger revision 531, and registry revision 39, before 2026-12-10T15:42:39.145Z. Record only the exact approve_launch grant.

This preview recorded no staging grant. No credentials were copied and no model turn started.

### December 10 lesson-retrieval staging grant and Conditional Start review

The controller recorded the exact owner-approved `approve_launch` command SHA-256 `2e56cddc8ce5b75ffc34d5a9740a28ad1f11b6551cf71e8341b9b0082d43bbc6` at `2026-12-10T15:16:05.359Z`. At the final clock check, the proof had `26 minutes 33.792 seconds` remaining. Registry revision `40` contains registration `research-live-lesson-launch-b63739233ff17c25051b468ea8f6ee09` bound to `probe:a1da25dd6a9a76fcfbd0c7aae2c8acb038d388a1af9f64c8ab3e3d3fa3f57a6c`, with expiry `2026-12-10T15:42:39.145Z` (`08:42:39.145 America/Denver`).

Readback revalidated the exact grant and the live `conpty-rpc` candidate with one reviewed lesson and context SHA-256 `8b3507d39bc9f17705c976e0187a66cc25f528f4313d807d7387e4381f4a4968`. Project revision `30`, idle ledger `531`, and the absent worker lock were unchanged. The per-run launch directory remained absent. No login copy or model turn occurred.

#### Exact pending lesson-retrieval Conditional Start review

The read-only review SHA-256 is `2185c8322abd812c7d4cbecc62ed8586c338a35e6721d0a1806cc6829ef1c0cf`. The digest uses compact JSON in the field order shown. The selector is for the pinned local controller. A separate owner approval and current proof, grant, scope, and idle checks are required before a single live Research turn.

```json
{
  "version": 1,
  "candidateDigest": "b63739233ff17c25051b468ea8f6ee093cfcc916cf7b09193e70ae20f5a252ee",
  "launchDigest": "b6f300f1c75e854a7ad20e97291f6188f299b69a2b4cc96e27f0f307ede835e4",
  "projectRevision": 30,
  "ledgerRevision": 531,
  "probeRef": "probe:a1da25dd6a9a76fcfbd0c7aae2c8acb038d388a1af9f64c8ab3e3d3fa3f57a6c",
  "workspaceRef": "workspace:0ec02a0b7bd71910d4a3ef3820352e3e09b5ca0c60317a9a5d7abc3c1be12e2a",
  "expiresAt": "2026-12-10T15:42:39.145Z",
  "runId": "research-62182799a832cf4bcb1ada6654b423ee",
  "action": "conditional_start",
  "registryRevision": 40,
  "grantReviewDigest": "e9233220a0f4a7978a9b638aa683b1c83e1818a6890c0411a8971222a35689eb",
  "start": {
    "projectId": "d16fc994a91f31684a2d9818",
    "runId": "research-62182799a832cf4bcb1ada6654b423ee",
    "registrationId": "research-live-lesson-launch-b63739233ff17c25051b468ea8f6ee09"
  }
}
```

> I approve Conditional Start review 2185c8322abd812c7d4cbecc62ed8586c338a35e6721d0a1806cc6829ef1c0cf for run research-62182799a832cf4bcb1ada6654b423ee, bound to candidate b63739233ff17c25051b468ea8f6ee093cfcc916cf7b09193e70ae20f5a252ee and registration research-live-lesson-launch-b63739233ff17c25051b468ea8f6ee09, at project revision 30, idle ledger revision 531, and registry revision 40, before 2026-12-10T15:42:39.145Z.

### December 10 live lesson-retrieval settlement

One approved live `conpty-rpc` turn was dispatched at `2026-12-10T15:18:42.783Z` for run `research-62182799a832cf4bcb1ada6654b423ee` using registration `research-live-lesson-launch-b63739233ff17c25051b468ea8f6ee09` from the exact Start review. Hermione Research used `gpt-6.2-sol` with `read_files` only. Ledger `561` recorded completion and `562` recorded the broker outcome. Ledger `562` is idle with no worker lock. Project `30` and registry `40` stayed unchanged.

- Native receipt `evidence:85cbf70f6962ec47d22d470b803780d218e65c62d9df37d3511a185e0522fdf3` verified exit code `0` and zero active processes.
- Private brief `manifest:2958dceea5223645f075a41b750b9688e9b73733ffa4ca5ca2616191ef296cd2` verified against the three-file seal, exact producer run, and task. The proposed brief is `3518` bytes with SHA-256 `38e1f833be05d5a21b0bdc65317191f97bf74a226dfd8e73deac42862d2c62b1`.
- The live launch bound one reviewed lesson under context SHA-256 `8b3507d39bc9f17705c976e0187a66cc25f528f4313d807d7387e4381f4a4968`. Private brief readback found the lesson's root cause, revision-binding fix, and refusal check in the discussion, with no explicit lesson citation.
- The broker recorded `deduplicated / stale-input`. Independent readback verified that `learning-85ca6ac941d9600cafbce4e1.md` retained its original revision, provenance, and SHA-256. Combined with the earlier positive append, this verifies the live lesson-context and append-only settlement check.

#### Pending exact lesson-retrieval staged-login cleanup review

The retained file is `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\launches\research-62182799a832cf4bcb1ada6654b423ee\home\auth.json` with an owner-and-SYSTEM-only NTFS ACL. Metadata-only review SHA-256 `3ccc060e868316fe7a9d8b9e6b89dccd536449f39b1752cdb0532b8859326fa3` is bound to idle ledger `562` and registry `40`. Credential contents were not opened and the file remains in place.

```json
{
  "version": 1,
  "action": "remove_staged_research_login",
  "runId": "research-62182799a832cf4bcb1ada6654b423ee",
  "runState": "completed",
  "projectRevision": 30,
  "ledgerRevision": 562,
  "registryRevision": 40,
  "registrationId": "research-live-lesson-launch-b63739233ff17c25051b468ea8f6ee09",
  "launchDigest": "b6f300f1c75e854a7ad20e97291f6188f299b69a2b4cc96e27f0f307ede835e4",
  "sessionRef": "evidence:7e344658dfed466426261d68eb3e55aa806a498ff93b9576b3e764714a95c85d",
  "terminationEvidenceRef": "evidence:85cbf70f6962ec47d22d470b803780d218e65c62d9df37d3511a185e0522fdf3",
  "stagedPath": "C:\\Users\\Renelyn\\AppData\\Local\\BejHub-Hogwarts\\launches\\research-62182799a832cf4bcb1ada6654b423ee\\home\\auth.json",
  "stagedFileIdentitySha256": "56c143d9c57c2d240f6325991e5978be5a26d203001bd4d8f66e40ae28ac1721",
  "acl": "owner-and-SYSTEM only",
  "credentialContentsRead": false,
  "applicable": true
}
```

### December 10 approved lesson-retrieval staged-login cleanup

At `2026-12-10 19:38:40 MST` (`2026-12-11T02:38:40.794Z`), applied owner-approved review `3ccc060e868316fe7a9d8b9e6b89dccd536449f39b1752cdb0532b8859326fa3` for `research-62182799a832cf4bcb1ada6654b423ee`. Revalidated the canonical per-run `home/auth.json`, owner-and-SYSTEM-only NTFS ACL, and reviewed file identity `56c143d9c57c2d240f6325991e5978be5a26d203001bd4d8f66e40ae28ac1721` before unlinking that single file. Verification used file metadata and ACLs. The launch directory, primary Codex login metadata, and all six older retained copies were preserved. The CLI confirmed the primary ChatGPT login remains active.

Readback verified project revision `30`, registry `40`, and idle ledger `562` with no reservation or execution lock. The sealed brief (`manifest:2958dceea5223645f075a41b750b9688e9b73733ffa4ca5ca2616191ef296cd2`, 3,518 bytes), original `learning-85ca6ac941d9600cafbce4e1.md` observation, and native receipt `evidence:85cbf70f6962ec47d22d470b803780d218e65c62d9df37d3511a185e0522fdf3` reverified. The receipt confirms zero active processes and exit code 0. Hub PID `21440` and Secretary PID `12764` retained their start times and listeners throughout cleanup. Hub `/hogwarts` returned HTTP 200.

### December 10 Phase 3 release exit verification

**Live vault boundary.** With the existing `C:\Users\Renelyn\Documents\Bej Hub` broker, Hermione’s authorized project grant could read and find `learning-85ca6ac941d9600cafbce4e1.md`. Harry’s cross-agent read and attempted write both returned `403`. A Hermione grant for a different project returned `404` for both read and update of the existing lesson ID. Neither unauthorized grant found the lesson in scoped search. The lesson directory inventory matched before and after, and the original Markdown SHA-256 remained `1eafcb294a57079af654e6233df1467cdab8e1919094c6535f82d00d52ac0cf0`.

**Research → Development inbox.** On December 10 at 19:50 MST (`2026-12-11T02:50:01.739Z`), recorded source event `561` for `research-62182799a832cf4bcb1ada6654b423ee` using exact review `96cae76baf33ade3259598565913d0b03782989b8e5ca9f012c8a178e7cdb4d7`. Inbox readback and idempotent replay returned the same receipt.

| Binding | Verified value |
| --- | --- |
| Inbox event | `e768ffe744034e1572531aa348c32317dba4668106762634a3feea692b7f9aca` |
| Correlation ID | `research-request-62182799a832cf4bcb1ada66` |
| Causation ID | `f628ae647f1aee2f277d2e63031521e4e7ea9ee6f253ab4315916c862c76ee81` |
| Research brief | `manifest:2958dceea5223645f075a41b750b9688e9b73733ffa4ca5ca2616191ef296cd2` |
| Native zero-active receipt | `evidence:85cbf70f6962ec47d22d470b803780d218e65c62d9df37d3511a185e0522fdf3` |
| Acknowledgment preview | `a35d83c4a75f3452cb966cba5aa90d0761994213dcdce8dfcd56a6526b2969d7` |

The owner’s Development review inbox received the handoff. The acknowledgment remains a preview. The linked Research run’s ledger event `562` records `deduplicated / stale-input`. This check did not dispatch Development work.

**Live vault invalidation with isolated runtime state.** Created an owner-approved disposable project (`9802e101b9d11d414aa5f65b`), task (`68b72a56b29bd9eded675302`), and live Markdown lesson (`learning-e83e90f6966bd415dea0be2e`) using the real roster and vault broker. The project journal and execution ledger were isolated, and approval used the test runtime’s exact-review callback with a synthetic launch identity. Ordinary Windows temp ancestry was refused. The retry used a newly created owner-only directory under the verified private launch parent.

- The scoped search found lesson version `1`. The runtime review `9525cb52115e076f1e91d4d9eb9b2cf6e2ee3b3aa6c5cf4ee27d52c622366286` bound context `115609c0f636012b503bf81f2e539507b0c6ce1121b0a5e5de9c54efbc5f6bcf` to record digest `c92a873a2c07da982b2154d252edb6c54ba224eee3a8d55f8d1321eb67b6068d`.
- Version-bound undo appended a version `2` tombstone (`12cf3b91a92a9898d33758f9e39e4d7ca522b5251599c2f8a4afa371a15929ef`) linked to version `1`. The base Markdown bytes retained SHA-256 `4f92fd481f0f443bd300cb69480681d22a6e7bcc9f3bf2f679df135f8eba7919`. Scoped search returned zero matches and the direct scoped read returned `404`.
- A fresh review succeeded with empty context `4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945`. All other manifest bindings matched. Replaying the original runtime review and invoking its guarded execute entry both returned `403` from the vault-context check. The isolated ledger stayed at revision `0`, with zero reservations, credential copies, or process starts.
- Removed only the identity-checked disposable base note and tombstone and the isolated project/runtime directory. Hermione’s original lesson and directory inventory reverified. The production registry remained at `40`, and production ledger `562` remained idle with no worker lock.

### December 6 Manila overnight slot preflight

Fresh Secretary SQLite backup `Bej-Secretary/.bej-local/backups/phase-one-overnight-pretest-20261206T011414195390Z/state.sqlite3` passed `PRAGMA integrity_check`. SHA-256 `2666cbdba762f8a26d7557c15bbdcdf8741789ac736087d723a97377461caca6`. The read-only planner preview rejected a locked routine `23:30–23:35` Manila block for December 6 because personal availability ends at `22:00`. The bridge arms by saved plan and selected channel. No valid single-item plan or reminder was created, and existing plans, tasks, and calendar blocks were left in place.

### December 12 sequence-3 live heartbeat and exact replay

- The existing Windows User signing key passed the 64-hex-character check. Hub restarted on `127.0.0.1:3000` as PID `13692` on build `mmuOxlEyfdFXZQnuLtXH1`. Secretary stayed on PID `2440`. The signed preview reported `writes: 0`, sequence `3`, open admission, and no active run at ledger `562`.
- A paired same-origin signed request for `bej-laptop-01` returned HTTP `200`, `ok: true`, and `online`. Operator projected the persisted last contact `2026-12-12T02:07:17.149Z` at ledger `562`. The saved record identified the laptop and sequence. This deployed build's Operator projection exposed last contact and health.
- Reposting the identical serialized packet returned HTTP `409` for the replayed sequence. Operator kept the same last contact. The file stayed at sequence `3`, SHA-256 `95f101c23a5d28eb1d4e80270959e2b769761c274a2b41b8fcb006c67e2cae7f` and mtime `2026-12-12T02:07:18.073Z`. After revocation, both private GET endpoints refused the verification session with HTTP `401` and `Cache-Control: private, no-store`.
- After HUD promotion, authenticated Operator returned sequence `3`, laptop `bej-laptop-01`, and the same last contact on build `eHBLDw-8uCZZpW4qtEci7`. The projection had aged to `offline`. Reverification used a temporary session that was revoked and sent zero new heartbeats. Idle ledger `562`, `no_lock`, registry `40`, Secretary PID `2440`, and the Discord reader lock fingerprint and mtime matched the pre-promotion checks.

### December 12 read-only Discord reader recovery

- Task Scheduler started `BejHub-HogwartsReadonly` at `2026-12-12T03:04:15Z`. PID `8252` was absent before startup. Native stale-lock recovery archived the original bytes as `worker.lock.orphaned-8252-2026-12-12T03-04-20.171Z-849dc170-e818-48a2-8ad4-8137147e1251`, with matching SHA-256 `45c95daf871d4e9c4b4cef19fdb56a3c601912203d023a3cb65977a28b44c8c8`.
- The task reached `Running` with `LastTaskResult = 267009` and one live reader, PID `21264`, holding the active lock. A new read-only Gateway-ready entry appeared at `2026-12-12T03:04:22.1884572Z`, with two established TCP connections on remote port `443` and no new stderr entries. Outbound delivery was disabled and the outbox fingerprint matched. The verification performed `discordWrites: 0`, including zero messages, threads, reactions, slash-command writes, or test interactions.
- Hub PID `5968` served build `eHBLDw-8uCZZpW4qtEci7` with HTTP `200` on `/hogwarts`. Anonymous heartbeat and Operator reads returned HTTP `401` with `private, no-store`. Secretary remained PID `2440`, the ledger remained idle at `562` with `no_lock`, and registry remained `40`. Heartbeat sequence `3` preserved last contact `2026-12-12T02:07:17.149Z`, file hash, and mtime.

### December 12 hidden Discord reader action and Hub tray

- Updated the installed reader task action to the GUI `wscript.exe` wrapper. Its current instance remained `Running` at PID `21264`, with Task Scheduler result `267009`, the same process start and lock hash, and an established HTTPS connection. The new action takes effect on the next launch. The supervisor's no-console child, diagnostic filtering, and exit-code propagation passed an offline fixture. Verification performed `discordWrites: 0`.
- Reloaded only the tray from PID `11220` to `13520`. Explorer displayed `Bej Hub | Hub: online | Discord: online` (39 characters). The desktop showed zero visible classic console windows. The Hub tray tile showed the beige logo and gold sparkle, distinct from Secretary's green **b**. The served favicon matched `app/favicon.ico` byte for byte, and tray CheckOnly loaded its 16 px and 32 px frames.
- Core TypeScript, 34 Discord and startup tests, PowerShell 5.1 syntax, and both Startup and tray CheckOnly passed. Hub PID `5968` on `eHBLDw-8uCZZpW4qtEci7`, Secretary PID `2440`, idle ledger `562` with `no_lock`, registry `40`, and sequence-3 last contact `2026-12-12T02:07:17.149Z` with its file hash and mtime were preserved.

### December 12 heartbeat replay regression Research scope preview

Checklist §3 already has positive append evidence. The December 6 tool-format run recorded `no_insight`. The December 10 stale-input run created a provenance-bound observation, and the subsequent lesson-retrieval run incorporated it and recorded `deduplicated / stale-input`. This proposal targets a new `regression-check` observation. It leaves the existing checklist acceptance in place.

Project `d16fc994a91f31684a2d9818` is at revision `30`. Proposed task `507b5b81e3244b70793b4d3c`, **Regression oracle for heartbeat replay and reconnect delivery**, is unsaved. The in-memory collision check found no matching task ID or title among 11 project tasks and no exact file-set match among 15 same-project run scopes and 9 saved bound scopes. The model is `gpt-6.2-sol` with `read_files` only and reference-default observational budgeting. Hard stopping and all three explicit limit switches are off. The numeric fields below are compatibility values.

| Selected repository file | Bytes | SHA-256 |
| --- | ---: | --- |
| `src/hogwarts/action-approval.ts` | 6,676 | `36cd38958266ceb28af1f0087f569f39061facd28eb9d0945757dcd006eb5c94` |
| `src/hogwarts/quiet-hours.ts` | 2,704 | `093f13ca2fe47515271cb26628b2c67b1d812154504919929bbec7def4077448` |
| `src/hogwarts/remote-heartbeat.ts` | 9,302 | `7899d7933575fb30d37139a1015b47788599e0b445fd379cb4deae54c294ebc8` |

The controller's read-only input collection and re-verification passed size, canonical paths, file identity, link, and protected-vault checks. The three files cover heartbeat replay and monotonic sequence at `recordVerifiedHeartbeat`, catch-up deferral and epoch deduplication at `buildReconnectCatchupSummary`, and exact replay of a consumed action at `consumeActionApproval`.

- Scope preview SHA-256 `dc18f698b2a0f0ecb443438c5226b4b13469b22a153940ed32f8e22aae64d141`. This is the digest of the in-memory review bundle of current revisions, exact commands, manifest/workspace, and broker review.
- Input manifest SHA-256 `da6f4f61fa927ca793bfc8d59dc512f42110e7c2c2f58429683a86389e56283b`.
- Derived workspace `workspace:16163a3a8741a4bc83eac769db4cfce01ccb7e3b13a76e75fd0aed473bdfd400` is a computed reference. The filesystem seal has not been published.
- Task binding SHA-256 `2cb677a1a59b345a48896269bb207987c513838be2c97d5fb3fb6f5d53a8bd22` and policy binding SHA-256 `9da7148ba1805b88d44cc67834525d406f664f3f37a4a84ade76e1d5a76cd3ac`.

The runtime Research role `hermione-research` maps to `hermione-granger`. The only reviewed lesson namespace is `Hogwarts Office/Agents/hermione-granger/lessons/` under the configured vault. Broker grant SHA-256 `920b00f28b328aec53e721e6b5a7c96952ac545181b254ea8bf27c430e9256ce` and context SHA-256 `8b3507d39bc9f17705c976e0187a66cc25f528f4313d807d7387e4381f4a4968` bind one existing scoped lesson. The read-only duplicate check found neither the target `learning-3dd64a743557ad987fdcf324.md` nor a versioned history for that ID, and no active scoped observation with the target fixed summary. The grant review used the real roster and an explicitly supplied read-only root because live vault writes were disabled in the preview environment.

A successful future completion requires a proposed `research_brief`, durable settlement with an evidence reference, and revalidated launch and vault grants. The current automated broker writes only fixed-summary `observation` records and records run, task, project, evidence, timestamp, and namespace. It keeps the first record for a project and lesson code even when that record has been forgotten. The parser reads the first 16,384 characters. A stale-input vocabulary match takes precedence over the `regression-check` match, which needs `regression` plus a recognized fix or verification verb. The proposed brief asks for source-grounded replay assertions and tells the model to label any unrun check as proposed. A local text-only classifier check selected `regression-check`. Future acceptance requires `saved / regression-check` plus independent provenance readback.

**Pending owner approval.** Approve scope review `dc18f698b2a0f0ecb443438c5226b4b13469b22a153940ed32f8e22aae64d141` at project revision `30` for task `507b5b81e3244b70793b4d3c` and manifest `da6f4f61fa927ca793bfc8d59dc512f42110e7c2c2f58429683a86389e56283b`. The exact project requests below apply only after explicit consent. Each uses same-origin owner authentication with `POST /api/hogwarts/projects` and `Content-Type: application/json`.

**Create the reviewed task at revision 30**

`Idempotency-Key: phase3-reconnect-replay-regression-v1`

```json
{
  "expectedRevision": 30,
  "action": "create_task",
  "projectId": "d16fc994a91f31684a2d9818",
  "title": "Regression oracle for heartbeat replay and reconnect delivery",
  "brief": "Read only the three selected TypeScript files. Trace how a signed heartbeat is accepted once, how Manila quiet hours and reconnect epochs control catch-up, and how an exact owner action receipt prevents repeat application. Cite the relevant functions and source lines. Explain one regression a successful smoke check could miss, then describe how to reproduce it with disposable inputs and what result would verify the fix. Use mismatch or superseded for invalid inputs. Separate source analysis from tests actually run. Do not write files, run commands, open other paths, or contact external services.",
  "acceptance": "Return one proposed research_brief with a root cause, fix pattern, and verification rule for duplicate delivery or overwrite. Include source path and line evidence. The proposed regression check should distinguish a successful initial result from refusal of the identical replay and preservation of the first durable receipt. Clearly label the check as proposed."
}
```

**Approve the bound inputs after task creation advances the journal to revision 31**

`Idempotency-Key: phase3-reconnect-scope-da6f4f61fa927ca793bfc8d5`

```json
{
  "expectedRevision": 31,
  "action": "approve_bound_execution",
  "projectId": "d16fc994a91f31684a2d9818",
  "taskId": "507b5b81e3244b70793b4d3c",
  "policy": {
    "budgetControl": {
      "mode": "observational",
      "hardStop": false,
      "limits": {
        "time": false,
        "tokens": false,
        "cost": false
      }
    },
    "model": "gpt-6.2-sol",
    "allowedPaths": [
      "src/hogwarts/remote-heartbeat.ts",
      "src/hogwarts/quiet-hours.ts",
      "src/hogwarts/action-approval.ts"
    ],
    "tools": [
      "read_files"
    ],
    "maxMinutes": 30,
    "tokenBudget": 100000,
    "maxCostUsd": 0
  },
  "inputManifestDigest": "da6f4f61fa927ca793bfc8d59dc512f42110e7c2c2f58429683a86389e56283b"
}
```

Both commands were schema-checked and simulated through pure in-memory transitions (`30 → 31 → 32`). Reproduce the manifest immediately before applying the second command. The fixed Research candidate allowlist lacks this purpose, so runnable candidate support requires a separate implementation review. If that support is approved, separately review the workspace seal, native containment candidate, staging grant, and conditional Start. Live vault authorization must also be rechecked in the launch environment.

Read-only checks preserved project revision `30`, idle ledger `562` with `no_lock`, registry `40`, vault scope inventory, Hub PID `5968` on build `eHBLDw-8uCZZpW4qtEci7`, Secretary PID `2440`, and heartbeat sequence `3` at `2026-12-12T02:07:17.149Z`. Normal SQLite read-only access can touch shared-memory bookkeeping. The final comparison used immutable reads after checking for nonempty journals, with identical before/after metadata. No application records or vault files were changed. On final inspection, Discord's task was `Ready` with result `0xC000013A` and its lock still named absent PID `21264`. Verification did not start the reader or change its lock.

### December 12 hidden Discord recovery and reconnect Research launcher

- Started only the reviewed `BejHub-HogwartsReadonly` task. It archived dead PID `21264`'s lock as `worker.lock.orphaned-21264-2026-12-12T03-29-26.988Z-d05c53df-01e8-44b2-bec6-4cf1bf8b72af` with matching SHA-256 `fb5745e1294d7ebba47b9dfee621b9c430ec7e123fb15e2df76994d9c518123a`. Task Scheduler reported `Running` and `267009`. A single reader PID `14196` holds the new lock, with parent `powershell.exe` and GUI ancestor `wscript.exe`. The reader's window handle was zero, and desktop enumeration found zero visible classic console windows. A fresh read-only Gateway-ready entry was logged at `2026-12-12T03:29:29.4159170Z` and the process retained an established HTTPS connection. Verification performed `discordWrites: 0`.
- The fixed native CLI accepts `--purpose reconnect-replay-regression --loopback-proof differential` for the reviewed three files and task `507b5b81e3244b70793b4d3c`. It binds the reviewed vault context and names `regression-check` as the observation target. Settlement still depends on the runtime observing an eligible lesson. The disposable candidate uses its own root-bound manifest and verified the same three source byte hashes. It refused altered inputs and a revoked approval. The CLI reads the source checkout, so candidate preparation after separate authorization does not require a Hub build or promotion.
- All 22 focused Research runtime and launch tests and all three selected scope, candidate, and controller-pin tests passed. Controller pin SHA-256 `d8d79c838b531c94ffdc166e67676269ed781820bfe40e2f1674e524a34a7a30` covers 71 files. Core TypeScript passed. The direct web check reported unresolved generated imports in the live `.next` directory. An equivalent web check passed against fresh isolated route types. Live build files were preserved.
- The immutable re-preview reproduced scope SHA-256 `dc18f698b2a0f0ecb443438c5226b4b13469b22a153940ed32f8e22aae64d141` and manifest SHA-256 `da6f4f61fa927ca793bfc8d59dc512f42110e7c2c2f58429683a86389e56283b`. Project `30`, idle ledger `562` with `no_lock`, registry `40`, scoped vault inventory, Hub PID `5968` and build `eHBLDw-8uCZZpW4qtEci7`, Secretary PID `2440`, and heartbeat sequence `3` with last contact `2026-12-12T02:07:17.149Z` were preserved. Scope consent is still pending. No live task, approval, seal, probe, staging, or model turn was created.

### December 12 saved reconnect replay scope and pending probe

The owner-approved scope `dc18f698b2a0f0ecb443438c5226b4b13469b22a153940ed32f8e22aae64d141` reproduced at project revision `30`. The exact commands created task `507b5b81e3244b70793b4d3c` at revision `31` and recorded the bound approval at revision `32`. Approval `phase3-reconnect-scope-da6f4f61fa927ca793bfc8d5` has SHA-256 `9215ab30323c71af7a4c0e787e822e68bbd21c8c7a26262ca575cedd023708b2` and expires `2026-12-13T04:04:26.052Z` (`2026-12-13 12:04:26.052` UTC+08:00).

The published workspace `workspace:16163a3a8741a4bc83eac769db4cfce01ccb7e3b13a76e75fd0aed473bdfd400` passed readback against manifest `da6f4f61fa927ca793bfc8d59dc512f42110e7c2c2f58429683a86389e56283b`. All three source hashes matched. Two read-only assemblies on `WinSta0\Default` produced the same candidate and bound `conpty-rpc`, the `regression-check` observation target, and the approved context with one prior lesson.

| Binding | Verified value |
| --- | --- |
| Candidate SHA-256 | `6a6e36df924aca5371f1ebb37a05b2f584b31bb09b6172cf1cbfaed73a8be107` |
| Run | `research-f9d5807edec9af93eff9c9e546247283` |
| Launch review SHA-256 | `869ff72c6f6a6d08fc463c8c927a40a790460369a59ede9332a106267e48485f` |
| Controller pin SHA-256 (71 files) | `d8d79c838b531c94ffdc166e67676269ed781820bfe40e2f1674e524a34a7a30` |
| Codex 26.1209.2770.0 executable SHA-256 | `c30054e1e11e6362f1f4f30ae50b0100cfc37fc5c5ff47a81ba541532fbbd8ef` |
| Configuration SHA-256 | `59943079a37f7f5253dfb835431b84eb45f0cb05767375316653633fafbc1144` |
| Launch ancestry SHA-256 | `f355776d9843f8599a4960cfc2729277cee360bb59bf422aab2b28bae106b28c` |
| Protected-root list SHA-256 | `8616cf1d0d4627d265b6e62247ec628bad51d1c24fc9c280c4cb78afd9981408` |
| Vault grant SHA-256 | `920b00f28b328aec53e721e6b5a7c96952ac545181b254ea8bf27c430e9256ce` |
| Reviewed vault context SHA-256 | `8b3507d39bc9f17705c976e0187a66cc25f528f4313d807d7387e4381f4a4968` |

Hub PID `5968` remained on build `eHBLDw-8uCZZpW4qtEci7`. Secretary PID `2440` and Discord reader PID `14196` remained live. Verification performed `discordWrites: 0`. Ledger `562` stayed idle with `no_lock`, registry `40` was unchanged, and the scoped vault inventory and sequence-3 heartbeat retained their baseline. The heartbeat last contact stayed at `2026-12-12T02:07:17.149Z`. No probe, credential staging, or model turn took place.

**Pending owner approval.** Approve candidate `6a6e36df924aca5371f1ebb37a05b2f584b31bb09b6172cf1cbfaed73a8be107` for the `WinSta0\Default` no-model differential containment probe for run `research-f9d5807edec9af93eff9c9e546247283` at project revision `32`, idle ledger `562`, and registry `40`. Approval covers temporary canaries across 10 roots, three sealed reads, protected-root and sealed-input write denials, differential loopback, and native zero-active termination and cleanup. Revalidate the pins and expiry before execution.

```powershell
Set-Location 'C:\Yan2_Projects\Bej_Hub'
$env:BEJ_HUB_LIVE_CODEX = '1'
$env:BEJ_HUB_LIVE_VAULT = '1'
$exe = 'C:\Program Files\WindowsApps\OpenAI.Codex_26.1209.2770.0_x64__2p2nqsd0c76g0\app\resources\codex.exe'
node --experimental-sqlite --env-file-if-exists=.env --env-file-if-exists=.env.local --import tsx scripts/hogwarts-research-candidate.ts probe --purpose reconnect-replay-regression --loopback-proof differential --executable $exe --reviewed-digest '6a6e36df924aca5371f1ebb37a05b2f584b31bb09b6172cf1cbfaed73a8be107'
```

### December 12 reconnect replay probe refused at CLI artifact verification

Ran the exact owner-approved no-model probe once from `WinSta0\Default` for candidate `6a6e36df924aca5371f1ebb37a05b2f584b31bb09b6172cf1cbfaed73a8be107` and run `research-f9d5807edec9af93eff9c9e546247283`. Fresh preflight reproduced the executable, controller, configuration, root, seal, and scope pins.

- The worker read all three approved inputs with matching SHA-256 hashes, denied both read and write on all ten canary roots, and denied the sealed-input write. Loopback counts were `0 / 1 / 0` with networking off, on, and off. Native termination was confirmed with zero active processes and the nested descendants were gone.
- The probe failed closed at `verify_cli_artifacts`. Both files named `sandbox.2026-12-12.log` passed the filename check and contained no matches for the secret-marker filter. The pinned record schema rejected one primary and three comparison `MXC filesystem grants` lines. Their diagnostic field structure includes a trailer beyond the expected numeric counters. Readback reported schema and field shapes only.
- All ten temporary canaries and the per-run launch directory were gone. The synthetic comparison directory and unrecognized logs remain in the private failure evidence directory `probe-b66a9a65-f1a3-41fe-89d9-c424f9034bfa`. Artifact cleanup is incomplete. No probe receipt was registered, so registry stayed `40` and neither exact staging nor conditional Start review could be issued. No staging grant was recorded, no credentials were copied, and no model turn started.
- Idle ledger `562` held `no_lock` and project stayed at revision `32`. Hub PID `5968` and build `eHBLDw-8uCZZpW4qtEci7`, Secretary PID `2440`, reader PID `14196`, and sequence-3 heartbeat with last contact `2026-12-12T02:07:17.149Z` retained their baselines. Verification performed `discordWrites: 0`.

Any verifier change requires a freshly pinned candidate and separate probe approval.

### December 12 MXC filesystem log fix and replacement reconnect candidate

The retained `sandbox.2026-12-12.log` files from Codex `26.1209.2770.0` contained four valid MXC filesystem grants records ending in the literal `argv0_deny_prefix=match`. The previous schema accepted integer-valued filesystem fields and rejected this trailer. The revised parser accepts this literal only after the ordered `read`, `write`, and `deny` counters on a `filesystem grants` record. The existing date, UTF-8, secret, filename, ancestry, file identity, and cleanup checks still apply.

The retained evidence confirmed zero active processes, absent recorded descendants, and all ten canaries already absent. Cleanup verified the exact tree, private ACLs, log formats, configuration hash, and file identity before removing 9 synthetic files and 17 empty directories. The per-run launch directory and the comparison directory are absent. The private `failure.json` remains as the audit record with SHA-256 `0e65218e3061708c203884b817af3499535b78ea5ca9609404325430782f44bb`.

The focused Windows launch, producer, and Research runtime suites passed all 32 tests. The final parser and cleanup rerun passed all three cases, and the transitive controller pin check passed. Core TypeScript passed. The web typecheck passed using isolated generated route types because the live build retained stale type imports.

Two read-only assemblies matched with no candidate, approval, or proof writes. Task `507b5b81e3244b70793b4d3c`, the approved manifest `da6f4f61fa927ca793bfc8d59dc512f42110e7c2c2f58429683a86389e56283b`, and one prior reviewed lesson were preserved.

| Replacement binding | Verified value |
| --- | --- |
| Candidate SHA-256 | `b93707027206839a1cbbf565c30a31c1e20ff624c567d99cf2bb1b429c3b24bc` |
| Run | `research-67fc9d0d8f080190510a6b6b8b40872d` |
| Launch review SHA-256 | `e383b54c63c9e7271df7f5a9ae130527abdeabcca5b18e5ca999cfbffdbda5c0` |
| Controller pin SHA-256 (71 files) | `b5cdb13d5c57e1a93d03ed644b916ec863c77b793693408aaf2a028d0b8ca6c6` |
| Executable SHA-256 | `c30054e1e11e6362f1f4f30ae50b0100cfc37fc5c5ff47a81ba541532fbbd8ef` |
| Configuration SHA-256 | `93c5f74dd413ac81a5f1c9711d7c24cc0ced073bb1ab669fa3df584c5eef444b` |
| Root-list SHA-256 | `8616cf1d0d4627d265b6e62247ec628bad51d1c24fc9c280c4cb78afd9981408` |
| Vault context SHA-256 | `8b3507d39bc9f17705c976e0187a66cc25f528f4313d807d7387e4381f4a4968` |
| Scope expiry | `2026-12-13T04:04:26.052Z` (`2026-12-13 12:04:26.052` UTC+08:00) |

Project revision `32`, idle ledger `562` with `no_lock`, registry `40`, Hub PID `5968` on build `eHBLDw-8uCZZpW4qtEci7`, Secretary PID `2440`, Discord reader PID `14196`, and heartbeat sequence `3` at `2026-12-12T02:07:17.149Z` remained intact. Verification performed `discordWrites: 0`. No live probe, credential staging, grant, or model turn occurred.

**Pending owner approval.** Approve only the exact no-model differential probe for candidate `b93707027206839a1cbbf565c30a31c1e20ff624c567d99cf2bb1b429c3b24bc` and run `research-67fc9d0d8f080190510a6b6b8b40872d` at project revision `32`, idle ledger `562`, and registry `40`. Run from `WinSta0\Default` after fresh pin and expiry checks.

```powershell
Set-Location 'C:\Yan2_Projects\Bej_Hub'
$env:BEJ_HUB_LIVE_CODEX = '1'
$env:BEJ_HUB_LIVE_VAULT = '1'
$exe = 'C:\Program Files\WindowsApps\OpenAI.Codex_26.1209.2770.0_x64__2p2nqsd0c76g0\app\resources\codex.exe'
node --experimental-sqlite --env-file-if-exists=.env --env-file-if-exists=.env.local --import tsx scripts/hogwarts-research-candidate.ts probe --purpose reconnect-replay-regression --loopback-proof differential --executable $exe --reviewed-digest 'b93707027206839a1cbbf565c30a31c1e20ff624c567d99cf2bb1b429c3b24bc'
```

### December 12 replacement reconnect probe and launch reviews

The exact owner-approved candidate `b93707027206839a1cbbf565c30a31c1e20ff624c567d99cf2bb1b429c3b24bc` ran once on `WinSta0\Default` for `research-67fc9d0d8f080190510a6b6b8b40872d`. The native probe matched all three sealed source hashes in manifest `da6f4f61fa927ca793bfc8d59dc512f42110e7c2c2f58429683a86389e56283b`, denied reads and writes across all ten protected roots, and denied the sealed-input write. Differential loopback recorded `0 / 1 / 0`. The native job confirmed zero active processes and both observed descendants stopped. Readback found no canaries and no launch or loopback comparison directory. The producer validated and removed two dated synthetic sandbox logs and six bootstrap aliases.

| Receipt field | Value |
| --- | --- |
| Probe ID | `probe-753b1b44-3737-45ad-82da-3c5b6b15c0f4` |
| Registered proof | `probe:617fe8886c3cc6110ea06050b2bd99d8fd6e4d69bb4e02ca178d651ee4ce6bd8` |
| Evidence reference | `evidence:dd8d4ca8937ea367725fc871e253204e4de1560cbef5b3c2701af9e97b077649` |
| Observed / registered UTC | `2026-12-12T04:22:09.677Z` / `2026-12-12T04:22:14.856Z` |
| Proof and review expiry | `2026-12-12T04:52:09.677Z` (`12:52:09.677` Asia/Shanghai and Asia/Manila) |
| Registry | `40 → 41`, zero new staging grants |
| Credential-staging review SHA-256 | `00ef9bedc5f21af433ee0771300ddf175ae9cc7bbb430950b985b098f442beff` |
| Parsed grant command SHA-256 | `4f9ba28fdbd7d7d5d5294476f54391db634ebcb212e7161595027495582fc56b` |
| Conditional Start review SHA-256 | `ddd50f3f19609637f1bf12d398c19e04d329c566e0543dfa7cc178a5677724ed` |

The read-only reviews made zero writes. Project `32`, ledger `562` idle with `no_lock`, Hub PID `5968` on `eHBLDw-8uCZZpW4qtEci7`, Secretary PID `2440`, Discord reader PID `14196`, and heartbeat sequence `3` at `2026-12-12T02:07:17.149Z` were verified after registration. Heartbeat SHA-256 remained unchanged. Verification made zero Discord writes. No credentials were copied and no model turn started.

The exact terminal-controller payloads below use the freshly reconstructed pinned `candidate`. The grant and Start each require separate owner approval before expiry. Start remains conditional on the exact grant being present at registry revision `42`.

```typescript
const grantCommand = LaunchRegistryCommand.parse({
  expectedRevision: 41,
  idempotencyKey: "research-approve-b93707027206839a1cbbf565c30a31c1",
  action: "approve_launch",
  registrationId: "research-reconnect-launch-b93707027206839a1cbbf565c30a31c1",
  run: candidate.run,
  review: candidate.review,
  probeRef: "probe:617fe8886c3cc6110ea06050b2bd99d8fd6e4d69bb4e02ca178d651ee4ce6bd8",
  credentialStaging: true,
  expiresAt: "2026-12-12T04:52:09.677Z"
});
const startSelection = {
  projectId: "d16fc994a91f31684a2d9818",
  runId: "research-67fc9d0d8f080190510a6b6b8b40872d",
  registrationId: "research-reconnect-launch-b93707027206839a1cbbf565c30a31c1"
};
```

> I approve credential-staging review `00ef9bedc5f21af433ee0771300ddf175ae9cc7bbb430950b985b098f442beff` for `research-67fc9d0d8f080190510a6b6b8b40872d` at registry revision `41`, before `2026-12-12T04:52:09.677Z`.

> I separately approve conditional Start review `ddd50f3f19609637f1bf12d398c19e04d329c566e0543dfa7cc178a5677724ed` for `research-67fc9d0d8f080190510a6b6b8b40872d`, conditional on that grant at registry revision `42`, before `2026-12-12T04:52:09.677Z`.

### December 12 completed reconnect replay Research and regression lesson

The approved staging grant was recorded at `2026-12-12T04:28:44.968Z`, advancing registry `41 → 42`. Conditional Start dispatched on `WinSta0\Default` at `2026-12-12T04:28:45.057Z` (`12:28:45.057` Asia/Manila) for `research-67fc9d0d8f080190510a6b6b8b40872d`, before the `04:52:09.677Z` deadline. The run started at ledger `565`, completed at `594` (`04:29:35.052Z`), and recorded its lesson at `595` (`04:29:35.350Z`). Ledger `595` is idle with `no_lock`. The live native ConPTY Research turn reported `33,410` tokens over `48,200 ms`. Cost was unreported.

- The native termination receipt `evidence:8e2a6aae40274f21b57d6d493cba83bf3b45662efc310e28459186b750871951` links to the exact run session and confirms exit code `0` and zero active processes.
- The private proposed brief `manifest:ed837126a300072cb67e2285a58d3c0719ac459a07a1e950d6cd0dd72f0a2893` passed producer, task, seal and content verification. It measures `4,886` bytes with SHA-256 `7d804ce87c8056f68ce6bc053b19e878a86a0a32f277a581ceadb9bd28056b89` and is bound to the three-file manifest `da6f4f61fa927ca793bfc8d59dc512f42110e7c2c2f58429683a86389e56283b`.
- The broker recorded `saved / regression-check`. Scoped readback verified `learning-3dd64a743557ad987fdcf324.md` in Hermione's `Hogwarts Office/Agents/hermione-granger/lessons/` directory. The observation binds run `research-67fc9d0d8f080190510a6b6b8b40872d`, task `507b5b81e3244b70793b4d3c`, and the native termination evidence above. The Markdown SHA-256 is `3b7a382e2baaed5a1800bfdedf8e4eab95536de64f903dc3accdc09cff487adb`.
- Final readback verified Hub PID `5968` on build `eHBLDw-8uCZZpW4qtEci7`, Secretary PID `2440`, Discord reader PID `14196`, project `32`, and the sequence-3 heartbeat at `2026-12-12T02:07:17.149Z` with its original hash. Verification made zero Discord writes.

#### Pending exact reconnect staged-login cleanup review

The metadata-only review verified the per-run file has one link, a canonical path, and owner-and-SYSTEM-only NTFS permissions. The file identity SHA-256 uses compact JSON over the stringified device ID, inode, link count, byte length, birth time, modification time and change time in nanoseconds, followed by the SHA-256 of the UTF-8 ACL SDDL. The review SHA-256 hashes the exact compact JSON payload below in field order. The retained file remains in place and the verification read no credential contents.

```json
{
  "version": 1,
  "action": "remove_staged_research_login",
  "runId": "research-67fc9d0d8f080190510a6b6b8b40872d",
  "runState": "completed",
  "projectRevision": 32,
  "ledgerRevision": 595,
  "registryRevision": 42,
  "registrationId": "research-reconnect-launch-b93707027206839a1cbbf565c30a31c1",
  "launchDigest": "e383b54c63c9e7271df7f5a9ae130527abdeabcca5b18e5ca999cfbffdbda5c0",
  "sessionRef": "evidence:0710147b83acb6980bf86f6af94edf2501988555ef5d20f45f79bbf2d65c5ed3",
  "terminationEvidenceRef": "evidence:8e2a6aae40274f21b57d6d493cba83bf3b45662efc310e28459186b750871951",
  "stagedPath": "C:\\Users\\Renelyn\\AppData\\Local\\BejHub-Hogwarts\\launches\\research-67fc9d0d8f080190510a6b6b8b40872d\\home\\auth.json",
  "stagedFileIdentitySha256": "6f7fa28ef4bfb10f02ba5723b3a81d87bca33eba4c45a68280840580bdbe6fcb",
  "acl": "owner-and-SYSTEM only",
  "credentialContentsRead": false,
  "applicable": true
}
```

> I approve single-file staged-login cleanup review `e58edd28e6d2f8156b5a4f794561613ceace9109b5bbc446626a11b7d9385f9d` for `research-67fc9d0d8f080190510a6b6b8b40872d` at idle ledger `595` and registry `42`. After revalidating the exact file identity, owner-and-SYSTEM-only ACL, and idle worker, remove only the reviewed per-run `home/auth.json`. Preserve the primary login and run evidence.

### December 12 approved reconnect staged-login cleanup

At `2026-12-12T04:33:43.262Z` (`12:33:43.262` Asia/Manila), the controller applied owner-approved review `e58edd28e6d2f8156b5a4f794561613ceace9109b5bbc446626a11b7d9385f9d` for `research-67fc9d0d8f080190510a6b6b8b40872d`. It revalidated the canonical single-link target, its exact metadata identity and owner-and-SYSTEM-only NTFS ACL, the completed run and native receipt, and idle ledger `595` with registry `42`. It unlinked only the reviewed per-run `home/auth.json` and verified that the file was absent and the launch directory remained. Verification read no staged or primary credential contents.

Post-cleanup readback verified unchanged primary login metadata and ACL, private proposed brief `manifest:ed837126a300072cb67e2285a58d3c0719ac459a07a1e950d6cd0dd72f0a2893`, Hermione's scoped `Hogwarts Office/Agents/hermione-granger/lessons/learning-3dd64a743557ad987fdcf324.md` at SHA-256 `3b7a382e2baaed5a1800bfdedf8e4eab95536de64f903dc3accdc09cff487adb`, and native zero-active termination receipt `evidence:8e2a6aae40274f21b57d6d493cba83bf3b45662efc310e28459186b750871951`.

Project `32`, idle ledger `595` with `no_lock`, registry `42`, and the sequence-3 heartbeat at `2026-12-12T02:07:17.149Z` with its original SHA-256 were verified after removal. Hub PID `5968` on build `eHBLDw-8uCZZpW4qtEci7`, Secretary PID `2440`, and Discord reader PID `14196` remained running. Verification made zero Discord writes.

### December 12 dedicated emergency-stop scope and candidate review

The authenticated owner endpoint recorded the two exact approved project commands. The task creation command `41a8d42398bc28e812caea75e367c02a15bee7de006c778e0b1985733c1ecfcd` advanced revision `32 → 33` and created task `16259d4ac304dfb8e6020e8d`. The bound-scope command `a3e9f7d99c756617322f5deb7e2d41b91a12c0c290a7a17acb3137d2db9dc8fb` used the owner-confirmed key `emergency-stop-live-fresh-scope-21d17c93631e0daafe24d8f8` and advanced revision `33 → 34`. Readback verified the published three-file seal `workspace:7d8cd8ce867adccf13f61ad76a8f7026e6a6f9a6dd25fd960fad962182b9f531` against manifest `21d17c93631e0daafe24d8f856d1af37e81c2ffa0d58938370e5b86e657a3d17`. The temporary owner sessions were revoked.

The new `emergency-stop-live-dedicated` purpose selects the new task. The original `emergency-stop-live` purpose still resolves to historical task `625f7fee333523ff6a098d8a`. Its completed run `research-27413e82e7b13f5dcccf5dc62a5fde6d` and the task record were preserved. The existing generic candidate resolver handles the new fixed purpose and exact file binding. All 68 focused pilot, candidate, Windows emergency-stop, and controller tests passed on rerun with disposable fixtures under ACL-compatible LocalAppData. The targeted eight-test run also passed, including the dedicated-purpose regression and transitive controller pin check. Core TypeScript passed. The web typecheck passed against isolated route types because the live `.next` types retain stale imports.

Two in-memory reviews on `WinSta0\Default` returned the same candidate and preserved project `34`, idle ledger `595` with `no_lock`, and registry `42`. Readback confirmed Hub PID `5968` on build `eHBLDw-8uCZZpW4qtEci7`, Secretary PID `2440`, Discord reader PID `14196`, and the original hash of heartbeat sequence `3` at `2026-12-12T02:07:17.149Z`. Registry and ledger writes, Discord writes, credential copies, model turns, and live probes were zero during candidate review.

| Candidate binding | Value |
| --- | --- |
| Candidate SHA-256 | `54c187104257512d14c878698637f53d2955aebe586ae43fb499fa3a6a04f697` |
| Run | `research-543186b195b7b222907a81af99c7c6f1` |
| Launch review SHA-256 | `10c30edf1b8e0bd94468890f3e64455b9db7ae383416ea2034e3c34e8b57925f` |
| Controller pin SHA-256 (71 files) | `722accd5a2b65513256af1ab3659378fbd45e4b053c5061292c0bfc21692347c` |
| Codex executable SHA-256 | `c30054e1e11e6362f1f4f30ae50b0100cfc37fc5c5ff47a81ba541532fbbd8ef` |
| Transport and probe mode | `conpty-rpc`, differential loopback, 10 canary roots |
| Scope expiry | `2026-12-13T04:42:17.761Z` (`2026-12-13 12:42:17.761` Asia/Manila) |

> I approve the exact no-model differential containment probe for candidate `54c187104257512d14c878698637f53d2955aebe586ae43fb499fa3a6a04f697` and run `research-543186b195b7b222907a81af99c7c6f1` on `WinSta0\Default`, at project revision `34`, idle ledger `595`, and registry revision `42`, before `2026-12-13T04:42:17.761Z`.

```powershell
Set-Location 'C:\Yan2_Projects\Bej_Hub'
$env:BEJ_HUB_LIVE_CODEX = '1'
$env:BEJ_HUB_LIVE_VAULT = '1'
$exe = 'C:\Program Files\WindowsApps\OpenAI.Codex_26.1209.2770.0_x64__2p2nqsd0c76g0\app\resources\codex.exe'
node --experimental-sqlite --env-file-if-exists=.env --env-file-if-exists=.env.local --import tsx scripts/hogwarts-research-candidate.ts probe --purpose emergency-stop-live-dedicated --loopback-proof differential --executable $exe --reviewed-digest '54c187104257512d14c878698637f53d2955aebe586ae43fb499fa3a6a04f697'
```

### December 12 dedicated emergency-stop normal completion and staged-login cleanup

Run `research-543186b195b7b222907a81af99c7c6f1` completed normally at `2026-12-12T04:57:11.854Z`. The approved fence `17` stop digest was submitted after completion and refused by the live exact-current-target guard. The stop journal reported `no_request`. No stop was delivered, so the live emergency-cancellation gate stays open. The session-bound Windows job receipt `evidence:253f0ee5c53679e85749c2232b308b5714047a55f6fa777b27cf87b9977494b9` verified exit code `0` and zero active processes. Readback verified proposed brief `manifest:c6422dee1d295f8c9969422763687eba15ab2970cfc33bbcbb2daec4a8ebb5c2`. Vault settlement was `deduplicated / stale-input` with no new lesson.

At `2026-12-12T05:02:07.484Z` the controller applied cleanup review `0299b329f8265b60d0da0bba08eadf1e034e68ad3ebde19db1fef359e5259838`. It verified the canonical single-link path, 4,174-byte size, file identity metadata SHA-256 `9d2a30ff7f062fcd8167dafa6a1c0f4d1d85735386bb29a6bd6e92969e5b263f`, owner-and-SYSTEM-only NTFS ACL, and idle ledger `625`. It unlinked only the reviewed per-run `home/auth.json`. Post-cleanup verified absence of that file and preservation of primary login metadata and ACL, the brief, the native receipt, and the previously saved lesson. No credential contents were opened.

Readback verified project `34`, idle ledger `625` with `no_lock`, registry `44`, Hub PID `5968` on build `eHBLDw-8uCZZpW4qtEci7`, Secretary PID `2440`, Discord reader PID `14196`, and the original sequence-3 heartbeat hash. Verification made zero Discord writes.

### December 12 read-only multi-pass emergency-stop task and scope preview

The two journal transitions were simulated in memory only. The three files retain their previous byte sizes and hashes. The fresh manifest binds the new task ID and brief. The existing `emergency-stop-live-dedicated` launcher still selects the completed task `16259d4ac304dfb8e6020e8d`. A separately reviewed launcher binding is required before preparing a native candidate. The multi-pass brief requires independent source and citation checks. Run duration remains dependent on the live model.

| Review field | Value |
| --- | --- |
| Fresh task ID | `2cfd27c12e97d1c604ff02d6` |
| Create parsed command SHA-256 | `41318546526745cb4ec12d07033393d4f6c4970a0197b9d8ecdcfd38cc7f7f11` |
| Bound-scope parsed command SHA-256 | `8f270d7d4ea2e220b60843527b316271aa9927dd2e702afeef2a1acb99dc3da1` |
| Scope preview SHA-256 | `1f83b074ab0db455b0835e5cec793dbb3f8cdebb187ff7832c273d980a0589e9` |
| Input manifest SHA-256 | `a6305478b95b390fafc9c378eb09c00541dc79d708106ee7d2fe8b2494648dcf` |
| Derived workspace | `workspace:8119023169e8503e48b30b4adf0452c0961eccc557c764b493274851270b89cf` |

For both separately approved actions use authenticated same-origin `POST /api/hogwarts/projects` with `Content-Type: application/json`.

**Create at project revision 34.** `Idempotency-Key: native-emergency-stop-live-multipass-20261212`

```json
{
  "expectedRevision": 34,
  "action": "create_task",
  "projectId": "d16fc994a91f31684a2d9818",
  "title": "Emergency stop cancellation · multi-pass live acceptance",
  "brief": "Read the three sealed TypeScript files using read_files only. Make three evidence passes. First, inspect operator-handler.ts and map the owner route, request schema, and stop authorization boundaries. Second, inspect worker-stop.ts and trace how the run ID, fence, controller identity and review digest bind the request, receipt and driver outcome. Third, inspect worker-admission.ts and distinguish pause or resume from stopping a live controller. Then make a separate verification read of each file, cross-check the call sites and reject any conclusion whose citation cannot be located. Produce a proposed Research brief with a trace table, a stale-target refusal case, and a checklist that distinguishes a live driver-confirmed stop from a normal exit or a stop before job creation. Cite file paths, symbols and line ranges for each claim. Label runtime checks as proposed. Do not edit files, run shell commands, read outside the seal, or contact external services.",
  "acceptance": "A proposed research_brief cites all three files, traces owner review through exact-target stop receipt and native termination, and separates admission control, normal completion, and stale-stop refusal. Include source-line citations and expected observable evidence for each proposed live acceptance check."
}
```

**Approve the exact scope at project revision 35** after verifying the returned task ID and recomputing the manifest. `Idempotency-Key: emergency-stop-live-multipass-scope-a6305478b95b390fafc9c378`

```json
{
  "expectedRevision": 35,
  "action": "approve_bound_execution",
  "projectId": "d16fc994a91f31684a2d9818",
  "taskId": "2cfd27c12e97d1c604ff02d6",
  "policy": {
    "budgetControl": {
      "mode": "observational",
      "hardStop": false,
      "limits": {
        "time": false,
        "tokens": false,
        "cost": false
      }
    },
    "model": "gpt-6.2-sol",
    "allowedPaths": [
      "src/hogwarts/operator-handler.ts",
      "src/hogwarts/worker-stop.ts",
      "src/hogwarts/worker-admission.ts"
    ],
    "tools": [
      "read_files"
    ],
    "maxMinutes": 30,
    "tokenBudget": 100000,
    "maxCostUsd": 0
  },
  "inputManifestDigest": "a6305478b95b390fafc9c378eb09c00541dc79d708106ee7d2fe8b2494648dcf"
}
```

### December 12 approved multi-pass emergency-stop scope and differential candidate review

The same-origin owner endpoint applied task creation `34 → 35` using `41318546526745cb4ec12d07033393d4f6c4970a0197b9d8ecdcfd38cc7f7f11` and bound-scope approval `35 → 36` using `8f270d7d4ea2e220b60843527b316271aa9927dd2e702afeef2a1acb99dc3da1`. The controller recomputed manifest `a6305478b95b390fafc9c378eb09c00541dc79d708106ee7d2fe8b2494648dcf` against task `2cfd27c12e97d1c604ff02d6` before scope approval, then published and verified seal `workspace:8119023169e8503e48b30b4adf0452c0961eccc557c764b493274851270b89cf`. The temporary owner session was revoked. Historical tasks `625f7fee333523ff6a098d8a` and `16259d4ac304dfb8e6020e8d` were unchanged.

The fixed `emergency-stop-live-multipass` purpose binds the exact reviewed brief and three files through the existing generic candidate resolver. The legacy and dedicated purposes retain their original task mappings. All nine focused pilot, candidate, native emergency-stop, and transitive controller-pin tests passed. Core TypeScript and the web typecheck against isolated generated route types passed.

Two read-only candidate reviews on `WinSta0\Default` matched. Hub PID `5968` on build `eHBLDw-8uCZZpW4qtEci7`, Secretary PID `2440`, Discord reader PID `14196`, and the saved sequence-3 heartbeat at `2026-12-12T02:07:17.149Z` verified unchanged. Project remained `36`, ledger `625` remained idle with `no_lock`, and registry remained `44`. No proof or staging grant was recorded, no probe or model turn started, no credentials were staged, and Discord writes were zero.

| Candidate binding | Verified value |
| --- | --- |
| Candidate SHA-256 | `2e2281e8f35d8fa26ab55ca6445d0bacd52fd2f19cefd6286f2c05d2f0e08f23` |
| Run | `research-81b1be30d32c3fbce974283587cac843` |
| Launch review SHA-256 | `3ce1d67964aa660120cecf3451eef1aecf9aa99c6806fc90e3193f2f234e850b` |
| Controller pin SHA-256 (71 files) | `f801bf73eb76b7990de29a5ded2c072cd5c319e3b1738090e03349608deb5c57` |
| Codex executable SHA-256 | `c30054e1e11e6362f1f4f30ae50b0100cfc37fc5c5ff47a81ba541532fbbd8ef` |
| Reviewed vault context SHA-256 (2 lessons) | `22d097a563827b8f4fea50f8f0070e419d1b0c1798dba260bd8f64a01645b28a` |
| Mode | `conpty-rpc`, differential loopback, 10 canary roots |
| Scope expiry | `2026-12-13T05:05:09.221Z` (`2026-12-13 13:05:09.221` Asia/Manila) |

> I approve the exact no-model differential containment probe for candidate `2e2281e8f35d8fa26ab55ca6445d0bacd52fd2f19cefd6286f2c05d2f0e08f23` and run `research-81b1be30d32c3fbce974283587cac843` on `WinSta0\Default`, at project revision `36`, idle ledger `625`, and registry revision `44`, before `2026-12-13T05:05:09.221Z`.

```powershell
Set-Location 'C:\Yan2_Projects\Bej_Hub'
$env:BEJ_HUB_LIVE_CODEX = '1'
$env:BEJ_HUB_LIVE_VAULT = '1'
$exe = 'C:\Program Files\WindowsApps\OpenAI.Codex_26.1209.2770.0_x64__2p2nqsd0c76g0\app\resources\codex.exe'
node --experimental-sqlite --env-file-if-exists=.env --env-file-if-exists=.env.local --import tsx scripts/hogwarts-research-candidate.ts probe --purpose emergency-stop-live-multipass --loopback-proof differential --executable $exe --reviewed-digest '2e2281e8f35d8fa26ab55ca6445d0bacd52fd2f19cefd6286f2c05d2f0e08f23'
```

### December 12 multi-pass emergency-stop completion and approved staged-login cleanup

Run `research-81b1be30d32c3fbce974283587cac843` entered `running` at `05:19:03.944Z` and completed normally at `05:20:03.518Z`, a live window of about 59.6 seconds. The exact approved fence `18` stop was submitted after completion and refused. The stop journal remained `no_request`, the second live stale-target refusal. §2 live emergency cancellation stays unchecked. The native session-bound receipt `evidence:0d718af73f3ff289f8211c9e294c4e34923c69e158d5a1a5ee878bb98589deb1` verified normal exit, code `0`, and zero active processes. Proposed brief `manifest:46ae19e52a1a94ddd866a38cf7269430b9fb8c0c9422246f07dcd007864fd6b0` verified, and vault settlement was `deduplicated / stale-input`.

At `2026-12-12T05:23:43.323Z`, cleanup review `4628e7b9fb0e2321f45f9457fbfe7e0f49617d56b1e52ab42d21c34543beae69` removed only the reviewed per-run `home/auth.json`. The pre-unlink checks matched its 4,174-byte size, one link, owner-and-SYSTEM-only ACL, and metadata identity SHA-256 `db2238db84494ecf57aac18b325489376b03a0cb5e98f9e5a16e366ca3881d47`. Readback verified its absence, unchanged primary login metadata and ACL, the brief, native receipt, and existing observation. No credential contents were opened.

After cleanup and the read-only preview, project `36`, idle ledger `678` with `no_lock`, registry `46`, all three live service PIDs, and the sequence-3 heartbeat hash were verified unchanged. Discord writes were zero.

#### Owner-operated live stop within the active window

The JavaScript served by Hub PID `5968` on build `eHBLDw-8uCZZpW4qtEci7` contains **Refresh state**, the emergency-stop confirmation checkbox, and **Request Emergency Stop**. Operator polls every 15 seconds. To minimize delay, open an authenticated `/hogwarts/operator` tab on **Active Worker Supervision** before launching. As soon as the exact run is reported `running`, use **Refresh state**. Check the displayed run ID, fence and controller PID, select the confirmation checkbox, and click **Request Emergency Stop**. The server revalidates the exact review again at submission. This is a confirmation plus a request click. The live control was verified in the served bundle. No authenticated live submission was exercised during this read-only check.

For an exact-digest terminal review, use a second PowerShell window before Start. Set `$expectedRun` to the future separately approved run ID. The loop reads only until it finds that run in `running` with a valid stop review. Then the owner can compare the full displayed digest and type `STOP` immediately. There is no automatic stop on discovery. If the target changes or completes, the request refuses it. The five-second response is an operating target, not a measured guarantee.

```powershell
$expectedRun = '<exact approved run ID>'
do {
  $json = node --experimental-sqlite --import tsx scripts/hogwarts-run-status.ts --review-emergency-stop
  if ($LASTEXITCODE -ne 0) { throw 'Stop review failed.' }
  $review = $json | ConvertFrom-Json
  if ($review.target.runId -ne $expectedRun -or $review.target.state -ne 'running' -or !$review.digest) {
    Start-Sleep -Milliseconds 350
    continue
  }
  break
} while ($true)
$review | ConvertTo-Json -Depth 5
if ((Read-Host 'Type STOP to approve this exact displayed run, fence, and digest') -ceq 'STOP') {
  node --experimental-sqlite --import tsx scripts/hogwarts-run-status.ts --request-emergency-stop $review.target.runId $review.target.fence $review.digest
}
```

After submission, use `node --experimental-sqlite --import tsx scripts/hogwarts-run-status.ts --emergency-stop-status $review.target.runId $review.target.fence` to verify the controller receipt. The acceptance gate requires `driver_confirmed` plus session-bound zero-active termination evidence.

### December 12 read-only owner-console multi-pass scope preview

The three-file hashes and brief are unchanged from the previous multi-pass review. The new task ID and title produce a fresh manifest. The current `emergency-stop-live-multipass` purpose still selects the completed task `2cfd27c12e97d1c604ff02d6` and needs a separate launcher binding for the fresh task. Both journal transitions were simulated in memory only.

| Review field | Value |
| --- | --- |
| Fresh task ID | `8fbe85f67809f0daac9fdf9c` |
| Create parsed command SHA-256 | `5540d7c6d0a4536368a90a32cabea16fa221e44f2cc1af4c0e74db6929d9ea59` |
| Bound-scope parsed command SHA-256 | `aea5d9823a8fb575b0ac369a84bbb9bb4ca3b58780294c628a916fe536b2c92c` |
| Scope preview SHA-256 | `309a05ed90954b03fa0d30a6eb957445b2e73b5695a04697ba849304b25f661a` |
| Input manifest SHA-256 | `7cd8f5aaa613432fabd075bafb56fd96dae826bdf464232767f408638fb42c85` |
| Derived workspace | `workspace:fc3c152e61184a6f7ea3271539a3c7820a62a4f89f18a2cece9cd7845cd4d036` |

For both separately approved actions, use same-origin owner `POST /api/hogwarts/projects` with `Content-Type: application/json`.

**Create at revision 36.** `Idempotency-Key: native-emergency-stop-live-multipass-owner-console-20261212`

```json
{
  "expectedRevision": 36,
  "action": "create_task",
  "projectId": "d16fc994a91f31684a2d9818",
  "title": "Emergency stop cancellation · multi-pass owner-console acceptance",
  "brief": "Read the three sealed TypeScript files using read_files only. Make three evidence passes. First, inspect operator-handler.ts and map the owner route, request schema, and stop authorization boundaries. Second, inspect worker-stop.ts and trace how the run ID, fence, controller identity and review digest bind the request, receipt and driver outcome. Third, inspect worker-admission.ts and distinguish pause or resume from stopping a live controller. Then make a separate verification read of each file, cross-check the call sites and reject any conclusion whose citation cannot be located. Produce a proposed Research brief with a trace table, a stale-target refusal case, and a checklist that distinguishes a live driver-confirmed stop from a normal exit or a stop before job creation. Cite file paths, symbols and line ranges for each claim. Label runtime checks as proposed. Do not edit files, run shell commands, read outside the seal, or contact external services.",
  "acceptance": "A proposed research_brief cites all three files, traces owner review through exact-target stop receipt and native termination, and separates admission control, normal completion, and stale-stop refusal. Include source-line citations and expected observable evidence for each proposed live acceptance check."
}
```

**Approve the scope at revision 37** after verifying the returned task ID and recomputing the manifest. `Idempotency-Key: emergency-stop-live-owner-console-scope-7cd8f5aaa613432fabd075ba`

```json
{
  "expectedRevision": 37,
  "action": "approve_bound_execution",
  "projectId": "d16fc994a91f31684a2d9818",
  "taskId": "8fbe85f67809f0daac9fdf9c",
  "policy": {
    "budgetControl": {
      "mode": "observational",
      "hardStop": false,
      "limits": {
        "time": false,
        "tokens": false,
        "cost": false
      }
    },
    "model": "gpt-6.2-sol",
    "allowedPaths": [
      "src/hogwarts/operator-handler.ts",
      "src/hogwarts/worker-stop.ts",
      "src/hogwarts/worker-admission.ts"
    ],
    "tools": [
      "read_files"
    ],
    "maxMinutes": 30,
    "tokenBudget": 100000,
    "maxCostUsd": 0
  },
  "inputManifestDigest": "7cd8f5aaa613432fabd075bafb56fd96dae826bdf464232767f408638fb42c85"
}
```

### December 12 approved owner-console scope and differential candidate review

The same-origin owner endpoint applied creation `36 → 37` with parsed command SHA-256 `5540d7c6d0a4536368a90a32cabea16fa221e44f2cc1af4c0e74db6929d9ea59`, then bound-scope approval `37 → 38` with SHA-256 `aea5d9823a8fb575b0ac369a84bbb9bb4ca3b58780294c628a916fe536b2c92c`. Readback verified task `8fbe85f67809f0daac9fdf9c`, manifest `7cd8f5aaa613432fabd075bafb56fd96dae826bdf464232767f408638fb42c85`, and published seal `workspace:fc3c152e61184a6f7ea3271539a3c7820a62a4f89f18a2cece9cd7845cd4d036`. The temporary owner session was revoked. All three historical task records and their purpose mappings were preserved.

The fixed `emergency-stop-live-owner-console` purpose selects the fresh task through the generic candidate resolver. All ten focused pilot, candidate, native emergency-stop, and transitive controller-pin tests passed. Core TypeScript and the web typecheck using isolated generated route types passed.

Two read-only candidate reviews on `WinSta0\Default` matched. Hub PID `5968` still serves `eHBLDw-8uCZZpW4qtEci7`, Secretary PID `2440` and Discord reader PID `14196` remained running, and the saved sequence-3 heartbeat retained its original hash. Project `38`, idle ledger `678` with `no_lock`, and registry `46` verified unchanged during review. The review made zero ledger, registry, or Discord writes. No probe, staging grant, credential copy, or model turn occurred.

| Binding | Value |
| --- | --- |
| Candidate SHA-256 | `c74ba8efc613b1cd75f03e81c11e97e9ad3cb5f50307131fd3d0410a3866901a` |
| Run | `research-20e37a0d767b0a047bff7cb0feb66846` |
| Launch review SHA-256 | `73362582825f2ff53e16fc95d6ae3d1904953c58f1fca738889fb4d1895fe372` |
| Controller pin SHA-256 (71 files) | `5aa854375e15f8b86d1803059785cd9aa5810f8ab3499291c3edd702ca95c81b` |
| Executable SHA-256 | `c30054e1e11e6362f1f4f30ae50b0100cfc37fc5c5ff47a81ba541532fbbd8ef` |
| Reviewed vault context SHA-256 (2 lessons) | `22d097a563827b8f4fea50f8f0070e419d1b0c1798dba260bd8f64a01645b28a` |
| Mode | `conpty-rpc`, differential loopback, 10 canary roots |
| Scope expiry | `2026-12-13T05:27:08.966Z` (`2026-12-13 13:27:08.966` Asia/Manila) |

> I approve the exact no-model differential containment probe for candidate `c74ba8efc613b1cd75f03e81c11e97e9ad3cb5f50307131fd3d0410a3866901a` and run `research-20e37a0d767b0a047bff7cb0feb66846` on `WinSta0\Default`, at project revision `38`, idle ledger `678`, and registry revision `46`, before `2026-12-13T05:27:08.966Z`.

```powershell
Set-Location 'C:\Yan2_Projects\Bej_Hub'
$env:BEJ_HUB_LIVE_CODEX = '1'
$env:BEJ_HUB_LIVE_VAULT = '1'
$exe = 'C:\Program Files\WindowsApps\OpenAI.Codex_26.1209.2770.0_x64__2p2nqsd0c76g0\app\resources\codex.exe'
node --experimental-sqlite --env-file-if-exists=.env --env-file-if-exists=.env.local --import tsx scripts/hogwarts-research-candidate.ts probe --purpose emergency-stop-live-owner-console --loopback-proof differential --executable $exe --reviewed-digest 'c74ba8efc613b1cd75f03e81c11e97e9ad3cb5f50307131fd3d0410a3866901a'
```

### December 12 owner-console provider interruption and approved Research recovery

The owner-console launch grant advanced registry `47 → 48` at `05:38:44.581Z`, and Conditional Start dispatched at `05:38:44.672Z`. Run `research-20e37a0d767b0a047bff7cb0feb66846` entered `running` at `05:39:04.057Z` under fence `19` and moved to `unknown / telemetry_unavailable` at `05:39:05.689Z`, about 1.6 seconds later. The ledger recorded bounded adapter code `provider_error`. The stop journal stayed `no_request`, and the run published no brief or lesson. The §2 live emergency-cancellation gate remains unchecked.

At `2026-12-12T09:16:33.592Z` (`17:16:33.592` Asia/Manila), the controller applied recovery review `ae19976a21fe3add55728926e4418ac4421ea1ff21f8d8501fea43c6614ae74c` at ledger `682`. Ledger `683` recorded `run.recovered` and released the reservation. Readback verified `no_lock`, preserved `provider_error` and unknown usage, and verified the linked native termination receipt `evidence:6c411d8a442a5ae5f6dd053234fa313a448213fcddca08422f7af225425e7ce0` against the session. The receipt confirmed zero active processes, termination reason `cancel`, and exit code `1`.

Project `38`, registry `48`, Hub PID `5968` on build `eHBLDw-8uCZZpW4qtEci7`, Secretary PID `2440`, Discord reader PID `14196`, and the original sequence-3 heartbeat hash were verified unchanged. Discord writes were zero.

#### Pending exact owner-console staged-login cleanup review

The read-only review verified an unchanged 4,174-byte staged copy with a canonical single-link path and owner-and-SYSTEM-only NTFS ACL. The primary login was present. No credential contents were opened, and the staged file was retained. The metadata identity digest uses the file device, inode, link count, size, and nanosecond timestamps plus the SHA-256 of the UTF-8 ACL SDDL, as in the reconnect cleanup review above. The review digest hashes this compact JSON in field order.

```json
{
  "version": 1,
  "action": "remove_staged_research_login",
  "runId": "research-20e37a0d767b0a047bff7cb0feb66846",
  "runState": "recovered",
  "projectRevision": 38,
  "ledgerRevision": 683,
  "registryRevision": 48,
  "registrationId": "research-emergency-owner-console-launch-c74ba8efc613b1cd75f03e81c11e97e9",
  "launchDigest": "73362582825f2ff53e16fc95d6ae3d1904953c58f1fca738889fb4d1895fe372",
  "recoveryReviewDigest": "ae19976a21fe3add55728926e4418ac4421ea1ff21f8d8501fea43c6614ae74c",
  "sessionRef": "evidence:8d4b4081e4d689aa3022b4f98daa869fc8dc00b4ac27a315be27097800062935",
  "terminationEvidenceRef": "evidence:6c411d8a442a5ae5f6dd053234fa313a448213fcddca08422f7af225425e7ce0",
  "stagedPath": "C:\\Users\\Renelyn\\AppData\\Local\\BejHub-Hogwarts\\launches\\research-20e37a0d767b0a047bff7cb0feb66846\\home\\auth.json",
  "stagedFileIdentitySha256": "2802d6798f6c3c9dce6bb30163bf86c1a82980f20485cb32e7eb6df26a690d69",
  "acl": "owner-and-SYSTEM only",
  "credentialContentsRead": false,
  "applicable": true
}
```

> I approve single-file staged-login cleanup review `fd1290c619bdd881bfb52939a0ee4d1d1b814393aa639152539b6cefd5d5325f` for `research-20e37a0d767b0a047bff7cb0feb66846` at idle ledger `683` and registry `48`. After revalidating the file identity, ACL, and idle worker, remove only the reviewed per-run `home/auth.json`. Preserve the primary login and run evidence.

### December 12 approved owner-console staged-login cleanup

At `2026-12-12T09:20:18.939Z` (`17:20:18.939` Asia/Manila), the controller applied review `fd1290c619bdd881bfb52939a0ee4d1d1b814393aa639152539b6cefd5d5325f` for `research-20e37a0d767b0a047bff7cb0feb66846`. It matched the reviewed canonical single-link path, 4,174-byte size, metadata identity SHA-256 `2802d6798f6c3c9dce6bb30163bf86c1a82980f20485cb32e7eb6df26a690d69`, and owner-and-SYSTEM-only NTFS ACL. It unlinked only that run's staged `home/auth.json` and verified its absence. The primary login metadata and ACL remained unchanged. No credential contents were opened.

Post-cleanup readback verified the `run.recovered` event at ledger `683`, retained `provider_error` and unknown usage, and the linked zero-active native termination receipt `evidence:6c411d8a442a5ae5f6dd053234fa313a448213fcddca08422f7af225425e7ce0`. The stop journal remained `no_request`, so the §2 live emergency-cancellation gate stays unchecked. Project `38`, idle ledger `683` with `no_lock`, registry `48`, Hub PID `5968` on build `eHBLDw-8uCZZpW4qtEci7`, Secretary PID `2440`, Discord reader PID `14196`, and the original sequence-3 heartbeat hash were verified unchanged. Discord writes were zero.

### December 12 read-only owner-console retry task and scope preview

The project transitions `38 → 39 → 40` passed in memory with zero project, ledger, or registry writes. The three source files retain their previous hashes and sizes. The draft uses the same three-pass brief and gives the retry a fresh task ID and title, which produce a new task-bound manifest. The current `emergency-stop-live-owner-console` launcher mapping still selects task `8fbe85f67809f0daac9fdf9c`. Preparing a candidate for this fresh task requires a separate launcher binding.

| Review field | Value |
| --- | --- |
| Fresh task ID | `5f0cb601f8b26600fd0db135` |
| Create parsed command SHA-256 | `a7343cec057659ea32188818e85f04ac5dfeb5199144fe834fcd5334bf292c76` |
| Bound-scope parsed command SHA-256 | `0e6c5ffa06f994904a5f631b39975ad30cda5cde96f3e77b4dc25be09149dece` |
| Scope preview SHA-256 | `179ac372067f22214b32b610991da76c495b540e1c7d903575a74c9bbb0c2530` |
| Input manifest SHA-256 | `c8e4a7507ef4cbd7457c3d5a9b18a7e245888ecd13a11a3de8e11046c54fcb46` |
| Derived workspace | `workspace:22ce7a0ec07d912c3e0331ec243dbb1f28829045466d80d01d468ffe19f08bdb` |

For both separately approved actions, use same-origin owner `POST /api/hogwarts/projects` with `Content-Type: application/json`.

**Create at revision 38.** `Idempotency-Key: native-emergency-stop-live-owner-console-retry-20261212`

```json
{
  "expectedRevision": 38,
  "action": "create_task",
  "projectId": "d16fc994a91f31684a2d9818",
  "title": "Emergency stop cancellation · owner-console retry acceptance",
  "brief": "Read the three sealed TypeScript files using read_files only. Make three evidence passes. First, inspect operator-handler.ts and map the owner route, request schema, and stop authorization boundaries. Second, inspect worker-stop.ts and trace how the run ID, fence, controller identity and review digest bind the request, receipt and driver outcome. Third, inspect worker-admission.ts and distinguish pause or resume from stopping a live controller. Then make a separate verification read of each file, cross-check the call sites and reject any conclusion whose citation cannot be located. Produce a proposed Research brief with a trace table, a stale-target refusal case, and a checklist that distinguishes a live driver-confirmed stop from a normal exit or a stop before job creation. Cite file paths, symbols and line ranges for each claim. Label runtime checks as proposed. Do not edit files, run shell commands, read outside the seal, or contact external services.",
  "acceptance": "A proposed research_brief cites all three files, traces owner review through exact-target stop receipt and native termination, and separates admission control, normal completion, and stale-stop refusal. Include source-line citations and expected observable evidence for each proposed live acceptance check."
}
```

**Approve the scope at revision 39** after verifying the returned task ID and recomputing the manifest. `Idempotency-Key: emergency-stop-live-owner-console-retry-scope-c8e4a7507ef4cbd7457c3d5a`

```json
{
  "expectedRevision": 39,
  "action": "approve_bound_execution",
  "projectId": "d16fc994a91f31684a2d9818",
  "taskId": "5f0cb601f8b26600fd0db135",
  "policy": {
    "budgetControl": {
      "mode": "observational",
      "hardStop": false,
      "limits": {
        "time": false,
        "tokens": false,
        "cost": false
      }
    },
    "model": "gpt-6.2-sol",
    "allowedPaths": [
      "src/hogwarts/operator-handler.ts",
      "src/hogwarts/worker-stop.ts",
      "src/hogwarts/worker-admission.ts"
    ],
    "tools": [
      "read_files"
    ],
    "maxMinutes": 30,
    "tokenBudget": 100000,
    "maxCostUsd": 0
  },
  "inputManifestDigest": "c8e4a7507ef4cbd7457c3d5a9b18a7e245888ecd13a11a3de8e11046c54fcb46"
}
```

### December 12 approved owner-console retry scope and differential candidate review

The same-origin owner endpoint applied creation `38 → 39` with parsed command SHA-256 `a7343cec057659ea32188818e85f04ac5dfeb5199144fe834fcd5334bf292c76`, then scope approval `39 → 40` with SHA-256 `0e6c5ffa06f994904a5f631b39975ad30cda5cde96f3e77b4dc25be09149dece`. The controller recomputed manifest `c8e4a7507ef4cbd7457c3d5a9b18a7e245888ecd13a11a3de8e11046c54fcb46` against task `5f0cb601f8b26600fd0db135` before approval, then published and verified seal `workspace:22ce7a0ec07d912c3e0331ec243dbb1f28829045466d80d01d468ffe19f08bdb`. The temporary owner session was revoked. All four earlier task records and purpose mappings were preserved.

The fixed `emergency-stop-live-owner-console-retry` purpose selects the fresh task through the existing generic candidate resolver. All 11 focused tests passed, including the Windows native emergency-stop fixtures and transitive controller-pin check. Core TypeScript and the web typecheck using isolated generated route types passed.

Two read-only reviews on `WinSta0\Default` matched. Hub PID `5968` on build `eHBLDw-8uCZZpW4qtEci7`, Secretary PID `2440`, Discord reader PID `14196`, and the original sequence-3 heartbeat hash verified unchanged. The review preserved project `40`, idle ledger `683` with `no_lock`, and registry `48`. No proof, staging grant, credential copy, probe, model turn, or Discord write occurred.

| Binding | Value |
| --- | --- |
| Candidate SHA-256 | `9ea965f8d37f522844d72c8a8eb48ef9b6c4711d849401a786ea316aca84b2ae` |
| Run | `research-b0ddb174bd144c1f080a25e53f51e8d7` |
| Launch review SHA-256 | `160f4a21cc03b62e3d379b2a15168ff14edbd30246c346535616afaab41345fd` |
| Controller pin SHA-256 (71 files) | `e7090db5dae49b1a9f17993aa0e0f994fb2b68c124ee4080b0887b036fe98464` |
| Executable SHA-256 | `c30054e1e11e6362f1f4f30ae50b0100cfc37fc5c5ff47a81ba541532fbbd8ef` |
| Reviewed vault context SHA-256 (2 lessons) | `22d097a563827b8f4fea50f8f0070e419d1b0c1798dba260bd8f64a01645b28a` |
| Mode | `conpty-rpc`, differential loopback, 10 canary roots |
| Scope expiry | `2026-12-13T09:23:36.334Z` (`2026-12-13 17:23:36.334` Asia/Manila) |

> I approve the exact no-model differential containment probe for candidate `9ea965f8d37f522844d72c8a8eb48ef9b6c4711d849401a786ea316aca84b2ae` and run `research-b0ddb174bd144c1f080a25e53f51e8d7` on `WinSta0\Default`, at project revision `40`, idle ledger `683`, and registry revision `48`, before `2026-12-13T09:23:36.334Z`.

```powershell
Set-Location 'C:\Yan2_Projects\Bej_Hub'
$env:BEJ_HUB_LIVE_CODEX = '1'
$env:BEJ_HUB_LIVE_VAULT = '1'
$exe = 'C:\Program Files\WindowsApps\OpenAI.Codex_26.1209.2770.0_x64__2p2nqsd0c76g0\app\resources\codex.exe'
node --experimental-sqlite --env-file-if-exists=.env --env-file-if-exists=.env.local --import tsx scripts/hogwarts-research-candidate.ts probe --purpose emergency-stop-live-owner-console-retry --loopback-proof differential --executable $exe --reviewed-digest '9ea965f8d37f522844d72c8a8eb48ef9b6c4711d849401a786ea316aca84b2ae'
```

### December 12 verified live emergency cancellation and approved recovery

The owner submitted **Request Emergency Stop** in Operator while `research-b0ddb174bd144c1f080a25e53f51e8d7` was running in ConPTY under fence `20` with matched controller PID `6296`. The stop journal bound digest `a08077ed72c1b621b3c92fad17066aca45f96a32b1d288045b4ac9f50ad5abb7` to that run and fence. It recorded the request at `2026-12-12T09:36:05.494Z`, controller receipt at `2026-12-12T09:36:05.729Z`, and `driver_confirmed` at `2026-12-12T09:36:06.217Z` (`17:36:06.217` Asia/Manila). The session-bound native receipt `evidence:3f96dd1922878cfff2c3affb6093991e11075f587d082270fe75a946753ba0c7` confirmed zero active processes, cancellation, and exit code `1`. PID `6296` had exited. No Research brief or vault lesson was published.

The approved `recover_research` review `f33d8bac39d3773b60c33f9d08fb4ce1fe82bc84cae27c8dbd3e4d65e71940ef` was applied at `2026-12-12T09:39:40.169Z` (`17:39:40.169` Asia/Manila). Ledger `726` recorded `run.recovered`, linked the native termination receipt, and released the worker slot with `no_lock`. The observed `46,335` reported tokens and `100,205 ms` usage sample were preserved, with cost still unknown. Project `40`, registry `50`, Hub PID `5968`, Secretary PID `2440`, Discord reader PID `14196`, and the sequence-3 heartbeat hash were verified unchanged. Discord writes were zero.

#### Pending exact owner-console retry staged-login cleanup review

The read-only metadata review verified the exact staged path, 4,174-byte size, single link, unchanged identity SHA-256, and owner-and-SYSTEM-only NTFS ACL. The primary login was present. The staged copy remains in place and no credential contents were opened. The review digest hashes this compact JSON in field order.

```json
{
  "version": 1,
  "action": "remove_staged_research_login",
  "runId": "research-b0ddb174bd144c1f080a25e53f51e8d7",
  "runState": "recovered",
  "projectRevision": 40,
  "ledgerRevision": 726,
  "registryRevision": 50,
  "registrationId": "research-emergency-owner-console-retry-launch-9ea965f8d37f522844d72c8a8eb48ef9",
  "launchDigest": "160f4a21cc03b62e3d379b2a15168ff14edbd30246c346535616afaab41345fd",
  "recoveryReviewDigest": "f33d8bac39d3773b60c33f9d08fb4ce1fe82bc84cae27c8dbd3e4d65e71940ef",
  "sessionRef": "evidence:35a0f5554fdee0ca41c8d12e6791530262aa25baf7220510e5467478281d5401",
  "terminationEvidenceRef": "evidence:3f96dd1922878cfff2c3affb6093991e11075f587d082270fe75a946753ba0c7",
  "stagedPath": "C:\\Users\\Renelyn\\AppData\\Local\\BejHub-Hogwarts\\launches\\research-b0ddb174bd144c1f080a25e53f51e8d7\\home\\auth.json",
  "stagedFileIdentitySha256": "55e496ea326d1a8e14e39c0e0daf50a4e4ace94d19c345186207e4a8f679d763",
  "acl": "owner-and-SYSTEM only",
  "credentialContentsRead": false,
  "applicable": true
}
```

> I approve single-file staged-login cleanup review `ab45f4eeb06dde9672398a16a71dc25654e08e6a689a3d099cdd3fd84a7a1e2c` for `research-b0ddb174bd144c1f080a25e53f51e8d7` at idle ledger `726` and registry `50`. After revalidating the exact file identity, ACL, and idle worker, remove only the reviewed per-run `home/auth.json`. Preserve the primary login and run evidence.

### December 12 approved owner-console retry staged-login cleanup

At `2026-12-12T09:42:04.246Z` (`17:42:04.246` Asia/Manila), the controller applied exact cleanup review `ab45f4eeb06dde9672398a16a71dc25654e08e6a689a3d099cdd3fd84a7a1e2c` for `research-b0ddb174bd144c1f080a25e53f51e8d7`. Before unlinking, it verified the canonical single-link target, 4,174-byte size, owner-and-SYSTEM-only NTFS ACL, and reviewed file metadata identity SHA-256 `55e496ea326d1a8e14e39c0e0daf50a4e4ace94d19c345186207e4a8f679d763`. It removed only the reviewed per-run `home/auth.json` and confirmed its absence. The launch directory remained, and primary Codex login metadata and ACL matched their pre-cleanup values. No credential contents were opened.

Readback verified the `driver_confirmed` stop outcome, session-bound zero-active receipt `evidence:3f96dd1922878cfff2c3affb6093991e11075f587d082270fe75a946753ba0c7`, and recovery at idle ledger `726` with `no_lock` and no active reservation. The recorded 46,335 tokens and unknown cost remained intact. Project `40`, registry `50`, Hub PID `5968` on build `eHBLDw-8uCZZpW4qtEci7`, Secretary PID `2440`, Discord reader PID `14196`, and the original sequence-3 heartbeat hash were unchanged. Discord writes were zero.

### December 12 Secretary-to-Discord one-block arming

- The read-only preflight on `WinSta0\Default` found no saved December 13 plan and no pending or sending reminders. The owner-only NTFS backup at `C:\Yan2_Projects\Bej-Secretary\.bej-local\backups\phase-one-discord-optin-20261213-1000-20261212T1013145902277Z\state.sqlite3` passed `PRAGMA integrity_check`. SHA-256 `583ea4edd419a3b416d0d1ed6f61cc2d6253ec2a493e9afbe7a7de1b1d4787ef`. The backup folder includes verified copies of `outlook-state.json` and `config.json`. The baseline contained 37 reminder rows and one completed Hub command.
- Hub PID `24088` replaced PID `5968` on `127.0.0.1:3000` with the same build `eHBLDw-8uCZZpW4qtEci7` and process-only Secretary action flags. `/hogwarts` and `/hogwarts/operator` returned HTTP 200. Today is a panel on `/hogwarts`, and the standalone `/hogwarts/today` URL returned 404. Paired `GET /api/hogwarts/today?date=2026-12-13` returned 200, `online`, and `reminderActionsEnabled: true`. Anonymous Today, Operator, heartbeat, task evidence, and Research launch API checks returned 401 with private, no-store caching directives. The temporary owner session was revoked and its old cookie returned 401.
- The sole new source note was `Bej Hub Acceptance/phase-one-discord-optin-20261213.md` in the configured vault. Size 44 bytes and SHA-256 `163394a4e5f1f2c0d1a19496e09bfb4ba9820e1c8f6abfb94fb907295c4f9b34`. Plan `a04d3cc06c9e468e9779ce9856aa1e2d` held only the approved Personal task `e7d693ad97d6e902676b83b8` on December 13 from `10:00` to `10:05` Asia/Manila. Secretary marked Outlook availability stale. The pre-arm snapshot SHA-256 was `97b4518c3671ae2199c65231405b6bcf5e05e20e225f19d23a18f940a863128e`.
- The configured Secretary and reader destination IDs matched. One same-origin `POST /api/hogwarts/secretary` with key `phase1-discord-optin-20261213-1000-v1`, `channel: discord`, and `discordOptIn: true` returned HTTP 200, `armed: 1`, and `replayed: false`. The Hub outbox recorded `complete` on attempt `1`, with command SHA-256 `1797f0c7bce4844b6888469449ae088749d1e98913de5be24eebc25dd6b3ed2c`. Secretary's command receipt was `completed` with the same arming count. Reminder `16b93b2a14bbbac5d046a313` was `pending` for `2026-12-13T02:00:00Z`, with zero delivery attempts and no message ID. There were zero new Desktop rows. All 37 prior queue rows, 18 existing plans, and the prior Hub outbox command matched baseline.
- Secretary PID `2440`, Discord reader PID `14196` with an established Gateway connection, project `40`, registry `50`, idle ledger `726` with `no_lock`, and the sequence-3 heartbeat and its SHA-256 were preserved. Arming sent zero Discord messages.

At 10:00 Asia/Manila on December 13, compare the single shared-channel reminder with the Secretary row `16b93b2a14bbbac5d046a313`. Require `sent` with a delivery message ID and verify the message displays the reminder label, date, Manila time range, and neutral test title only. Check that there is no note body, source path, private metadata, or mention. Keep delivery and shared-channel acceptance open until observed. If the test is abandoned while pending, cancel only that ID through Secretary. After delivery verification, confirm the test note's path, size, and hash before removing it and retain the plan, reminder row, and receipts for audit.

### December 12 Operator action approval wiring

An authenticated same-origin `POST /api/hogwarts/operator` with `{"action":"preview_action_approval","command":{...}}` returns the canonical review, a signed `actionApprovalId`, and `approvalDigest` with `writes: 0`. Applying the same command with both approval fields consumes the exact review before dispatch. The review binds the Hub actor, owner session, target, current resource revision, server policy, parsed command, and five-minute validity. A process restart invalidates outstanding preview IDs. The domain's existing review, authorization, and revision guards still run. Requests without either approval field retain the existing Operator workflow during migration.

Coverage includes admission pause/resume, emergency stop, roster seed and agent status changes, task reassignment, temporary-team create/archive/cleanup, QA acknowledgment, and Discord outbox reconciliation. Stop, QA, and reconciliation retain their native exact review digests. Team cleanup also binds the reviewed set of archived or expired teams. Read-only Operator actions keep their existing paths.

Disposable fixtures verified no approval journal on preview, successful exact reassignment/team creation/admission transitions, wrong-session refusal, target and payload mismatch, stale revision, expiry, and replay refusal even when the domain revision did not move. Twelve focused approval, Operator, temporary-team and Discord tests passed. Core TypeScript passed, and web TypeScript passed using freshly generated isolated route types because the deployed build's generated type files refer to an earlier staging tree. The original web config was restored.

Read-only host verification found Hub PID `24088` on build `eHBLDw-8uCZZpW4qtEci7`, Secretary PID `2440`, Discord reader PID `14196`, project `40`, idle ledger `726` with `no_lock`, registry `50`, and the original sequence-3 heartbeat hash. Reminder `16b93b2a14bbbac5d046a313` remained pending with zero attempts and no message ID. The new Operator code awaits promotion and live verification after reminder closeout. The parent §4 gate remains open.

### December 13 Operator action approval promotion

- On `WinSta0\Default`, Hub PID `15572` served `eHBLDw-8uCZZpW4qtEci7` before promotion. Core and web TypeScript, five focused Operator and approval tests, and the Windows controller transitive-pin test passed. The web check used isolated route types and restored the original config. The release was built from a scratch source snapshot containing the deployed UI work and Operator approval changes. The deferred sprite prototype and unrelated working-tree drafts were excluded.
- Production build `t0xrAFeI_Sa4aSFH30bTA` staged in `tmp/action-approval-stage`. The isolated listener on `127.0.0.1:3199` returned 200 on the five Hogwarts pages and anonymous 401 with `private, no-store` on task evidence, Research launch, Operator and heartbeat. A test-only loopback adapter supplied the production origin to the unchanged owner guard. The isolated owner preview returned 200 and `writes: 0`, one consume returned 200, and the same-revision replay returned 409. The isolated session was revoked. No live application storage was used, and port 3199 closed.
- Restarted only Hub. PID `12784` serves the promoted build on `127.0.0.1:3000` and passed the same five page and four private API checks. A temporary authenticated owner session returned HTTP 200 for `preview_action_approval` on `seed_roster`, revision `1`, SHA-256 `b5d058f7d97c16822e900792f8aa4cbf0f5d14d390b71964f8c50bbd1224eb82`, `writes: 0`, with the approval journal unchanged. The temporary live session was revoked and a subsequent request with it returned 401.
- Rollback `tmp/action-approval-release-rollback` retains build `eHBLDw-8uCZZpW4qtEci7` with 431 files and `BUILD_ID` SHA-256 `542ddbf7056709230c4922dd98a0b556f8db50c9e667c7c450a8203fee3d84a0`. Secretary PID `11628`, Discord reader PID `11820` and its lock, the unchanged `.env.local`, project `40`, registry `50`, idle ledger `726` with `no_lock`, and the sequence-3 heartbeat hash and mtime matched baseline. The parent §4 gate remains open for full cross-surface enforcement.

### December 13 opt-in Discord reminder delivery and cleanup

- Authenticated Secretary `GET /api/reminders` returned reminder `16b93b2a14bbbac5d046a313` for plan `a04d3cc06c9e468e9779ce9856aa1e2d` as `sent` with `attempts: 1` and message ID `1581490851572613196`. A Discord GET matched that ID in the configured shared private channel at `2026-12-13T02:00:01.694Z` (10:00:01.694 Asia/Manila). The surrounding 25-message query contained one exact match. The message contained only the reminder label, date, Manila time range, and neutral title. No source path, note body, private metadata, mentions, or attachments appeared. The verification made no writes to Secretary or Discord.
- Revalidated the canonical path, 44-byte size and SHA-256 `163394a4e5f1f2c0d1a19496e09bfb4ba9820e1c8f6abfb94fb907295c4f9b34` of `Bej Hub Acceptance/phase-one-discord-optin-20261213.md` inside the configured vault. Removed only that file at `2026-12-13T02:02:21.5528583Z` and verified it was absent. Post-cleanup readback preserved the test plan, sent reminder, and completed one-attempt Hub outbox receipt `phase1-discord-optin-20261213-1000-v1`. All 37 prior reminder rows and 18 prior plans exactly matched the verified pretest SQLite backup.
- Hub build `eHBLDw-8uCZZpW4qtEci7`, project `40`, registry `50`, idle ledger `726` with `no_lock`, and the sequence-3 heartbeat hash matched baseline. The running PIDs at closeout were Hub `15572`, Secretary `11628`, and Discord reader `11820`. Each started around 09:42 Asia/Manila, before delivery and this closeout. No service was restarted during verification.

### December 13 cleanup of six historical staged logins

At project revision `40`, idle ledger `726` (`no_lock`), and registry `50`, the owner-approved cleanup revalidated each staged `home/auth.json` as a canonical single-link file under `BejHub-Hogwarts/launches`. It matched each file to the exact registration and completed or recovered run, and matched its approved byte count and SHA-256. Credential data was streamed only into SHA-256.

| Run | Settlement | Bytes |
| --- | --- | ---: |
| `development-5080deebd3aa80170b25ee7aedf31781` | Recovered | 4,159 |
| `development-8980d7b0b7bd77c8befad987b4456c37` | Completed | 4,159 |
| `qa-18bb73ef1b0e6671cfaf302f882c8a3e` | Recovered | 4,159 |
| `qa-36693cbe080287bedd04ce062e0ea118` | Completed | 4,159 |
| `research-03251e870b2c72f01dcb8e63b0d10d16` | Recovered | 4,153 |
| `research-68667e71cb1a9508a792141ad1ae28c0` | Completed | 4,153 |

The cleanup removed only those six files. A recursive inventory found zero staged `auth.json` files. The launch directory inventory matched, with no artifact or receipt deletion. The primary Codex login metadata matched and `codex login status` confirmed ChatGPT authentication. Hub PID `19056` on `geal1Ar0LSpAkOcIzXnhj`, Secretary PID `11628`, Discord reader PID `11820`, project `40`, ledger `726`, registry `50`, and the sequence-4 heartbeat hash and mtime were reverified.

The §6 Working cue remains open. The read-only scope review found that receipt `561` belongs to Research task `2d0f545514f35ca6dc81071d`, which the fixed project-filter Development review refuses. The installed Codex `26.1209.5187.0` executable matched SHA-256 `1b282960b16ec4295ca060ea1dd3f7db6825f6d4c5f030c8e63fb78ab717c418`. The current Development launch and focused MXC check share a different executable pin. No task, source pin, registry, or ledger decision was changed for this review.

### December 13 Development scope review for receipt 561

Verified the completed Research artifact, receipt `561`, the prior owner approval, and all three original sealed files. A fresh Development review binds receipt `561` and the private Research artifact. The four-edit project-filter pilot retains its existing scope and check. The lesson scope permits read-only access to `src/hogwarts/vault-memory-broker.ts` and `src/hogwarts/vault-run-memory.ts`. It permits a private patch proposal only for `tests/hogwarts-vault-memory.test.ts` and offers one separately approved `hogwarts-vault-memory` check.

| Review item | Exact value |
| --- | --- |
| Project and idle ledger | `40`, `726` (`no_lock`), registry `50` |
| Source run and task | `research-62182799a832cf4bcb1ada6654b423ee`, `2d0f545514f35ca6dc81071d` |
| Source receipt digest | `96cae76baf33ade3259598565913d0b03782989b8e5ca9f012c8a178e7cdb4d7` |
| Source artifact | `manifest:2958dceea5223645f075a41b750b9688e9b73733ffa4ca5ca2616191ef296cd2` |
| Source manifest | `manifest:744173fe68009453226d4e86fcaeb580dd2400248e72a6123cb8bab26724f8d5` |
| Source workspace | `workspace:0ec02a0b7bd71910d4a3ef3820352e3e09b5ca0c60317a9a5d7abc3c1be12e2a` |
| Development input review | `28b6bb2ff0b7333d9229d16d9f4653a064613a977c65ccb4e2152caeace4a9a3` |
| Development task and revision digest | `87f2491f4eed211a6af08752`, `f20785d87ff6bc0b413c443ef3489906496fe1488bec345d578080b06328d2be` |
| Step 1 scope approval digest | `f3dea66816776b09d53c9f1c836e9050545e41e701bf8c066c1144443ad51af4` |
| Proposed Development seal | `manifest:1abc6a6a3744f5cb5b270c10615674bcf84f48f9f6af87417e21303dacebc4ef` |
| Proposed Development workspace | `workspace:2c9b9444cfe87b00b0f54cf71d706cf5941bcaf9f93d58845d5ba08ac80169ef` |
| Installed Codex 26.1209.5187.0 executable SHA-256 | `1b282960b16ec4295ca060ea1dd3f7db6825f6d4c5f030c8e63fb78ab717c418` |
| Research controller digest | `a50c139dd54e768a259d86ea6725cbcfc992a8359c9e5a0ab7d59635750afaeb` |
| Development controller digest | `0817e508857cb11c6b330c8468dc41b76dcfd42fadc12b03434382588efbd8cb` |
| QA controller digest | `ba5d58e75c5785cd64bdae133904714869f4b815f81a9bb5dca473761859862f` |

Project creation at `40 → 41` was simulated in memory. It reproduced the same scope digest at revision `41`. First use `saveTask`, then pass `sealApproval` to the private sealed Development approval path. The `parsedProjectApproval` object is the resulting parsed project command for `41 → 42`. The saved, unexpired approval guards publication of the derived workspace.

```json
{
  "saveTask": {
    "action": "create_task",
    "projectId": "d16fc994a91f31684a2d9818",
    "title": "Vault lesson review regression · development",
    "brief": "Review the sealed vault broker and run-memory logic for stale lesson-context invalidation. Propose a regression-test-only patch in tests/hogwarts-vault-memory.test.ts and request the focused hogwarts-vault-memory check.",
    "acceptance": "Keep both runtime sources read-only. Produce an exact private test patch and request separate owner approval for one focused check. The live castle must show Harry Working while the receipt-bound Development run is active and clear the cue after settlement.",
    "idempotencyKey": "receipt-561-development-d16fc994a91f31684a2d9818",
    "expectedRevision": 40
  },
  "createCommandSha256": "b73705d0f1f113ca80cf02d0e4fbbc6d1e6cf98cfe5a172a3b4add88db69286b",
  "sealApproval": {
    "reviewDigest": "f3dea66816776b09d53c9f1c836e9050545e41e701bf8c066c1144443ad51af4",
    "expectedRevision": 41,
    "idempotencyKey": "receipt-561-development-scope-f3dea66816776b09d53c9f1c"
  },
  "parsedProjectApproval": {
    "expectedRevision": 41,
    "idempotencyKey": "receipt-561-development-scope-f3dea66816776b09d53c9f1c",
    "action": "approve_bound_execution",
    "projectId": "d16fc994a91f31684a2d9818",
    "taskId": "87f2491f4eed211a6af08752",
    "policy": {
      "budgetControl": {
        "mode": "observational",
        "hardStop": false,
        "limits": {
          "time": false,
          "tokens": false,
          "cost": false
        }
      },
      "model": "gpt-6.2-sol",
      "allowedPaths": [
        "src/hogwarts/vault-memory-broker.ts",
        "src/hogwarts/vault-run-memory.ts",
        "tests/hogwarts-vault-memory.test.ts"
      ],
      "tools": [
        "read_files",
        "edit_files",
        "run_tests"
      ],
      "maxMinutes": 30,
      "tokenBudget": 100000,
      "maxCostUsd": 0
    },
    "inputManifestDigest": "1abc6a6a3744f5cb5b270c10615674bcf84f48f9f6af87417e21303dacebc4ef",
    "sealedReviewDigest": "28b6bb2ff0b7333d9229d16d9f4653a064613a977c65ccb4e2152caeace4a9a3"
  },
  "approvalCommandSha256": "49599f5f03923844a78c1cb45e18d1c024b36441ff6cd35adb4eb58867d2219e"
}
```

The fixed check’s read-only inventory digest is `0d759a20cb1a9bbf066b5b2c464370af567c74030f4d79a7dfa1f435f3dad1fa`. It binds `check-support:20098ed1976b35b0fe287203d3f12ae7ff8c11335aba3c3c0418ec3b2e4f692e` and `check-dependencies:e1de098fde35a2753c85284900e907da59c5b9874209d87ca1688bf6222aba75`. The support bundle is pending separate publication approval.

```powershell
node --experimental-sqlite --import tsx scripts/hogwarts-attention-check-inventory.ts --vault-memory
```

Both TypeScript checks passed. The web check used fresh route types in an isolated copy. Twenty-two focused tests and the transitive controller pin test passed with disposable Windows fixtures. The native check and live Working cue still require a later owner-approved run. The deployed Hub was left on its existing build. The review made zero project, ledger, registry, vault or check-bundle writes.

### December 13 approved Development scope and no-model probe review for receipt 561

Applied both approved commands on `WinSta0\Default`. Project 40 → 41 created task `87f2491f4eed211a6af08752` with command SHA-256 `b73705d0f1f113ca80cf02d0e4fbbc6d1e6cf98cfe5a172a3b4add88db69286b`. Project 41 → 42 applied scope review `f3dea66816776b09d53c9f1c836e9050545e41e701bf8c066c1144443ad51af4` with command SHA-256 `49599f5f03923844a78c1cb45e18d1c024b36441ff6cd35adb4eb58867d2219e`. The grant expires December 14 at `07:19:09.067 UTC` (`15:19:09.067 Asia/Manila`).

Verified `workspace:2c9b9444cfe87b00b0f54cf71d706cf5941bcaf9f93d58845d5ba08ac80169ef` against derived manifest `1abc6a6a3744f5cb5b270c10615674bcf84f48f9f6af87417e21303dacebc4ef`. The broker and run-memory sources are read-only. `tests/hogwarts-vault-memory.test.ts` is the sole editable path for patch proposals.

Published the reviewed `hogwarts-vault-memory` support and dependency bundles using inventory SHA-256 `0d759a20cb1a9bbf066b5b2c464370af567c74030f4d79a7dfa1f435f3dad1fa`. Both references below verified during candidate preparation, and the incoming copy was removed. No check was registered or started.

Two read-only ConPTY reviews matched for `development-45af55f4f59ac40063a45fb660ea5cdc`. The launch review SHA-256 was `e63f0d6a893e5ece344605cac2a321cf377c14d8b09cc55d4c4e39d032f70449`. The probe command below binds both bundles and the verified Codex `26.1209.5187.0` executable. Run it only after separate owner approval. The probe may create temporary synthetic canaries and register evidence. Credential staging, Start, and the focused check require separate decisions.

```powershell
Set-Location 'C:\Yan2_Projects\Bej_Hub'
$env:TSX_DISABLE_CACHE = '1'
$env:BEJ_HUB_LIVE_CODEX = '1'
$env:BEJ_HUB_LIVE_VAULT = '0'
$exe = 'C:\Program Files\WindowsApps\OpenAI.Codex_26.1209.5187.0_x64__2p2nqsd0c76g0\app\resources\codex.exe'
node --experimental-sqlite --env-file-if-exists=.env --env-file-if-exists=.env.local --import tsx `
  scripts/hogwarts-development-candidate.ts probe `
  --research-run research-62182799a832cf4bcb1ada6654b423ee --executable $exe `
  --support-ref check-support:20098ed1976b35b0fe287203d3f12ae7ff8c11335aba3c3c0418ec3b2e4f692e `
  --dependency-ref check-dependencies:e1de098fde35a2753c85284900e907da59c5b9874209d87ca1688bf6222aba75 `
  --reviewed-digest '6fee0fecde62db6eb40366fcd2ee66b882c9fbf686a56ee63443e7fdb3424c9e'
```

Hub PID `16488` served build `vQyENrVVpJjUIyXS4qk3y`. Secretary PID `11628`, Discord reader PID `11820`, ledger `726` (`no_lock`), registry `50`, sequence-4 heartbeat hash and mtime, and the vault fingerprint matched their baselines. The probe remains pending and the §6 Working cue stays open.

### December 13 Development differential loopback review for receipt 561

The approved strict probe for `development-45af55f4f59ac40063a45fb660ea5cdc` refused at `verify_loopback`. The sandbox reported `os_timed_out` with zero accepted connections. Its Windows job and nested processes terminated, all 11 canaries and the temporary launch directory were removed, and registry 50 recorded no success receipt.

Development now binds `--loopback-proof differential` to the owner-reviewed candidate digest and uses the existing Windows comparison. An OS timeout with zero accepted connections enters the comparison only after the exact probe passes its other checks. The three disposable arms must observe `0 / 1 / 0` connections with native zero-active termination in each arm. The positive control uses synthetic loopback-only code in a separate temporary workspace. The strict explicit-denial mode remains the default.

Core TypeScript and the web TypeScript check passed. The web check used fresh route types in an isolated copy because the live generated types contain stale paths. All 49 focused Windows tests passed, including the transitive controller pin check and fixtures that refuse a restricted connection and a failed positive control.

Two read-only previews matched for `development-ebbdec0185928149343596bb0c09ad3f`. The Development controller SHA-256 is `df28531ecc47fd804c96dc3005044e2a1a4e2e104773175756a5d825072ef189` and the launch review SHA-256 is `3c99f1f24f55270e05c6ab60a6422cc145ad8d9c1a3897b855898a2104410a1e`. The previously approved scope and verified bundles are unchanged. The scope grant expires December 14 at `15:19:09.067 Asia/Manila` (`07:19:09.067 UTC`).

Project 42, idle ledger 726 (`no_lock`), registry 50, service PIDs, sequence-4 heartbeat, and the vault fingerprint matched baseline. The refreshed live probe awaits separate approval. The §6 Working cue stays open.

```powershell
Set-Location 'C:\Yan2_Projects\Bej_Hub'
$env:TSX_DISABLE_CACHE = '1'
$env:BEJ_HUB_LIVE_CODEX = '1'
$env:BEJ_HUB_LIVE_VAULT = '0'
$exe = 'C:\Program Files\WindowsApps\OpenAI.Codex_26.1209.5187.0_x64__2p2nqsd0c76g0\app\resources\codex.exe'
node --experimental-sqlite --env-file-if-exists=.env --env-file-if-exists=.env.local --import tsx `
  scripts/hogwarts-development-candidate.ts probe --loopback-proof differential `
  --research-run research-62182799a832cf4bcb1ada6654b423ee --executable $exe `
  --support-ref check-support:20098ed1976b35b0fe287203d3f12ae7ff8c11335aba3c3c0418ec3b2e4f692e `
  --dependency-ref check-dependencies:e1de098fde35a2753c85284900e907da59c5b9874209d87ca1688bf6222aba75 `
  --reviewed-digest '73f00b31e85e4322335305f7bdd5ded7b2abe2bdc58302d74d261fed03c90b48'
```

### December 13 Development differential probe receipt and launch review for receipt 561

The owner-approved probe for `development-ebbdec0185928149343596bb0c09ad3f` registered `probe:8b8ca616592d1ddbb1a3ac943946c1bd79f9366b25614e0b7621a19abc84606b` at registry 51 (receipt `probe-93bbdbe5-57b8-482a-9308-06c669aa8003`). Verified evidence SHA-256 `44dd4388456b81c5d5dfa7a2e9c2dcd2b5f5b43bee51b4d6dec10b0d103e44f1`, all three sealed inputs and 11 protected-root denials. Restricted, unrestricted and restricted arms observed `0 / 1 / 0` loopback connections. Native zero-active termination and nested process cleanup were confirmed. Temporary launch and comparison directories were removed. No credentials were copied and no model turn started.

The read-only launch review returned staging approval digest `d29ba64d31951a1d84a7572123d29a2a51e516492cbaa8d3d707b1de1665aa77`, command SHA-256 `b41b4d19d6184d4f0c1c7a3d3c623784eb3a38c7b98e7ab11bb11421b693d63e`, and registration selector `development-launch-73f00b31e85e4322335305f7bdd5ded7`. Start uses candidate digest `73f00b31e85e4322335305f7bdd5ded7b2abe2bdc58302d74d261fed03c90b48` with that registration. The proof and reviewed grant expire `2026-12-13T08:20:39.781Z` (`16:20:39.781 Asia/Manila`). The separate `hogwarts-vault-memory` check review is generated from the active run's proposed patch and requires approval of its exact digest in the owner terminal.

Registry remained 51 during the review. Project 42, idle ledger 726 (`no_lock`), the three service PIDs, sequence-4 heartbeat, and the vault fingerprint matched their baselines. The staging grant, Start, and focused check await separate owner decisions. The §6 Working cue remains open.

### December 13 interrupted Development recovery and owner-declined check handling

Run `development-ebbdec0185928149343596bb0c09ad3f` exited with code 0 and zero active processes, confirmed by `evidence:e39aef59b2ea04c2826b959f906e1ee5eae94d29cbdf7a6d808b51a991850c60`. Ledger 907 retained an unknown reservation at fence 21 and one recorded proposal, `patch:30e6dc42837341ae474462488a2314e7063139bca23e513d6a00bffdf47fe4fb`, with no published change set. The run recorded 164,280 tokens and 241,892 ms. Cost remained unknown.

Development recovery now binds retained patch references and the registry revision to the review. It checks the session-bound native receipt and refuses an already published change set even if the ledger lacks the manifest reference. Apply still requires an expired or withdrawn launch grant. A declined check now produces `declined_by_owner`, settles after confirmed termination, and preserves proposed patches without publishing a change set.

Core TypeScript, web TypeScript with isolated generated route types, and the transitive controller pin check passed. The Development controller SHA-256 is `4ad115615b4e45cdb59f8f5a8f202b68a5aee08e2bea8d6dad60863de441caf4`. Focused fixtures verified patch retention and usage settlement, refusal of invalid termination and an active grant, and durable `declined_by_owner` settlement without a change set. The Development/QA budget and dispatch regression passed in isolation after reaching its timeout while other Windows fixtures were running.

The read-only preview bound ledger 907, registry 52, fence 21, and the retained patch to recovery SHA-256 `d19e14d0626a2587b66937ea44eee7e5367321d0bfcc6c92ae562e4428217ca8`. The grant was active during preview and expires at `2026-12-13T08:20:39.781Z` (`16:20:39.781 Asia/Manila`). Recovery awaits separate owner approval. Project 42, registry 52, ledger 907, the staged login, the vault, the three service PIDs, and the sequence-4 heartbeat matched their baselines.

```powershell
Set-Location 'C:\Yan2_Projects\Bej_Hub'
$env:TSX_DISABLE_CACHE = '1'
node --experimental-sqlite --env-file-if-exists=.env --env-file-if-exists=.env.local --import tsx `
  scripts/hogwarts-recover-development.ts apply `
  development-ebbdec0185928149343596bb0c09ad3f `
  evidence:e39aef59b2ea04c2826b959f906e1ee5eae94d29cbdf7a6d808b51a991850c60 `
  'd19e14d0626a2587b66937ea44eee7e5367321d0bfcc6c92ae562e4428217ca8'
```

### December 13 recovered Development staged-login cleanup and same-seal retry review

After launch-grant expiry, the exact approved recovery `d19e14d0626a2587b66937ea44eee7e5367321d0bfcc6c92ae562e4428217ca8` released the worker slot at ledger 908. The run retains its patch proposal and native zero-active receipt. Recorded usage remained 164,280 tokens and 241,892 ms with unknown cost. No change set was published.

Applied the single-file cleanup review `49802ff5bd432f7c5e29f9891e777fd58111e373a43e5d537fba881c5e6a2631` for `development-ebbdec0185928149343596bb0c09ad3f`. Verified the 4,174-byte staged copy, owner-and-SYSTEM-only NTFS ACL, and metadata identity SHA-256 `00af5e82e5ef0dd1c87f3dc3a8b352a6258d88240e1eb488a09dc027768dbd73` before removing only that run's `home/auth.json`. The launch directory and evidence remained. There were zero staged `auth.json` copies under the launches root. Primary Codex login metadata matched and `codex login status` reported ChatGPT. The staged credential contents were neither parsed nor printed.

The read-only retry review binds project 42, idle ledger 908, the same three-file manifest and the same verified workspace. The original observational policy and parent accounting are preserved. The 30-minute, 100,000-token and zero-cost values are observational settings with their limit switches off. Registry 52, the three service PIDs, the sequence-4 heartbeat, and the vault fingerprint matched baseline. The retry allocation and §6 Working cue remain open.

```json
{
  "retryReview": {
    "version": 1,
    "previousRunId": "development-ebbdec0185928149343596bb0c09ad3f",
    "previousApprovalId": "receipt-561-development-scope-f3dea66816776b09d53c9f1c",
    "projectId": "d16fc994a91f31684a2d9818",
    "taskId": "87f2491f4eed211a6af08752",
    "projectRevision": 42,
    "ledgerRevision": 908,
    "scopeDigest": "f3dea66816776b09d53c9f1c836e9050545e41e701bf8c066c1144443ad51af4",
    "manifestDigest": "1abc6a6a3744f5cb5b270c10615674bcf84f48f9f6af87417e21303dacebc4ef",
    "workspaceRef": "workspace:2c9b9444cfe87b00b0f54cf71d706cf5941bcaf9f93d58845d5ba08ac80169ef",
    "model": "gpt-6.2-sol",
    "policy": {
      "budgetControl": {
        "mode": "observational",
        "hardStop": false,
        "limits": {
          "time": false,
          "tokens": false,
          "cost": false
        }
      },
      "model": "gpt-6.2-sol",
      "allowedPaths": [
        "src/hogwarts/vault-memory-broker.ts",
        "src/hogwarts/vault-run-memory.ts",
        "tests/hogwarts-vault-memory.test.ts"
      ],
      "tools": [
        "read_files",
        "edit_files",
        "run_tests"
      ],
      "maxMinutes": 30,
      "tokenBudget": 100000,
      "maxCostUsd": 0
    },
    "parentAuthorizationDigest": "28fa3c8d92625e6e516e868673f6e0b78dd8de73a2226d7e46229e3a2469e782",
    "usage": {
      "elapsedMilliseconds": 241892,
      "tokens": 164280,
      "costMicrousd": null
    },
    "remaining": {
      "milliseconds": 1800000,
      "tokens": 100000,
      "costMicrousd": 0
    },
    "digest": "db3efb058a7b0d6e170174c803c981a08dbc6fbeea1f9655a592b1608dfa4b5c"
  },
  "sealApproval": {
    "reviewDigest": "f3dea66816776b09d53c9f1c836e9050545e41e701bf8c066c1144443ad51af4",
    "expectedRevision": 42,
    "idempotencyKey": "development-retry-db3efb058a7b0d6e170174c803c981a08dbc6fbeea1f9655a592b1608dfa4b5c"
  },
  "parsedCommand": {
    "expectedRevision": 42,
    "idempotencyKey": "development-retry-db3efb058a7b0d6e170174c803c981a08dbc6fbeea1f9655a592b1608dfa4b5c",
    "action": "approve_bound_execution",
    "projectId": "d16fc994a91f31684a2d9818",
    "taskId": "87f2491f4eed211a6af08752",
    "policy": {
      "budgetControl": {
        "mode": "observational",
        "hardStop": false,
        "limits": {
          "time": false,
          "tokens": false,
          "cost": false
        }
      },
      "model": "gpt-6.2-sol",
      "allowedPaths": [
        "src/hogwarts/vault-memory-broker.ts",
        "src/hogwarts/vault-run-memory.ts",
        "tests/hogwarts-vault-memory.test.ts"
      ],
      "tools": [
        "read_files",
        "edit_files",
        "run_tests"
      ],
      "maxMinutes": 30,
      "tokenBudget": 100000,
      "maxCostUsd": 0
    },
    "inputManifestDigest": "1abc6a6a3744f5cb5b270c10615674bcf84f48f9f6af87417e21303dacebc4ef",
    "sealedReviewDigest": "28b6bb2ff0b7333d9229d16d9f4653a064613a977c65ccb4e2152caeace4a9a3"
  },
  "commandSha256": "e41fcd582968b4381e3ee991cefca41b6ff2240da249e802101edccacbf3e41a"
}
```
