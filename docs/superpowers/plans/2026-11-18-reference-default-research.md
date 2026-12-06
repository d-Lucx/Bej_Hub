# Reference-default budgets and approved research setup

Date: 2026-11-18. Owner approved HOGWARTS-PILOT-REVIEW.md's research scope and authorized starting research, while replacing its restrictive limits with Munder Difflin's default posture. This supersedes the six-minute/10,000-token/$0 proposal and earlier default 30-minute runtime ceiling. No expansion of files, purchases or external changes is implied.

Design: add explicit optional observational limit switches, default enabled for historical grants. The reference-default policy disables time/token/USD limits with hardStop false, keeps reporting and one-worker/cancel/revoke/private-input checks. Numeric legacy fields remain journal-compatible backing values, not effective limits when their explicit switch is false. Bind the switches into every policy digest. Native no-deadline mode preserves startup/cancellation/controller-disconnect cleanup. Approval expiry is a separate authorization lease, not an agent budget; expired access still stops work.

Tasks:
- [x] Implement/test policy switches through immutable bindings, ledger/reactions, lease, native supervisor, research launch and UI/draft semantics; preserve legacy grants.
- [x] Record the owner's approved exact file scope, save the authorized research task/bound approval only after source hashes match, prepare private-owner setup/launch package without copying credentials or changing existing ACLs.
- [x] Retry browser access using the user's approved idle window; record provider context/quota exhaustion edge case for later recovery design.
- [x] Independent review, appropriate tests/types/build, checklist/changelog and evidence. Research launches only when exact native/private-storage/credential authority is satisfied; do not claim the scope approval is native proof.

Deferred token-exhaustion edge case: distinguish context-window exhaustion, account quota/rate limit and output truncation from an optional warning threshold. Preserve partial artifacts, exact run/usage/termination evidence, identify retry-after/reset if reported, and never silently reset accounting, loop/retry, change model/account or purchase capacity. Resume with explicit continuity/approval rules and independent QA of incomplete results. No reminder automation requested.

Verified: 342/342 full tests, core/web/strict CLI checks and final production build pass. Review fixes and deterministic lock-held revocation coverage pass. Owner-approved private setup and manual reconnect completed; source research artifact saved with explicit collaboration provenance. Native probe/credential-staging/launch gates remain open and are not marked accepted. No native Hub model run or real credential staging. Evidence: docs/HOGWARTS-REFERENCE-DEFAULTS-VERIFICATION.md.
