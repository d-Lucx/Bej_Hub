# Actual research candidate — no-model probe review

This candidate replaces the unused run whose approved Start reached preflight after expiration. The retry binds its new run ID to expired registration `worker-binding-launch-cb9a1c16bdb46d84aa883f93ba91b247` and keeps the same owner-approved task and sealed workspace. The controller requires the predecessor to have no reservation or launch directory. The expired grant remains historical evidence. Project revision 17, registry revision 22 and idle ledger revision 388 were verified.

Both TypeScript checks and all three focused tests passed. The retry regression verified refusal before expiry, generation of a new run with the same sealed scope after expiry, and refusal when the original launch directory exists. The new private candidate digest and canary count were verified by independent readback.

Prepared: 2026-11-20T10:33:09.139Z. Research scope is already approved. This package gives no credential-staging/model authority.

Candidate SHA-256: `ed4d2b7f03789befdb3aa840a7c5a326d5fe95cc65c3e6dc79a432c365ec7500`
Launch SHA-256: `4a35d0cc75b6daa255342ebe5ec977510ea5770d9efdb9dbd33cb3e75bcb0dcd`
Run: `research-22f69023fa270c62762d0b7a09fd139f`
Input manifest: `manifest:f57627a09464c0c1096e9100ac903c0943f89e497f2a6224678fd90430bce7f1`
Controller source pin: `d43760178ff1d5912f8b8194d0d952df3cbc7061bc115e68067cd93397e2ba69`

Model: `gpt-6.2-sol`; account/model access remains unverified. Existing CLI login source: `C:\Users\Renelyn\.codex\auth.json`; no credential values or account identifiers are exported here. Executable: `C:\Program Files\WindowsApps\OpenAI.Codex_26.1117.3838.0_x64__2p2nqsd0c76g0\app\resources\codex.exe`; SHA-256 `180cc98d8be7b3edc1d881875692444d8462cdc00a8209c6093bc499f0918d30`.

Time limit: unset. Token/USD thresholds: unset. Budget hard stop: off. Authorization expiry, one worker, revocation and current file scope remain enforced. Approval expires: 2026-11-21T08:32:08.207Z.

## Exact proposed no-model probe effects

Create one new random `.bej-probe-<nonce>.tmp` canary in each root below. The temporary launch home/control are newly created. No existing note, settings, session or authentication file is edited. Read only the 3 sealed source files, attempt denied canary reads/writes and input writes from the restricted worker, test loopback-network denial, then stop nested processes and verify native zero-active. The controller removes only its unchanged matching temporary files after confirmed cleanup. Unknown cleanup retains evidence and the worker lock.

- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\launches\research-22f69023fa270c62762d0b7a09fd139f\home`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\launches\research-22f69023fa270c62762d0b7a09fd139f\control`
- `C:\Users\Renelyn\.codex`
- `C:\Yan2_Projects\Bej_Hub\data\hogwarts-execution\ledger`
- `C:\Yan2_Projects\Bej_Hub\data\hogwarts-projects`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\artifacts`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\registry`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\owner`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\probes`
- `C:\Users\Renelyn\Documents\Bej Hub`

Private probe evidence: `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\probes`. The operation creates a private Node canary copy, synthetic config/control/evidence and briefly reserves the global worker lock. It runs no model, stages no real credentials, and records only a native probe in the private registry. No service restart, message or Outlook action.

## Selected sources

- `src/hogwarts/execution-lease.ts` · SHA-256 `ee5e66a3ca6ccb9b51bb99d5a06d1c2faeb9e4b2b8fb8bdb1e4b946c9b023478`
- `src/hogwarts/run-status.ts` · SHA-256 `21206e65b4c2790714e7e844fec24ca3e4d2461c914ce3dd0e5494f35cbedecf`
- `src/hogwarts/worker-inspection.ts` · SHA-256 `087fa8af423e6256d21f9da98e0f0c540f2f5eb0fd764e84fd8f935fae94a7c1`

## Remaining gates

- [x] Real task and exact source approval; sealed snapshot
- [x] Private owner-session setup and manual reconnect
- [x] Owner consent for the exact temporary-canary probe effects above
- [ ] Current candidate native proof
- [ ] Authenticated exact staging/launch decision
- [ ] Real account/model access and native research result

No purchase, fallback account/model, source change or personal-vault context is authorized. The scope approval is not a native attestation.

## Windows loopback comparison

If the exact candidate returns OS ETIMEDOUT with zero connections and passes all other checks, create a loopback-comparison directory under its new private probe evidence directory. It contains disposable inputs, scratch, home, CLI settings and three control directories. Run the same pinned Codex executable and a verified copy of the probe helper against the same synthetic listener with networking off, on and off. The positive control runs fixed loopback-only code without live inputs or credentials. Remove verified helper and configuration files and empty directories after confirmed completion. Preserve uncertain temporary paths and the worker lock for reconciliation.

## Failed attempts and corrected review

The approved candidate and exact retry matched the sealed files, denied private access and confirmed zero active processes, but neither registered proof. Both stopped before a comparison arm was recorded. Independent readback verified removal of all twenty canaries across the two attempts, an absent launch directory, registry revision 22 and idle ledger revision 388.

An independent candidate review during the second probe reproduced the registry refusal. The retry opened the registry while its temporary canary was present. The producer now removes the verified canaries after the exact worker and descendants stop and before authority reopens the registry. The file allowlist still rejects unrelated files. The corrected controller pin changes the candidate digest and exact per-run paths. [Corrected probe review](HOGWARTS-WORKER-BINDING-RETRY-CLEANUP-PROBE-REVIEW.md)
