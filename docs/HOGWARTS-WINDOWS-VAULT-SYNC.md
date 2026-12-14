# Windows Obsidian vault sync

## Local configuration

On the Windows Hub host, `BEJ_HUB_LIVE_VAULT=1` enables the broker. The default location is `C:\Users\Renelyn\Documents\Bej Hub`. The optional `BEJ_HUB_LIVE_VAULT_ROOT` must be a canonical local path. Hosted, CI, and Node test processes leave live broker access disabled. Tests inject disposable roots. The running Hub configuration was left intact during verification. On an existing vault with a flat layout, an owner can review the canonical folder plan using `previewVaultLayout(root, 'Hogwarts Office')`. The existing `applyVaultLayout(root, approvedDigest, 'Hogwarts Office')` operation creates only those missing directories after exact review.

Startup creates the `Hogwarts Office/` layout only when the configured root is missing or empty. Existing root entries, legacy notes, and Secretary folders are preserved. The journal remains the task authority. The watcher updates metadata and searches recheck the filesystem; there is no note-to-task importer or body cache.

## Owner controls

`GET /api/hogwarts/memory` reports scoped folder freshness to a paired local owner. The Operator view exposes the latest scan and observed edit. For `POST /api/hogwarts/memory`, use the local owner session, same-origin JSON, and an `Idempotency-Key` header.

| Operation | Body fields | Effect |
| --- | --- | --- |
| `preview_policy` | `path`, `content` | Returns a five-minute, session-bound approval ID and exact diff digest. |
| `apply_policy` | `path`, `approvalId`, `diffDigest` | Rechecks file identity, mtime, and SHA-256 and writes an approved sibling revision. The original policy stays in place. |
| `record_lesson` | `agentId`, `projectId`, `lesson` | Appends a Markdown lesson for a registered agent and an existing task in the selected journal project. Lesson fields include `lessonId`, `kind`, `summary`, `evidenceRef`, `runId`, and `taskId`. |
| `write_daily_summary` | No additional fields | Writes the current Manila-day report from the saved task journal. Usage stays unknown in this journal-only report. A second write for that date returns 409. |

`POST /api/hogwarts/memory/[id]/undo` still requires the current lesson version and digest. It appends a supersession in the same format as the lesson history and retains the original bytes. Legacy JSON stays readable. Policy approvals are held in memory, expire on restart, and cannot grant broader permissions. Version publication is exclusive so it preserves files created concurrently by Obsidian.

The filesystem adapter rejects linked paths, device and network paths, and directory traversal. Secretary folders are read-only. Restricted Section, credential-bearing notes, and unselected personal notes are excluded from scoped searches. Codex execution still requires approved project inputs and excludes vault roots and imported briefs. Markdown and recognized frontmatter are treated as untrusted text.

## Verification on December 4, 2026

- Core TypeScript passed with `node node_modules/typescript/bin/tsc --noEmit`.
- Web TypeScript passed with `node node_modules/typescript/bin/tsc --project tsconfig.web.json --noEmit --incremental false`.
- The focused Windows command `node --experimental-sqlite --import tsx --test --test-concurrency=3 --test-timeout=120000 tests/hogwarts-live-vault.test.ts tests/hogwarts-vault-memory.test.ts tests/hogwarts-execution-inputs.test.ts` passed all 21 tests, including a real Windows junction.
- Full Windows suite with `node --experimental-sqlite --import tsx --test --test-concurrency=5 --test-timeout=120000 tests/*.test.ts tests/*.test.tsx` returned 543 passes with zero failures, cancellations, or skips.
- Next instrumentation was invoked with the opt-in flag and a disposable root. It bootstrapped exactly the six approved folders. The fixture was removed after the check.
- A read-only `node --import tsx --input-type=module -` probe called `inspectLiveVault(DEFAULT_LIVE_VAULT_ROOT)`, `previewVaultLayout(root)`, and `previewVaultLayout(root, 'Hogwarts Office')`. The canonical root was accessible. The legacy root already contains Policies, Projects, Agents, Lessons, Daily, and Reviews. None of the six namespaced office folders or four Secretary folders were present for the scoped read, and no scoped Markdown was available. The probe performed zero writes. At that point, note-level host verification was still open.
- The working-tree audit matched 518 pre-existing paths byte-for-byte against 529 starting hashes. The other 11 pre-existing paths contain the scoped wiring and changelog edits. No path was removed or staged. `git diff --check` passed.

## Live note-level acceptance on December 4, 2026

Applied the owner-approved nested layout at `C:\Users\Renelyn\Documents\Bej Hub\Hogwarts Office`. The broker ran through `node --import tsx --input-type=module -` on the Windows host with the live flag enabled for that process. It bound `applyVaultLayout` to the reviewed preview digest `072c6fa3a5589cc13a746986691bf7f8754371a9a4d0bd7b367845e11b9e6bdb` and created Policies, Projects, Agents, Lessons, Daily, and Reviews. All 8 pre-existing root entries remained in place, including the six flat folders. No legacy note was moved or overwritten.

- Created one Markdown lesson under the disposable scope `Hogwarts Office/Agents/vault-sync-smoke-387aea3213e304bf`. A scoped read verified task provenance and revision 1, and search found the active lesson.
- The undo appended version 2 with the original record digest as its predecessor. The original file retained SHA-256 `637641899177d7ea4a813a2829152a6b53233152e24b3bbae14f771aaf34f4f0`. The supersession file had SHA-256 `1be17ad60cf7566a96998bd0089ebf41b0343f541c6ba3361a9d2daf07e4f19c`. A repeat undo replayed the receipt, and scoped reads and search hid the superseded lesson.
- Both a direct broker publish and a policy-edit preview targeting `Secretary/Daily/` returned 403 with zero Secretary writes. The Secretary subtree was absent on this host, so this verifies refusal at the broker boundary.
- Cleanup removed only the two verified synthetic Markdown files and their two empty test directories. A final read confirmed the six canonical folders remained. The running Hub configuration was not changed or restarted.

The Direct Obsidian Vault Sync gate is verified at the live filesystem broker. Live Secretary IPC, Windows ConPTY Codex spawning, Outlook writes, and Discord.js token delivery remain open.

## Read-only Library configuration

For Library search and exact policy previews alone, set `BEJ_HUB_LIBRARY_VAULT_ROOT=C:\Users\Renelyn\Documents\Bej Hub` in the Hub process environment and keep `BEJ_HUB_LIVE_VAULT=0`. This binding does not bootstrap the vault, start a watcher, or enable note writes. The December 11 promotion set it for the detached Hub process. Reapply the setting when starting a replacement Hub process to retain Library access. The guarded preview for a new policy returns `writes: 0`. The proposed file stays absent.
