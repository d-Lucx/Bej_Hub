# Hogwarts Planning Office — First Increment Design

Status: owner approved on 2026-11-16. Read-only office and local assignment tracking implemented; live service reconfiguration and pairing have not been performed. Execution remains unavailable. See [local setup](../../HOGWARTS-LOCAL-SETUP.md).

Builder review: a fresh software-engineering reviewer read this design and the master prompt on 2026-11-16 and reported **nothing important left** to resolve before implementation planning. This is a design review, not execution or security verification.

Requirements: [master prompt](../../../../docs/BEJ_HOGWARTS_OFFICE_MASTER_PROMPT.md). Decisions confirmed in that prompt remain authoritative.

## Purpose and release boundary

Make Bej Hub a useful daily planning office before introducing a full coding fleet. The owner should see an existing Secretary plan, assign its tasks, inspect reminder state, and understand what needs attention in a pixel/isometric Great Hall.

Build incrementally:

1. **Read-only connection and visual foundation:** Great Hall, three personas, saved-plan view, connection health and honest empty/offline states. A clearly marked fixture preview works before pairing. No paid model calls or Discord sends.
2. **Local assignment tracking:** assign existing plan tasks to the owner or specialist roles. Store assignment state locally without changing the plan, source note or calendar. In this increment, assignments are tracking only: show `Execution unavailable` until the Codex runner is delivered.
3. **Planning and reminder controls:** add scoped commands using Secretary's existing deterministic planner and reminder scheduler. Preserve source-edit/Outlook review in Secretary initially, with an authenticated handoff to its existing review screen rather than a second approval implementation.
4. **Codex runner:** separately reviewed increment; one active worker, 30 minutes per task, approved project scope, personal-note selection boundary and real execution isolation. Development/QA role names must not imply that processes already exist.

Do not market increment 1 as the complete planning → assignment → reminder release. Its useful deliverable is a safe, connected Today screen and the first room, with subsequent increments closing the workflow.

## Approaches and selected foundation

| Approach | Tradeoff | Disposition |
| --- | --- | --- |
| Extend existing Next.js/Phaser office and connect the separate local Secretary | Small changes; must build an authenticated scoped bridge | Selected foundation, consistent with the owner's confirmed separate-service, local-execution and pixel/isometric decisions |
| New desktop shell | Easier native PTY integration, larger packaging/auth/migration surface | Deferred; unnecessary for initial planning |
| Replace Hub with a reference harness | Reuses more fleet functions, disrupts existing office and workflow | Rejected for first increment |

Keep the existing `/` studio and mission APIs intact. Introduce `/hogwarts` and namespaced APIs so the owner can compare both. A later default-route change requires a verified replacement, not a wholesale rewrite.

## Evidence from the working trees

Inspected 2026-11-16. Hub base HEAD: `24568e26bc1be75f677a38dcb2db6ceab48e8021`; Secretary HEAD: `0e7138479e4ebb266200eca8e748f3cc1047125f`. Hub has substantial pre-existing uncommitted changes; source observations include those changes. These hashes do not represent a clean snapshot of Hub.

| Source | Observed behavior | Consequence |
| --- | --- | --- |
| Hub `app/office-client.tsx` | Five-second office polling, current team/mission panels, motion controls and reconnect state | Add a separate feature surface rather than rewriting current work |
| Hub `app/office-canvas.tsx` | Existing Phaser rendering entry point | Reuse the renderer/dependency, but build a separate scene for isometric geometry |
| Hub `src/web-auth.ts`, `src/auth-policy.ts` | Hosted owner Google verification; local development accepts trusted loopback requests without owner login | Do not claim current local APIs authenticate an owner. Privileged new routes require the new local owner-session boundary described below |
| Hub `src/cloud-store.ts` | Explicit local vs hosted database mode | Do not silently cloud-mirror planner records through existing mission storage |
| Secretary `server.py:create_app` | FastAPI, strict `127.0.0.1:8766` host, origin checks and a broad runtime-session token for `/api/*` | A Hub bridge needs a separate scoped token; never expose/reuse the broad token in the browser |
| Secretary `server.py:read_tasks` | Scans the vault and calls `reconcile_source_tasks`, which can cancel reminders | A Hub GET must not proxy `/api/tasks` or `/api/plans/{id}/progress` |
| Secretary `state.py` | SQLite plan/reminder state; plan list/details available without vault scanning | Build the snapshot from these stored records with a coherent read transaction |
| Secretary `planner.py:task_identity` | Source identity derives from note path, heading and normalized title; ordinary line movement does not change it | Preserve this identity and do not use Hub display titles as primary keys |
| Secretary `server.py` | Configured vault defaults to an older location; no new bridge route exists | Changing the vault is an explicit setup operation, not an automatic side effect of opening Hub |

This increment does not read credentials, private runtime databases, vault contents or server/channel identifiers during development. Use fake-boundary tests and synthetic fixtures. Verify running configuration through the owner setup flow when ready.

## Process and privacy boundaries

```mermaid
flowchart LR
  Owner[Owner browser] --> Hub[Local Hub /hogwarts]
  Hub --> Adapter[Server-side Secretary adapter]
  Adapter --> Scoped[Loopback scoped bridge API]
  Scoped --> Saved[Secretary saved plans and reminder records]
  Secretary[Separate Secretary service] --> Saved
  Secretary --> Vault[Owner's local Obsidian vault]
  Local[Local Hub heartbeat sender] --> Remote[Existing hosted office: status only]
  RemoteOwner[Authenticated remote owner] --> Remote
```

Hub does not own Secretary's process, database, credentials or reminder worker. Starting/stopping either service does not implicitly control the other.

All plan titles, paths, task contents, assignments, note-derived summaries and source references remain on the laptop in the first increment. Remote office receives only connection metadata. No cloud inference is introduced. Secretary stays on local Ollama; Codex is not invoked in increments 1–3.

Private vault: `C:\Users\Renelyn\Documents\Bej Hub`. Do not migrate old notes, alter the running vault configuration or scan the new vault as part of a status read. Setup reports a vault mismatch; the owner chooses a deliberate cutover after task/reminder reconciliation. Missing tasks must never become completed tasks.

## Local owner session and pairing

Current local loopback-only checks are insufficient for the confirmed authenticated-owner requirement. New plan and assignment routes must fail closed until a local owner session is established.

Proposed local flow:

1. An explicit Hub pairing CLI runs under the owner's Windows account. It generates a short-lived, one-use owner bootstrap code and displays it locally, never in logs or chat. No service starts automatically.
2. The owner enters that code on the local `/hogwarts/connect` screen. The server consumes its hash atomically and sets an HttpOnly, SameSite=Strict local session cookie. Use exact Host/Origin validation, no-store responses and browser fetch-metadata checks for sensitive reads/mutations. No bootstrap codes or long-lived tokens in URLs/localStorage.
3. Session lifetime: 8 hours with explicit sign-out; no sliding extension beyond that period. Store the cookie token's hash in a private local file and invalidate it on owner-requested reset. Local HTTP cookies are restricted to loopback; remote access uses existing HTTPS owner authentication, never the local session.
4. Separately, an explicit Secretary pairing CLI issues a random `hub.snapshot.read` credential in Windows Credential Manager. Configure the local Hub adapter with that credential using the same OS storage through a small Windows helper. Persist only the reference, not the value, in settings. Provisioning does not require restarting the live service: credential validation reads the current OS-backed reference.
5. Pairing is a manual setup operation with a preview of granted scope. Revocation blocks the next bridge request. No automatic vault grant, reminder write, calendar access, capture access or source-edit capability comes with pairing.

Use separate owner-session and bridge credentials. A fixture-only preview may render without pairing, but contains no real plan records and never queries Secretary. This design protects against unintended local web requests and limits bridge authority; it does not claim to defend against a compromised owner Windows account.

## Secretary bridge: read-only contract

Add `/bridge/hub/v1/snapshot?date=YYYY-MM-DD`, authenticated solely by a scoped bearer credential. Register its middleware boundary explicitly; do not accidentally inherit unauthenticated behavior because it is outside `/api/`.

- Exact Host: `127.0.0.1:8766`. Reject browser Origin headers on the bridge; requests come from the Hub server, never directly from browser JavaScript.
- Reject wrong/absent/revoked scope, query parameters other than date, invalid dates, unsupported versions, excess request size and oversized responses. No arbitrary target URLs or proxy routes.
- No broad CORS. Do not forward cookies, environment proxy settings or redirects. Adapter uses fixed loopback target, 3-second total timeout, bounded response body (1 MiB), schema validation and no credentials in errors.
- Snapshot read does not scan/reconcile tasks, change reminder state, invoke Ollama, contact Outlook/Discord, save files or append activity records. Read plans/reminders in one SQLite read transaction; open existing state only, without schema initialization on this route.
- Select the most recently saved draft for the requested Secretary date; expose a plan selector later. No matching draft yields `plan: null`, not synthetic work. State which plan is displayed.

Proposed JSON shape (synthetic values only):

```json
{
  "version": 1,
  "secretaryInstanceId": "persistent-local-instance-id",
  "snapshotVersion": "hash-of-normalized-selected-records",
  "observedAt": "2026-11-16T01:00:00Z",
  "timezone": "Asia/Manila",
  "date": "2026-11-16",
  "sourceFreshness": "saved-plan-not-rescanned",
  "vaultMatchesConfiguredOffice": true,
  "plan": {
    "id": "synthetic-plan-id",
    "tasks": [{
      "id": "secretary-plan-task-id",
      "sourceIdentity": "secretary-stable-task-identity",
      "title": "Review parser failure cases",
      "category": "work",
      "minutes": 30,
      "start": "09:00",
      "end": "09:30",
      "placement": "scheduled",
      "sourceFingerprint": "opaque-source-version"
    }],
    "reminders": [{"taskId": "secretary-plan-task-id", "channel": "desktop", "state": "pending"}]
  }
}
```

Do not expose absolute source paths, note bodies, tokens, Discord identifiers, transcript content, last-error strings containing private input, or raw connector status. For unscheduled tasks, start/end are null. Due date, completion evidence and priority are optional explicit fields, never inferred from prose. UI shows missing/unknown metadata as unknown. Initial snapshot does not claim current source completion: saved plan freshness and live connectivity are separate.

Instance ID is an opaque local persistent identifier, not a machine name or Windows user identifier. Snapshot hash excludes observation time, so polling unchanged data does not invent revisions.

## Hub data and API boundaries

Add a dedicated `hogwarts` module family without changing existing mission contracts. Names below are proposed interfaces, not existing code:

- `GET /api/hogwarts/today?date=...`: local authenticated owner only; returns normalized snapshot plus transport state. Hosted mode returns status-only data, never reaches its own loopback as though it were the owner's laptop.
- `GET /api/hogwarts/connection`: owner-only local or remote; independent Hub/Secretary/runner state and last observation. Runner is `not_configured`, never `ready`, before its increment.
- Local snapshot cache: process memory only for increment 1; lost on Hub restart. Display `stale` after an unsuccessful refresh and retain the last view for that session. Never show fixture content as fallback for a failed live connection.
- Future assignment writes: authenticated owner, exact origin, idempotency key and expected assignment version. Persist with an atomic local ledger adapter; no cloud-write fallback. Lock and atomic replacement are sufficient for the initial single-host writer, with a revision compare-and-swap and bounded recovery journal. Choose a transactional local store before adding multiple writers.

Task identity is `(secretaryInstanceId, sourceIdentity)` when sourceIdentity exists, otherwise `(secretaryInstanceId, planId, taskId)`. Store source references, not private note bodies. Repeated plan imports preserve assignment history; source title changes require explicit identity reconciliation. Hub owns assignment and work state; Secretary owns estimates, schedule, source completion observations and reminder delivery. Hub work completion cannot check an Obsidian checkbox automatically.

Initially do not allow remote assignment writes: hosting is a status viewer, not a second task ledger. Later command relay needs its own replay/version policy and explicit approved payload boundary.

## Remote offline status

Reuse the existing authenticated hosted office only if already configured; do not buy hosting or alter live deployment during this increment. Implement a transport adapter disabled by default and verify it with a fake remote boundary.

- Local Hub emits an authenticated heartbeat every 15 seconds: schema version, opaque installation ID, monotonic sequence, and component health enums. No task IDs, titles, vault paths, machine names or user input.
- Remote receiver stamps its own receipt time; never infer freshness from the laptop's clock. Heartbeat credential permits status writes only, not reading tasks or approving actions. Keep it server-side and rotate/revoke through owner setup.
- `online` at age ≤45 seconds; `unreachable` above 45 seconds. With no receipt, show `Not connected yet` and no invented last-contact time. Display last contact with explicit timezone. Set a short bounded retention for connection metadata (latest receipt only initially).
- Separate reachability from health: Hub may be reachable while Secretary is unavailable. Label `Laptop connection unavailable` instead of claiming it is powered off. A configured runner still needs its own heartbeat.
- A laptop that sleeps cannot execute reminders. Do not imply the remote view takes over local jobs. Reconnect does not replay approvals or resume code automatically.
- Only the owner can read remote connection state. Receiver rejects credential scope/installation mismatch, stale sequence in the current provisioning epoch, unsupported shape, extra content fields and oversized requests. Store the current epoch on both sides; a rotated credential begins a new sequence namespace.

## First-room interface

![Great Hall pixel/isometric concept with Dumbledore, McGonagall and Hermione](assets/hogwarts-great-hall-concept-v1.png)

Art-direction reference only: this generated concept is not a live interface, separated sprite atlas, or production-ready tile set. Recreate the approved composition as an interactive Phaser scene with independent hit targets, DOM alternatives and consistent production pixel scale. Preserve the original concept file; derive production assets separately.

Software operations app; equal content gutters, clear task density and no marketing hero. A local room preview uses conspicuous `Preview · synthetic tasks · no agents running` text.

```text
Bej Hub / Hogwarts                         Owner    Connections
Today | Castle | Tasks | Agents | Memory | Approvals

GREAT HALL · TODAY                          Asia/Manila · date
Secretary: connected | Source: saved plan, not rescanned

+-----------------------------------+  +-------------------------+
|                                   |  | DUMBLEDORE              |
|      PIXEL / ISOMETRIC HALL        |  | Attention               |
|    hearth · tables · books        |  | Connection / conflicts  |
|                                   |  | Open Secretary          |
| Dumbledore McGonagall Hermione     |  | No invented AI briefing |
|                                   |  +-------------------------+
+-----------------------------------+

TODAY'S PLAN                 Research | Development | QA filters
Time       Task                    Assigned to       Reminder
09:00      Review parser cases     Unassigned        Pending
Unplaced   Investigate schema      Unassigned        Not armed

Saved plan ID · last fetched · offline/stale explanation
```

Real data must not look like synthetic data. No automatic personalized model briefing in increment 1: Dumbledore's attention panel is a deterministic projection of known states, not a simulated live AI response.

- Dumbledore: attention and coordination. McGonagall: Secretary health and plan handoff. Hermione: Research profile. Clicking a character opens an accessible inspector; use DOM buttons and a visible character list equivalent to canvas hit targets.
- The room is a small readable isometric stone hall with amber hearth/candle lighting, scarlet/gold accents and a starry ceiling treatment. Use original pixel art/procedural shapes, never copied film art or actor portraits. Avoid excessive per-frame effects.
- Build at one integer pixel scale; nearest-neighbor scaling; responsive canvas with reserved aspect ratio and renderer cleanup on navigation. No full-cast sprites or extra rooms until this composition is reviewed.
- Body text uses existing usable local font assets/system fonts, at least 16px. Storybook room typography must not leak into logs/forms. Warm parchment text on charcoal panels; validate actual contrast. Status labels have icons/text, not color alone.
- Pause motion and reduced-motion support stop ambient animation. Hidden/offscreen scenes sleep; no status inferred from walking. Use a 30fps visual budget while animated and event-driven idle redraw where feasible.
- At 390/320px, attention and plan precede the optional collapsed castle preview. No horizontal page overflow. Table becomes a labeled task list; keyboard focus order follows reading order. Zoom 200%, minimum 44px targets, visible focus and accessible inspector dialogs.
- Preview controls switch empty, connected fixture, stale and disconnected cases; these never reach live services or write data.

## Security, approvals and scope

No external changes or expenses in the first visual/read-only increment. No live Discord tests; Secretary's repository explicitly requires approval for them. Local coding is authorized by the user's request, but the Superpowers design approval gate applies before product implementation.

Future agent execution follows the approved scope/budget policy. Source edits and Outlook writes retain their exact-preview approval flow. Automatic lesson saves are limited to approved agent namespaces and cannot become shared policy or expanded grants. No new memory index is needed for increment 1.

The scoped bridge cannot invoke capture, read arbitrary notes, send Discord messages, change Outlook or start Codex. Reject attempts rather than offering a generic tool proxy.

## Verification and completion evidence

Run isolated tests with temporary state and injected dependencies; no personal notes, runtime secrets, live accounts, model calls or reminder workers. Prove:

1. Snapshot reads leave plan/reminder state unchanged, including cancelled/missed/uncertain records; patch write/network/model functions to fail if invoked. Concurrent planner updates produce a coherent old or new snapshot, never a mixed one.
2. Missing/revoked credentials, incorrect origins/hosts, expired owner sessions and unauthorized remote reads are rejected. Browser code receives no bridge token.
3. Multiple/no saved plans, missing source identity, unscheduled tasks, date rollover in Manila, stale snapshots, vault mismatch, unknown reminder state and unsupported schema have explicit behavior.
4. Adapter timeouts/oversize/redirects/invalid JSON do not leak credentials or replace last real data with fixture records.
5. Heartbeats transition correctly using remote receipt time, reject out-of-order epochs/sequences, and contain no task/vault content. Hosted Today cannot call local Secretary.
6. UI responds at 1440/1024/768/390/320px, keyboard and 200% zoom; reduced motion and hidden-tab handling work. Inspect screenshots rather than relying only on DOM assertions.
7. Existing Hub checks/tests and Secretary tests remain green, or pre-existing failures are evidenced before changes and reported separately. Never claim a full suite passed when only focused checks ran.

Use the existing TypeScript test runner and Python test conventions. Run UI/UX Pro Max checks and applicable Design Taste checks for app composition; document marketing-only check exclusions instead of distorting the planner to pass them. Check framework APIs against local Next.js docs before implementation.

## Proposed file boundaries

| Project | Additions / limited integration points |
| --- | --- |
| Hub | `src/hogwarts/contracts.ts`, `secretary-client.ts`, `local-owner.ts`, `connection.ts`; `app/hogwarts/` page, connection screen, room scene, Today client and scoped styles; `app/api/hogwarts/` handlers; focused tests |
| Secretary | `bej-companion/hub_bridge.py`, `hub_routes.py`, pairing helper and focused tests; minimal registration in `server.py`; add read-transaction snapshot helper in `state.py` if needed |
| Later increments | Assignment ledger, scoped planner commands, reminder changes, Codex runner, remote status transport implementation |

Read-only bridge and local owner-session design must be reviewed before adding any writable capabilities. Never modify `.bej-local/`, `.env`, the live vault, bot configuration or running processes as a consequence of installing code.

## Rollback and operational setup

All new functionality is opt-in under `/hogwarts`. Removing/revoking the new bridge credential and disabling its route leaves Secretary's existing UI and scheduler usable. Revert only this increment's files/changes, preserving pre-existing Hub modifications. No data migrations or dependencies are required for the first read-only snapshot beyond a narrowly scoped OS credential helper; prefer the already installed Python/keyring environment.

The owner performs pairing and chooses when to restart/update the running Secretary after verification; source changes do not hot-restart it. A restart can be scheduled separately and must not start capture or send generic test messages. A vault cutover is a separate previewed operation, not bundled into pairing.

## Builder choices and remaining configuration

Builder may settle component names, sprite coordinates, specific font choice from local assets, test fixture details, cache implementation and minor styling within these boundaries. The proposed local owner session lifetime, 15s/45s heartbeat timing and incremental rollout are reviewable engineering defaults, not previously confirmed user decisions.

No additional product questionnaire is required before designing increment 1. Exact Codex model/account allocation, writable agent scopes and vault cutover mappings are deferred to the increment that actually uses them. Existing hosted deployment availability is unverified; remote state support can be developed against a fake boundary before any live setup.
