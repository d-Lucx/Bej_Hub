# Native research handoff

- [x] Resolve a selected project's completed research run from the durable ledger. Read the manifest and body through the existing verified artifact store.
- [x] Restrict reads to the paired local owner and the selected project. Verify the session on each side of the storage read. Return private/no-store responses.
- [x] Add **View completed research brief** to Research launch. Display model output as plain text and include the run, manifest, sealed inputs and content hash.
- [x] Verify invalid selectors, project mismatches, incomplete runs, anonymous requests, session expiry, and existing artifact integrity checks. Confirm the real artifact through the storage path without exposing its text in logs.
- [x] Verify the local release and record anonymous denial.

The API exposes the latest completed research brief for a saved project or an exact completed run in that project. Historical reads use the owner session and verified archive, so they remain available when launch proof expires. Development staging, changes and QA require their own controller implementation and approval.

Fifteen focused tests and both TypeScript configurations passed. A controller-only verification read the real 8,033-byte brief and confirmed its completed run and artifact manifest, with only metadata printed. The production build passed and local Hub returned HTTP 200 for both office pages. Anonymous handoff GET returned HTTP 401 with private/no-store and no brief content. Authenticated browser acceptance remains to be observed with the paired owner session. The prior local build is retained at `tmp/research-handoff-rollback-20261118-184641`.
