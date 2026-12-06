# Read-only Discord setup and remaining Phase 1 acceptance

> Use superpowers:executing-plans inline; one fresh independent final review.

**Goal:** Give the owner executable, preview-first Discord setup and precise acceptance instructions without launching the existing mission/model queue or changing live accounts silently.

**Spec:** Master prompt §5 and the approved Phase 1 finish design. Existing `/hogwarts` views, singular-owner/private-channel checks and title/reminder disclosure boundary remain authoritative.

**Architecture:** Share the command definition; add a dedicated local-only Guilds-intent worker that calls the existing read-only handler and never imports the studio/providers/queue. A dedicated registration CLI defaults to a local preview and upserts only `/hogwarts` with explicit `--apply`. A separate five-field config excludes webhook/model/database credentials. New runtime uses an exclusive local lock and refuses alongside a fresh local main-bot heartbeat. Instructions keep Secretary reminder setup distinct from Hub slash commands and explain missing remote heartbeat honestly.

**Scope decisions:** Preserve current checkout and unrelated changes. No live Discord login, registration, messages, new reminders, source edits, OS clock change, laptop suspend, Outlook publication or deployment occurs merely to complete a gate. Owner can execute the reviewed apply/start commands explicitly. Do not use `pnpm start` or broad `pnpm register` for this restricted setup; their existing behavior remains unchanged.

- [x] RED→GREEN tests for config limits, preview/apply registration scope, unauthorized-before-read interaction handling, no unintended command dispatch and runtime lock/heartbeat behavior.
- [x] Implement shared definition, dedicated registration/runtime commands and package scripts; preserve existing main bot integration.
- [x] Write Discord setup/check guide and remaining quiet-hour/offline/source/Outlook acceptance instructions, sourced from official Discord docs. Inspect local configuration as booleans/counts only.
- [x] Focused/full tests, core/web types, build if shared client modules changed; independent review; checklist/changelog/evidence updates.

## Progress

Preflight: all four Discord token/application/server/channel fields are present and one owner is configured; no values printed. Remote mode flags are false. Existing main bot starts its queue, review sync and provider, so a restricted worker is necessary before recommending a startup command. No live Discord action has been taken.

Implementation: shared command builder, five-field validation, offline previews, targeted upsert and restricted worker implemented. Fake-client tests prove startup/identity/timeout cleanup without live login. New and legacy launchers share a local lease; remote/old process copies still require operator checks.

Verification: 132 full Hub tests pass, both project type checks, explicit strict CLI type check and production build pass. Corrected a standalone verification command that initially omitted strict/import-extension flags. Real read-only application/channel API validation passes with zero writes/messages; no registration, Gateway login or reminder/source/calendar operation performed. Setup and remaining acceptance guides, README, environment comments, checklist and changelog updated. Fresh independent final review found no blocking issues and independently passed all 14 focused synthetic Discord tests. This implementation increment is complete; owner-run live Discord acceptance and the other Phase 1 gates remain open.
