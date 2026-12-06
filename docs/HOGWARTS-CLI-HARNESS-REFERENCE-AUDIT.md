# Munder Difflin / Dev-Labs CLI harness audit — 2026-11-17

Checked local source, not just README claims: Munder `6f1ed605b85dc1021d48be29a87bc02b6d5b378b`; Dev-Labs `84de86cec913fb82c2c98c5a53f99b5841e9de56`. No fetch/update or reference code execution was needed.

| Workflow | Observed implementation | Bej Hub decision |
| --- | --- | --- |
| Provider launch | Real terminal CLI selected by provider preset, spawned through node-pty; existing subscription/login supported | Use existing Codex CLI, not a mandatory new OpenAI API key. Pin and verify its runtime boundary first |
| Agent context | Per-agent identity, memory, inbox/outbox and cursor; injected task/protocol | Keep per-agent scoped context, backed by the one approved vault; no broad vault root or ambient private memory |
| Codex integration | Per-agent Codex home; seeded settings and linked/copied auth; hooks drive status and Stop inbox-drain | Adapt deliberately: personal hooks/plugins/settings are not automatically trusted; auth must remain outside model-readable inputs |
| Coordination | Supervisor routes request/inform/propose/query/agree/refuse/done messages; polling router, IDs, hop guards and logs | Dumbledore coordinates; authenticated controller owns tasks/approvals; human alone approves gated actions |
| Tasks | tasks.json / shared board, dependency IDs, todo/doing/blocked/done | Keep existing project/task authority and SQLite execution ledger; do not create a competing board |
| Work continuation | Stop hook drains newly arrived inbox work and can continue; terminal handoff fallback for incompatible providers | Bounded work only; no infinite loop, automatic broad spawn or replay of uncertain actions |
| Isolation | Codex auto preset retains workspace-write, adds hive writable dirs; isolated worktrees available | Keep one worker and sequential QA. Freshly verify exact read/write/network restrictions; worktree/cwd alone is insufficient |
| Usage | Cumulative snapshots through UsageProvider; estimates and transcript fallback exist | Reported, estimated and unavailable remain distinct, including partial subscription cost |
| Budget reaction | After reported usage exceeds threshold, escalate one rung per observation: steer → constrain → stop. hardStop false defaults to constrain ceiling; null usage skips budget signals | Owner explicitly selected this observational policy. No pre-request token/USD guarantee; hard stopping off by default |
| Human controls | Pause/halt/gated tools/steer queue; native approval interactions | Preserve Hub owner approvals and revocation; model persona cannot approve |
| Cleanup | PTY exit plus graceful/hard process-tree cleanup, worktree preservation | Require actual driver tree evidence; preserve partial artifacts and unknown reservations |
| Dev-Labs extra | Office cost dashboard incrementally folds cost-ledger.jsonl | Useful future usage screen; a dashboard is not provider enforcement |

The inspected `control.ts`, `breaker.ts`, `usage.ts` and `shared/taskLedger.ts` files are byte-identical between these revisions. Provider, hive, hook and PTY files differ, so integration still requires source-specific review.

Primary source anchors:

- [Munder provider posture](https://github.com/HarnessMD/munder-difflin/blob/6f1ed605b85dc1021d48be29a87bc02b6d5b378b/src/shared/agentProvider.ts#L197), [Codex home/hooks](https://github.com/HarnessMD/munder-difflin/blob/6f1ed605b85dc1021d48be29a87bc02b6d5b378b/src/main/hive.ts#L2174), [inbox drain](https://github.com/HarnessMD/munder-difflin/blob/6f1ed605b85dc1021d48be29a87bc02b6d5b378b/src/main/hive.ts#L1467), [breaker](https://github.com/HarnessMD/munder-difflin/blob/6f1ed605b85dc1021d48be29a87bc02b6d5b378b/src/main/breaker.ts).
- [Dev-Labs provider posture](https://github.com/jeffreycayao/Dev-Labs/blob/84de86cec913fb82c2c98c5a53f99b5841e9de56/src/shared/agentProvider.ts#L197), [Codex home/hooks](https://github.com/jeffreycayao/Dev-Labs/blob/84de86cec913fb82c2c98c5a53f99b5841e9de56/src/main/hive.ts#L2597), [usage contract](https://github.com/jeffreycayao/Dev-Labs/blob/84de86cec913fb82c2c98c5a53f99b5841e9de56/src/main/usage.ts), [office usage dashboard](https://github.com/jeffreycayao/Dev-Labs/blob/84de86cec913fb82c2c98c5a53f99b5841e9de56/src/main/office/usageAnalytics.ts).

Reference comments distinguish interactive Codex hooks from headless exec; they are not proof of current CLI compatibility. Do not port stale flags from command-help prose. Installed 0.166.0 help and real no-model probes are the compatibility evidence for this machine.

## Owner-selected default update — 2026-11-18

The audited config leaves floor token/USD caps and maxTurns optional; breaker hardStop defaults false. New Hub policies now explicitly disable time/token/USD limits by default and bind those switches through input/approval/run/launch identities; old grants retain exact prior meaning. The earlier six-minute/10,000-token/$0 pilot proposal is superseded for the owner-approved research task. Existing aggregate telemetry is not a claim of full behavioral-breaker or per-agent work-token parity; cached-read exclusion must be preserved when per-agent caps are added. See [verification](HOGWARTS-REFERENCE-DEFAULTS-VERIFICATION.md).
