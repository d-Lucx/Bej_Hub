# Owner launch decision API verification

Date: 2026-11-18. Backend-only increment; the real browser decision panel and native dispatch remain pending. See [protocol and setup](HOGWARTS-LAUNCH-DECISION-API.md).

## Delivered

- Local authenticated GET/POST route connects the existing private launch operator. The server owns executable/authentication paths, selected input policy, source review, registry and native proof. HTTP callers select only a saved project/optional persisted run and confirm an exact preview. No initialization, probe, staging, dispatch or arbitrary command port is exposed.
- Owner session and same-origin checks precede filesystem review/body parsing; the operator rechecks private Windows session proof at mutation. Streaming JSON is limited to 4 KiB, including otherwise-valid padded commands. Strict schemas reject duplicate selectors, path/policy overrides and missing explicit staging consent. Results/errors omit account fingerprints and credential/session values; private/no-store applies to every outcome.
- Preview state survives request boundaries for up to 60 seconds and remains bounded to 64 per controller. New approvals require current candidate/probe/registry bindings. Registry-backed withdrawal survives restart, source/configuration loss and proof expiry. Revoked journal state remains terminal and exact retries cannot regrant.
- Controller pins now include the route, handler and controller: 41 source/dependency files. The approved five agent input files are unchanged. New controller pins require final fresh native proof; the prior approved receipt is explicitly marked historical/expired.

## Review and regression evidence

One fresh independent review identified three issues. Each was reproduced before its fix:

1. An exact approval retry after withdrawal returned `registered` with a revoked receipt. Final status now comes from current journal state. Existing end-to-end HTTP test asserts `revoked`.
2. A concurrent grant between the initial journal read and operator preview caused a missing-registration expiry dereference. Response expiry/receipt now use the operator's returned registration, and a withdrawal returns no credential-source path. A real private operator fixture reproduces the intervening grant.
3. A full preview cache could delay withdrawal. The authenticated withdrawal now evicts the oldest preview while preserving the hard cap. A focused retention-policy regression verifies this without launching 64 simultaneous PowerShell privacy checks.

All **11/11 focused cases pass**, including real owner-private Windows session/registry tests and HTTP guards. Core/web and strict candidate CLI TypeScript checks pass. The production Next build passes and includes `/api/hogwarts/research-launch`.

Final full host suite: **352/352 pass**, zero failures, skips or cancellations (`data/diagnostics/launch-decision-tests-final.txt`). Focused evidence: `data/diagnostics/launch-decision-focused-final.txt`; final build: `data/diagnostics/launch-decision-build-final.txt`. The strengthened valid-but-oversized streaming-body assertion also passed in the four-case HTTP suite. An intermediate suite ran 350/351 while a concurrent 64-process ACL stress experiment caused a 10-second privacy subprocess timeout; that heavy experiment was replaced by the targeted retention-policy case. The original sandbox build hit `.next` directory EPERM; the authorized host build passed. Neither issue required weakening production privacy checks.

## Live acceptance boundary

No live environment change, Hub/Secretary/Discord service restart, owner decision, canary, credential staging, model, message or vault write occurred. The prior recorded production state is registry revision1/probe1/grants0, ledger revision0/empty/no worker lock, project revision6. Tests create disposable authority only. These are not live model acceptance.

Next: build the local browser decision panel and separate explicit dispatch, then prepare the final exact candidate/probe package. The historical proof expired at `2026-11-18T14:24:10.036Z`; source-scope consent is separate and must not be requested again while current. New live staging/model authority still needs the owner's exact review.

Ruling: implement the backend seam first, before UI/dispatch. This keeps the authority boundary reviewable; the cost is that the owner cannot yet complete the decision in the office UI. No deferred review findings remain.
