# Bej Hub · Hogwarts Office

**Hogwarts Office** · [v1.0 release](https://github.com/d-Lucx/Bej_Hub/tree/hogwarts-v1.0.0) · [Release notes](CHANGELOG.md) · [Local setup](docs/HOGWARTS-LOCAL-SETUP.md) · [Discord setup](docs/HOGWARTS-DISCORD-SETUP.md)

Bej Hub is a local-first AI agent office inspired by Munder Difflin. Open the Three.js castle to see who's working, follow a task from research through testing, and inspect the result before deciding what happens next.

## Meet the office

| Agent | Responsibility |
| --- | --- |
| Dumbledore | Coordinates plans, decisions and optional Discord milestones. |
| Hermione | Researches approved sources and prepares a handoff brief. |
| Harry | Proposes changes in an isolated workspace and runs the agreed checks. |
| Ron | Triages tasks, tracks status and prepares Discord updates. Delivery depends on the authorized relay. |
| Minerva | Reviews schedules, capacity and priorities. |
| Cedric | Reviews the candidate independently and reports QA evidence in the default roster. |

The castle shows activity from the local run ledger. Select a task for its agent log. Open **Operator** in the castle and select **Open Operator console** for worker supervision or **Research launch** to review a launch. Ambient movement alone does not indicate a running job.

## Castle workspace · v1.6

Select **+ New Project** to save a workspace, goal and optional first task in the local project journal. Pick the active project in Castle, Today, Tasks or Ask Me. Use **+ New Task** to assign a brief, or open a staff profile and select **Send / Assign**. Choose an existing assignment to leave a follow-up comment.

The conversation feed shows saved instructions, comments, status and recorded findings. Open **Ask Me → Review task scope** to prepare an assignment. **Approve & Run** requires an eligible launch and explicit owner consent. Advisory staff can receive tasks without a model runtime.

Use **Rooms** in the top bar to search by room or floor and **Castle Rooms** for the room workspaces. The compact bottom bar holds scene controls and keyboard help. **Operator** keeps the action and playback controls available even with the dock hidden. Press **H** or select **Hide Controls** to collapse the bottom dock while keeping both side panels in place. Open the planning desk from **Today** and project workspaces from **Tasks**. Older office and walk bookmarks open the current castle.

- **Room Briefing** shows room details and a rolling 24-hour occupancy chart based on the current session’s simulated positions. Select a room or use the dock to change views.
- **Staff Inspector** opens from a character or the live status strip. Inspect skills and assignments, locate a station, or use Quick Handoff for eligible tasks.
- **Headmaster Briefing** shows Secretary sync status and pending Ask Me decisions above the High Table.

The scheduled Discord reader defaults to read-only. To opt in to Dumbledore’s milestone notifications, create an empty `data/discord-gateway/milestones.enabled` file and restart the reader. Remove the file and restart to opt out. The first checkpoint skips historical runs. This mode leaves assignment confirmations, admission cards and thread creation disabled.

## Office Front Door · v1.1

Once paired, open the shortcuts above the castle on [the office home page](http://127.0.0.1:3000/hogwarts).

- **Ask Me** collects reviews, questions from saved findings, and pending decisions. Reply to save a task comment. Dismiss hides a card for this page session. Acknowledging QA confirms receipt only. Expand the project’s Research approval to review and run the exact launch.
- **Office Memory** searches lesson and project summaries locally by agent, title, date or text. The owner-only GET view at `/api/hogwarts/memory?view=office` reads approved agent lesson folders and office project notes. It returns summaries without absolute paths or raw frontmatter.
- **Capabilities** shows worker engines, active skills and test permissions. Integration status comes from the vault layout, Secretary snapshot and recent Discord receipts. A delivery receipt describes a past attempt, without guaranteeing current connectivity.

## Run locally

Use **Node.js 24.x** with npm and pnpm (the package currently requires Node below 25). The live worker also needs Windows, a supported local Codex CLI installation and a signed-in account. Connect an Obsidian vault for shared memory. Bej-Secretary and Discord are optional.

From the repository root in PowerShell, install dependencies and create your own configuration once.

```powershell
pnpm install --frozen-lockfile
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm run build
node --experimental-sqlite node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3000
```

Open [Hogwarts Office](http://127.0.0.1:3000/hogwarts). For private views, run the following in a second terminal and enter the temporary code on [Connect](http://127.0.0.1:3000/hogwarts/connect).

```powershell
node --env-file-if-exists=.env.local --import tsx scripts/hogwarts-pair.ts
```

### Configuration

Start with [.env.example](.env.example). Keep credentials in local configuration only. Never commit pairing codes, login files, tokens, private notes or database snapshots.

- **Owner access** — Use the same private `BEJ_HOGWARTS_OWNER_DIRECTORY` for pairing and the server.
- **Workers** — Configure `BEJ_HOGWARTS_CODEX_EXECUTABLE` and enable `BEJ_HUB_LIVE_CODEX` only after checking the Windows launcher.
- **Shared memory** — Set `BEJ_HUB_LIVE_VAULT_ROOT` to the approved vault and enable `BEJ_HUB_LIVE_VAULT`. The broker limits access by namespace and excludes `Personal/`.
- **Planning** — Pair the separate Bej-Secretary bridge. Live reads and actions have distinct switches, `BEJ_HUB_LIVE_SECRETARY` and `BEJ_HUB_LIVE_SECRETARY_ACTIONS`.
- **Discord** — Configure the private office channel and owner using the Discord setup guide. Milestone delivery is opt-in. Starting the web server alone does not start the reader.

## Architecture

| Path | Contents |
| --- | --- |
| `app/hogwarts/`, `app/api/hogwarts/` | Next.js interface and private HTTP handlers |
| `src/scene/`, `src/components/hogwarts/` | Three.js rooms, characters and controls |
| `src/hogwarts/` | Agent manifests, approvals, worker supervision, memory and integrations |
| `scripts/` | Pairing, Windows startup, launch reviews and diagnostics |
| `tests/` | Contract, UI and integration fixtures |
| `docs/` | Setup guides, acceptance evidence and release checklist |

Keep the server bound to loopback. Private requests require owner access. The SQLite run ledger records execution and settlement, with a single active worker reservation. Research reads sealed inputs, Development proposes a patch, and QA evaluates the candidate. A proposal does not modify the main checkout. Live model and Discord calls can leave the machine when enabled.

## Verify a checkout

```powershell
node node_modules/typescript/bin/tsc --noEmit
node node_modules/typescript/bin/tsc --project tsconfig.web.json --noEmit --incremental false
node --experimental-sqlite --import tsx --test tests/hogwarts-office-front.test.ts tests/hogwarts-v1-office.test.ts tests/hogwarts-vault-memory.test.ts
git diff --check
```

See the [office checklist](docs/BEJ_HOGWARTS_OFFICE_CHECKLIST.md) for the distinction between fixture coverage and live acceptance. The original pixel studio release remains available at [v1.0.0](https://github.com/d-Lucx/Bej_Hub/tree/v1.0.0).
