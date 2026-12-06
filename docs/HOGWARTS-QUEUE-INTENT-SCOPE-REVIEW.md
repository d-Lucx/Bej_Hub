# Bej Hub pilot source review

Draft only — scope approval pending. This review starts no agent, copies no credentials and grants no launch authority.

Reviewed: 2026-11-20T14:06:53.009Z

Package SHA-256: `ac3c50188b8f721363bd0cae137acd1ed51e9162d2a3743a2518bca207e2fc7b`

Project: Bej Hub · live acceptance (`d16fc994a91f31684a2d9818`)

Proposed task: Queue intent and heartbeat · native acceptance (`3b24d2fb56724f5259f36fdc`); saved: false.

Read the three sealed source files. Describe how a queue intent is reviewed, persisted and withdrawn, and what the controller heartbeat can establish. Cite source paths and symbols. Return a short proposed research brief.

Acceptance: The brief distinguishes durable queue metadata, launch authority and heartbeat observations. The operator independently verifies queue recording, live heartbeat updates and the native zero-active termination receipt.

## Proposed limits

Model: `gpt-6.2-sol` (environment); account/model access unverified. Research only, read_files only. Time limit unset; no six-minute or cumulative 30-minute budget timeout. One worker, cancellation, revocation and authorization expiry remain enforced.

Reference-default observational budgets: token and USD warning thresholds unset; hard stopping off. Reported usage stays visible; unknown subscription cost stays unknown. Legacy numeric fields are compatibility backing values only when their explicit limit switches are disabled. No purchase or model/account fallback is authorized. No edits, checks, vault reads or external changes.

## Exact selected files

| Relative path | Bytes | SHA-256 |
| --- | ---: | --- |
| src/hogwarts/queue-intents.ts | 9598 | 86781d8b9593886bb28a146c12a3b3104b759aabd0a4eaf6a1da146016050f2e |
| src/hogwarts/queue-review.ts | 3242 | f02340a55d04fb0e1002930c3e4900516df26a921941b9d7a1dc7bffdf63857b |
| src/hogwarts/worker-heartbeat.ts | 2340 | 0023c49d4be51f77822f0c94cb02145b4afca1a221ec7f562b0447df48ab5515 |

Input manifest digest: `b63936d9c9e1e36e281f42b303637025a9bcdb0a33bdefe9f9315b884badf44a`

## Remaining gates

- [x] Current selected source metadata captured
- [ ] Exact research task and file scope approval
- [ ] CLI account and model access
- [ ] Current candidate native probe
- [ ] Credential staging and exact launch grant

Review the proposed research scope. Saving the task and approving exact inputs require a later owner action; current native proof and explicit credential-staging consent are still required before launch.

This package is an integrity snapshot, not a live launch preview or consent. Refresh after any source, task, policy, model or boundary change. Development and independent sequential QA remain later, separately approved stages.

## Queue and heartbeat acceptance

Approval of this scope lets the operator save the exact task and approve the three reviewed inputs. The first live queue record then requires approval of its exact intent digest. A later native run requires separate containment, launch grant and Start decisions. Once separately started, the configured Codex model may process the three approved source files remotely. Verify two advancing heartbeats for the same reservation and a native termination receipt with zero active processes.

## Recorded scope and verified seal

The owner approved the exact scope package. The controller reproduced the package digest and input manifest, saved the task at revision 18, and recorded the exact input approval at revision 19. The verified seal contains three files totaling 15,180 bytes. The ledger stayed idle at revision 413 with no worker lock.

| Record | Value |
| --- | --- |
| Approval ID | `queue-intent-scope-ac3c50188b8f721363bd0cae137acd1ed51e9162d2a3743a2518bca207e2fc7b` |
| Approval digest | `713cac8a4cc0f643b735a221919a94c1f759c12dc96ae743d01904e22ee25597` |
| Workspace seal | `workspace:32621843120f0fb98c205a4dbc6569ccd5f537b366c7b64d0e3ba81ffca5aca5` |
| Scope expiry | November 21, 2026 at 7:13 a.m. Mountain Standard Time (`2026-11-21T14:13:05.384Z`) |

## First live queue intent review

Queue intent SHA-256 `fbad424a0c904f4f9802888b1fccbda33e98fbe3448e2a9fb71eba4c4c77232a`.

Approval authorizes recording a single `pending_launch_review` entry for task `3b24d2fb56724f5259f36fdc` under project `d16fc994a91f31684a2d9818`. The command revalidates the exact scope, expiry and project and ledger revisions under the project write lock. It publishes the intent as local metadata, and an exact retry returns the same record. Native dispatch requires the subsequent launch grant and Start decisions.

The separate no-model containment review binds candidate `5c212cb070335361f3c91cb88960aa747815e7416e53da9635faf5a30b89e8f6` to the verified seal and installed Codex executable. The proposed probe includes ten listed temporary canary locations and the already used Windows loopback comparison procedure. Candidate preparation copied no credentials and started no model. [No-model containment review](HOGWARTS-QUEUE-INTENT-WINDOWS-PROOF-LAUNCH-REVIEW.md)

## First live queue record verified

The owner approved and recorded intent `fbad424a0c904f4f9802888b1fccbda33e98fbe3448e2a9fb71eba4c4c77232a` as `pending_launch_review`. A fresh terminal read found exactly one current pending entry, and an exact retry returned the same record and timestamp. The project was at revision 19 and the ledger idle at revision 413. Launch remains a separate decision.

The approved no-model probe stopped before it produced evidence from the restricted worker. Independent review verified native zero-active evidence and the retained temporary-file inventory. The exact cleanup awaits owner approval. [Cleanup review](HOGWARTS-QUEUE-INTENT-WINDOWS-PROOF-LAUNCH-REVIEW.md#failed-probe-and-exact-cleanup-review)
