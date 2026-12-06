# Discord setup tooling verification

Date: 2026-11-16 America/Denver. Scope: the dedicated personal-office integration, not the legacy mission studio or a live agent harness.

## Verified

- Red-to-green runtime tests for restricted five-field settings, singular owner, preview-only defaults, exact flag parsing, application-bound targeted upsert, denied-before-read interaction handling, safe output and singleton ownership.
- Fake Gateway tests cover ignored mission commands, normal shutdown, wrong application, hosted-mode refusal and readiness timeout cleanup. They use synthetic clients and temporary directories; they do not prove a real Discord login.
- **132/132 full Hub tests pass**, including 14 focused Discord tests. Core and web TypeScript configurations pass. The standalone CLI passes a strict NodeNext check with `--allowImportingTsExtensions`. Production `next build --webpack` exits 0.
- Local CLI previews confirm one configured owner, only `/hogwarts` with status/today/attention/review choices, no login and no model/queue/startup message. No configuration values are printed.
- Real `check --remote` succeeds: application matches token, configured server text channel accessible, Gateway interaction transport. Output records **Discord writes: 0; messages sent: 0**. This does not test Send Messages capability or interaction replies.

Commands run from the Hub checkout:

```powershell
node --import tsx --test tests/*.test.ts tests/*.test.tsx
node node_modules/typescript/bin/tsc --noEmit
node node_modules/typescript/bin/tsc --project tsconfig.web.json --noEmit
node node_modules/typescript/bin/tsc --noEmit --strict --allowImportingTsExtensions --target ES2023 --module NodeNext --moduleResolution NodeNext --esModuleInterop --skipLibCheck scripts/hogwarts-discord.ts
node node_modules/next/dist/bin/next build --webpack
node --env-file=.env --import tsx scripts/hogwarts-discord.ts check --remote
```

An initial standalone CLI type-check invocation omitted the project's strict/import-extension flags and failed. The corrected explicit command above passes; both actual project configurations also pass.

## Not performed

No `register --apply`, `run --connect`, Discord Gateway login, startup/test message, new reminder, source/vault edit, Outlook publication, laptop suspend or deployment was performed. Existing Hub and Secretary services were left running. Remote heartbeat/offline responses, urgent bypass and catch-up summaries remain unimplemented. This increment does not close the full Phase 1 release gate.

The [setup guide](HOGWARTS-DISCORD-SETUP.md) gives the owner the explicit live steps, expected outputs and official Discord references. The [remaining acceptance guide](HOGWARTS-PHASE-ONE-REMAINING-CHECKS.md) separates already-verified desktop/restart behavior from pending live cases.

## Independent review

Fresh independent review found **no blocking findings** in the requested runtime, registration, singleton, tests and instructions. The reviewer independently ran all 14 focused synthetic Discord tests successfully without loading credentials or making network/live Discord calls. Live registration, connection and reply acceptance remain open.
