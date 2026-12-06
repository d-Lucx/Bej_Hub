# Observational budgets and native canary evidence — 2026-11-17

The owner explicitly selected the existing Codex CLI workflow and the reference harnesses' observational controls: react to reported usage, hard stopping off by default. See the [source comparison](HOGWARTS-CLI-HARNESS-REFERENCE-AUDIT.md) and [design](superpowers/specs/2026-11-17-hogwarts-cli-observational-budget-design.md).

New approvals explicitly bind `budgetControl: {mode: 'observational', hardStop: false}`. The UI calls token/USD values warning thresholds and identifies the enforced time limit separately. Old policies without the optional field retain strict semantics and historical serialization; nothing upgrades a saved approval automatically. Both input preparation and saved approval bindings include the new settings when present, so switching mode or hard-stop choice invalidates a prior preview.

The existing worker, project lock and SQLite ledger persist the immutable parent mode, thresholds, cumulative high-water observations and breaker reaction across attempts. Above a reported threshold, each known observation advances one rung; default hardStop false stops escalation at constrain. With hardStop true, reaching stop requests cancellation. Below threshold the reaction recovers one rung. Unknown/estimated samples do not manufacture reported-budget reactions. This adapts the reference pattern to the existing single-worker parent-task ledger; it does not add a fleet or provider pre-request cap.

Reported and estimated token/cost fields can be independently unavailable. Subscription USD remains null when absent. The observation summary labels source and completeness, includes unsampled attempts, and retains known high-water lower bounds without adding cumulative samples twice. Compatibility `consumed` numeric counters are only known lower bounds in observational mode; consumers must use `observationalBudgetStatus` to present unknown/incomplete fields. Confirmed observational completion may retain incomplete usage. Scope, approval, storage, elapsed time and uncertain process termination still block independently of advisory budgets.

## Actual no-model observations

- Installed Codex CLI: **0.166.0**. A redacted local `login status` check reports ChatGPT login, without exposing account identifiers or credential bytes. This confirms local login configuration, not successful model access.
- Native binary SHA-256: `9d563ee4e0441ff9d59d612013e0460ddf8e5709735c2d9f6b98b7ef8ca4eb42`.
- Explicit MXC echo succeeds outside this chat's nested sandbox. Nested MXC is unavailable. Existing elevated attempts fail; there was no fallback, installation or saved configuration change. WSL is absent.
- Final explicit restricted-profile canary run: selected read/write **passed**; denied sibling read, junction-target read and sibling write **passed**; connection to the controller's disposable loopback listener **denied**, with zero accepted connections. Child/grandchild disappeared promptly after foreground exit, before their 15-second self-expiry. Binary hash remained unchanged.
- Retained private evidence: `data/diagnostics/codex-native-c85323ff-6e78-4c7e-a1ca-eaee7034e5ea/result.json`. Configuration digest: `8c2fda9e316d5fdee12b6c3dcf1ea79bb613e30925bec1336945d32f056d97c0`.
- Two preceding failures are preserved: quoted dotted TOML override keys were treated literally; then Node's main-module realpath failed on a denied ancestor. Inline-table overrides and Node's preserve-symlink flags fixed these without granting broader read access. Every actual file operation remains subject to the same OS restrictions.

The diagnostic result explicitly sets `liveDispatchAllowed:false` and `terminationGuarantee:'unverified'`. It tests one generated command/profile, not a full Codex worker. No real vault contents, account secret, model call, external message or calendar operation was used. No actual ledger parent/run was created. Full driver cancellation/crash/restart, arbitrary registered toolchain boundaries, model/session/artifact transport and fresh independent QA remain live gates.

## Review and verification

Independent budget review found missing budget-mode binding, unsampled retry completeness and partial estimated-cost representation. These were corrected with regression tests. Source-fidelity review also replaced early ratio warnings with the references' over-threshold one-rung progression. The implementation agent reports 66 focused tests and core types passing; controller final suite/type/build evidence is recorded after completion below.

Native diagnostic review corrected duplicate result declarations, lost loopback evidence, relative executable ambiguity and overbroad cancellation claims. The reviewed narrow diagnostic runs only generated canaries. Failure-path evidence/cleanup is not a general worker supervision mechanism: descendants self-expire, and the script cannot authorize live dispatch.

Final controller verification: **255/255 tests pass**, zero failures/skips; both TypeScript configurations pass; the Next.js 16.4.6 production build passes. The first build attempt failed because the parent sandbox denied mkdir under .next; the authorized external build succeeded without deploying or restarting a service. Approval-form SSR regressions cover the default-off checkbox and distinct saved strict/observational disclosures. No live browser submission or full worker acceptance is claimed.

The independent reviewer identified the three budget defects before correction. A final reviewer turn could not be scheduled because the collaboration tool reported its agent-thread limit; the controller verified the corrected regressions and repeated the complete suite/types/build. Do not interpret that as a fresh independent final approval.
