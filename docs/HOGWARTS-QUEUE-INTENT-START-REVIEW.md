# Queue pilot staging grant and conditional Start review

## Verified no-model containment

Independent readback verified all three sealed input hashes and read/write denial for all ten private canaries. The input seal rejected writes. The native job confirmed zero active processes and both descendants stopped. All ten canaries, the temporary launch directory and worker lock were absent. Project revision 19, idle ledger revision 413 and the exact pending queue intent were preserved. The probe copied no credentials and started no model.

Loopback result: os_timed_out with off/on/off connection counts of 0/1/0.

## Exact approvals

| Item | Reviewed value |
| --- | --- |
| Grant review SHA-256 | `0c7e4945336b60296c15f9b0cdb3b358d0acda7d9a992474203d667aee3127dc` |
| Conditional Start review SHA-256 | `51e7bc03d764cffd8f65bb4ea38f1c3c3385e4f3dc84f14710d6fb1a39dc3b1d` |
| Registry command SHA-256 | `5f40a67658bb384df2fd177751c2305c0df0a05264d1cb38944d8a3efc560fb4` |
| Probe | `probe:0da1396f0a53cd6ef6072c2be94692848aa3b355ce87eaa197e107186c32b852` |
| Native receipt | `evidence:24932fadda585f0ae213da7c065734cdd1481c54aa747d61b719018d89d8c880` |
| Candidate | `263828d4df8816cba017d595e414f46dbdc30f9a29ec29170afb37a962d2a68c` |
| Queue intent | `fbad424a0c904f4f9802888b1fccbda33e98fbe3448e2a9fb71eba4c4c77232a` |
| Run | `research-69a8db06cf355a19304cdbbae047af2d` |
| Launch SHA-256 | `87eefc7060cbd30a1faf75e70184e3bacb873860f67d41837c8503cef84d49c3` |
| Registration ID | `queue-intent-launch-263828d4df8816cba017d595e414f46d` |
| Registry revision before grant / at Start | `25 / 26` |
| Scope manifest | `manifest:b63936d9c9e1e36e281f42b303637025a9bcdb0a33bdefe9f9315b884badf44a` |
| Credential source | `C:\Users\Renelyn\.codex\auth.json` |
| Credential target | `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\launches\research-69a8db06cf355a19304cdbbae047af2d\home\auth.json` |
| Expiry UTC | `2026-11-21T04:43:57.610Z` |

The grant records permission to stage the exact existing Codex login. Conditional Start stages it in the private per-run home only after the grant succeeds and the approved scope, queue intent, input seal, launch digest, worker state and proof are revalidated. Start requests one gpt-6.2-sol Research turn with read-only access to the three sealed source files. The configured model can process those files remotely.

The live operator will start the watch before Start, verify two advancing recent heartbeat timestamps for the same reservation, and confirm the zero-active termination receipt and idle worker.

Both reviews expire Nov 20, 2026, 9:43:57 PM MST. This review recorded no grant and started no model.

## Completed Research and verified heartbeat

The owner approved both digests. The controller reproduced the exact scope, queue intent, launch digest and proof, recorded the staging grant at registry revision 26, and completed native Research run `research-69a8db06cf355a19304cdbbae047af2d`. The watch recorded `run.reserved` at revision 415, `run.started` at revision 416 and `run.finished` at revision 439.

| Evidence | Verified result |
| --- | --- |
| Worker heartbeat | Sixteen distinct recent timestamps with the matching reservation and controller PID. Eight advanced while the ledger showed `running`. |
| Watch capture SHA-256 | `ae9f2e8e4879257b2420a4d51f83f580efcf9f977c75fc1435206eed9793be75` |
| Brief | Proposed, 2,280 bytes, SHA-256 `14590b6083ce76087abbbe060d204bea8bb8d99064be07b6b748571883cb62aa` |
| Manifest | `manifest:39f92cb23af1d2c62c2e9c6e672cbb7cd82a94269169732265a3f63661d7529b` |
| Termination receipt | `evidence:77e2c92add4065a63bebcb0c97bc06b7833f2d43ec4afd523f958eef5ba44c78`, confirmed zero active processes |
| Reported use | 34,707 tokens, 78.663 seconds, cost unknown |
| Final worker | Idle at revision 439, no worker lock |

An independent read verified the brief content hash and native receipt, and matched the session executable and configuration digests to the registered grant. The receipt's `cancel` reason records native shutdown after the successful turn. The queue report now shows an exact matching ledger run for the intent after comparing its project, task, approval ID, approval digest and manifest. It preserves the original intent and the previously sealed inputs.

Thirty focused tests and both TypeScript checks passed for queue correlation. The live terminal reported the exact completed run under matched intents and zero pending intents at ledger revision 439.

## Exact staged-login cleanup review

Review SHA-256 `e6f76e7d31eb56bf10ea9f5ea349fb2beb581f287150c0ebaa2b116cb374abd9` binds project revision 19, execution revision 439, registry revision 26, the exact queue intent, and the completed brief and native termination receipt. The private staged file's identity fingerprint digest is `355b060ecd564437a7d92d2af2718f61580ef8f06069b3c47a8358221e5a0e1e`. The original login still matches the registered source digest.

Approval authorizes removal of only this run's staged `home/auth.json`, after rechecking its bytes and identity, the private ACL, idle worker and confirmed native termination. The original login, Research brief, queue record and termination evidence will be preserved. The machine-readable review is in `tmp/queue-pilot-staged-login-cleanup-review.json`.

## Approved staged-login cleanup verified

The controller reproduced the approved cleanup digest, verified the private ACL and exact file identity, and removed the staged copy. Fresh reads confirmed the copy was absent and independently verified the original login, proposed brief, queue record and zero-active termination receipt. Ledger revision 439 remained idle with no lock. The launch registry stayed at revision 26.

## Queued run in the owner evidence panel

The Project Board and daily briefing now show the matched queue run and its ledger state inside the existing historical run evidence panel. The local route checks owner access before and after reading. It returns the run ID and state for the exact task without exposing approval digests or artifact contents. Existing Development and QA evidence remains available if queue evidence cannot be read.

Eleven focused tests passed. A local in-process route check against the live records returned the completed Research run to an owner fixture and HTTP 401 to an anonymous caller. Paired-browser acceptance requires the staged release.

The owner approved build `xGIeMlzV8brX9aBRg_src`, now live. Hogwarts, Connect and Research returned HTTP 200. The task evidence route returned HTTP 401 with private, no-store caching when called anonymously. Paired Chrome showed `Queued run · Completed` with the exact run ID in both the Project Board and daily briefing. Secretary kept its listener. Previous build `FgNgONMobi9yy2jF5Zhyp` remains available in `tmp/queue-browser-release-rollback`.
