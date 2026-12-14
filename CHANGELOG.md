# Changelog

## Castle HUD v1.7 — 2026-12-15

- Moved direct instructions and recent activity below the staff profile. Ask Me now identifies the reviewed task beside Approve & Run.
- Gave Operator reads a separate 20-second timeout. Temporary failures retain the last known controls and offer Retry. Expired sessions prompt reconnection.
- Staggered adjacent nameplates, separated the Operator links and corrected the Office Memory result count.

## Castle HUD v1.6 — 2026-12-14

- Joined Rooms and Operator to the main navigation.
- Added project creation with an optional first task, shared project selection and direct task creation.
- Added staff instructions, project-scoped activity and task comments above Quick Handoff. Ask Me links queued requests to the project review.

## Castle HUD v1.5 — 2026-12-14

- Moved room workspaces, Operator supervision and Research review into the castle. The standalone pages have retired. Existing API routes are unchanged.
- Simplified the bottom dock to one row of scene controls, shortcuts and a hide button.
- Added practical skill descriptions in Capabilities and Staff Inspector, including older rosters without changing stored permissions.

## Castle HUD v1.4 — 2026-12-14

- Open Rooms and Operator from the top bar even when the bottom dock is hidden.
- Kept the castle within the viewport and gave long panels their own scrolling areas and dark headers.
- Routed walkers around furniture and walls, with separation and yielding at narrow doorways.

## Castle HUD v1.3 — 2026-12-14

- Hide Controls and H collapse only the bottom dock. Room Briefing and Staff Inspector stay visible.
- Retired the legacy office and walk views. Open the planning desk from Today and project workspaces from Tasks.

## Castle HUD v1.2 — 2026-12-14

- Added an opt-in milestone-only mode to the scheduled Discord reader.

- Open staff profiles from the live status strip, follow Secretary and Ask Me at the High Table, and inspect observed session occupancy in each room. The castle uses locally bundled fonts, glass panels and a compact control dock.

## Hogwarts Office v1.1 — 2026-12-14

- Added Ask Me, Office Memory and Capabilities above the castle. Replies use existing task comments and approvals retain their original scope.

## Hogwarts Office v1.0.0 — 2026-12-14

### Added

- Hogwarts Research can approve and dispatch a reviewed run with one browser decision. Development and QA have `run-approved` commands for an exact reviewed seal, with automatic fixed check approval and staged-login cleanup after verified settlement.

- The castle now has a live agent status strip, task tracker, and private run logs. The opt-in Discord worker can announce run milestones and queue the explicit v1.0 release notice.

### Fixed

- The castle and standalone Great Hall display their original 3D character rigs. Windows lesson publication can use an exclusive copy when the sandbox rejects hard links.

- The Hogwarts castle follows active Development reservations and clears the Working cue at settlement. The fixed vault-memory check includes its runtime source dependencies and uses the sandbox’s private temporary directory.

- Hogwarts uses Three.js for the connected castle, Great Hall previews, and walk map. The renderer switch was removed. The original Studio canvas keeps its existing renderer.

- The Bej Hub tray uses the web favicon and shows Discord reader status. The scheduled reader launches through a hidden GUI wrapper and its Node worker opens no console window.

- The connected Hogwarts castle uses a dark navigation bar and floating room, inspector, and control panels. Weasley nameplates show distinct initials, and Operator heartbeat status includes the signed laptop identity and sequence.

- Public Hogwarts views skip private record requests. Today reports Secretary availability without dropping the last saved view, and the Library can use a read-only vault binding to search scoped notes and preview new policies.

- Hogwarts Operator and Rooms keep controls and scrollable tables keyboard-accessible on phones. Library feedback appears beside its form, and the castle reserves room for its character controls while loading.

- Hogwarts castle navigation and dialogs expose clearer landmarks, keep keyboard focus in dialogs, and provide larger touch targets. The castle respects the system reduced-motion setting on load and when it changes.

- Research recovery can release a terminated observational reservation with missing token telemetry after exact owner approval and receipt verification. It preserves observed elapsed time and leaves unreported usage unknown.
- Windows sign-in starts the read-only Hogwarts Discord task after Hub readiness. The reader gives Discord.js time to reconnect, then uses bounded retries and redacted diagnostics if the connection does not recover.
- The Hogwarts Discord reader archives confirmed dead-PID reader locks and retries startup once. Live, malformed, and Studio locks still block recovery.
- Secretary reconnect summaries wait for current queue reconciliation and exclude superseded slots and obsolete reminders.

### Added

- Added the fixed heartbeat replay and reconnect regression Research scope to the native CLI candidate review, with a scoped observation target.

- The fixed Research launcher can prepare a three-file lesson-retrieval review bound to Hermione's scoped, read-only lesson context.

- Windows sign-in shows a Bej Hub tray icon with listener status, refresh, and a shortcut to the office. The Hub launcher runs hidden.

- Live Codex launch reviews bind read-only lesson context to the agent, project, and reviewed revision. Settled runs can save deduplicated, redacted lessons to the agent’s approved vault namespace and report the result in Operator.

- Added opt-in Outlook batch preview and approval through Secretary, plus explicit reminder arming with desktop selected by default, separate Discord consent, and task-specific quiet-hours exceptions.

- Added opt-in Discord Gateway progress and approval delivery with a shared admission decision journal, owner-only cards, Manila quiet hours, and durable delivery receipts.
- Added the opt-in Windows Codex ConPTY runner with separate private terminal and structured event streams, detached staging worktrees, and lease retention when durable settlement fails.
- Added an opt-in localhost Secretary bridge with separate health and last-contact status, a durable owner-approved command outbox, and quiet-hours-aware reconnect summaries. Secretary retains reminder delivery and its own lifecycle.
- Added opt-in Windows Obsidian vault sync with owner-visible freshness, scoped Markdown lessons and undo, exact-diff policy revisions, and Manila daily summaries. Secretary folders stay read-only.
- Made the connected Three.js castle the default Hogwarts scene, with a Phaser switch, a collapsible eight-tab HUD, and local variable fonts.
- Added the 30-character castle portrait gallery, six mood badges, and seven Hogwarts analytics views with keyboard controls and explicit telemetry provenance.
- Added paired-owner Hogwarts API routes for task handoffs, comments, macros, global availability, agent rest, lesson undo, and runner fault requests.
- Runner fault settlement preserves bounded partial output and keeps unknown usage distinct from reported usage. The controller keeps the reservation when termination or evidence is uncertain.
- Added owner-only project journal commands for task comments, tags, priority, queue order, and reusable triage macros.
- Gave the Great Hall’s floating candles gentle, staggered hover motion.
- Detailed the Three.js Great Hall with carved window surrounds, vaulted ribs, house banners, an enchanted star canopy, chandeliers, and furnished tables.
- Added a Three.js Great Hall preview with an orbit camera, a walkable aisle, and animated candlelight.
- Added a playable Great Hall art preview with detailed room artwork, an animated visitor sprite, and candlelight.
- Expanded the playable Great Hall with a marked entrance, four house tables, a staff dais, and routes around furniture to the gallery and stairs.
- Added a lighted desk and parchment cue for receiving work in the castle, with a distinct sample badge in preview.
- Added a Characters panel with read-only, owner-verified links between visual characters and saved employee IDs.
- Completed the prototype castle roster with 17 more visual characters, including original elf, owl, and hat silhouettes.
- Added ambient walking loops for Ron, Luna, and Cedric with pause and reduced-motion support.
- Expanded ambient walking to Flitwick, Sprout, Snape, Lupin, Pomfrey, and Pince in their assigned rooms.
- Added a retractable Office sidebar over the walkable castle using the same page links as the Hogwarts Office.
- Removed the castle’s always-visible movement and shortcut strip. Tile and prop controls work directly on the map, and room search and motion settings are available under Castle options.
- Connected Potions and Slytherin to the Kitchens through a dungeon stair and landing.
- Adjusted the Library and Classroom 3C placement so their routes from the Teaching Landing take eight and seven steps, respectively, with visible clearance from the Great Hall and Transfiguration.
- Added the lower kitchen stairs, preparation table, and Hufflepuff barrel passage with a daily plan link.

- Connected Gryffindor and Ravenclaw to the seventh-floor gallery by separate stairs, with a portrait and eagle knocker that open workspace links.
- Connected the Headmaster’s Office threshold to the seventh-floor gallery with a tower stair and an inspectable gargoyle.

- Added a seventh-floor gallery and a Room of Requirement threshold linked to temporary teams.
- Added a walkable washroom alcove off the Upper Landing and a searchable, inspectable sealed Chamber entrance.
- Connected the Hospital Wing through the upper stairs and added a recovery desk panel linking to worker diagnostics.
- Added Defense Against the Dark Arts to the walkable Teaching Floor, with a Library return passage and an inspectable dragon exhibit.
- Connected Charms Classroom to Transfiguration through a teaching passage and added an inspectable feather lectern, room search, and a deep link.
- Connected Transfiguration Classroom to the Teaching Landing, with classroom search, a deep link, and an inspectable demonstration desk.
- Added the Library's Restricted Section threshold, a room search result and deep link, and a gate panel linking to the owner Library workspace.
- Connected the Trophy Room to the Great Hall through a side gallery, with an inspectable display case and a link to verified delivery history.
- Added a collapsible castle room search with landmark matching, direct jumps, and location deep links.
- Added owner-only castle replay for verified Research handoffs, with a Working cue bound to a matching active Development run and a keyboard-accessible Pause motion control.
- Added a reduced-motion-aware sample scroll handoff to the castle walkthrough, with a separate receiving-work cue and Great Hall details drawn from the approved concept reference.
- Added an opt-in Great Hall to Library walkthrough with tile movement, a McGonagall encounter, and a retractable Memory HUD.
- Added canonical character sprite atlas & asset provenance catalog (`src/hogwarts/asset-catalog.ts`), Library scoped vault search & non-mutating exact policy-diff preview (`searchVaultLibrary`, `previewVaultPolicyDiff` in `src/hogwarts/rooms-workspace.ts` and `src/hogwarts/operator-handler.ts`, wired into `/hogwarts/rooms`), and end-to-end synthetic source deletion/edit/concurrent-revision/forgetting invalidation tests (`tests/hogwarts-source-invalidation.test.ts`; staged in `tmp/operator-ui-stage` build `OzqyfhFP3nAT8BdMIrdND`), while preserving live build `snHFfmTtGFbHjl3EjUZFC` (`127.0.0.1:3000`).
- Added canonical consume-once action approval journal (`src/hogwarts/action-approval.ts`), outbound signed laptop heartbeat helper & CLI (`sendSignedHeartbeat` + `scripts/hogwarts-heartbeat.ts`), and responsive 44px/650px operator form styling in `app/hogwarts/hogwarts.css` (staged in `tmp/operator-ui-stage` build `snHFfmTtGFbHjl3EjUZFC`); promoted UI V4 (`2UkfCY9jjGyEeFVpqdeY3`, `/hogwarts/rooms` + `/api/hogwarts/heartbeat`, rollback `V2M_vDuC_UTO1TAs40DQu`) live on `127.0.0.1:3000`.
- Added authenticated laptop heartbeat endpoint (`/api/hogwarts/heartbeat` via `src/hogwarts/heartbeat-handler.ts`) and dedicated Castle Rooms & Headmaster's Office saved-state advisory workspace (`/hogwarts/rooms` via `src/hogwarts/rooms-workspace.ts` and `ask_headmaster` in `operator-handler.ts`, staged in `tmp/operator-ui-stage` build `2UkfCY9jjGyEeFVpqdeY3`); wired extended `/hogwarts` Discord commands (`inbox`, `ask`, preview-confirmed `assign`/`pause` with `target_state`) into `discord-runtime.ts`/`discord-reader.ts`, registered the extended command live (`BejHub-HogwartsReadonly` `PID 22468`), and promoted Operator Console V3 (`V2M_vDuC_UTO1TAs40DQu`, rollback `mnv5lAhCGIGhyFmJ97S7C`) live on `127.0.0.1:3000`.
- Added `src/hogwarts/temporary-teams.ts` (`Room of Requirement` TTL 5–480m bounded teams with archive and expired cleanup) and `src/hogwarts/audit-export.ts` (redacted token/path audit serializer with SHA-256 digest), wired **Hospital Wing** and **Room of Requirement** sections into `/hogwarts/operator` and `today-client.tsx` (staged in `tmp/operator-ui-stage` build `V2M_vDuC_UTO1TAs40DQu`), and promoted Operator Console V2 (`mnv5lAhCGIGhyFmJ97S7C`, rollback `P1FE9vFCqoLXQJsgsYIX3`) live on `127.0.0.1:3000`.
- Added `src/hogwarts/secret-broker.ts`, `src/hogwarts/quiet-hours.ts`, `src/hogwarts/remote-heartbeat.ts`, and `src/hogwarts/castle-rooms.ts`, and wired Trophy Room (`runHistory`), Library/Vault & Remote Heartbeat / Manila Quiet Hours (`vaultLayout`, `remoteHeartbeat`, `quietHoursManilaActive`), and Castle Rooms Directory (`castleRooms`) panels into `/hogwarts/operator` and `app/hogwarts/today-client.tsx` (staged in `tmp/operator-ui-stage` build `mnv5lAhCGIGhyFmJ97S7C`).
- Added the local authenticated operator console (`/hogwarts/operator` + `/api/hogwarts/operator`) with navigation links on `/hogwarts` and `/hogwarts/research` (`?next=operator` on `/hogwarts/connect`) for digest-confirmed worker admission pause/resume, observational parent budget visibility, emergency stop & recovery controls, QA inbox handoff acknowledgments, redacted agent roster lifecycle management (including full Agent Profile Inspector, engine-health cross-check, Codex diagnostic readiness summary, and `reassign_agent_task`), and engine capability matrix inspection, plus opt-in `NEXT_DIST_DIR` staging in `next.config.mjs`, unified Castle/Operator/Approvals navigation, Today task search, Great Hall 1.35x zoom, and room directory controls.
- Added isolated git worktree & controlled non-fast-forward merge guard (`src/hogwarts/isolated-worktree.ts`), extended preview-first Discord command/handler helpers + durable file-backed outbox (`src/hogwarts/discord-outbox.ts`, `hogwartsExtendedCommand`, `createHogwartsExtendedCommand`), non-destructive Obsidian layout reconciler (`previewVaultLayout`, `applyVaultLayout`), and `recover_research` ledger/CLI recovery for admitted Research runs interrupted before artifact publication.
- Added the `emergency-stop-live` research scope (`pilot-review.ts`, `research-candidate.ts`), promoted Hub build `P1FE9vFCqoLXQJsgsYIX3` to live loopback `127.0.0.1:3000` (with `oYGxbViHua47AmdWTux5L` rollback), and applied the approved `Policies`/`Projects`/`Agents`/`Lessons`/`Daily`/`Reviews` Obsidian layout cutover.
- Wired observational budget breaker reactions (`steer` / `constrain` / `stop`) into `executeApprovedTask`, Codex Research/Development/QA tool handlers, and read-only run-status `parentBudgets` projections.
- Added the local Development-to-QA review inbox (`--qa-inbox`, `--review-qa-handoff`, `--record-qa-handoff`, `--review-qa-inbox-ack`, `--ack-qa-inbox`) and durable `EventAck` sequence ordering and loop/delegation bounds.
- Added versioned local agent manifests and lifecycle CLI (`scripts/hogwarts-agents.ts`) with pause, resume, disable, task reassignment, and sanitized roster import/export.
- Added the engine capability matrix contract (`engine-matrix.ts`) and scoped Obsidian vault memory/lesson broker (`vault-memory-broker.ts`) verified on disposable fixtures.
- The local terminal’s `--queue-review` reports saved prerequisite and approval blockers or creates a read-only queue intent preview for the exact task.
- `--record-queue-intent` records an exact owner-approved preview as pending launch review.
- `--withdraw-queue-intent` durably records withdrawal. Queue review reports withdrawn intents and flags pending entries that need a fresh review.
- Queue review links a recorded intent to the exact matching native ledger run and its state.
- The owner’s historical evidence panel shows the matching queued run and its ledger state in the Project Board and daily briefing.
- The local `--worker-admission` control previews and records a pause or resume for new native reservations.
- Worker inspection and its watch show the current admission state. The paired Research launch page displays the state on page load.
- The paired Research launch page shows the local worker’s recovery guidance on page load.
- The local terminal can review and acknowledge a retained run completion or recovery event with an exact reviewed digest.
- The terminal lists pending run completions and recoveries. The owner’s queued run evidence shows the matching event revision and acknowledgment status.
- The local terminal can preview and record a completed Research event reference in the owner's Development review inbox.
- The Development review inbox can record and show an exact acknowledgment for a saved receipt.
- Development inbox acknowledgment previews accept the source event revision as well as the inbox message ID.
- The paired Research page lists saved Development handoffs and their inbox acknowledgment status.
- The local terminal can preview the exact worker reservation and controller identity for emergency stop review.
- Local emergency stop requests reach the controller that owns the matching Windows job and record receipt and driver outcome separately.
- The local terminal and paired Research page show emergency stop receipt and termination status.
- The queue pilot supports the existing reviewed Windows loopback comparison for separate no-model containment verification.
- Failed no-model probes record native readiness timing, failure stage, worker frame outcome, and stdout and stderr byte counts.

- The local run-status terminal shows native run attempts and ledger artifact references for one saved project task with `--task-evidence`.
- A local command records an exact owner-approved historical Development and QA link. The owner Project Board can display its run IDs, QA verdict and focused check result.
- The daily briefing shows the same owner-approved run evidence beside the task’s planning, assignment and reminder records.

- Local worker inspection shows the controller heartbeat for new leases, independently of committed usage samples.
- Local recovery guidance flags unavailable, stale or clock-unverified heartbeats for a matched controller PID.

- The local watch supports `--redacted-events` for resumable event output with event revisions, types, and timestamps.

- The local run-status terminal can report the applicable recovery preview and blockers with `--review-recovery`.

- The local run-status watch can include Windows controller process observations and recovery guidance alongside ledger events.
- New worker leases bind the observed controller PID to the reservation's run ID. Local status flags mismatched and unverified bindings for review.
- The local Research candidate command accepts `--purpose worker-binding` for the separate active-run verification task and its three reviewed source files.
- An expired, unused worker-binding launch grant can be named in a read-only retry review that keeps the sealed scope and requires fresh containment proof.

- Added a combined Windows startup launcher for Bej Hub and Bej Secretary with loopback and duplicate-launch checks.

- Added an explicit Research candidate option for the two-file worker-inspection acceptance task, with its own containment review and probe evidence.

- Run-status watch can resume after a supplied ledger revision and replay retained events in order.

- Added `--inspect-worker` to run status for Windows controller PID evidence and read-only recovery review guidance.

- Local run status now shows when the active reservation last recorded usage and reports when that evidence goes stale.

- Added `--watch` to the local run-status command to follow new ledger events and worker lock changes as newline-delimited JSON.

- Added a read-only local run-status command for recent ledger events, worker reservation state and recorded usage.

- Added a read-only owner terminal review that compares the sealed Development proposal against the current checkout and shows the independent QA verdict.

- Added an isolated Chrome fixture for the exact sealed Attention Desk candidate, covering keyboard filtering, pagination, duplicate IDs and removed projects.

- Added same-candidate QA retry approval and an owner-local result command. QA now persists a run-bound fixed-check receipt before the model returns its assessment.

- Added exact QA scope approval and separate candidate sealing, local Codex QA launch commands, and a private QA report bound to the Development change and fresh check evidence.

- Added a read-only independent QA handoff that verifies the exact Development artifact, staged files, patch receipts, check and termination evidence before proposing reviewer scope.

- Development can request a same-scope retry after confirmed recovery. Exact text edits stage immutable proposals against the sealed source, with the original cumulative budget carried into the retry.

- Added a private terminal recovery for admitted Development runs with reported usage and confirmed native termination before a patch. The exact owner-reviewed transition links evidence and settles recorded usage before releasing the office worker.

- The private Development terminal can review and record an exact launch grant, start the approved run, and pause for approval of the staged candidate's focused check.

- The approved Development no-model probe verified the five-file seal, denied private and network access, and confirmed native process cleanup.

- Added a private Development launch and no-model probe review. It binds the current task grant, both sealed workspaces, the Codex executable and the proposed temporary probe effects.

- Recorded the owner-approved Development pilot for `gpt-6.2-sol` and verified the five-file workspace from the original Research seal.

- The private research handoff can preview the exact Development scope from the sealed baseline. The preview identifies the proposed task, allowed edits, input manifest, and workspace before approval.

- Added controller-only staging for registered development checks. Hub verifies private copies of the candidate and pinned bundles before returning the staged files. Check execution is pending.

- Added private storage for candidate-bound development check registrations, with current scope and input verification on reopen.

- Published the owner-approved private support and toolchain bundles for the focused attention check. Hub verified the files against the reviewed inventory.

- Added private verification of development check bundles. Hub pins supporting files and toolchain bytes to the selected candidate and rejects mismatched, overlapping, or altered inputs.

- Added **Review development inputs** to the completed research handoff. It verifies the original sealed snapshot and shows the proposed edit scope and checks awaiting registration.

- Owners can view a completed private research brief from **Research launch**. Hub verifies the artifact against the selected project's completed run and shows its sealed inputs and content hash.

- Dumbledore's attention desk can filter by project. The same project scope applies to the list, category counts, and totals. An unavailable selection displays an empty scope until the owner chooses another project. Installed and verified in local Hub.

- Fixed research retry admission so a fresh run grant uses the original recorded budget. The launch page checks the current candidate before offering Start and explains when a saved approval is inactive or mismatched.

- The launch page can review a fresh attempt after recovery while preserving the prior grant and run history. The retry requires current native proof and a separate owner launch decision.

- Added a local recovery action for a stopped research reservation when the original grant has expired or been withdrawn and no session was admitted. The operation releases the worker slot and preserves run history and private evidence.
- Removed a deprecated Codex configuration field that emitted a startup error on stderr. The installed CLI passed a disposable startup check with delegation disabled and empty stderr.

- Added a dedicated **Research launch** page linked from the Hogwarts header and the Studio header when Studio is available. The page guides unpaired owners through connection and returns them to launch review.

- The owner-approved dispatch probe passed on the installed Codex CLI. Local Hub now runs the updated build with the reviewed executable configured and verified owner-only access to launch review.

- Added a separate **Start Codex research** action for a saved owner approval. Hub rechecks the exact project, run, grant, and current native proof before reserving the worker. The panel reports the saved run state after refresh.

- The local Hogwarts pilot review now includes Codex research launch approval and withdrawal. The panel shows the model, selected files, credential staging paths, and expiry before the owner confirms a decision. Research starts through a separate dispatch step.

- The local launch decision API verifies session-bound previews and explicit staging consent. The private registry supports withdrawal after restart or source and configuration loss. Updated controller pins require fresh native proof for a live launch.

- Actual research-candidate assembly and prepare/probe CLI: bind the saved approved five-file snapshot, complete controller/dependency pins, native CLI/login/config/ancestry and private runtime roots. Owner-approved current CLI 0.169.0-alpha.11.1 probe passed selected reads, private read/write/input/network denial and native nested cleanup; registry records one probe and zero launch grants. No real credential copy or model started.
- Current Codex login compatibility: strictly validate optional OAuth provenance and login-owner fields from the official schema, preserve privately pinned bytes, refuse unapproved issuers/unknown fields and redact errors.
- Recorded six additional pixel-office repositories and two architecture/stack articles with documented adoption ideas and license/source metadata. Installed the owner-requested Caveman text-only Codex skill, pinned and verified, without runtime add-ons.


- Owner-selected Munder Difflin default limits (2026-11-18): new scopes can leave time/token/USD limits unset with hard stopping off, while historical grants keep their exact recorded limits. Updated immutable bindings, cumulative accounting, native no-deadline supervision, renewable read grants and optional-limit controls. Fixed a usage-monitor/project-read lock race without weakening authority checks.
- Saved the approved five-file research scope and sealed snapshot; completed a cited project-filter research handoff in a Codex collaboration session, separately labeled from native Hub execution. Recorded token/context/quota exhaustion follow-up.
- Approved private owner-session setup applied and verified; Hub now uses a fresh owner/SYSTEM-only session directory. Started only Hub with the final production build and confirmed manual owner pairing. No Codex credentials or native model turn; actual candidate probe/staging consent remain pending.

- Pilot source review (2026-11-18): a read-only research draft captures the actual Bej Hub project's five selected source hashes, proposed model/observational limits and remaining gates. The local private-owner GET API and project panel support synthetic preview, project-safe refresh and explicit pending consent. No task, approval, credential staging or agent launch is created. Actual owner-storage privacy setup and live launch decisions remain pending.

- Fixed credential-free current-profile probe producer and authenticated owner preview/approve/revoke handlers. The producer records only observed selected-read/private-read-write/network/native-descendant checks; owner decisions require private NTFS session storage, exact session-bound previews and explicit staging consent. Installed-CLI disposable read-only acceptance passed with zero owner grants or credential/model use. Real candidate/operator UI/package and writable development remain gated.

- Persistent private launch registration: store exact no-model probe attestations, owner launch decisions, explicit credential-staging consent and revocations in a verified Windows-private SQLite journal. Runtime reads stored authority without a mutation port, sees revocation immediately and rejects expired, conflicting, damaged or differently bound evidence. Four compact registry cases and upgraded runtime fixtures pass; actual probe/operator/package and provider acceptance remain gated.

- Private research runtime assembly connects exact launch preparation, sealed-input broker, native/session admission, active-ledger grants and transactional artifacts through the existing single-worker lease. One-use execution requires trusted exact launch registration; credentials stay private and artifacts remain proposed. Five integrated fixtures pass; persistent registration/owner launch journal and actual provider/pilot acceptance remain gated.

- Full staging-path ACL verification and digest pinning across all ancestors, including unsafe grandparent detection. Research preparation checks the pinned ChatGPT account and exact available model before thread creation, without proactive token refresh or exposing account details. Actual authenticated provider/pilot acceptance remains gated.

- Pinned research launch preparation: controller-only review binds exact run/model/brief, executable, generated configuration and existing CLI account credentials without exposing tokens. Approved preparation creates a fresh home with verified owner/SYSTEM-only NTFS access, excludes ambient settings/secrets, and supplies a one-use native factory with fresh pin/authority checks. Tested with disposable credentials; actual authenticated launch and model access remain gated.

- Research-only Codex admission bridge: confirmed native/session preparation precedes durable start and model release; scoped reads publish durable private receipts before delivery. Transactional SQLite artifacts bind exact run/approval/input context and reject damaged retries. Delayed usage stays unknown until reported; elapsed accounting includes preparation and publication. Live authentication/launch assembly, development/check tools and sequential QA remain pending; no model has started.

- Supervised local Codex primitives: a pinned native Windows Job Object assigns children before execution, confirms zero-active termination and retains unknown recovery evidence. Bounded process-bound RPC denies permission escalation, checks current tool/session scope and prevents completed-call replay; fresh restricted config and no-model handshake/cancellation/private-directory probes pass. Actual model/session/tool/artifact admission and the live pilot remain pending.

- Recovered Hogwarts Discord replies: registered only the missing `/hogwarts` command and confirmed the owner’s real status reply. Installed and started the owner-approved `BejHub-HogwartsReadonly` limited current-user logon task after a detached reader exited; no password, model/queue, Secretary restart or startup message. Other views and next-logon acceptance remain open.

- Owner-selected Codex CLI observational budgets (2026-11-17), following the audited Munder Difflin/Dev-Labs workflow: cumulative reported usage drives steer/constrain reactions, with hard stopping off by default. New exact previews bind budget mode and stop choice; legacy grants keep their original strict meaning. Partial/unknown subscription costs remain labeled instead of becoming zero. Approval controls distinguish warning thresholds from enforced time limits. Native MXC disposable-canary checks pass; no live model or worker is enabled.

- Reviewed empty-store execution migration and ledger admission integration (2026-11-17): the existing worker now reserves immutable cumulative budgets before dispatch, requires trusted measured accounting, rechecks final authority and retains uncertain runs for recovery. Preview-first migration verifies private backups, refuses nonempty evidence and blocks missing/corrupt storage. Actual local empty-store activation and idempotent replay verified; 229 tests and both type checks pass. Live drivers, provider meters and OS isolation remain pending.

- Private controller-only patch proposals (2026-11-17): digest-addressed bounded replacement artifacts reuse exact approved snapshot reading and final grant/approval checks. Development/read/edit authority and an exact running ledger scope are required; metadata receipt, idempotency and proposal outbox commit atomically without changing budgets or source/baseline bytes. Corrupt/linked objects and revoked/conflicting requests fail closed, retaining private recovery evidence. Live application, model execution, transport and OS isolation remain unavailable.

- Transactional controller-only run ledger (2026-11-17): SQLite WAL/FULL atomically persists immutable cumulative task budgets, one-use run allocations, the office-wide active/unknown slot, measured settlement and idempotent outbox acknowledgments. Mandatory synchronous authorization, legacy-receipt refusal and fail-closed recovery preserve accounting evidence. Thirteen synthetic ledger tests pass; live admission, migration, OS enforcement and spending authority remain pending.
- Controller-only approved-file read broker: strict opaque file IDs, out-of-band session/run authority, short-lived grants and active bound approvals constrain exact snapshot reads. Recheck current inputs, snapshot integrity, session, role/scope and expiry before releasing private bytes; refuse forged paths, write/check operations, stale grants and corrupt state. Retries revalidate without caching content. No live transport, durable result events, write tools, commands or Codex process is enabled.
- Controller-only sealed input snapshots: capture bytes from the same validated file handles, copy only the exact approved inputs, validate/sync staging and publish a digest-addressed baseline. Verify the complete tree on reuse; reject corruption, extras and links, preserve unknown locks and unfinished staging evidence, and never overwrite the owner's working tree. This is integrity-checked publication, not OS-enforced immutability or a live Codex sandbox.
- Exact-input execution approvals: local owners preview current file names/sizes/digests, then explicitly approve that snapshot and allocation. Recompute under the project lock and atomically journal version-2 grants; reject changed task/file/policy/vault bindings and client-supplied roots/manifests. Preserve historical policy records without upgrading them into executable grants. Admission now requires trusted input revalidation before dispatch and during supervision. Form edits/board changes clear previews; uncertain saves retain exact-request recovery. Imported source briefs remain blocked pending selected-context provenance. No approval starts an agent; live isolation, budgets and adapter acceptance remain open.
- Controller-only execution input preparation/revalidation: frozen exact-file manifests bind task, policy, repository/file identity, content and excluded vault boundaries. Reject private/runtime inputs, links, overlapping vaults, stale/replaced files and oversized inputs, with bounded reads and safe metadata/errors. Live execution, OS isolation and content-bound owner approvals remain unavailable; this is a Phase 2 prerequisite, not a running Codex adapter.
- Preview-first Hogwarts Discord setup: a five-field configuration check, opt-in read-only remote application/channel doctor, targeted `/hogwarts` registrar and dedicated local reader with no model/mission queue startup. Shared local Gateway locking prevents new studio/reader overlap; failed startup releases its lease. Add portal/permissions, command and optional Secretary-reminder instructions plus remaining Phase 1 acceptance checks. The real API read check passed with zero writes/messages; live registration, connection and replies remain owner-run acceptance steps.
- Verified the owner-visible desktop acceptance notification on a separately requested repeat task, with one dispatch, real stale-view/reconnect and no duplicate after restart or exact request replay. Applied only the owner-approved repeat-note checkbox and manual Hub closeout, with a verified source backup. The original missed and sent-but-visually-unconfirmed tests remain recorded honestly; quiet-hour, remote/laptop and other live integration gates remain open.
- Owner-approved local setup: verified backups, explicit Bej Hub vault cutover without moving existing notes, a new scoped bridge namespace and owner browser pairing. Live planning, owner assignment, unique test-project import and restart persistence are verified. Earlier missed/unconfirmed attempts and the successful owner-visible repeat remain recorded in the live evidence. No Discord or Outlook publication occurred.
- Phase 1 project coordination: explicit dates, priority, project assignee and acyclic prerequisites, with owner-completion guards and transitive approval invalidation. Add Dumbledore’s daily deadline/carryover/conflict briefing and stable source-plan assignment/manual-evidence linkage; actual runs remain unavailable.
- Native Secretary exact source/Outlook review handoffs and owner/channel-constrained read-only `/hogwarts` command definitions. Live registration is pending approval. Secretary integration now preserves explicit fixed-time commitments and approved calendar blocks, exposes bounded deadline/priority/lock metadata, and refuses stale source/lock changes. The setup/acceptance package records the original vault mismatch, approved backups/cutover and dedicated test scope; live outcomes are recorded above.
- Phase 1 owner work outcomes on project briefs: mark blocked, cancel, confirm completion or reopen with durable reason/evidence history. Keep outcomes separate from QA and Secretary source completion; development-backed completion requires passed QA for the latest revision. Dumbledore prioritizes blocked work and counts completed/cancelled outcomes separately. Work-state changes invalidate execution approval; non-open briefs reject development, QA and dispatch until reopened and freshly approved.
- Opt-in `/hogwarts` office with synthetic preview states, saved Secretary plans, local assignments, agent profiles and connection status. The original studio remains available.
- Detailed isometric Great Hall artwork with character hotspots, keyboard profile selection, motion controls and reduced-motion support.
- Local owner pairing with single-use bootstrap codes, hashed eight-hour sessions and explicit stopped-service recovery. Secretary bridge credentials are stored through Windows Credential Manager.
- Separate authenticated Secretary bridge scopes for snapshot reads, local draft rebuilding and explicit reminder arm/disarm controls. Desktop is selected initially; Discord remains opt-in.
- Persistent local project workspaces with task briefs, acceptance criteria and manual development/separate-QA evidence history.
- Dumbledore's cross-project attention desk with saved-record priorities for requested changes, separate QA, approval gaps and approved planning. Category filters, counts and project/task focus navigation keep the next owner action visible; QA-passed briefs leave the action list.
- Explicit import of a selected saved Secretary task into a project brief, including title, estimate and source provenance. Stable source identity prevents duplicate imports within the same project. Exact response retries and journal replay work without contacting Secretary again.
- Per-task execution policy records with exact file/tool scope, model/token/cost allocations, a 30-minute ceiling, expiry and revocation. The admission core serializes one worker, consumes each allocation once and retains the worker lock when termination is uncertain.
- Pinned local reference inventories, scoped setup/recovery instructions, implementation plans and verification reports.
- Master Hogwarts implementation checklist derived from the product brief, with evidence links, separate live acceptance gates and milestone-based progress updates.
- Phase 0 reference coverage: 637 pinned source files and 11,742 function bodies/callbacks indexed with migration dispositions; selected Remotion design/workflow review. Add strict run/event/tool/artifact protocol schemas, operational ownership contracts and owner-selected research/development/separate-QA pilot definitions. These definitions do not activate a live adapter.

### Changed

- Consolidate five redundant harness tests into stronger admission/launch coverage; retain distinct cancellation, corruption and permission cases. Share only a protected fixture parent while isolating each case. Add four focused ancestry/catalog cases; final313/313 tests and all type checks pass.

### Fixed

- Added a full tile of clearance between the Hospital Wing and the sealed Chamber alcove, with separate approaches from the Upper Landing.
- Moved the washroom alcove off four shared Great Hall tile coordinates and blocked movement through its side walls.
- Older Discord outbox files no longer block project journal reads or saves. The Operator can still flag those receipts for separate review.
- Discord pause and resume confirmations now use the reviewed worker-admission revision and digest. Stale confirmations prompt the owner to review the current transition.
- Discord assignments now require a saved open task in the selected project before updating the agent roster.
- The Operator console uses the Discord Gateway receipt store. Reconciliation binds to the displayed receipt, and the console flags unreadable or legacy receipt storage for review.
- Discord outbox preserves retained receipts at capacity. Replayed assignment and admission commands preserve pending and uncertain outcomes instead of rerunning the mutation.
- Laptop heartbeat rejects expired, future-dated, out-of-order, and different-laptop reports. The Operator console distinguishes unreadable heartbeat evidence from an empty history. Reconnect treats unverifiable approval expiry as invalid.
- Castle Rooms reports observed worker admission, lock, vault, and Codex readiness evidence. Library search uses a registered agent’s own memory scope and clears results when the selected agent changes.

- Worker inspection keeps a matching PID observation when usage advances the ledger while the active run, reservation state, and lock identity are stable.

- The Windows comparison removes verified canaries after native termination and before a retry reopens the protected launch registry.

- Failed native containment probes retain the loopback socket outcome and the controller's observed connection count for review.
- The worker-binding probe can use an explicitly reviewed Windows loopback comparison when the exact worker reports an OS timeout. The proof records the ordered network controls and requires confirmed native termination for every job.

- Removed the import cycle between execution migration and the run ledger. Both use the same read-only migration guard, and native controller reviews pin its source.

- Research handoff can open earlier completed briefs and shows Development inputs only for the eligible project-filter pilot.

- The local owner pairing command loads Hub's environment files so it writes the one-use code to the directory the running app reads.

- Research handoff clears the visible brief when the owner session expires and links back to pairing from both the archive and Development input review.

- Project workspaces reject duplicate project IDs and duplicate brief IDs within a project. The board prompts for a refresh when returned identities are invalid.

- QA report publication accepts bounded structured findings and preserves fixed-check evidence when an assessment cannot be validated. Exact admitted-run recovery now supports QA.

- Development launch approval now hashes the validated registry command in canonical field order.

- Arm supervision before admission unlocks, closing a handoff race exposed by the combined fake-timer suite. Preserve revocation when live source review becomes unavailable, and retain recovery until both native zero-active and observed descendant absence are proved. Stream launch executable fingerprints with a 512 MiB bound to support the installed 371 MiB CLI without full-file allocation. Final 329/329 tests and all type checks pass; add a two-minute per-test timeout.

- Refuse assembled broker/store authority immediately when execution migration evidence disappears during a turn; suppress private output and retain blocking recovery evidence. Final318/318 tests and type checks pass; no real model or credential copy occurred.

- Correct malformed Unicode sequences in the shared Hogwarts checklist and save it with explicit UTF-8 encoding; verify em dashes, arrows and section signs render correctly.
- Secretary's normal stop script recognizes both `python.exe` and its native `pythonw.exe` launcher while retaining the verified-checkout process guard.
- Upgrade Next.js from 16.4.2 to 16.4.6 and refresh its matching pnpm lock entries to remediate GHSA-mfr8-8qww-v76h. The installed-version advisory check is clear; 96 tests, both TypeScript configurations and the production build pass. Existing running processes still need a normal restart to load the patch.
- Preserve stable task/reminder identities across planning drafts and prevent stale polls from overwriting newer assignments.
- Clear private plan data on owner authorization failures and serialize competing bootstrap consumers.
- Keep scoped planning from reconciling unrelated reminders; scoped arming does not resume a globally paused destination. Existing reminder times remain visible across draft changes.
- Serialize final execution authorization with project approval changes so a revoked grant cannot dispatch during admission.
- Dispose sleeping Phaser instances after offscreen motion changes and keep preview validation errors editable.

### Current limits

- Phase 1 planning code, approved local setup and daytime desktop delivery/restart/no-duplicate workflow are verified. Quiet-hour acceptance, actual laptop sleep/remote transport, remaining source/Outlook live approval cases and Discord registration remain open. See `docs/HOGWARTS-PHASE-ONE-LIVE-VERIFICATION.md`.
- Live Codex execution, automatic development/QA sessions, enforced vault access, automatic learning and remote heartbeat transport are not connected. Admission tests use synthetic adapters; recording approval does not launch an agent.
- Imported project briefs are local point-in-time copies. They do not synchronize note completion, source edits, reminders or later plan changes.
- No live pairing, vault migration, Secretary restart, model request or Discord delivery test was performed as part of development verification. Existing marketing-layout visual gate findings remain documented and open.

## v1.1.0 — 2026-10-23

- Close resolved Discord review and clarification cards, including responses from the office and slash commands. Recover recent older cards on startup.
- Bind new Discord buttons, modal responses, and queued web reviews to their specific review turn; reject stale responses.
- Add server-verified Google sign-in, an exact owner email allowlist, HTTP-only sessions, sign-out, origin checks, and private API protection. Production fails closed without configuration.
- Add authoritative Supabase storage for missions, queue, heartbeat, and review-card tracking, with atomic claims and no local fallback during an outage.
- Add a free Render Blueprint running the bot and office together, a public data-free health endpoint, history importer, cloud checks, and online setup guide. Hosted Google sign-in requires external account/provider setup before use.
- Preserve localhost development and pin pixel avatar URLs to the original artwork release.

## v1.0.0 — 2026-10-23

First release of the local Bej Hub virtual studio, completing the local Phase 3 milestone.

### Studio and identity

- Cozy Phaser pixel office with three workstations, plants, a sofa, and a coffee nook.
- Furniture-aware walking handoffs, carried envelopes, return-to-desk routes, idle coffee trips, typing, thinking, and human-review alerts.
- Motion preview, pause/resume, saved browser preference, and reduced-motion support.
- Pixel favicon, touch icon, studio mark, and three 512px Discord avatars. Editable artwork and a dependency-free asset builder are included.
- Visible app version and version-aware bot status.

### Workflow and controls

- Discord and web mission entry with one Manager, Researcher, and Writer.
- Gemini supplied-source analysis with structured JSON; optional Google Search grounding and offline mock mode.
- Clarification pauses for source conflicts; the corrected task replaces discarded assumptions when research resumes.
- Durable draft approval/rejection from Discord buttons, slash commands, or the local office. Approval sends the saved draft without regenerating it.
- Persistent queue, cancellation before start, review-before-retry, mission history, and usage counters.
- Server/channel/user authorization, disabled webhook mentions, and guarded state transitions to prevent duplicate approval delivery.

### Storage and development

- Private local mission records with optional Supabase mirroring and read/write verification commands.
- GitHub Actions for TypeScript checks and offline tests, plus a staged-file credential audit.
- Windows launchers, setup documentation, a copyable clarification test, and versioned source at tag `v1.0.0`.

### Scope

This release runs locally. The office polls local state; Supabase is an optional private mirror. Hosted authentication, per-user cloud authorization, Realtime subscriptions, and deployment are future milestones.
