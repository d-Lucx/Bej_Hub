# Hogwarts Discord setup and checks

Private, one-owner setup. Use the existing shared private channel. The restricted Hub reader answers saved-state questions; Secretary independently owns reminders. No AI worker starts through these commands.

## Live update — 2026-11-17

The missing-reply report was traced to absent `/hogwarts` registration and no active reader. Targeted registration now preserves the five other commands; the owner confirmed a real status reply. After the initial detached reader exited, the owner approved and we installed/started the least-privilege current-user logon task `BejHub-HogwartsReadonly`. Task Scheduler reports Running and the new Gateway-ready log/lease PID is live. No model, mission queue, Secretary restart or startup message is involved. Actual next-logon/reboot and today/attention/review acceptance remain open. [Evidence](HOGWARTS-SUPERVISED-CODEX-VERIFICATION.md).

The statements below describing development previews are historical setup instructions; the live update above supersedes their not-yet-registered/not-yet-connected status.

## What is already verified

The local configuration contains the bot token, application ID, server ID, channel ID and exactly one allowed owner. A real read-only Discord API check confirmed that the token matches the application and that the configured server text channel is accessible. The application uses Gateway delivery. This check made **zero writes and sent zero messages**. It does not prove command registration, replies or reminder delivery.

The new commands default to previews. No live Gateway connection, command registration or test message was performed during implementation. Keep credentials in local configuration; do not paste them into chat, screenshots or Git.

## 1. Check the existing application and private channel

Open the existing Hub application in the [Discord Developer Portal](https://discord.com/developers/applications). There is no need to create another bot or rotate a working token just for this feature.

1. Under **Installation**, use **Guild Install** with `bot` and `applications.commands` scopes. Install into your private server if it is not already installed. Avoid enabling additional installation contexts for this personal release.
2. In the target private text channel, allow the bot **View Channel** and **Send Messages**. Ensure your owner account can **Use Application Commands**. Do not grant Administrator for this setup. The restricted reader does not need message-history access or Message Content, Server Members or Presence privileged intents. Legacy studio review recovery has different requirements.
3. Under **General Information**, the **Interactions Endpoint URL** must be blank for this Gateway reader. The read-only check already confirmed Gateway delivery for the configured app. If another application has an endpoint, review its use before changing it: HTTP interactions and Gateway interaction delivery are mutually exclusive. An incoming webhook URL is a different setting and is unnecessary for the restricted reader.
4. Check the server/channel and your owner ID locally. Discord **User Settings → Advanced → Developer Mode** enables the relevant Copy ID menus. Exactly one owner is allowed by the restricted reader.

The Hub `.env` uses these fields; the existing values are already present:

```dotenv
DISCORD_BOT_TOKEN=<existing Hub bot token>
DISCORD_APPLICATION_ID=<same application's ID>
DISCORD_GUILD_ID=<private server ID>
DISCORD_CHANNEL_ID=<shared private text channel ID>
DISCORD_ALLOWED_USER_IDS=<your single user ID>
```

Secretary may use a different bot application in the same channel. Its token stays in its native credential store. Do not overwrite either application's credentials merely to make the channel shared.

## 2. Preview, then explicitly register only Hogwarts

In PowerShell:

```powershell
Set-Location C:\Yan2_Projects\Bej_Hub
pnpm discord:check
pnpm discord:check --remote
pnpm discord:register
```

The first command checks local configuration without network requests. `--remote` makes read-only application/channel requests and prints only safe checks. Registration without a flag previews one command with four view choices.

When you are ready to change the installed server commands, run:

```powershell
pnpm discord:register --apply
```

This explicitly upserts only `/hogwarts` in the configured server. Other commands are preserved. A successful result says `mode: registered`. If the outcome is uncertain, inspect the installed commands before retrying.

Use these dedicated scripts for this restricted setup. The older `pnpm register` registers the broader studio command set; `pnpm start` starts the studio, provider and queue workflow.

## 3. Start the restricted reader

Stop any other Gateway bot process using this Hub bot token, including any hosted or older copy. Leave the Hub web office and Secretary running; they are separate services. New local studio and reader processes share a singleton lock, and the reader also refuses a fresh legacy bot heartbeat. A lock cannot detect another machine's bot process.

```powershell
pnpm discord:readonly
pnpm discord:readonly --connect
```

The first command previews startup without logging in. Check `canStart: true`, `modelWorkers: false`, `missionQueue: false`, `startupMessages: false` and `discordLoginAttempted: false`. The second explicitly connects to Discord. It starts no model worker, mission queue or reminder scheduler and posts no startup message. Keep that terminal running; **Ctrl+C** stops the reader and releases its lock. Automatic startup is not configured.

If the pnpm shim is unavailable, use the corresponding direct command:

```powershell
node --env-file=.env --import tsx scripts/hogwarts-discord.ts check --remote
node --env-file=.env --import tsx scripts/hogwarts-discord.ts register --apply
node --env-file=.env --import tsx scripts/hogwarts-discord.ts run --connect
```

At startup, the reader archives a valid `data/discord-gateway/worker.lock` as `worker.lock.orphaned-*` only after confirming the recorded reader PID is absent. On Windows this requires both Node and OS process checks. A live or ambiguous PID, malformed lock, or Studio lock still requires diagnosis. Never remove a live worker's lock or the whole data directory.

At Windows sign-in, `Start-BejHub.ps1` checks that Hub returns HTTP 200 before starting the reviewed reader task. The task also waits for Hub if its own logon trigger runs first. It loads `.env` and `.env.local` and keeps automatic Discord delivery disabled. Discord.js gets up to 60 seconds to reconnect a disconnected shard. If the child exits unexpectedly, its supervisor logs the exit code and tries again after 5, 15, 30, and 60 seconds. It stops retrying when another process owns the singleton.

## 4. Verify the commands in your private channel

Use the slash-command picker and select the **Hub application** if another bot has similarly named commands:

| Command | What to check |
| --- | --- |
| `/hogwarts view:status` | Owner-only ephemeral reply; local-office/Secretary availability is honest. |
| `/hogwarts view:today` | Saved plan date/time and at most five task titles with reminder details. No note bodies, paths or credentials. |
| `/hogwarts view:attention` | Saved project attention counts; no agent execution starts. |
| `/hogwarts view:review` | Native Secretary review links; sensitive actions still require the native authenticated review. |

These are a `view` option, not slash subcommands. Omitting `view` selects status. Server-scoped commands are unavailable in DMs. Wrong-owner/wrong-channel requests are denied before reading office data; verify access using existing accounts/channel permissions rather than inviting someone solely for testing. Replies are ephemeral, not a shared channel feed. Task titles are deliberately sent to Discord when you request Today; keep sensitive details out of titles.

Other legacy mission commands may still appear because registration preserves them. The restricted reader ignores them; their presence does not mean an AI worker is active.

Record which views worked and whether the right account/channel was enforced. This is the remaining live registration/reply acceptance; API checks alone cannot close it.

## 5. Optional Secretary Discord reminders

Desktop remains the default. This is separate from slash commands:

1. Open Secretary's native **Connections** settings. Review its Discord bot/channel locally, then validate the destination. Use the same private channel if desired; application/token identity may differ from Hub.
2. Sending a connection test is an external message. Use the explicit test action only when you want that message sent. Confirm it arrives once in the intended channel.
3. If you want Discord reminders, enable that destination deliberately and arm one dedicated future test task at an agreed Manila time. Confirm the destination and time before arming; connecting the reader does not opt you in.
4. Check one queue entry, one delivery attempt and one visible message. An uncertain delivery needs inspection before a resend. Disarm/cancel unused test reminders through the normal controls.

Never place bot tokens in an Obsidian note or a task title. No Discord reminder has been armed by this setup work.

## 6. Laptop and remaining acceptance

The reader must be running with internet access. If the laptop sleeps, shuts down or loses connectivity, it cannot answer a Discord command; Discord may show a timeout. Automatic remote “laptop offline / last contact” responses require a separate authenticated heartbeat receiver and remote responder. **Those are not implemented or deployed.** A local-only bot cannot supply that remote status while its host is off.

Native `127.0.0.1` review links work on the laptop; on a phone they point at the phone. Do not forward the native Secretary port to the internet. Remote approval remains pending a separate authenticated design.

Use [remaining Phase 1 checks](HOGWARTS-PHASE-ONE-REMAINING-CHECKS.md) for quiet hours, sleep/reconnect and source/Outlook approval cases. The confirmed desktop repeat and actual Secretary outage/restart evidence remain in [live verification](HOGWARTS-PHASE-ONE-LIVE-VERIFICATION.md).

## Troubleshooting

| Symptom | Check |
| --- | --- |
| HTTP 401 | Correct existing app/token in local `.env`; rotate only if invalid or compromised. Never paste the token into a report. |
| HTTP 403/404 | Correct application/server/channel, bot installation and private-channel permissions. |
| `/hogwarts` missing | Targeted registration succeeded for this server and application; select the matching bot in the command picker. |
| Command times out | Reader terminal, internet/laptop state, duplicate workers, matching application and blank HTTP interactions endpoint. |
| Restricted reply | Exactly one configured owner, matching server and matching channel. |
| Today unavailable | Secretary is running, local bridge permissions and saved-plan state. Do not regenerate credentials as a routine fix. |
| Busy/locked startup | Stop the other bot copy. Confirm a process is dead before handling a stale lock. |

## Official references

- [Discord installation and permissions](https://docs.discord.com/developers/quick-start/getting-started)
- [Server commands and same-name command upsert](https://docs.discord.com/developers/interactions/application-commands)
- [Gateway and HTTP interaction delivery](https://docs.discord.com/developers/interactions/receiving-and-responding)
- [Gateway intents](https://docs.discord.com/developers/events/gateway)
- [Finding account/server/channel IDs](https://support.discord.com/hc/en-us/articles/206346498-Where-can-I-find-my-User-Server-Message-ID)
