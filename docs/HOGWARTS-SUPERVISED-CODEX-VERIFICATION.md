# Discord recovery and supervised Codex primitives — 2026-11-17

## Discord: actual repair and owner acceptance

Read-only inspection found valid application/channel access, five existing guild commands but no `/hogwarts`, no reader lease and no active legacy studio heartbeat. Targeted registration added only `/hogwarts` (six commands afterward), preserving the other commands. The restricted Guilds-only reader connected without starting a model, mission queue, reminder scheduler or startup message.

The owner invoked the real command and confirmed an ephemeral saved-planning status reply. Its runtime-unavailable label remains accurate. Today/attention/review and denial cases still need their own live acceptance; status success does not prove all views.

The initially detached reader later exited with an empty error log; a host-context PID check returned ESRCH. Cause was not established. The owner then explicitly approved the concrete `BejHub-HogwartsReadonly` current-user logon task. Its reviewed XML uses an interactive user token, least privilege, no stored password, hidden PowerShell launcher, a process-only execution-policy override and no global policy change. It starts only the restricted reader. Task Scheduler now reports Running; the Gateway-ready log and live lease PID confirm startup. Actual next-logon/reboot acceptance remains untested.

Recovered only the unchanged reader lock for confirmed-dead PID 32900, preserving its exact bytes in private diagnostics before removal. Unknown or live locks are not cleared automatically. Existing Hub web and Secretary services were not stopped/restarted. No unsolicited Discord test/startup message was sent; the owner's requested slash interaction produced the reply.

Scripts: `scripts/hogwarts-discord-task.ps1` defaults to Preview; Install refuses existing tasks; Start verifies owner, limited interactive logon and exact action/working directory. `scripts/hogwarts-discord-service.ps1` invokes the fixed local Node reader and retains private output/error logs. The task can be managed in Windows Task Scheduler under its exact name; do not delete locks to force duplicate readers.

## Native supervision

`windows-job.ts` and the digest-pinned `hogwarts-process-job.ps1` create a native child suspended, assign it to a non-breakaway Job Object with kill-on-job-close, then resume. The executable is hash-checked under a non-write/non-delete-sharing handle retained through child completion. Argument encoding is tested with quotes/backslashes. Standard input/output/error remain separate from the private random named-pipe control channel.

Control authentication is per connection; a queued second socket cannot reuse another socket's handshake. Completion requires the native job's active process count to reach zero, with valid lifecycle ordering. Unexpected wrapper/control loss returns unconfirmed and retains the private launch manifest for recovery. Process disappearance, parent exit or taskkill status is not treated as equivalent proof. The worker OS policy must still deny control storage; Job Objects alone do not supply filesystem privacy.

Nine native tests cover changed executable refusal, stdio, exact argv, cancellation with detached descendant, waiting for descendants after parent exit, elapsed timeout, wrapper loss with retained recovery, real assignment refusal and quoted argument handling. Native pipe tests require host execution; this chat's nested sandbox cannot connect the Node/.NET pipe.

## Codex control plane and OS integration: no model calls

- Installed CLI 0.166.0 generated its own experimental JSON schemas into private diagnostics. `codex-rpc.ts` implements bounded correlated stdio requests, denies unsolicited permission methods, binds the exact thread/turn/tool namespace, reauthorizes private tool output and prevents repeat completed operations after revoked authority is restored. These in-memory receipts do not replace the broker's durable effect/result journal.
- CLI-reported total tokens are consumed once, without adding cached/reasoning components again. Invalid/regressing counters refuse. Dollar cost is not inferred from a token counter.
- `codex-controller.ts` builds a fresh restricted MXC configuration: root deny, exact input reads, bounded scratch writes, explicit private home/control denial, separately registered read-only runtimes, network off and ambient shell/hooks/apps/plugins/memory/multi-agent features disabled. Configuration flags are compatibility inputs; actual tool enforcement still needs the complete live driver acceptance.
- A contained real CLI answered initialize and permission-profile inventory from a fresh empty CLI home, with `bej-worker` allowed. It then terminated with native zero-active proof. No thread/model turn or auth copy occurred. The readiness API has no model-start operation and rejects missing/prohibited worker profiles.
- A separate no-model integration ran nested MXC children beneath the outer job. Cancellation produced native zero-active proof and prompt disappearance of the MXC child/grandchild before their self-expiry. Synthetic credential/control files were denied by the exact worker profile. No real credential or vault content was used.

Private evidence: `data/diagnostics/codex-job-9b661634-bee1-4f33-946a-e66dfd4e2d09/result.json`; config/argv digest `1a98904135caabce729b71b4f3d9b06fcf6da62431641ac140ca6c37f9872d56`. Native binary SHA-256 `9d563ee4e0441ff9d59d612013e0460ddf8e5709735c2d9f6b98b7ef8ca4eb42` stayed pinned. Earlier no-model probes failed because the sanitized environment omitted required SystemDrive/LOCALAPPDATA values; supplying nonsecret values/fresh directories fixed this without inheriting account secrets or broadening tool permissions.

Every diagnostic explicitly retains `liveDispatchAllowed:false`. These primitives are not yet wired into an authoritative model session, durable broker ToolResult/artifact publication, selected-pilot approval and separate QA sequence. No actual run/parent/approval was created to make the checklist green. The owner confirmed laptop readiness and asked to see the exact launch package when technically ready; memory-scope decisions are deferred.

## Review and validation

Cross-module review found a completed-tool retry could repeat after authority was restored; a RED → GREEN regression now records completion before gating the private response. Parent review fixed per-socket native authentication and preservation of unknown recovery evidence. The native implementer reviewed the separate RPC/config boundary; no fresh whole-increment review thread was available because the collaboration tool reported its thread limit. This is not a claim of a complete independent security audit.

Final controller verification: **276/276 full Hub tests pass**, zero failures/skips; core and web TypeScript checks pass, as does the standalone strict CLI check for readiness, nested-job probe and Discord setup. The initial web type error came from Next requiring NODE_ENV in the wrapper environment; the wrapper now explicitly supplies production without inheriting ambient secrets. Final no-model control-plane evidence: `data/diagnostics/codex-control-86a9b3dc-7b18-4db4-a05a-9cd50122a3f1/result.json`, config digest `3129841b272f0aa6778c6ed9c34e65a51064d388a3ddc3e5715303d309263881`, compatible and native termination confirmed, no model/thread/auth copy. UI/routes did not change; the production build remains the previously recorded observational-budget result.

Final cross-module recheck: the native implementer independently reviewed the completed-result RPC fix and approved limited-user Discord task/service scripts, found no Important blockers for this no-model milestone, and separately passed 12/12 RPC/controller tests. Native final evidence is 9/9 probes. This does not approve the still-unwired live pilot.
