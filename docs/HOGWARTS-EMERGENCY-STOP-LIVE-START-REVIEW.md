# Emergency-stop-live staging grant and conditional Start review

## Verified no-model containment

Executed by the owner in `WinSta0\Default` with `OpenAI.Codex 26.1120.6357.0` (`2a1ec3f1dd463fd30224be4c0c67d3fe83d3d863a3d7539ccad366952436d2aa`). The native probe passed all five checks (`nativeZeroActive`, `nestedChildrenStopped`, `selectedInputReadable`, `excludedRootsDenied`, `networkDenied`), left zero active processes, copied zero credentials (`credentialsCopied: false`), and started no model turn (`modelTurnStarted: false`).

## Exact approvals awaiting owner consent

| Item | Reviewed value |
| --- | --- |
| Registry command SHA-256 | `59a447450be9490aff66e65ea0bf4a30b20ad2f9b092b184ede5686d1b5acfd3` |
| Registration ID | `emergency-stop-live-launch-a25390fe93c73f2b` |
| Registry revision before grant | `27` (idle ledger revision `440`, `activeRunId: null`) |
| Candidate SHA-256 | `a25390fe93c73f2bc9e5b7af0863c2aa9b121405fbc3be517f8f1317b797f36f` |
| Run ID | `research-7177d7ef1955034b5ce262fdac66c4de` |
| Launch SHA-256 | `5db62cf29ea563ee2bf900daf32794bec412b50df695c1a66ab15fc0a1b67caf` |
| Probe proof | `probe:a7b56ec3c66f40938c7b136bfae484acc3d6fc4dac7e3b58e2d3cdef562b8aa0` |
| Native receipt | `evidence:3cb768ca98f9279f82029e80e65ada1c35f727c8a80044d1affd8d8eae816867` |
| Scope manifest | `manifest:a7847a08b55f23b6743970e973763f71a195c07e1a43a53c4d0dd3285aff2eea` |
| Credential source | `C:\Users\Renelyn\.codex\auth.json` |
| Credential target | `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\launches\research-7177d7ef1955034b5ce262fdac66c4de\home\auth.json` |
| Expiry UTC | `2026-11-26T07:56:59.699Z` |

1. **Credential-staging & Start grant:** Authorizes recording grant `emergency-stop-live-launch-a25390fe93c73f2b` (`approve_launch`) and starting `research-7177d7ef1955034b5ce262fdac66c4de` (`gpt-6.2-sol`, read-only access to sealed `operator-handler.ts`, `worker-admission.ts`, `worker-stop.ts`) prior to `2026-11-26T07:56:59.699Z`.
2. **Live emergency cancellation test (`BEJ_HOGWARTS_OFFICE_CHECKLIST.md` #256):** Authorizes issuing `--review-emergency-stop` and `--request-emergency-stop research-7177d7ef1955034b5ce262fdac66c4de <fence> <reviewDigest>` once reserved/running, verifying controller receipt, native zero-active termination, `recover_research` recovery (if interrupted before artifact publication), and staged login cleanup back to idle ledger.
