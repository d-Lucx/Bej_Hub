# Persistent launch registration implementation plan

> Use superpowers:executing-plans, TDD and one fresh-context review. Preserve unrelated edits. No actual grant, probe registration, model, real credential copy, service or message changes.

**Goal:** replace the assembled runtime's caller-supplied production registration check with a private persistent probe/owner-approval journal and synchronous read authority.

**Design:** explicit initialization creates an empty owner/SYSTEM-protected Windows registry directory under a verified ancestor chain. SQLite WAL/FULL commits strict bounded probe attestations, exact run/launch approvals, revocations and idempotency receipts atomically. Existing storage is never silently initialized/reset. Opening checks Windows privacy; synchronous operations recheck canonical file/directory identity and integrity. Each runtime check reads current committed state, so expiry, revocation or damaged evidence denies immediately. Mutation requires a trusted action-specific controller/owner authorization port; valid JSON/hashes alone do not authenticate probe observations or a human.

**Scope:** probe attestation binds exact launch/run/executable/config/profile/ancestry and source evidence reference, with all required no-model native/MXC checks and bounded freshness. Owner approval binds the entire RunStart/launch/probe plus explicit credential-staging consent and expiry. The runtime uses read-only registry access and denies that directory to worker tools. Keep the existing callback as a private integration-test/advanced controller seam, reject ambiguous dual authorities. No HTTP/global dispatch enablement.

**Storage trust:** existing trusted Windows filesystem ancestry and owner/SYSTEM DACL are verified before opening. Same-account/administrator hostile modification remains excluded, as in the native launch boundary. Hashes detect corruption; they are not digital owner signatures. No ACL changes to existing ancestors.

## Tasks

- [x] RED/GREEN: strict launch review validation and private journal initialization/opening; probes, exact approvals, restart reads, expiry/revocation and idempotent/conflicting commands. Keep distinct integrity/transaction failures in a compact suite.
- [x] RED/GREEN: runtime integration reads persisted approval (not a permissive callback), binds registry path into launch config, and sees revocation without recreating the runtime.
- [x] Independent review and fixes; final host suite/core/web/CLI types; update checklist/changelog/evidence. Actual current-profile probe execution, real owner grant/package and provider/pilot acceptance remain open if not done here.

Final verification (2026-11-17): 322/322 full host tests, zero failures/skips; core/web/strict standalone CLI types pass. Reviewer independently passed 4/4 registry tests and 1/1 persisted-runtime success, reviewed same-runtime revocation, and found no material issues. Production ledger remains empty; no production registry/probe/grant or actual credential staging. Actual fixed probe producer and authenticated operator/package flow are separate open live gates.
