# Local worker admission control

The local operator can pause or resume new native reservations through the existing run-status command. The controller stores each approved change in an append-only journal. Its pause check runs before loading a task and again under the shared project lock before reserving the worker. A reservation that already exists can finish under its original approval. Secretary and the no-model containment workflow keep their separate controls.

```powershell
node --experimental-sqlite --env-file=.env --import tsx scripts/hogwarts-run-status.ts --worker-admission
node --experimental-sqlite --env-file=.env --import tsx scripts/hogwarts-run-status.ts --worker-admission pause
node --experimental-sqlite --env-file=.env --import tsx scripts/hogwarts-run-status.ts --worker-admission pause <approved-digest>
```

Use `resume` in place of `pause` for a resume review and apply. A stale request fails, and retrying an earlier exact command returns the current state. Invalid control records block new admission and require operator review.

The 76 focused tests verified pause during task loading, continued completion of an active reservation, exact replay after resume, refusal of damaged records, and the existing worker and ledger behavior. The controller pin test and both TypeScript checks passed. Live control revision 0 reports `open`; the read-only preview created no control records.

## Staged release and live verification

Production build `zPcxOaUqcK-IMQYo3FTxQ` is staged at `tmp/worker-admission-stage`. The bundled Research Start API contains the admission guard. Approval covers a loopback Hub restart with `xGIeMlzV8brX9aBRg_src` retained for rollback and route smoke checks after restart.

The idle pause and resume exercise is separately bound to review digest `dd52c189146f9192e9445747c903795ef937af902ae48d30ce94eb2f18fbc6d1` in `tmp/worker-admission-live-review.json`. After the release, the exercise requires project revision 19, ledger revision 439, an absent worker lock, and open control revision 0. It applies the exact pause, verifies that the controller rejects a call before loading any task, and resumes using a digest derived from that exercise's persisted pause. On an assertion failure it still attempts restoration if its pause is current. Expected final state is open at control revision 2 with project and ledger revisions unchanged and the worker lock absent. The exercise uses sentinel callbacks and starts no model or native worker.

## Approved deployment and live result

On November 20, 2026 (America/Denver), Hub build `zPcxOaUqcK-IMQYo3FTxQ` started on loopback. Hogwarts, Connect, and Research returned HTTP 200. Anonymous task evidence returned HTTP 401 and `Cache-Control: no-store, private`. Secretary kept listener PID 15420. Build `xGIeMlzV8brX9aBRg_src` is available in `tmp/worker-admission-release-rollback`.

The approved idle exercise recorded pause at control revision 1. The controller refused the call before task loading and no sentinel callback ran. The derived resume restored open admission at revision 2. Project revision 19 and ledger revision 439 stayed fixed, the worker lock stayed absent, and no model or native worker started. The receipt is in `tmp/worker-admission-live-result.json`. The live exercise verified idle admission. Completion of an already-reserved run during a pause is covered by the synthetic regression.

## Read-only admission status

Use `--inspect-worker` for a snapshot or `--watch --inspect-worker` for changes alongside the reservation and lock. The `admission` field contains only the state and its independent revision. A pause or resume can produce a status line even when the ledger cursor stays fixed. Unreadable or invalid admission records report `unavailable` and keep the rest of the inspection visible. The redacted event stream keeps its existing fields and ledger cursor.

The live terminal smoke check observed open admission at revision 2, ledger revision 439 and no worker lock. At cursor 439, the redacted stream returned an empty event list and the existing three fields. A disposable test also exercised open, paused, unavailable and resumed observations without changing the ledger cursor.

The owner-paired Research launch page reads the same state on page load. Refresh the page to see a change made in the local terminal. The page exposes the state as text under the existing owner check. Admission enforcement still reads the journal at Start.

Build `nElxIen99skiIoeZK9rK7` is staged in `tmp/worker-admission-status-stage`. An isolated loopback smoke test served this exact build with a disposable project and owner session. It rendered open, paused, and unavailable for the paired session and showed only the owner-connect prompt for the anonymous request. The 66 focused tests, core and web TypeScript checks, and the strict CLI check passed.

The full run passed 424 of 426 tests. A Windows fixed-check test timed out under the full run and passed when rerun in isolation. The QA recovery test used an expired hard-coded approval date. After the fixture was changed to use a fresh clock, the isolated test passed. The full run was recorded before that fixture correction.

Approval is for a loopback Hub-only restart with `zPcxOaUqcK-IMQYo3FTxQ` retained for rollback. After release, verify the owner-connect prompt without status as an anonymous viewer, the current open status in paired Chrome, and the matching idle terminal snapshot. These checks use the existing control state and require no model or worker run.

### Released admission status

On November 21, 2026 (America/Denver), the approved build `nElxIen99skiIoeZK9rK7` went live on loopback. Hogwarts, Connect, and anonymous Research returned HTTP 200. Anonymous Research showed the owner-connect prompt with admission status hidden. Anonymous task evidence returned 401 with no-store caching. Secretary kept its listener, and the terminal confirmed open admission at revision 2 and an idle worker at ledger revision 439. The previous build is retained in `tmp/worker-admission-status-release-rollback`.

Paired Chrome acceptance passed on retry. A fresh Chrome tab reached the Great Hall and followed its Research launch link. The owner view displayed **Worker admission is open.** No run was started.
