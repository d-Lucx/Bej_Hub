# Local owner launch decision API

Execute inline against the current approved research scope. Keep the existing mixed checkout and approved five source files unchanged. Authority: shared Hogwarts master/checklist, actual candidate package and existing owner operator.

This increment connects the existing authenticated operator to HTTP. GET selects only a project (or an existing run in that project), prepares a short-lived private review and returns a redacted decision summary. POST accepts only an exact preview confirmation and explicit staging consent for approval, or an exact withdrawal. Neither action stages credentials or starts a process. A separate dispatch remains required.

Controller-owned executable comes from `BEJ_HOGWARTS_CODEX_EXECUTABLE`; authentication stays at the configured Codex home. Clients cannot supply paths, source policies, runs, probe attestations or registry commands. New approval rechecks the complete candidate. Existing registrations can be withdrawn after source changes, expired probes, missing executable configuration or a server restart. In-memory previews expire in 60 seconds and are capped at 64. Owner authentication and same-origin checks run before filesystem review or body parsing. Responses are private/no-store and omit private account fingerprints.

Ruling: finish the backend decision seam before adding UI or dispatch. This keeps every increment reviewable and avoids granting authority from a view. Cost: the browser decision panel remains a following increment.

- [x] RED/GREEN: HTTP authentication, strict selectors/size-limited bodies/redacted errors; real private operator integration, replay, revocation recovery and stale-candidate refusal.
- [x] Implement fixed controller context, bounded preview retention and local GET/POST route; extend complete controller pins.
- [x] Fresh final review, full host tests, core/web typechecks and production build; update evidence, checklist and changelog. Record old candidate/probe as historical after pin changes.

No new native probe, live credential staging, model, message or service restart is part of this increment. A new exact probe package must be approved if required by changed pins. Do not ask for source-scope approval again.

Verified: 352/352 full host tests, 11/11 focused owner/HTTP tests, core/web/strict CLI types and production build pass. Final independent review found three issues, all reproduced and fixed in one pass: revoked retry status; intervening-grant withdrawal response; full-cache withdrawal retention. A 64-process privacy stress experiment was replaced with a pure retention-policy regression to avoid host subprocess timeouts; privacy enforcement remains unchanged. No deferred findings. Evidence: `docs/HOGWARTS-LAUNCH-DECISION-VERIFICATION.md`.
