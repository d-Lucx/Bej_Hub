# Deferred: model token/context/quota exhaustion

Recorded at the owner's request on 2026-11-18. Follow-up work, not implemented or verified yet; no scheduled reminder was requested.

- [ ] Distinguish context-window exhaustion, output truncation, rate limiting and account/quota exhaustion from a Hub warning threshold. Disabling a Hub cap cannot remove provider limits.
- [ ] Preserve partial text/artifacts and exact input/task/model/run identities. Record incomplete status rather than success; keep unknown usage/cost unknown.
- [ ] Persist the actual provider error/reset or retry-after information when available, without secrets. Explain whether the owner must wait, compact/select context, authorize a continuation, or choose another model/account.
- [ ] Confirm native termination and settle/reserve accounting correctly before any resume. Do not reset cumulative history, silently loop/retry, buy tokens, use paid fallback, expand scope or change accounts.
- [ ] Define a bounded retry/continuation policy and continuity handoff. A new attempt requires valid current authority; stale input/approval must not replay.
- [ ] Test partial output, missing telemetry, interrupted durable publication, reset while laptop is offline, resume after context compaction and independent QA of incomplete answers.
