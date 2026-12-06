# First live research launch

The owner approved the exact grant and selected **Start Codex research** on November 18, 2026. Hub recorded run `research-03251e870b2c72f01dcb8e63b0d10d16` at ledger revision 3. Its saved state is `unknown` with reason `telemetry_unavailable`.

The isolated launch directory contains a staged login and Codex startup files. The directory and staged login passed the Windows privacy check. The controller released the worker lock, and no matching local app-server process was observed. The native session was never admitted, and the ledger contains no usage or research artifact. The error recorded by the API does not distinguish control negotiation, account/model discovery, or session preparation. The isolated Codex log table contained zero entries when checked.

## Startup diagnosis and recovery

The same installed Codex CLI passed a disposable control-plane check but wrote a deprecation error for `features.multi_agent` to stderr. Hub stops research preparation when Codex writes to stderr. This reproduces a likely cause of the first startup failure with the same generated configuration field. The original request did not preserve the exact stderr content.

Removed the deprecated field. The supported `agents.enabled = false` and `features.multi_agent_v2 = false` settings continue to disable delegation. The follow-up credential-free check passed with zero stderr bytes and confirmed zero active native processes. It opened no thread or model turn.

After the launch grant expired, the recovery operator verified the exact run, no admitted session or usage, and no matching Hub app-server. Review digest `fe0cfdb14c7f55fa2a65590847fd099383935d125b1ba36fcfeade1371178b48` closed the reservation at ledger revision 4. The worker slot was released. The original allocation remains consumed, and the private launch directory remains available as evidence. Hub was reloaded with the updated build and the local research route passed its health check.

Hub saved a fresh allocation for the same five files at project revision 7, after verifying the original manifest and sealed workspace. The original run remains available in the launch review. **Review next attempt** opens the new candidate after it has matching native proof. [Retry probe review](HOGWARTS-RESEARCH-RETRY-PROBE-REVIEW.md)

Research has no result and independent sequential QA remains unexecuted.
