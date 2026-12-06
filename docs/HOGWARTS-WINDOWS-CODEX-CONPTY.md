# Windows Codex ConPTY runner verification

## Local opt-in

`BEJ_HUB_LIVE_CODEX=1` enables the native adapter for a local Windows Hub process. The setting confers no launch authority. Each real run still needs the pinned executable and account, current profile and isolation evidence, the exact approved task and inputs, and the office-wide lease. Hosted and test processes retain the disabled default. The running Hub configuration was left in place.

The native supervisor creates the process suspended, assigns it to a no-breakaway Windows Job Object, then resumes it inside ConPTY. Codex app-server JSON-RPC keeps separate redirected stdio handles. Bounded PTY bytes stay on the owner-private controller channel, and runner-fault evidence preserves a terminal capture digest, byte count, and truncation status alongside structured event names and partial turn output. Normal completion uses EOF before falling back to Job teardown. Emergency Stop and deadlines use the Job Object, and the controller confirms zero active processes before allowing lease release. Failed or unavailable ledger settlement retains the lease. [Microsoft ConPTY lifecycle](https://learn.microsoft.com/en-us/windows/console/creating-a-pseudoconsole-session)

Live Development candidate staging uses a detached worktree from a disposable Git repository. Only the approved file bytes are projected into the verified candidate. The main checkout and its Git metadata stay outside the worker's scope, as do the configured vaults, Restricted Section, and unselected private notes. Research, Development, and QA retain current revision and source-seal checks.

The default observational approval leaves time, tokens, and USD limits unset. An approved elapsed deadline remains enforced. Observed thresholds still steer and constrain, and missing provider telemetry remains unknown. The live adapter refuses exact token or USD hard ceilings the CLI cannot enforce. It reuses the approved account and model without selecting a paid fallback.

## Verification on December 4, 2026

- `codex --version`, `codex --help`, and `codex app-server --help` verified the installed npm CLI, **0.170.0**, including stdio app-server support. A separate installed MSIX executable reported **0.173.0-alpha.4.1**. The smoke explicitly pinned the npm native executable.
- Core `node node_modules/typescript/bin/tsc --noEmit` and web `node node_modules/typescript/bin/tsc --project tsconfig.web.json --noEmit --incremental false` passed.
- The focused Windows regression command `node --experimental-sqlite --import tsx --test --test-concurrency=4 --test-timeout=120000` passed all 147 tests across the Windows Job, execution lease, pinned launch, research runtime, research adapter, RPC, run ledger, isolated worktree, execution inputs, and live-vault fixture suites.
- The controller transitive source-pin fixture passed. The Windows regression suites exercised the HTTP 409 competing start, expired/invalid approvals, vault and Restricted Section exclusion, breaker reactions, reserved and running Emergency Stop, unknown termination and ledger-settlement retention, and partial fault capture for context exhaustion, rate limits, and truncation.
- A Windows host `node --import tsx --input-type=module -` smoke set the opt-in flag for that process only. It ran the pinned binary in a disposable detached worktree using `--version`, then started `app-server --stdio --strict-config` and called only `initialize` and `permissionProfile/list`. Both native jobs exited with code 0 and confirmed zero active processes. Structured RPC returned the restricted permission profile on stdio while ConPTY used a separate stream.
- The repeated smoke used the actual lease controller with a disposable approval, input manifest, and SQLite ledger. It verified `completed` settlement, a cleared reservation, and lock removal. Usage remained null for tokens and cost. The worktree and diagnostic directories were removed. The live production ledger was checked read-only and was idle.
- The working-tree audit matched 522 of 540 starting paths byte-for-byte. The remaining paths contain this runner wiring, tests, environment example, and changelog edits. No pre-existing path was removed or staged. `git diff --check` passed.

The Windows ConPTY spawning gate is verified for the no-model host smoke. No model turn, account mutation, paid request, or production deployment occurred. Outlook batch writes, Discord.js token delivery, and live Secretary reminder arming remain open.
