## Hogwarts progress tracking

For Hogwarts work, read the master prompt and `../docs/BEJ_HOGWARTS_OFFICE_CHECKLIST.md` in the shared workspace, plus the relevant plan in `docs/superpowers/plans/`. SQLite (`run-ledger`) is the authoritative audit trail. Update the checklist's matching items, review date, evidence and progress log for shipped user-facing milestones. Routine runs, probes and staged-login cleanups require no prose updates. Update `CHANGELOG.md` for user-visible changes. Keep verified code/synthetic tests separate from live setup and acceptance; never enable a service or widen access just to finish a checkbox. If the shared checklist is unavailable in a standalone checkout, report that fact instead of inventing progress or creating a competing checklist.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
