# Local reference source inventory

Phase 0 completion adds the [function/feature coverage matrix](HOGWARTS-REFERENCE-COVERAGE.md), deterministic per-file/per-function catalogs, [runtime contracts](HOGWARTS-RUNTIME-CONTRACTS.md) and the [owner-selected first live pilot definition](HOGWARTS-FIRST-LIVE-PILOT.md). The catalog is complete for the pinned `src/` scope, not a semantic audit or a claim that every feature is ported. Remotion's selected design/workflow sources are recorded at a separate pinned revision in the coverage matrix.

Cloned and inspected November 16, 2026, before continuing assignment implementation at the owner's request. No installers, dependencies, startup scripts or application instances were run in these checkouts.

| Repository | Local checkout | Inspected HEAD | Checkout scope |
| --- | --- | --- | --- |
| [Dev-Labs](https://github.com/jeffreycayao/Dev-Labs) | `C:\Yan2_Projects\references\Dev-Labs` | `84de86cec913fb82c2c98c5a53f99b5841e9de56` | Shallow clone; normal working tree |
| [munder-difflin](https://github.com/HarnessMD/munder-difflin) | `C:\Yan2_Projects\references\munder-difflin` | `6f1ed605b85dc1021d48be29a87bc02b6d5b378b` | Shallow partial clone; sparse source/tests and architecture/root documentation |

Both reference working trees were verified clean after checkout. The munder initial full checkout stalled fetching file contents; source/tests/docs were restored explicitly from the pinned HEAD. Additional history/media can be fetched later if needed. Preserve these revisions as review baselines rather than silently pulling changes.

## Structure inspected for the planning/reminder increment

Both checkouts use the same broad boundary: `src/main/` owns privileged process/service work; `src/shared/` holds pure contracts and policy; `src/preload/` exposes a typed IPC bridge; `src/renderer/` presents the office/terminal UI; `test/` checks pure behavior and boundary regressions. Dev-Labs extends that foundation with project floors, office themes, a Discord connector, resource monitoring and additional skills. Shared filenames do not guarantee identical implementations or a compatible drop-in port.

| Source area inspected | Finding | Bej Hub consequence |
| --- | --- | --- |
| `src/main/control.ts` | Pause, tool gates, steering and stop are server/main-process control state; model speech is not enforcement | Keep deterministic owner authorization in Hub/Secretary/runner code, not character prompts |
| `src/main/breaker.ts` | Pure guardrail policy returns escalation decisions; a separate caller performs enforcement | Test policy independently; later runner owns actual cancellation/time/budget enforcement |
| `src/main/workerWake.ts` | Worker wakeups in a throttled browser/renderer can stall; main service watchdog compensates | Secretary continues owning reminder timing even if Hub is closed; no browser timer becomes the delivery scheduler |
| `src/main/integrationBroker.ts` | Worker capability tokens are separate from stored vendor credentials; integration destinations are registered rather than arbitrary URLs | Separate read, planning and reminder grants; fixed loopback commands instead of a generic HTTP/tool proxy |
| `src/shared/triggers.ts` | Outside communication/directives have an explicit trust policy; unclear intent is conservative | Discord/webhook intake needs an authenticated owner and explicit allowed actions before dispatch; no natural-language message gets implicit privileged access |
| `src/shared/weeklySchedule.ts` | Work schedules/timezone are policy data, separate from the room renderer | Retain Secretary's Manila schedule and capacity logic; house/room animations do not control availability |
| `src/main/db.ts` | Durable state and usage/history belong outside UI component state | Persist command receipts before execution; unknown outcomes cannot be automatically replayed |

### Owner answers from this inspection

- Reminders: **Desktop selected; Discord opt-in**, with explicit arming.
- Project organization: **separate workspace/task/memory scope per project**, with Dumbledore coordinating across them. Project namespace implementation is a later slice, before unrestricted cross-project agent access.
- QA: **a separate sequential review session** after development, staying inside the one-active-worker limit. A persona change alone is not evidence of an independent review.

The planning/reminder implementation borrows these structural principles, not reference source code or Electron IPC plumbing. No reference application was installed or run.

## Task mutation findings used for assignments

Both projects contain `src/shared/taskLedger.ts` with non-destructive task patching/merge helpers. Dev-Labs `src/main/hive.ts` exposes single-task add/patch/delete operations and preserves unrelated task fields. `test/hive-task-mutation.test.cjs` in Dev-Labs demonstrates stale whole-board replacement causing lost tasks/metadata and tests targeted mutations instead.

**Bej adaptation:** keep Secretary's plan authoritative and write only a separate assignment record tied to stable source identity. Never reserialize or overwrite its task collection from a partial UI projection. Hub adds explicit expected assignment versions and idempotent local commits. No reference source code was copied for this increment.

## Next harness review map

The following files exist in both pinned source checkouts and are review entry points, not claims that their behavior is already ported or security-verified:

| Capability | Reference source/test | Bej disposition |
| --- | --- | --- |
| Task identity and partial edits | `src/shared/taskLedger.ts`, `src/main/hive.ts`, `test/task-ledger.test.cjs` | Adapt the task-specific mutation principle; preserve separate Secretary/assignment authority |
| Worker command construction | `src/main/workerLaunch.ts`, `src/shared/agentProvider.ts` | Review before Codex runner implementation; verify current installed CLI controls independently |
| Terminal process ownership | `src/main/pty.ts` | Later local runner; no Electron/PTY dependency added to Hub yet |
| Human gates and constraints | `src/main/control.ts`, `src/main/breaker.ts` | Later runner policy review; retain owner-approved expense/external-change/access gates |
| Provider permission consistency | `test/worker-permission-parity.test.cjs` | Test policy parity without blindly adopting auto/bypass flags |

`workerLaunch.ts` demonstrates provider-specific command/argument translation. Its auto-mode flags are reference behavior, not authorization to enable blanket tool permissions in Bej Hub. A local process does not by itself enforce the owner's approved action or private-vault boundaries.

## Licensing and assets

Inspected root `LICENSE` files identify MIT code terms; Dev-Labs includes Chaitanya Giri and Jeffrey Cayao notices, while munder includes Chaitanya Giri. Keep relevant notices if code is later reused. Both `LICENSE-ASSETS` files describe separately licensed LimeZu tilesets; code permission is not permission to reuse every asset. Hub's current procedural room remains independent of those tilesets. Inspect any actual asset's terms before importing it.

## Additional owner-supplied references — 2026-11-18

Read README/license files for Pixel Agents, Claude Office, Pixel Crew, Agent Virtual Office, AgentOffice and Star Office UI; read Elron Naranja’s AI office structure and stack pages. [Comparison and source receipts](HOGWARTS-ADDITIONAL-OFFICE-REFERENCES.md). This is documentation review, not a cloned/function-audited implementation or runtime/asset compatibility claim. The original Munder Difflin/Dev-Labs workflow audits remain the primary harness baseline. Caveman was separately reviewed and installed as a text-only Codex skill on the owner’s request; no hook/proxy/agent runtime was installed.
