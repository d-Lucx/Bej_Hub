# Approved snapshot read broker — verification

This increment adds a controller-only read core. It has no HTTP, Discord, UI or CLI consumer and does not launch or authenticate a real agent process.

## Implemented boundary

`createExecutionReadBroker` requires an out-of-band trusted session resolver. The future controller's authenticated registry must map a transport credential to actual process/session/run authority. Worker text cannot supply that registry, repository/vault roots, role, workspace or owner approval. Synthetic resolvers in tests are not evidence of a live authenticated transport.

The core validates the existing strict `ToolRequest` envelope and accepts only `read_file`. Guessed file IDs do not grant access: session, project, task, run, capability reference and policy revision must match the current controller grant. The grant must identify a running research/development/QA session and have a valid lifetime of at most ten minutes, within its owner approval's time bounds. Hosted mode refuses access before authority lookup.

Under the existing project authorization lock, the broker loads current project state and requires a matching active version-2 approval, manifest and `read_files` policy. It checks task/policy/source/vault freshness with the existing input revalidator. It resolves the opaque file ID to one exact approved relative path, checks the requested digest, then reads only that file's retained bytes from complete snapshot verification. No caller-supplied path is opened.

`readExecutionWorkspaceFile` returns bytes retained from the same successful handle-based exact-tree verification. There is no verify-then-reopen read. The original repository is rechecked only for scope/freshness; returned bytes come from the sealed baseline. The complete snapshot still must pass integrity checks, including other files and seal metadata.

Before release, owner approval/current inputs and session/run authority are rechecked, including expiry and unchanged grant identity. Every retry reauthenticates and revalidates; successful bytes are never replayed from a cache after revocation. The authorization decision occurs while the shared project lock is held. A later change to the snapshot cannot substitute unapproved bytes for already-verified private buffers; the next read refuses the corrupt snapshot.

The internal success reply contains correlation/file/digest fields and the requested private `Buffer`. Only the controller caller receives it. Denials contain bounded codes and, for a valid request, its request ID. Credentials, native paths and raw errors are not included. No source content enters project/approval records or logs. Do not send this private reply to Discord or expose it through an unauthenticated transport.

## Scope limits

This is not the complete tool broker. It cannot write files, apply patches, run checks or execute a shell/network request. The owner model/usage allocation is not consumed by this read-only core; accounting must be connected by the future run/broker transaction layer before a live worker is allowed.

It does not mint live sessions or implement a process-bound transport, durable run registry, tool request journal, result-object store, event acknowledgments or inbox/outbox. The internal reply is not an emitted durable `ToolResult`: result publication and deduplication must commit through the authoritative future run ledger. Request IDs correlate reads but do not claim persistent exactly-once delivery. Retries are read-only and undergo current authorization again.

Handle/digest checks and controller locks do not constrain an unrestricted same-account process or prove OS filesystem/network isolation. Copied personal content in manually prepared files/briefs still needs provenance controls. Imported source briefs remain refused by bound execution preparation. All live execution remains disabled.

## Tests

RED→GREEN observed for the missing broker and a mismatched approval project identity. Coverage includes exact requested bytes for all three allowed roles; unknown/cross-scope/stopped/forged sessions before data access; strict path/role/root/operation refusal; capability/revision/file/digest mismatch; active owner expiry/revocation; stale source and corrupt/hard-linked snapshot; actual snapshot-handle revocation; final-lookup expiry/grant changes; later path replacement; safe authority failures; malformed lifetimes; mismatched controller approval identity; and hosted denial.

All fixtures use synthetic temporary projects, vault paths, approvals, sessions and snapshots. These do not create real owner approvals, disclose actual files or invoke a provider. **173/173 full Hub tests pass, zero skips/failures**, and both core/web TypeScript configurations and tracked whitespace check pass. Fresh independent scoped review found **no blockers or deferred minors** and independently passed all 12 read-broker tests. It confirmed the documented remaining transport/accounting/durable-result/OS-isolation limits. No UI/route surface changes; the prior production build remains its recorded result.
