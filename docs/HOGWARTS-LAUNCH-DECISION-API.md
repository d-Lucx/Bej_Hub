# Local owner launch decisions

Open **Research launch** at the top of the Hogwarts office, or go directly to `http://127.0.0.1:3000/hogwarts/research`. The page works independently of the office's Preview mode. If prompted, connect your local owner session and return to Research launch. Select the saved project and choose **Review launch decision** to see the scope, credential staging paths and expiry. Check the consent box before approving. Refresh to see the saved approval and choose **Start Codex research** or **Withdraw launch approval**.

`GET /api/hogwarts/research-launch?projectId=<24 lowercase hex>` reviews the saved project's launch decision. With an existing registration it prepares withdrawal from the private journal, even after restart or loss of source/configuration/probe freshness. Optional `runId=research-<32 lowercase hex>` selects an existing registration in that project. A revoked registration returns terminal status without a new grant. New research approval is possible only with a matching current candidate and fresh native proof.

The local server reads `BEJ_HOGWARTS_CODEX_EXECUTABLE` as its canonical installed executable path. The login stays at `CODEX_HOME/auth.json`, or the user's `.codex/auth.json` by default. Neither path is accepted from HTTP callers. Missing executable configuration prevents new approval; it does not prevent withdrawal. This increment did not change the live environment or restart Hub.

GET returns the exact preview ID, command SHA-256, action, preview/grant expiry, model, selected files/policy, executable/configuration SHA-256 and credential source/target paths. Private account fingerprints, auth-file digests and session tokens are omitted. A withdrawal review does not reread the credential source. Review allocates only bounded in-memory preview state; it changes no persistent authority.

For a deliberate approval, a same-origin owner request submits JSON to `POST /api/hogwarts/research-launch`, without a query string:

```json
{
  "action": "approve_launch",
  "previewId": "<exact value from GET>",
  "commandDigest": "<exact value from GET>",
  "credentialStaging": true
}
```

For withdrawal, submit `action: "revoke_launch"`, `previewId` and `commandDigest` from its own withdrawal preview. Do not include `credentialStaging` on withdrawal. These examples are the protocol, not owner consent; do not send them automatically on behalf of an owner reviewing a page.

The separate start action submits `action: "start_research"` and the exact `projectId`, `runId`, and `registrationId` from the saved approval. Hub verifies same-origin owner access, the persisted grant and fresh proof, and the current sealed candidate before entering the single-worker runtime. The runtime reserves the run in the ledger before staging the login or starting Codex. The request waits for settlement and returns a completion receipt with those three IDs. If the reply is interrupted, refresh to see the saved run state. A recorded reservation prevents redispatch.

The local Hub is running the build with the reviewed executable setting. The approved dispatch probe passed, with proof valid until 8:50:18 AM Denver on November 18, 2026. The paired owner still needs to approve the launch and select **Start Codex research**. Research → Independent sequential QA remains open for live acceptance. [Probe result](HOGWARTS-RESEARCH-DISPATCH-PROBE-RESULT.md)

Previews expire after at most 60 seconds and are bound to the actual private owner session. Restart discards previews; obtain a new one. Both the session and exact source/native/configuration/probe/registry bindings are rechecked before a new grant. Exact retries return current journal state and cannot revive a revoked grant. At most 64 previews are retained per server controller. An authenticated withdrawal preview can evict the oldest preview when full, so the cap never prevents withdrawal. POST bodies are bounded to 4 KiB while streaming; unknown fields and overrides are refused. Hosted requests, foreign origins and unauthenticated owners are refused before reviewing filesystem state or parsing a decision body. All responses are private/no-store; failures redact private paths/account details.

The approved five-file source scope and reference-default observational budget remain unchanged. Time/token/USD thresholds remain unset and hard stopping remains off. Authorization expiry, one worker, revocation and source boundaries still apply. Account/model access is unverified until a separately authorized native dispatch.

The registry binds proof to the controller pins and their expiry. If the pins change or proof expires, prepare a new candidate and review its exact canary effects. The research scope has its own recorded expiry.

After a recovered attempt, choose **Review next attempt** from the saved run review. The GET selector `attempt=next` reviews the server's current candidate for that project and requires matching new proof. An active grant for a different run blocks that review. Use **Review saved attempts** to return to the historical registration, or select its exact `runId` through the API. The old and next selectors are mutually exclusive.
