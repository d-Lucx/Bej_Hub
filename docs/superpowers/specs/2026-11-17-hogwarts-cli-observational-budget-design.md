# Codex CLI workflow and observational budgets

Date: 2026-11-17. Owner instructions select the OpenAI/Codex CLI approach used by Munder Difflin and Dev-Labs, and explicitly replace strict provider budgeting with observational controls: react to reported usage; hard stopping is off by default. This decision supersedes earlier hard token/USD enforcement requirements for newly approved observational policies. It does not reinterpret old grants.

## Reference findings

Inspected local revisions: Munder Difflin `6f1ed605b85dc1021d48be29a87bc02b6d5b378b`; Dev-Labs `84de86cec913fb82c2c98c5a53f99b5841e9de56`.

- Both wrap real CLI processes through `src/main/pty.ts`, selected by `src/shared/agentProvider.ts`; Codex uses the existing CLI login. They do not require a new API key merely to use Codex.
- `src/main/hive.ts` creates identity, memory, inbox/outbox and a cursor per agent, injects protocol/task context, and polls routing (1,500 ms default). A supervisor owns coordination; only the main process commits coordination files. `tasks.json` and a shared board carry work/dependencies.
- Codex gets a per-agent home, seeded user settings and linked/copied authentication. Lifecycle hooks report session/tool status; Stop drains new inbox items and can continue a worker. These source comments explicitly distinguish interactive Codex hooks from headless exec. Hook compatibility must be tested against installed CLI 0.166.0, not assumed.
- Both Codex presets retain workspace-write sandboxing with automatic prompt refusal, adding selected hive directories. A workspace-write setting alone does not prove Bej Hub's exact read boundary. Bej Hub will use freshly verified restricted permissions, not import broad roots or arbitrary ambient hooks/settings.
- Both route unknown recipients/critical messages through their supervisor, with hop guards and logs. Their metaphorical god agent is a coordinator; Bej Hub's human owner remains the sole approver.
- `src/main/usage.ts` provides cumulative usage snapshots; `src/main/breaker.ts` reacts after observations with steer → constrain → stop, hardStop false by default. Unknown samples skip cost/velocity signals. Token/cost thresholds are not pre-request provider guarantees. Dev-Labs adds an office usage dashboard reading the append-only cost ledger; this dashboard does not enforce a provider cap.
- `control.ts`, `breaker.ts`, `usage.ts` and `shared/taskLedger.ts` are byte-identical between these checked-out revisions. Launch, hive, hook and PTY files differ; do not treat the repositories as interchangeable or blindly port them.
- Spawn requests/worktrees and process-tree cleanup are useful references. Bej Hub retains one active worker, separate sequential QA, immutable artifacts and its existing transactional ledger; it does not import unrestricted worker spawning or auto-commit behavior.

## Budget implementation decisions

Add an optional explicit `budgetControl: {mode: 'observational', hardStop: boolean}` to the bound execution policy. New UI approvals choose this mode with hardStop false. Missing budgetControl retains historical strict semantics and unchanged serialized digests. Mode/settings are included in exact previews, grants, RunStart and immutable parent identity; attempts cannot switch the parent's mode.

Token and USD numbers in observational mode are warning thresholds. Reported totals may exceed them without invalidating the run or manufacturing an extension request. Observe cumulative high-water counters across retries; do not double-add cumulative samples. Steer/constrain reactions are advisory; a numeric-budget stop happens only with explicit hardStop true. Missing/estimated accounting is labeled and cannot become measured zero. Subscription dollar cost may remain unknown even when tokens are reported. Finish may preserve incomplete observations after confirmed termination in this mode; unknown process termination, storage, scope and authorization still block recovery.

Keep the cumulative 30-minute maximum, one-use grants, single worker, fresh approvals, cancellation, exact file/tool access, network restriction and confirmed process-tree termination as enforced boundaries. Observational budgets do not authorize purchases, top-ups, API fallback, external changes, expanded access or a new account. No API key, subscription purchase or account setting is changed by this increment.

## CLI and OS path

Use the installed pinned Codex executable, fresh isolated per-run configuration/context, selected snapshot/workspace, and existing login through a controller-owned authentication setup. Never link the personal vault or copy ambient plugins/hooks/private memory. Runtime credentials and run-control storage must be unreadable to model tools. Prefer machine-readable CLI/app-server events for the first controlled worker; retain the upstream interactive-hook workflow as a reference rather than fabricating events from a screen scrape.

Native Windows probe: a no-model MXC echo succeeds when launched outside the parent chat sandbox. Nested MXC fails as unavailable; nested elevated fails setup; elevated outside fails with registered Core launch requiring an installed app. WSL is absent. Use explicit MXC with no weaker automatic fallback. Echo proves startup only; exact allowed/denied file, sibling/vault-canary, write, network, descendant termination and stale-binary probes still must pass before declaring guarantees verified.

Initial delivery order: observational policy/accounting and UI, independent review, no-model native capability probes, then pinned CLI driver/process supervision and a bounded live pilot once exact model/file/task authority is recorded. No capability flag may bypass a failed probe. A changed artifact needs a fresh sequential reviewer session. Preserve unrelated edits and do not auto-merge/push or restart Secretary.

## Acceptance

- Legacy strict policies and ledger bytes retain their meaning; absent optional fields do not change historical digests.
- New observational defaults, advisory overrun, explicit hard-stop reactions, cumulative/partial/unknown usage and persisted parent mode have regression coverage.
- No false USD-zero claim for subscription usage; UI says thresholds/observational and distinguishes hard time limits.
- Actual CLI model/account access and exact bound approval are verified before the first model call. No active bound grant was present in the local read-only preflight.
- Runtime OS/provider status is recorded separately from synthetic accounting tests; observed budgets are never labeled a hard provider guarantee.
