# Discord Gateway delivery and approvals

## Local activation

Set `BEJ_HUB_LIVE_DISCORD=1` for the dedicated local `npm run discord:readonly -- --connect` process. The opt-in adds outbound delivery and interactive worker-admission cards. The existing singleton lease excludes a second Hub Gateway. Hosted and test processes keep live delivery disabled. Discord configuration stays in the local environment.

The Gateway checks the application, configured server and private channel, and single owner before loading Hub data or applying a decision. Rejections are ephemeral and logged without actor IDs or request data. `/api/discord/command` requires the paired local owner and same-origin POST. It returns 403 on unauthorized access and 409 on an expired, stale, or consumed card.

The Approvals HUD and Discord consume the same pause/resume card. It binds the current revision, exact transition digest, and expiry. Either approval or denial advances the journal revision atomically. The visible HUD refreshes every two seconds. The Gateway edits the original delivered card to clear its buttons on resolution. The live assignment preview also binds project and roster revisions and expires within five minutes.

## Delivery and privacy

Hub projects task status, structured agent run progress, and worker-admission cards. Secretary remains the only reminder sender. Personal task titles are withheld from Discord replies, and the outbound event schema accepts only fixed status values, approval summaries, and opaque task/run identifiers.

The first Gateway checkpoint skips pre-existing progress history. Later events use stable delivery keys and task/run correlation. The sender rechecks parent-channel privacy and thread ancestry. An ambiguous send or interrupted delivery claim becomes `unknown_delivery` for explicit reconciliation. Confirmed declines follow bounded retries. Discord's enforced message nonce adds protection during its short deduplication window. [Discord Create Message](https://docs.discord.com/developers/resources/message#create-message)

Routine sends defer from 22:00 to 06:00 Asia/Manila. Only a current card with an owner-approved urgency marker can bypass quiet hours. Cards retain their expiry while deferred.

## Verification on December 4, 2026

- Core and web TypeScript checks passed.
- All 34 focused Windows fixtures passed, including authorization, the Discord/web decision race, replay, quiet hours, redaction, task-thread validation, loss and reconnect handling, and updating the original card after a web denial. The controller source-pin check passed separately.
- The Windows live smoke used a temporary Discord.js client with no interaction listener. It logged in with the configured token, matched the application and private channel, verified the local allowlist policy, and read the existing extended `/hogwarts` registration. Today, assign, status, ask, inbox, and pause were installed. The bot had send and thread-creation permissions in the configured channel.
- The smoke sent zero messages, created zero threads, handled zero interactions, and changed no command registration or live tasks. The flag was enabled only for that process. The running Gateway and Secretary services were left in place.
- The working tree was inspected before editing. All changes were scoped to the Gateway, shared admission card records, HUD, fixtures, and documentation. Git's whitespace check passed.

The Discord.js token gate is verified for live Gateway login, allowlist checks, and installed registration. Actual sends and card clicks were exercised through fixtures under the requested read-only live boundary. Outlook batch writes and live Secretary reminder arming remain open.
