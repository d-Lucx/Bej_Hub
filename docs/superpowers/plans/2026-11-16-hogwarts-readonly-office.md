# Hogwarts Read-only Office Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement task-by-task, with test-driven-development and one final fresh-context review.

**Goal:** Deliver the approved first increment: opt-in Great Hall preview and authenticated read-only Secretary snapshot.

**Architecture:** New namespaced Hub modules/routes preserve the existing studio. Secretary exposes a narrow loopback bridge reading one SQLite snapshot; pairing and local owner sessions are separate credentials.

**Tech Stack:** Existing Next.js/React/Phaser/TypeScript/Zod; FastAPI/SQLite/keyring Python environment. No new packages.

**Spec:** ../specs/2026-11-16-hogwarts-planning-office-design.md (owner approved 2026-11-16).

**Status:** All tasks below are complete for the defined read-only increment. Checkboxes reconciled with the existing execution ledger on 2026-11-16. Live pairing, deployment/remote heartbeat transport and the documented marketing-layout visual gate remain outside this completion claim. Later increments added assignments, scoped commands, project briefs, task imports and interactive concept artwork; see their separate plans.

## Global constraints

- No live service restart, vault/configuration migration, model call, account change or Discord test.
- Preview data is synthetic. Live data never falls back to fixtures.
- Secretary remains separate; existing mission and reminder behavior stays intact.
- Owner session: 8h, one-use bootstrap, exact origin/host; scoped bridge reads only.
- First increment includes connectivity state derivation, not live remote deployment/transport or writable assignments.

## Review focus

1. Snapshot polling must not reconcile or mutate reminder state: read-only SQLite test plus write traps.
2. Revoked credentials and cross-origin requests fail closed: route and owner-session tests.
3. Unsaved/missing plans and midnight in Manila: date/selection normalization tests.
4. Malformed/oversized/redirected responses cannot expose secrets: bounded adapter tests.
5. No credentials or real tasks in preview/remote output: route tests and browser checks.

## Task 1: Secretary snapshot and scoped pairing

Files: new `hub_bridge.py`, `hub_routes.py`, `hub_pair.py`, `test_hub_bridge.py`; minimal registration in `server.py`.

Produces `read_snapshot(db_path, instance_id, day, vault_matches)` and `register_hub_routes(app, store, secret_store, vault)`. Pairing stores `hub.snapshot.read` token and opaque instance ID in Windows Credential Manager.

- [x] Write tests for coherent filtered snapshots, no mutations, missing/invalid dates, no plan, authorization/scope/revocation and origin checks; observe failure.
- [x] Implement read-only snapshot and explicit bridge routes; add explicit CLI issue/revoke/read helper. No credential reads during build/tests.
- [x] Run focused Python tests, then existing Python suite with fake dependencies.

## Task 2: Hub contract, owner sessions, Secretary adapter and state

Files: `src/hogwarts/{contracts,local-owner,secretary-client,connection,credentials}.ts`, `scripts/hogwarts-pair.ts`, `tests/hogwarts.test.ts`.

Interfaces: strict `Snapshot` schema; `createOwnerBootstrap(directory, now)`, `consumeOwnerBootstrap(code,directory,now)`, `localOwnerAccess(request,directory,now)`; `fetchSecretarySnapshot(day, dependencies)`; `connectionState(lastReceipt, now)`.

- [x] Write failing tests for expired/replayed bootstrap, sessions, foreign requests, adapter failures and freshness transitions.
- [x] Implement atomic single-use bootstrap consumption, hashed sessions and 8h expiry; process-private OS credential helper; fixed loopback request with 3s timeout/1MiB cap.
- [x] Pass focused tests and TypeScript checks; compare existing baseline.

## Task 3: Opt-in office, room and APIs

Files: `app/hogwarts/`, `app/api/hogwarts/{session,today,connection}/route.ts`; original procedural pixel scene; scoped styles.

Consumes Task 2 contracts. No real plan requests in preview mode. Live client polls only after owner authentication. Server never contacts its own loopback in hosted mode.

- [x] Add route-boundary tests before implementation.
- [x] Implement accessible Today/agent selection, explicit fixture states, empty/live/stale errors, owner connect form and read-only task list. Ambient effects respect reduced motion; the renderer sleeps offscreen or when hidden, while visible input remains available.
- [x] Check build/type/tests, then inspect desktop/mobile/reduced-motion browser behavior without live service credentials.

## Task 4: Documentation, review and delivery

- [x] Document exact launch, pairing/revocation and rollback commands; mark remote transport, assignment execution and writable bridge deferred.
- [x] Fresh review of new files and minimal Secretary registration; fix important findings and rerun affected checks.
- [x] Report verified results and limitations. No broad commits of pre-existing work and no automatic service restart.

## Execution ledger

- Design approved by owner before implementation.
- Ruling: reuse current checkouts; Hub has extensive unrelated uncommitted changes and user approved extending this checkout. Keep feature files separate and do not commit/push unrelated work. Secretary remains on its existing feature branch.
- Pre-flight: Task 1 snapshot shape is Task 2's strict schema; Task 3 consumes normalized view only. Credential helper scope must match `hub.snapshot.read` exactly.
- Task 1: complete. Scoped snapshot tests include read-only state, revocation, date selection, and reminder identities across drafts.
- Task 2: complete. Owner bootstrap/session tests include twenty competing consumers and explicit stopped-service abandoned-lock recovery; bounded adapter and connection state covered.
- Task 3: complete for the first read-only increment. Production build and both TypeScript configurations pass. Synthetic preview and live owner connection routes are separate.
- Task 4: code review and documentation complete; visual gate remains open as documented in `docs/HOGWARTS-VERIFICATION.md`. No live integration, deployment, pairing, vault changes or service restarts performed.
- Ruling: the user-approved dashboard requirement overrides landing-page-only layout gates (full-screen heroes, one section per screen, conversion CTA, kit wrappers). Record actual gate failures rather than fabricate a pass or distort the operational UI. Fixed the actionable text contrast finding; screenshots inspected separately.
- Review fixes: preserve reminder truth across draft IDs; redact plans after401/403; serialize bootstrap consumers with an exclusive file lock; add explicit stopped-service reset for abandoned locks.
- Historical first-increment verification: Hub53 tests pass; Secretary193 tests run with3 skips; production build passes. Full visual report records scope and limitations. Later checks are recorded in each subsequent plan and verification document.
