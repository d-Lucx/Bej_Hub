# Hogwarts planning office: local preview and assignments

The opt-in office is at `http://127.0.0.1:3000/hogwarts`. The original studio at `/` remains available. The office provides a procedural pixel/isometric Great Hall, character selection, plan filters, synthetic connection scenarios, local owner access, a read-only connection to Secretary's saved plan, and separate local assignment tracking.

**Not enabled yet:** Codex execution, remote heartbeat transport, automatic learning, urgent quiet-hour exceptions/catch-up summaries, or full castle assets. Assignments track ownership without executing work. A profile is not a running agent. Preview data is labeled and never used as a live error fallback.

On November 16, 2026 (Denver), the owner approved and executed the local vault configuration, scoped bridge pairing and owner browser setup. The owner-visible daytime desktop test, restart/no-duplicate verification and exact repeat-source/Hub closeout are now complete. Earlier missed and visually unconfirmed attempts remain recorded. See [live evidence](HOGWARTS-PHASE-ONE-LIVE-VERIFICATION.md). The instructions below remain the manual provisioning procedure for an unconfigured checkout; existing grants do not need to be rotated just because the page is reopened.

## Preview

Phase 1 now includes project dates/priorities/prerequisites, owner outcome history, daily briefing/carryover proposals, stable selected-plan assignment linkage and native Secretary review handoffs. See [Phase 1 verification](HOGWARTS-PHASE-ONE-FINISH-VERIFICATION.md). For live setup, use the reviewed [acceptance package](HOGWARTS-PHASE-ONE-LIVE-ACCEPTANCE.md); a vault mismatch is not resolved by simply hiding its warning. `/hogwarts` Discord command definitions require explicit registration before live use.

From the Hub checkout, with dependencies already installed:

```powershell
node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 3000
```

Open `/hogwarts`. The default is a synthetic preview; no pairing, model calls, vault reads, or Discord messages occur. Try Connected sample, No saved plan, Stale saved screen, and Laptop unavailable. Choose a character through its room sprite or the equivalent keyboard-accessible buttons. Live mode requires an authenticated local owner session.

## Connect the owner session

In a second terminal, from the Hub checkout:

```powershell
node --import tsx scripts/hogwarts-pair.ts
```

Enter the displayed one-use code at `http://127.0.0.1:3000/hogwarts/connect`. Keep the code private; it expires in ten minutes. The HttpOnly owner session lasts eight hours. Use the same host (`127.0.0.1`, not an alias) throughout. Generate a new code when needed. Owner access grants no Secretary API permissions by itself.

The pairing CLI loads the same environment files as Hub, including `BEJ_HOGWARTS_OWNER_DIRECTORY`. A code created by the older command without this setting may have gone into the fallback directory. Generate a fresh code from the updated checkout. If running `next dev`, set `NODE_ENV=development` in the pairing terminal to use the same development overrides.

### Windows Startup

The current user's Startup folder contains `Bej Hub.lnk`. It runs `scripts/Start-BejHubTray.vbs` through the Windows GUI script host and starts the PowerShell tray hidden. The tray uses `app/favicon.ico`, the same multi-size icon served by the Hub website. The tooltip shows Hub and Discord reader status. The menu also shows the Secretary listener, opens Hub, refreshes status, and quits the tray without stopping services.

The tray runs `Start-BejHub.ps1` in a hidden child. That launcher checks both ports, keeps healthy listeners in place, starts missing services independently, and checks Hub readiness before requesting Discord reader startup. **Check / Start Discord Reader** is available when the Hub is listening, the reviewed task is ready, and the reader lock is absent or records a dead PID. The scheduler starts the hidden GUI wrapper, and the supervisor launches Node without a console. The reader itself verifies and archives stale locks. Following a disconnect, the tray can show **check link** until the reader logs a reconnect. Secretary still uses `pythonw.exe --no-open` and owns its green **b** icon. Startup diagnostics are in `data/diagnostics/`, with `bej-hub-tray-startup.*.log` for the bootstrap and `bej-hub-startup.*.log` for the Hub server.

The installed setup has two Discord bot identities in the same private channel. Secretary uses its Credential Manager entry for outbound reminders. Hub's scheduled Gateway reader receives office interactions. Hub reads Secretary state through the paired local HTTP bridge.

Test the tray without starting services with `cscript //NoLogo scripts/Start-BejHubTray.vbs --check-only` from the repository. To reload just the icon, quit the tray from its menu, then run `wscript //B //NoLogo scripts/Start-BejHubTray.vbs --tray-only`. Installations with the reviewed legacy reader action can update its definition with `powershell -NoProfile -File scripts/hogwarts-discord-task.ps1 -Action UpdateAction`. This changes the next launch without stopping a running reader. A fresh Windows sign-in remains the final Startup acceptance check.

Revoke local owner sessions:

```powershell
node --import tsx scripts/hogwarts-pair.ts --revoke
```

The next live poll clears private plan data after authorization denial. This does not revoke Secretary's separate snapshot credential.

## Pair the read-only Secretary bridge

The Secretary source includes the new route, but a previously running process will not acquire it until updated/restarted. This development work does **not** restart that process. Choose an appropriate time to update it through its normal launcher; recording must remain manual and no generic Discord test is needed.

In `C:\Yan2_Projects\Bej-Secretary`:

```powershell
./.bej-local/venv/Scripts/python.exe ./bej-companion/hub_pair.py pair
```

This explicit command grants only `hub.snapshot.read`, storing a new random credential and stable opaque instance ID in Windows Credential Manager. It does not read or move notes, change the current vault, arm reminders, or start either service. Pairing again rotates the snapshot credential. Hub reads it server-side through a captured local helper pipe; it never reaches browser code or logs. The `read-credential` helper action is internal and must not be run in a visible terminal.

The default Hub lookup expects Secretary to be a sibling checkout named `Bej-Secretary` with its existing Windows Python environment. For a different checkout, set server-side `BEJ_SECRETARY_ROOT` to that trusted path before launching Hub. The HTTP destination remains fixed at `127.0.0.1:8766`.

After updating Secretary and pairing, choose **Use live plan**. The office reads the latest stored draft for the selected Manila date. If no draft exists, create one in Secretary first. Snapshot polling does not rescan sources or reconcile reminders, and this freshness limit is shown in the interface.

Revoke the bridge:

```powershell
./.bej-local/venv/Scripts/python.exe ./bej-companion/hub_pair.py revoke
```

Revocation takes effect on the next bridge request without a service restart. Plan data already obtained by the authenticated owner may remain as a labeled stale local screen after a bridge-service failure; the owner session still controls access. No plan cache is persisted by Hub in this increment.

## Local assignment tracking

The Today screen now supports assignees **You**, **Hermione (Research)**, **Harry (Development)** and **Cedric (QA)**, plus Unassigned. Choose a person/role and press **Save assignment** in live mode. This records ownership only; it does not start Codex, send a notification, check a note task, or alter Secretary's schedule/reminders/calendar.

Preview mode offers **Try assignment** with browser-memory changes only. Reloading or switching plan date/mode resets those changes. Live controls require the local owner session and a fresh reachable snapshot; they are disabled in stale/offline/remote views. If another tab or plan draft changed, refresh and choose again rather than overwrite it.

Assignment history is stored in Git-ignored `data/hogwarts-assignments/` as immutable numbered commits. It contains stable task identifiers, assignee/version/time and request hashes, never task titles or note bodies. Assignment versions survive new Secretary draft IDs when source identity remains the same. Source renames/title edits that change Secretary's identity need deliberate reconciliation; no task ownership is inferred from a similar title.

An interrupted temporary write is not a commit. Corrupt published commits fail closed rather than reset history. A crashed writer may leave `write.lock`; stop Hub, then run `node --import tsx scripts/hogwarts-pair.ts --reset-assignments` to clear only that lock. The command refuses while port3000 is listening or its state is uncertain. It never removes assignment history. Do not manually edit commits; retain backups before any future recovery/compaction.

## Scoped planning and reminder controls

The **Plan & reminders** panel rebuilds the current task list into a new local Secretary draft, or explicitly arms/disarms reminders for its tasks. The target date and capacity are editable. Desktop is initially selected; choosing the shared private Discord destination is opt-in. No action runs merely because the page opens or a destination is selected.

These controls require new, independent grants. The existing snapshot pairing remains read-only. From the Secretary checkout, the owner may explicitly grant only the needed capability:

```powershell
./.bej-local/venv/Scripts/python.exe ./bej-companion/hub_pair.py pair --scope planning
./.bej-local/venv/Scripts/python.exe ./bej-companion/hub_pair.py pair --scope reminders
```

Planning grants `hub.plan.manage`; reminder controls grant `hub.reminders.manage`. These commands do not start either service, scan notes, execute a task, send a test notification, or change the vault. A previously running Secretary must be deliberately updated/restarted to acquire the new routes; this work has not restarted it or run these pairing commands. The new paths require the chosen Bej Hub vault to match the configured Secretary vault before writes; cutover remains a separate reviewed setup action.

To revoke just one capability, use the corresponding `revoke --scope planning` or `revoke --scope reminders` command. Default `pair`/`revoke` still affects only snapshot access. Revoking command access blocks future calls; it does not cancel previously armed reminder jobs. Use explicit disarming or Secretary's own pause controls for those.

Rebuilding checks the saved tasks against current source identities/fingerprints and creates a new local draft. It does not save an Obsidian note, check source tasks, publish Outlook changes or call a cloud model. Planning-only commands do not reconcile/cancel reminders. Existing reminder times remain unchanged until explicitly re-armed; the table shows stored reminder times and marks earlier-draft origins.

Scoped arming never enables a globally paused destination. Enable/resume that destination deliberately in Secretary first; Hub will otherwise report **Destination paused**. Disarming affects matching same-day tasks and the selected destination across draft IDs, preserving other tasks/channels. Actual dispatch remains in Secretary, with its existing quiet-hour rules. Urgent bypass/catch-up aggregation are not claimed by this slice.

Each command uses a durable idempotency receipt. Exact retries return the prior result; changed payloads with the same key conflict. An interrupted/unknown outcome is never automatically replayed. If the interface says the outcome is uncertain, inspect Secretary before creating another request. Refresh-required source changes must be reviewed in Secretary. Preview controls only simulate results in memory; they cannot issue live commands.

## Vault and data boundary

The chosen office vault is `C:\Users\Renelyn\Documents\Bej Hub`. If Secretary is still using an older vault, the interface reports a mismatch. No automatic migration occurs. Reconcile source identities, reminder history, and backups before deliberately changing Secretary's configuration. Missing source tasks must not be interpreted as completed.

Saved plan content stays local. The hosted office is status-only and reports that heartbeat transport is not configured; it does not fetch its own loopback as though it were the laptop. A future heartbeat can contain connection metadata only. Never put private tasks, credentials or server/channel identifiers into this documentation or Git.

## Checks and rollback

Hub checks use the installed tools directly:

```powershell
node --import tsx --test tests/*.test.ts
node node_modules/typescript/bin/tsc --noEmit
node node_modules/typescript/bin/tsc --project tsconfig.web.json --noEmit
node node_modules/next/dist/bin/next build --webpack
```

Secretary tests, from `bej-companion`:

```powershell
../.bej-local/venv/Scripts/python.exe -m unittest discover -p 'test_*.py'
```

Tests use synthetic/temporary data. In the Codex Windows sandbox, Python socket/event-loop and Chrome operations may need an approved unsandboxed test run; do not change production networking to work around a test restriction.

## Project workspaces and review records

Open the **Projects** navigation link in `/hogwarts`. Preview uses synthetic in-memory projects. Switch to the live office and connect the existing local owner session to save real project records. This does not require Secretary to be online or any additional credential pairing.

Create a workspace, select it, then add a bounded brief with acceptance criteria. Record a development session reference and its changes/check evidence. A separate QA reference can then record either changes requested or passed acceptance criteria. A new development revision returns the task to QA; old evidence remains in history. These are owner-entered records, not executed or independently verified sessions. No Codex process, Discord update, reminder or repository operation is triggered.

Each project has a reserved `projects/<id>` knowledge namespace. These are logical partitions for the future agent access layer; they do not create vault folders, enforce filesystem ACLs, or grant access. A repository path is an informational reference only. Existing Secretary assignments remain independent; automatic synchronization is not implemented.

To bring a saved plan task into a project, first load a current saved plan in Today, choose the project, and expand **Import a Secretary task**. Select a task and enter its bounded instructions and acceptance criteria. The server verifies the snapshot/date/instance/source and vault reconciliation, then copies only that task's title, estimate and category with source provenance. It never copies the note body, path, fingerprint, reminders or the rest of the plan. Stale/disconnected imports are disabled; creating manual briefs still works independently of Secretary.

An imported brief is a local point-in-time copy: later draft changes, reminder changes or source completion do not synchronize into it. The same stable source identity cannot be imported twice into one project, even across draft IDs. A deliberate import into another project is independent. A lost response can safely replay the exact saved import during a Secretary outage without fetching the source again. No model request, note write, assignment change or reminder arming accompanies import.

Dumbledore's **attention desk** appears above the project selector. It summarizes all currently loaded project records: requested changes first, then separate QA, then missing/expired/invalid execution approval, followed by approved planning waiting on the unconnected runtime. QA-passed records remain in project history and are excluded from action items. The owner-action count excludes approved planning. Filters do not change saved data. **Open brief** switches projects, scrolls to the task and moves keyboard focus there. Initially twelve items are shown; **Show more** reveals another twelve. Scope approval validity is checked against the current clock and refreshed every 30 seconds while mounted. Refresh project records to load changes from another browser/session. Preview now contains two synthetic project workspaces for cross-project testing. This is a deterministic saved-state summary, not an AI briefing, live worker monitor or Discord alert.

Private project briefs and review evidence live in ignored `data/hogwarts-projects/`, an append-only journal. Back up the whole directory while Hub is stopped. On an uncertain save, retry the same save before another mutation. Stale revisions require a refresh. A corrupt journal fails closed and needs deliberate recovery from a verified backup; never delete individual numbered entries. A crash may leave `write.lock`: stop Hub, confirm no writer is running, and remove only that exact lock file before restarting. There is no automatic lock expiry or destructive recovery.

The requested reference, `docs/superpowers/specs/assets/hogwarts-great-hall-concept-v1.png`, now appears in the Great Hall as the scene backdrop, served unchanged from `public/hogwarts/art/`. Click the illustrated characters or use the character buttons to select profiles. Lighting overlays respect reduced motion and the pause control. The artwork remains a flat illustration; character walking, movable furniture and fully layered fire/candle animation still require separate assets.

## Execution scope approvals

Under each project brief, expand **Execution scope & approval**. Enter a model allocation, exact relative project files (one per line), allowed read/edit/test tools, token allocation, USD cost cap and 1–30 minutes. Zero USD means no new model cost is allowed; it does not infer a paid allocation or subscription entitlement. Native form validation and server-side schemas apply. Secret/private names, absolute paths, traversal, directory/glob grants, duplicate paths and unsupported tools are rejected. Approval records are scoped to the project/task and stored in its existing private journal.

Approvals expire after 24 hours, can be revoked, and are invalidated by a new development revision. Each allocation permits one adapter dispatch; success, failure or an uncertain/interrupted attempt cannot silently reuse its budget. Another attempt needs a new owner approval. A lost response when saving the approval uses the same idempotency key; this is distinct from retrying agent execution.

**Approving currently saves a policy only. No live agent starts.** The UI lists why execution remains blocked. Codex CLI 0.166.0 was found through local version/help checks, but no account/configuration was changed and no model request was made. A driver must independently enforce real canonical repository/file boundaries (including symlinks and vault exclusion), fixed model/token/cost limits, network denial and confirmed process-tree termination. Boolean capability flags are trusted driver declarations, not user-editable proof. Prompts and a working directory alone are insufficient. Separate sequential development/QA orchestration remains to be connected to that driver.

The admission core defaults to global `data/hogwarts-execution/worker.lock` and the existing project journal lock. It rechecks approval under the same lock as approve/revoke immediately before synchronous dispatch authorization. After dispatch it checks for revoke/replacement/expiry/read failure every second and requests cancellation; the duration watchdog requests termination at the approved deadline. The worker is released only when the adapter confirms the entire process tree ended. An uncertain tree leaves the worker lock in place. Durable `attempts/` receipts reserve allocations before dispatch and must not be deleted to enable a retry. These mechanics were exercised with synthetic adapters only. No execution HTTP endpoint or live driver is installed.

For interrupted-run recovery, stop the future local driver and inspect the actual process tree first. Never remove `worker.lock` merely because its timestamp looks old or its host restarted. Only after confirming no child remains should the owner deliberately recover that lock; keep attempt receipts and issue a fresh approval. This increment does not automatically alter processes, restore grants or replay jobs.

To roll back access, revoke the snapshot credential and owner sessions, then stop using `/hogwarts`. Existing Secretary planning/reminders and the original Hub studio remain independent. Revert only this increment's source changes if needed; preserve unrelated uncommitted Hub work. A stale `data/hogwarts-owner/consume.lock` after a process crash fails closed. Stop the local Hub service, then run `node --import tsx scripts/hogwarts-pair.ts --reset` to remove the abandoned lock and revoke all owner sessions/bootstrap codes. The CLI refuses reset while port 3000 is listening or its state cannot be confirmed. Generate a new owner code after reset; restart Hub normally.
