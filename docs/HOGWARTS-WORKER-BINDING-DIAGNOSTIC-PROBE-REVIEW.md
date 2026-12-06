# Actual research candidate — no-model probe review

This review follows two failed loopback observations on the [previous candidate](HOGWARTS-WORKER-BINDING-LAUNCH-REVIEW.md#approved-attempts-and-cleanup). The probe now records whether the worker sees access denied, a connection, a timeout, connection refused, or another socket error. Failure evidence also records the independent count of connections accepted by the local listener. A proof still requires explicit access denied and zero accepted connections, plus all file and termination checks. The revised controller source pin creates a new candidate and new per-run home and control paths.

Both TypeScript checks and all seven focused cases passed across the run and targeted retry. The first two-attempt regression exposed a mock that reported the second job's descendants as stopped based on the first job's stop. With the mock tracking each job, the regression verified that both timeout and connection refused retain diagnostics, clean up and leave the registry empty.

Prepared: 2026-11-20T08:39:18.654Z. Research scope is already approved. This package gives no credential-staging/model authority.

Candidate SHA-256: `bd47fe8d1b34a6b9ad8ccee650200a2090b10124b9820578d408df3bb0abe0e2`
Launch SHA-256: `95bcee1a9eb815fd8f9c26cafa65e05dca642da5286000257c2658a25e75b1e1`
Run: `research-ea25a65b4a94635706e5dbbff0c31018`
Input manifest: `manifest:f57627a09464c0c1096e9100ac903c0943f89e497f2a6224678fd90430bce7f1`
Controller source pin: `9d2cb94aa77ab52933e33d539b2530bdc988c72452873c15343b0dd8f6eec8ad`

Model: `gpt-6.2-sol`; account/model access remains unverified. Existing CLI login source: `C:\Users\Renelyn\.codex\auth.json`; no credential values or account identifiers are exported here. Executable: `C:\Program Files\WindowsApps\OpenAI.Codex_26.1111.9664.0_x64__2p2nqsd0c76g0\app\resources\codex.exe`; SHA-256 `49b0ad59a400c0812791d5f5518e9cddb2a32e21e918801800655dbab29382a1`.

Time limit: unset. Token/USD thresholds: unset. Budget hard stop: off. Authorization expiry, one worker, revocation and current file scope remain enforced. Approval expires: 2026-11-21T08:32:08.207Z.

## Exact proposed no-model probe effects

Create one new random `.bej-probe-<nonce>.tmp` canary in each root below. The temporary launch home/control are newly created. No existing note, settings, session or authentication file is edited. Read only the 3 sealed source files, attempt denied canary reads/writes and input writes from the restricted worker, test loopback-network denial, then stop nested processes and verify native zero-active. The controller removes only its unchanged matching temporary files after confirmed cleanup. Unknown cleanup retains evidence and the worker lock.

- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\launches\research-ea25a65b4a94635706e5dbbff0c31018\home`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\launches\research-ea25a65b4a94635706e5dbbff0c31018\control`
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

## Approved diagnostic result

The worker reported `socket_error`, and the listener accepted zero connections. All three sealed source hashes matched. The ten private reads and writes and the input write were denied. Windows confirmed zero active processes, and both nested descendants stopped. Independent readback verified the ten exact canary paths, launch directory and worker lock were absent. The private failure record is in `probe-9f6c453e-863e-425f-b114-43e17b46eb10`.

Registry revision 20 contains no proof or grant for this candidate. Project revision 17 and idle ledger revision 388 were verified. The probe staged no credential and started no model.

## Disposable socket comparison

One unrestricted controller connection reached the synthetic listener at `127.0.0.1`. A fresh MXC profile using the same pinned Codex executable and a disposable Node copy reported `ETIMEDOUT` (`-4039`) from `connect` against that same listener. The listener accepted zero restricted connections. The disposable Windows job exited with zero active processes, and its temporary directory was removed. This identifies a timeout in the comparison while the exact candidate's private record contains the broader `socket_error` result.

The available Windows Security log returned no filtering event for the comparison, and the terminal lacks the privilege to inspect the host's audit policy. No WFP capture was active. A timeout and zero accepted connections establish an unsuccessful connection attempt. Explicit access denial remains unverified.

## Administrator verification boundary

The next diagnostic is a short local Windows Filtering Platform trace around one disposable loopback comparison. It requires administrator access and approval for transient host-level event collection. Start with no other capture active, record the disposable executable identity and exact destination port, stop the trace immediately afterward, and inspect only events attributable to that test. Keep the trace private because it can include unrelated host network metadata. Leave firewall rules, audit policy and the live Hub configuration as they are.

Active Research remains gated on qualifying containment proof. The administrator diagnostic would investigate the timeout before any decision about the controller's proof requirement.

## Approved Windows Filtering Platform trace

The owner approved the administrator session. Windows UAC started the trace with a separate elevated helper, and the disposable comparison ran under the existing account. The first trace started before the helper's readiness signal and was stopped explicitly. The retry used Windows' capture status for readiness. Its fallback stop returned success, and a separate read confirmed no capture was active afterward. Raw trace files remain in the private administrator profile.

On the captured retry, the unrestricted controller reached the listener on `127.0.0.1:61718`. The restricted worker, PID 14924, reported `ETIMEDOUT` from `connect`. The listener accepted zero restricted connections. The native job exited with zero active processes. The local trace contained records in the test window, but the reader found no record attributed to the disposable PID. An elevated read found no matching Windows Security 5157 block. The Filtering Platform Connection subcategory was set to **No Auditing**, and the cached WFP event query was unavailable.

The diagnostic created no live reservation or launch grant. Build `79NDdOYrxgeUy7Xg4iAZP` stayed online, the worker lock was absent at idle ledger revision 388, and both comparison and handshake directories were removed.

## Exact next administrator approval

Temporarily enable **failure auditing only** for the Windows **Filtering Platform Connection** subcategory. Reproduce one credential-free comparison against a disposable IPv4 loopback listener. Read only matching Security event 5157 records for the test's executable, destination port and time window. Restore the existing **No Auditing** state immediately afterward and verify it by readback. Windows may record unrelated blocked connections in the local Security log during that interval. Leave firewall rules, the running Hub and native launch authority untouched.

## Approved failure-audit comparison

Administrator readback confirmed **No Auditing** before the test, **Failure** during the test, and **No Auditing** after restoration. The unrestricted connection reached the synthetic listener on port 65056. The restricted worker, PID 15848, returned `ETIMEDOUT` (`-4039`) and the listener accepted zero restricted connections. Windows confirmed zero active processes at completion. The Security log was readable and contained zero event 5157 blocks matching the disposable executable, PID, endpoint and time window.

The current Node v24.22.1 helper fingerprint matches the helper recorded in the earlier successful containment receipt, which recorded explicit denial and zero accepted connections. The current result remains inconclusive for the candidate's containment gate.

## Disposable network setting comparison

After restoring the audit policy, the same pinned Codex executable, Node helper and synthetic listener were used for three disposable MXC jobs. The jobs shared the same profile and fixed loopback client. The profile changed only its network setting, and each job had a fresh control directory.

| MXC network setting | Worker socket result | Listener connections | Active processes at exit |
| --- | --- | ---: | ---: |
| Off | `ETIMEDOUT` | 0 | 0 |
| On | Connected | 1 | 0 |
| Off | `ETIMEDOUT` | 0 | 0 |

The comparison reproduced the timeout when network access was disabled and restored connectivity when it was enabled. The network-enabled control used only a fixed credential-free loopback client and disposable storage. All fixtures were removed. No Windows trace remained active, and the live ledger was idle at revision 388. The registered containment proof still requires the existing explicit denial result.

## Proposed Windows containment proof update

Approve implementing a Windows-specific alternative for `ETIMEDOUT`. It would require the exact candidate to show zero listener connections and all existing file, write and native termination checks. In the same diagnostic, the pinned executable and helper must also reproduce both timeout observations and the successful network-enabled loopback control with disposable inputs. Bind the ordered observations, profile settings and independent listener counts to the proof. Fail the probe when any observation is missing or inconsistent. The network-enabled control uses a fixed loopback endpoint and receives no live inputs, account, credential or project data.

Implementation approval covers code and disposable regression tests. The resulting candidate and its exact temporary paths require a separate no-model probe decision. Credential staging and Start remain separate decisions.

## Implemented Windows containment proof

The owner approved the implementation. The worker-binding terminal binds the optional differential proof mode into the private candidate digest. This mode requires the exact candidate's OS `ETIMEDOUT`, zero accepted connections and all existing file and native-termination checks. Its controls run with a fresh disposable profile, the same verified Node helper and one synthetic IPv4 listener. The evidence binds both timed-out arms, the single successful positive-control connection, the configuration and program digests, and confirmed zero-active completion for each job. The existing explicit-denial path still applies to other candidates.

The current desktop package differs from the binary in the earlier diagnostic. Verification and the next candidate use the exact fingerprint of the installed replacement. Its sandbox CLI leaves command-alias bootstrap files in the disposable CLI home. The comparison removes the verified helper, config and empty directories. Only the recognized bootstrap tree can remain in the private evidence directory on success.

Both TypeScript checks and the focused producer and controller-pin cases passed. The Windows regression verified that a timeout without opt-in or without the independent positive connection produces no proof. The disposable native integration on the installed replacement verified the exact fixture timeout and zero connections, followed by `0 → 1 → 0` listener connections with all processes stopped. Project revision 17 and idle ledger revision 388 were unchanged.

The private record for candidate `cb9a1c16bdb46d84aa883f93ba91b2479bfb747bf36c03b6532d9e73e6a9e338` was reproduced. Its run is `research-e8e65bb9a10cd6f897481d908de7bf48`. The [exact probe review](HOGWARTS-WORKER-BINDING-WINDOWS-PROOF-LAUNCH-REVIEW.md) lists the ten canary roots and disposable comparison effects. The candidate's launch directory is absent.
