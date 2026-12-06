# Phase 1: owner-recorded task outcomes

Implements the approved master prompt §5 requirement for blocked/cancelled work and explicit human completion, extending the existing local project register. The owner has asked to proceed with phase 1. This slice does not require additional credentials or change external systems.

## Behavior

- Keep development/QA status separate from work outcome. An optional `workState` defaults to `open` for existing briefs; values are `open`, `blocked`, `cancelled`, `completed`.
- Owner commands record a nonempty reason or completion evidence and immutable bounded history with from/to state, timestamp, actor `owner` and current development revision. Use existing revision CAS, owner-only API and idempotent journal; no new store.
- Open tasks can be blocked, cancelled or completed. Blocked tasks can reopen or cancel. Completed/cancelled tasks can reopen. Reject no-ops. A blocked task must reopen before completion. If development evidence exists, completion requires QA passed for its latest revision. A human-only task without development can complete with owner evidence; this never fabricates QA.
- Blocked/terminal tasks cannot accept development, QA or new scope approvals. Existing approvals are invalidated by any work-state change, including reopening; no automatic resumed execution. Revocation remains allowed. Admission rejects non-open tasks independently of approval state.
- Dumbledore lists blocked briefs first, omits cancelled/completed briefs and retains existing exclusion of QA-passed open briefs. Count outcomes separately from QA status. Do not expose reasons or completion evidence in the cross-project summary.
- Use a labeled action selector and required reason/evidence form in each brief, explicit action buttons and readable history. Preserve current Hogwarts layout and text contrast; preview runs the same transition without network or disk writes. Errors use the existing save/retry flow.
- No Secretary source-checkbox edits, reminder disarming, scheduler duplication, model calls or external messages result from a Hub outcome. Explain this beside controls. Cancellation here records local coordination state, not confirmed termination of a live process; live execution is still disconnected.

## Limits

This is not the full unified task/run lifecycle. Dependencies, locked Secretary commitments, source completion synchronization, live execution artifacts, daily carryover, pairing and live reminder/reconnect acceptance stay separate checklist gates. History allows 64 owner state transitions per brief; reject additional changes without losing saved history. Existing journal entries must replay unchanged.
