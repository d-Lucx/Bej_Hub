# Local emergency stop control

The next implementation adds a local operator request for the exact Hub worker already identified by the read-only stop review. It covers the native Research, Development, and QA controller paths that share the worker lease.

## Scope for approval

- Keep requests in the local terminal. Bind each request to the reviewed run ID, project, task, role, reservation fence, lease and controller identity. Refresh the observation before recording the request. A changed or uncertain observation requires a fresh review.
- Have only the controller that owns the matching lease consume the request. Recheck the run and fence in that controller. Signal its existing cancellation path so its driver stops the Windows job it owns. The observed PID is only an identity check.
- A retry of the exact request reuses its receipt. A stale request cannot stop a later reservation. Mark a request as received separately from evidence that the process tree stopped. Keep existing unknown and recovery behavior when termination or accounting cannot be confirmed.
- Preserve the separate admission pause, all budget settings, and Secretary. Keep the existing Start and recovery approvals. The proposed change adds no browser or Discord mutation and no external delivery.

## Verification before any live cancellation

Use a disposable ledger and an isolated Windows job with a benign child process. Test cancellation during preparation and execution, stale and mismatched targets, repeated requests, and a driver that cannot confirm termination. Require native zero-active-process evidence for confirmed stop, and verify that uncertainty retains the reservation. Check that unrelated processes stay running. The implementation and test scope covers no model or live worker. Any later live cancellation needs a separate review for its exact active run.
