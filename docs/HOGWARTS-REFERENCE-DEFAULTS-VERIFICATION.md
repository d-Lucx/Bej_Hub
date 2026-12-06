# Reference-default limits, approved research and private-session verification

Date: 2026-11-18.

## Result

New owner-approved scopes support explicit optional time/token/USD limits. The selected research scope uses unset limits and hardStop false, matching Munder Difflin's opt-in caps/default posture. Existing grants without switches preserve their exact prior meaning. One-worker admission, current scoped inputs, cancellation/revocation, authorization expiry, private storage and external-action/expense permissions remain enforced. No unlimited provider entitlement or provider spending cap is claimed.

Source anchors: reference `src/main/config.ts` optional costCapTokens/costCapUsd/maxTurns; `src/main/breaker.ts` default hardStop false and optional positive thresholds. Hub aggregate accounting remains distinct from future per-agent work-token caps; the latter must preserve the reference's cached-read distinction before that feature is added.

The owner-approved five-file research task and exact-input approval are saved at project journal revision 6. Source hashes matched the originally approved package before persistence and snapshot capture. Current task: `77daf43cc268ae7a7a0f0437`; approval: `owner-reference-pilot-approval-20261118`. [Current package](HOGWARTS-PILOT-REVIEW.md) records manifest `42320ff6f8a969ecb56dd46115922a9ffa8a524b2099cc4c76fd945f7c5d3fb4` and the verified source selection. [Original reviewed package](HOGWARTS-PILOT-REVIEW-APPROVED-2026-11-18.md) is retained separately.

[Research handoff](HOGWARTS-PROJECT-FILTER-RESEARCH.md) is completed by a scoped Codex collaboration session. It cites current code, specifies independent project selection/scoped counts and gives development plus sequential QA checks. This session is not the installed CLI model or Hub native harness; its result is not native-run, development, QA or full Phase 2 acceptance.

## Implementation and review

- One canonical policy serializer binds optional limit switches into input previews and subsequent approvals. Historical policy bytes remain unchanged. Tampering each switch invalidates the input manifest.
- Ledger accounting accepts elapsed/reported usage above disabled compatibility values without resetting consumed counters or triggering disabled budget reactions. Optional enabled limits and legacy strict behavior retain their original enforcement.
- Native supervision accepts explicit no-deadline mode while preserving startup checks, parent/controller-disconnect behavior, native zero-active evidence and cancellation. The reviewed supervisor script pin was updated. Native fixture cancellation and old hard timeouts both pass; actual selected-CLI current-profile proof still needs a fresh candidate probe.
- Research launch/registry now bind nullable budget timeouts. Broker grants stay stable across revalidation, are capped at ten minutes, renew only after expiry, and remain bounded by fixed enabled deadlines and parent approval expiry. Integrated advancing-clock/no-deadline/thirty-minute tests pass.
- The full suite exposed a legitimate project-read versus usage-monitor lock race. Typed EEXIST contention now retries while independently checking authority outside the held lock; other storage errors still stop. A deterministic test keeps the lock held until revocation abort is observed, proving the outside-lock path. Deadline/cancel supervision remains independent.
- Independent review identified the digest and grant-lifetime issues above; fixes were reviewed with no remaining material findings. The lock change also received review; its test was strengthened as requested.

## Verification

**342/342 full host tests passed**, zero failures/cancellations/skips. Core, web and strict standalone owner-setup/draft/current-profile/Discord CLI TypeScript checks passed. Final production build passed. The strengthened lock test was then independently rerun and passed; no production code changed afterward.

The initial full pass had 340/341 passing with the supervision race; this is preserved here as diagnostic history, not reported as a final success. No safety control or test timeout was relaxed to pass it.

## Approved live private-session setup

The owner approved [the exact setup package](HOGWARTS-OWNER-STORAGE-SETUP.md). Applied a fresh owner/SYSTEM-only root and empty owner directory at `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\owner`, verified the ancestor ACL chain, and added only BEJ_HOGWARTS_OWNER_DIRECTORY to Hub's local environment. No existing ACL/session file was changed or copied.

No old listener was present on port 3000. Started only Hub hidden with its final production build. Local office and pairing page returned 200; anonymous pilot review returned 401 with private/no-store cache headers. Secretary and the Discord reader were not restarted.

The owner confirmed manual pairing succeeded. A read-only check found one current session under verified private NTFS storage and a consumed bootstrap. No browser token was read or recorded. The old owner directory remains intact.

Browser permission was requested again and approved. Computer Use then ended because it could not determine the current Windows browser URL confidently enough to enforce policy. Browser automation stopped and its isolated port-3005 preview was stopped. No automated visual/mobile acceptance is claimed. Manual pairing confirmation is separate evidence.

## Production state and next work

Final read-only check: project revision 6 with three tasks; execution ledger revision 0, zero parents/runs, activeRunId null, no worker lock. No real Codex credential staging, native Hub model turn, vault-note edit, Outlook operation or Discord message. Research approval is already recorded and does not need to be requested again.

Remaining: current-candidate no-model probe package/evidence, exact credential-staging/launch preview and consent, real account/model discovery and native research acceptance. Development/check tool integration and fresh sequential QA remain separate. [Token/context/quota exhaustion follow-up](HOGWARTS-TOKEN-EXHAUSTION-FOLLOWUP.md) is recorded for later; no automation or retry policy was silently enabled.
