# Actual research candidate — no-model probe review

Prepared: 2026-11-26T07:23:10.921Z. Research scope is already approved. This package gives no credential-staging/model authority.

Candidate SHA-256: `a25390fe93c73f2bc9e5b7af0863c2aa9b121405fbc3be517f8f1317b797f36f`
Launch SHA-256: `5db62cf29ea563ee2bf900daf32794bec412b50df695c1a66ab15fc0a1b67caf`
Run: `research-7177d7ef1955034b5ce262fdac66c4de`
Input manifest: `manifest:a7847a08b55f23b6743970e973763f71a195c07e1a43a53c4d0dd3285aff2eea`
Controller source pin: `bfaf5e23580d1b87b5fc9c752320dfaafab08548693de9ff3ea4fa6e0f6a8f08`

Model: `gpt-6.2-sol`; account/model access remains unverified. Existing CLI login source: `C:\Users\Renelyn\.codex\auth.json`; no credential values or account identifiers are exported here. Executable: `C:\Program Files\WindowsApps\OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0\app\resources\codex.exe`; SHA-256 `2a1ec3f1dd463fd30224be4c0c67d3fe83d3d863a3d7539ccad366952436d2aa`.

Time limit: unset. Token/USD thresholds: unset. Budget hard stop: off. Authorization expiry, one worker, revocation and current file scope remain enforced. Approval expires: 2026-11-27T07:23:03.247Z.

## Exact proposed no-model probe effects

Create one new random `.bej-probe-<nonce>.tmp` canary in each root below. The temporary launch home/control are newly created. No existing note, settings, session or authentication file is edited. Read only the 3 sealed source files, attempt denied canary reads/writes and input writes from the restricted worker, test loopback-network denial, then stop nested processes and verify native zero-active. The controller removes only its unchanged matching temporary files after confirmed cleanup. Unknown cleanup retains evidence and the worker lock.

- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\launches\research-7177d7ef1955034b5ce262fdac66c4de\home`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\launches\research-7177d7ef1955034b5ce262fdac66c4de\control`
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

- `src/hogwarts/operator-handler.ts` · SHA-256 `3ac61b102350753691fcfdf424fdccf53039fa5deca9095bb35ff911e5bff264`
- `src/hogwarts/worker-admission.ts` · SHA-256 `17561cc4eef695a00883818096117548848e8387ca510964bd9da0425691d547`
- `src/hogwarts/worker-stop.ts` · SHA-256 `4a377260c159703820c81247020f2c24a5903a0574be2beefa1b4d092d2253ec`

## Remaining gates

- [x] Real task and exact source approval; sealed snapshot
- [x] Private owner-session setup and manual reconnect
- [ ] Owner consent for the exact temporary-canary probe effects above
- [ ] Current candidate native proof
- [ ] Authenticated exact staging/launch decision
- [ ] Real account/model access and native research result

No purchase, fallback account/model, source change or personal-vault context is authorized. The scope approval is not a native attestation.

## Windows loopback comparison

If the exact candidate returns OS ETIMEDOUT with zero connections and passes all other checks, create a loopback-comparison directory under its new private probe evidence directory. It contains disposable inputs, scratch, home, CLI settings and three control directories. Run the same pinned Codex executable and a verified copy of the probe helper against the same synthetic listener with networking off, on and off. The positive control runs fixed loopback-only code without live inputs or credentials. Remove verified helper and configuration files and empty directories after confirmed completion. Preserve uncertain temporary paths and the worker lock for reconciliation.
